(function(global){'use strict';
var cache=Object.create(null);
var cacheOrder=[];
var MAX_CACHE=64;
var TTL_MS=300000;
var styleInjected=false;
var splitActive=false;
var splitOpts=null;
var splitEpoch=0;
var splitSlotMap=Object.create(null);
var splitPending=Object.create(null);
var splitRowEls=Object.create(null);
var splitScrollTimer=null;
var splitAnyChecked=false;
var splitAnyEpg=false;
var splitRenderedCount=0;
var splitScheduleMode=false;
var splitUserChoseChannels=false;
var splitLastVidTap=0;
var CHUNK_SIZE=80;

function clearCache(){cache=Object.create(null);cacheOrder=[];}
function pad2(n){return n<10?'0'+n:String(n);}
function fmtTime(ms){if(!ms||ms<=0)return '--:--';var d=new Date(ms);return pad2(d.getHours())+':'+pad2(d.getMinutes());}
function qualityTag(name){
  var s=String(name||'');
  if(/\b(4k|uhd|2160p?)\b/i.test(s))return '4K';
  if(/\b(fhd|1080p?)\b/i.test(s))return 'FHD';
  if(/\b(hd|720p?)\b/i.test(s))return 'HD';
  return 'TV';
}
function decodeB64Utf8(raw){
  var s=String(raw||'').trim();
  if(!s)return '';
  try{
    if(/^[A-Za-z0-9+/=\r\n]+$/.test(s)&&s.length>=4){
      var bin=atob(s.replace(/\s+/g,''));
      var out='';
      try{
        var esc='';
        for(var i=0;i<bin.length;i++){var h=bin.charCodeAt(i).toString(16);esc+='%'+(h.length<2?'0'+h:h);}
        out=decodeURIComponent(esc);
      }catch(e2){out=bin;}
      if(out&&!/[\x00-\x08\x0E-\x1F\uFFFD]/.test(out))return out.trim();
    }
  }catch(e){}
  return s;
}
function parseTs(tsVal,strVal){
  var n=Number(tsVal||0);
  if(isFinite(n)&&n>100000000)return n>1e12?n:n*1000;
  var s=String(strVal||'').trim();
  if(!s)return 0;
  var iso=s.indexOf(' ')>0?s.replace(' ','T'):s;
  var p=Date.parse(iso);
  return isFinite(p)?p:0;
}
function parseRows(rows){
  if(!Array.isArray(rows)||!rows.length)return [];
  var now=Date.now(),out=[];
  for(var i=0;i<rows.length;i++){
    var r=rows[i];if(!r)continue;
    var st=parseTs(r.start_timestamp,r.start),en=parseTs(r.stop_timestamp,r.end);
    if(en>0&&en<=now)continue;
    var title=decodeB64Utf8(r.title);if(!title)continue;
    var desc=decodeB64Utf8(r.description).slice(0,180);
    out.push({title:title,startMs:st,stopMs:en,desc:desc});
    if(out.length>=20)break;
  }
  out.sort(function(a,b){return (a.startMs||0)-(b.startMs||0);});
  return out;
}
function cacheKey(session,ch){return String((session&&session.server)||'')+'|'+String((session&&session.user)||'')+'|'+String((ch&&ch.id)||'');}
function getCached(k){var hit=cache[k];if(hit&&(Date.now()-hit.t)<TTL_MS)return hit.slots;return null;}
function putCached(k,slots){
  if(!cache[k])cacheOrder.push(k);
  cache[k]={t:Date.now(),slots:slots};
  while(cacheOrder.length>MAX_CACHE){var old=cacheOrder.shift();if(old&&old!==k)delete cache[old];}
}
function fetchSlots(api,session,ch,cb){
  if(!session||!ch||!ch.id||(session.kind&&session.kind!=='xtream')||!api||!api.epg){cb([]);return null;}
  var k=cacheKey(session,ch),hit=getCached(k);
  if(hit!==null){cb(hit);return null;}
  return api.epg(session,ch.id,function(err,rows){var parsed=err?[]:parseRows(rows);putCached(k,parsed);cb(parsed);});
}
function injectCss(){
  if(styleInjected||!document.head)return;
  styleInjected=true;
  var st=document.createElement('style');
  st.id='cjEpgStageCss';
  st.textContent=
    '#player.cj-live-split{background:radial-gradient(1100px 560px at 85% 0%,rgba(0,212,255,.12),transparent 60%),#060b14 !important;overflow:hidden !important;}'+
    '#player.cj-live-split #controls,#player.cj-live-split #showControls{display:none !important;}'+
    '#player.cj-live-split #media{position:fixed !important;top:22px !important;right:24px !important;left:auto !important;bottom:auto !important;width:min(42vw,720px) !important;height:calc(min(42vw,720px) * 9 / 16) !important;max-height:38vh !important;z-index:25 !important;border-radius:16px !important;overflow:hidden !important;border:2px solid rgba(56,189,248,.65) !important;box-shadow:0 16px 40px rgba(0,0,0,.65) !important;cursor:pointer !important;background:#000 !important;}'+
    '#player.cj-live-split #media video,#player.cj-live-split #media canvas{width:100% !important;height:100% !important;object-fit:contain !important;}'+
    '.cj-split-ui{position:fixed;inset:0;z-index:20;pointer-events:none;color:#f8fafc;font-family:inherit;}'+
    '.cj-split-ui.hidden{display:none !important;}'+
    '.cj-split-info{position:fixed;top:22px;left:24px;right:calc(min(42vw,720px) + 42px);height:calc(min(42vw,720px) * 9 / 16);max-height:38vh;pointer-events:auto;background:linear-gradient(155deg,rgba(17,29,50,.94),rgba(10,18,32,.96));border:1.5px solid rgba(56,189,248,.34);border-radius:18px;padding:22px 26px;display:flex;flex-direction:column;justify-content:flex-start;gap:10px;box-sizing:border-box;overflow:hidden;box-shadow:0 16px 38px rgba(0,0,0,.48);}'+
    '.cj-split-head-row{display:flex;align-items:center;justify-content:space-between;gap:14px;}'+
    '.cj-split-top-row{display:flex;align-items:center;gap:6px;flex-shrink:0;}'+
    '.cj-epg-pill-live{background:#059669;color:#ecfdf5;font-size:15px;font-weight:800;padding:4px 12px;border-radius:999px;letter-spacing:.3px;}'+
    '.cj-epg-pill-q{background:rgba(56,189,248,.18);color:#7dd3fc;border:1px solid rgba(56,189,248,.42);font-size:15px;font-weight:800;padding:3px 10px;border-radius:999px;}'+
    '.cj-split-ch{font-size:28px;font-weight:800;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0;flex:1 1 auto;min-width:0;}'+
    '.cj-split-show{font-size:22px;font-weight:700;color:#38bdf8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:2px 0 0;}'+
    '.cj-epg-prog{width:68%;height:6px;border-radius:999px;background:rgba(148,163,184,.24);overflow:hidden;margin:6px 0 4px;}'+
    '.cj-epg-prog>span{display:block;height:100%;background:linear-gradient(90deg,#00d4ff,#38bdf8);border-radius:999px;}'+
    '.cj-split-sub{font-size:18px;color:#cbd5e1;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'+
    '.cj-split-sub.tap{color:#fde68a;cursor:pointer;}'+
    '.cj-epg-sitem{padding:14px 20px !important;min-height:0 !important;border-radius:13px !important;background:rgba(16,25,43,.92) !important;border:1.5px solid rgba(148,163,184,.16) !important;text-align:left !important;align-items:flex-start !important;justify-content:center !important;width:100%;color:#e2e8f0 !important;cursor:pointer;display:flex;flex-direction:column;gap:4px;}'+
    '.cj-epg-sitem.now{background:linear-gradient(90deg,rgba(14,48,74,.95),rgba(13,34,54,.92)) !important;border-color:#00d4ff !important;}'+
    '.cj-epg-stime{font-size:16px;font-weight:800;color:#f59e0b;letter-spacing:.2px;}'+
    '.cj-epg-sitem.now .cj-epg-stime{color:#38bdf8;}'+
    '.cj-epg-stitle{font-size:21px;font-weight:800;color:#ffffff;}'+
    '.cj-epg-sdesc{font-size:16px;color:#94a3b8;font-weight:500;}'+
    '.cj-split-acts{display:flex;gap:12px;flex-wrap:wrap;margin-top:10px;align-items:center;}'+
    '.cj-epg-btn-pri{background:linear-gradient(135deg,#00d4ff,#38bdf8) !important;color:#04101d !important;font-weight:800 !important;border:1.5px solid #7dd3fc !important;border-radius:12px !important;padding:10px 24px !important;min-height:52px !important;font-size:19px !important;cursor:pointer;}'+
    '.cj-epg-btn-sec{background:rgba(24,36,56,.92) !important;color:#e2e8f0 !important;border:1.5px solid rgba(148,163,184,.3) !important;border-radius:12px !important;padding:10px 18px !important;min-height:52px !important;font-size:19px !important;cursor:pointer;}'+
    '.cj-epg-btn-pri:focus{background:linear-gradient(135deg,#22dcff,#67d3ff) !important;color:#04101d !important;outline:3px solid #ffd166 !important;outline-offset:2px !important;box-shadow:0 0 0 6px rgba(255,209,102,.25) !important;transform:scale(1.02) !important;}'+
    '.cj-epg-btn-sec:focus{background:#183350 !important;color:#ffffff !important;outline:3px solid #ffd166 !important;outline-offset:2px !important;box-shadow:0 0 0 6px rgba(255,209,102,.25) !important;transform:scale(1.02) !important;}'+
    '.cj-epg-row:focus,.cj-epg-sitem:focus{background:linear-gradient(90deg,#163654,#112740) !important;color:#ffffff !important;outline:3px solid #ffd166 !important;outline-offset:2px !important;border-color:#ffd166 !important;box-shadow:0 0 0 5px rgba(255,209,102,.22) !important;transform:none !important;}'+
    '.cj-epg-sitem:focus .cj-epg-stime{color:#ffd166 !important;}'+
    '.cj-epg-sitem:focus .cj-epg-stitle{color:#ffffff !important;}'+
    '.cj-epg-sitem:focus .cj-epg-sdesc{color:#dbeafe !important;}'+
    '.cj-split-btitle:focus{outline:3px solid #ffd166 !important;outline-offset:3px !important;border-radius:8px;}'+
    '.cj-split-bot{position:fixed;left:24px;right:24px;bottom:22px;top:calc(min(calc(min(42vw,720px) * 9 / 16), 38vh) + 40px);pointer-events:auto;background:rgba(10,16,29,.94);border:1.5px solid rgba(148,163,184,.16);border-radius:18px;padding:16px 22px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;overflow:hidden;}'+
    '.cj-split-bhdr{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-shrink:0;}'+
    '.cj-split-btitle{font-size:19px;font-weight:800;color:#38bdf8;letter-spacing:.3px;}'+
    '.cj-epg-mode{font-size:15px;font-weight:800;padding:4px 14px;border-radius:999px;background:#102235;border:1px solid rgba(56,189,248,.4);color:#7dd3fc;}'+
    '.cj-epg-mode.ok{color:#34d399;border-color:rgba(52,211,153,.45);}'+
    '.cj-epg-mode.noepg{color:#94a3b8;border-color:rgba(148,163,184,.35);}'+
    '.cj-epg-list{flex:1 1 auto;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:10px;padding:4px 6px 8px 2px;}'+
    '.cj-epg-row{display:flex;align-items:center;justify-content:flex-start !important;gap:14px;width:100%;flex-shrink:0;text-align:left !important;padding:14px 18px !important;min-height:0 !important;border-radius:13px !important;background:rgba(16,25,43,.92) !important;border:1.5px solid rgba(148,163,184,.16) !important;color:#e2e8f0 !important;cursor:pointer;}'+
    '.cj-epg-row.sel{background:linear-gradient(90deg,rgba(14,48,74,.95),rgba(13,34,54,.92)) !important;border-color:#00d4ff !important;}'+
    '.cj-epg-rch{width:340px;flex-shrink:0;font-weight:800;font-size:20px;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'+
    '.cj-epg-rslots{flex:1 1 auto;min-width:0;display:flex;gap:8px;overflow-x:auto;}'+
    '.cj-epg-chip{flex:0 0 auto;max-width:320px;padding:5px 12px;border-radius:8px;background:#182438;border:1px solid rgba(255,255,255,.1);font-size:16px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'+
    '.cj-epg-chip.act{background:rgba(0,212,255,.18);border-color:rgba(0,212,255,.55);color:#e0f2fe;font-weight:700;}'+
    '.cj-epg-fallback{flex:1 1 auto;padding:5px 12px;border-radius:8px;background:rgba(22,34,54,.85);color:#94a3b8;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'+
    '.cj-split-vidbadge{position:fixed;top:32px;right:36px;z-index:28;pointer-events:none;background:rgba(6,14,26,.86);border:1px solid rgba(56,189,248,.5);color:#e0f2fe;font-size:14px;font-weight:800;padding:5px 13px;border-radius:999px;letter-spacing:.3px;}'+
    '@media (max-width:820px){'+
      '#player.cj-live-split #media{left:12px !important;right:12px !important;width:auto !important;height:28vh !important;max-height:28vh !important;}'+
      '.cj-split-info{top:calc(28vh + 22px);left:12px;right:12px;height:auto;max-height:none;}'+
      '.cj-split-bot{top:calc(28vh + 172px);left:12px;right:12px;bottom:10px;}'+
      '.cj-epg-rch{width:138px;font-size:14px;}'+
    '}';
  document.head.appendChild(st);
}
function syncTizenRect(isSplit){
  if(!global.TVPlayer||typeof global.TVPlayer.setRect!=='function')return;
  if(!isSplit){global.TVPlayer.setRect(0,0,1920,1080);return;}
  var m=document.getElementById('media');
  if(!m)return;
  setTimeout(function(){
    var r=m.getBoundingClientRect();
    if(r.width>50&&r.height>50){
      var sx=1920/(window.innerWidth||1920),sy=1080/(window.innerHeight||1080);
      global.TVPlayer.setRect(r.left*sx,r.top*sy,r.width*sx,r.height*sy);
    }
  },80);
}
function ensureSplitDom(){
  var ui=document.getElementById('cjSplitUi');
  if(ui)return ui;
  ui=document.createElement('div');ui.id='cjSplitUi';ui.className='cj-split-ui hidden';
  ui.innerHTML=
    '<div class="cj-split-vidbadge" id="cjSplitVidBadge">● EN VIVO · OK PARA PANTALLA COMPLETA</div>'+
    '<div class="cj-split-info">'+
      '<div class="cj-split-head-row">'+
        '<div class="cj-split-ch" id="cjSpCh"></div>'+
        '<div class="cj-split-top-row"><span class="cj-epg-pill-live" id="cjSpLive">EN VIVO</span><span class="cj-epg-pill-q" id="cjSpQ">HD</span></div>'+
      '</div>'+
      '<div class="cj-split-show" id="cjSpShow"></div>'+
      '<div class="cj-epg-prog" id="cjSpProg" style="display:none"><span id="cjSpProgFill" style="width:0%"></span></div>'+
      '<p class="cj-split-sub" id="cjSpSub"></p>'+
      '<div class="cj-split-acts">'+
        '<button type="button" class="cj-epg-btn-pri" id="cjSpExpand">⛶ Pantalla completa</button>'+
        '<button type="button" class="cj-epg-btn-sec" id="cjSpPrev" title="Canal anterior">◀</button>'+
        '<button type="button" class="cj-epg-btn-sec" id="cjSpNext" title="Canal siguiente">▶</button>'+
        '<button type="button" class="cj-epg-btn-sec" id="cjSpBack">← Volver</button>'+
      '</div>'+
    '</div>'+
    '<div class="cj-split-bot">'+
      '<div class="cj-split-bhdr"><span class="cj-split-btitle" id="cjSpBTitle">📺 GUÍA TV</span><span class="cj-epg-mode" id="cjSpMode">● CARGANDO</span></div>'+
      '<div class="cj-epg-list" id="cjSpList"></div>'+
    '</div>';
  var playerEl=document.getElementById('player')||document.body;
  playerEl.appendChild(ui);
  return ui;
}
function onMediaSplitClick(ev){
  if(!splitActive)return;
  ev.preventDefault();ev.stopPropagation();
  var nowT=Date.now();
  if(nowT-splitLastVidTap<=400){
    splitLastVidTap=0;
    unmountLiveSplit(true);
  }else{
    splitLastVidTap=nowT;
  }
}
function onMediaSplitDblClick(ev){
  if(!splitActive)return;
  ev.preventDefault();ev.stopPropagation();
  splitLastVidTap=0;
  unmountLiveSplit(true);
}
function stepSplitChannel(delta){
  if(!splitOpts||!splitOpts.channels||splitOpts.channels.length<=1)return;
  var chs=splitOpts.channels,curIdx=0;
  for(var i=0;i<chs.length;i++){if(splitOpts.current&&chs[i].id===splitOpts.current.id){curIdx=i;break;}}
  var nextIdx=(curIdx+delta+chs.length)%chs.length,nextCh=chs[nextIdx];
  splitOpts.current=nextCh;
  splitUserChoseChannels=false;
  var sl=splitSlotMap[nextCh.id];
  toggleScheduleMode(!!(sl&&sl.length));
  if(splitOpts.onSwitchChannel)splitOpts.onSwitchChannel(nextCh);
  fetchVisibleEpg();
}
function updateHeader(){
  if(!splitOpts)return;
  var en=!!splitOpts.en,total=(splitOpts.channels||[]).length;
  var bTitle=document.getElementById('cjSpBTitle'),modeEl=document.getElementById('cjSpMode');
  if(!bTitle||!modeEl)return;
  if(splitScheduleMode){
    var scnt=(splitOpts.current&&splitSlotMap[splitOpts.current.id])?splitSlotMap[splitOpts.current.id].length:0;
    bTitle.textContent=en?'‹ All channels ('+total+') · Schedule':'‹ Ver canales ('+total+') · Programación';
    bTitle.style.cursor='pointer';
    modeEl.className='cj-epg-mode';
    modeEl.style.cursor='pointer';
    modeEl.textContent=scnt+' '+(en?'shows':'programas');
    return;
  }
  var chList=splitOpts.channels||[],folderChecked=false,folderHasEpg=false;
  for(var fi=0;fi<chList.length;fi++){var fSl=splitSlotMap[chList[fi].id];if(fSl!==undefined){folderChecked=true;if(fSl.length)folderHasEpg=true;}}
  var curHas=!!(splitOpts.current&&splitSlotMap[splitOpts.current.id]&&splitSlotMap[splitOpts.current.id].length);
  bTitle.style.cursor=curHas?'pointer':'default';
  modeEl.style.cursor=curHas?'pointer':'default';
  var nowStr=fmtTime(Date.now());
  bTitle.textContent=(!folderChecked||folderHasEpg)?(en?'📺 LIVE GUIDE · TODAY '+nowStr+' ('+total+')':'📺 GUÍA TV · HOY '+nowStr+' ('+total+')'):(en?'📺 LIVE CHANNELS ('+total+')':'📺 CANALES EN VIVO ('+total+')');
  if(curHas){modeEl.className='cj-epg-mode';modeEl.style.color='#fde68a';modeEl.textContent=en?'📅 Schedule':'📅 Horarios';}
  else if(!folderChecked){modeEl.className='cj-epg-mode';modeEl.style.color='';modeEl.textContent=en?'● LOADING':'● CARGANDO';}
  else if(folderHasEpg){modeEl.className='cj-epg-mode ok';modeEl.style.color='';modeEl.textContent=en?'● GUIDE ACTIVE':'● GUÍA ACTIVA';}
  else{modeEl.className='cj-epg-mode noepg';modeEl.style.color='';modeEl.textContent=en?'● LIVE':'● EN VIVO';}
}
function renderScheduleView(){
  if(!splitOpts||!splitOpts.current)return;
  var listEl=document.getElementById('cjSpList');
  if(!listEl)return;
  var en=!!splitOpts.en,slots=splitSlotMap[splitOpts.current.id]||[],now=Date.now();
  listEl.textContent='';
  slots.forEach(function(sl,idx){
    var isNow=idx===0||(sl.startMs<=now&&(!sl.stopMs||sl.stopMs>now));
    var btn=document.createElement('button');btn.type='button';btn.className='cj-epg-sitem'+(isNow?' now':'');
    var tm=document.createElement('span');tm.className='cj-epg-stime';
    tm.textContent=fmtTime(sl.startMs)+' — '+fmtTime(sl.stopMs)+(isNow?(en?' · NOW':' · AHORA'):'');
    var tt=document.createElement('span');tt.className='cj-epg-stitle';tt.textContent=sl.title;
    btn.appendChild(tm);btn.appendChild(tt);
    if(sl.desc){var ds=document.createElement('span');ds.className='cj-epg-sdesc';ds.textContent=sl.desc;btn.appendChild(ds);}
    btn.onclick=function(){unmountLiveSplit(true);};
    listEl.appendChild(btn);
  });
  listEl.scrollTop=0;
}
function toggleScheduleMode(nextMode,fromUser){
  if(!splitOpts||!splitOpts.current)return;
  var slots=splitSlotMap[splitOpts.current.id];
  if(nextMode&&(!slots||!slots.length))nextMode=false;
  splitScheduleMode=!!nextMode;
  if(fromUser)splitUserChoseChannels=!splitScheduleMode;
  updateHeader();
  updateSplitInfo(splitOpts.current);
  var listEl=document.getElementById('cjSpList');
  if(!listEl)return;
  if(splitScheduleMode){
    renderScheduleView();
  }else{
    listEl.textContent='';
    splitRowEls=Object.create(null);
    splitRenderedCount=0;
    var channels=splitOpts.channels||[],curIdx=0;
    for(var i=0;i<channels.length;i++){if(channels[i].id===splitOpts.current.id){curIdx=i;break;}}
    appendRowsChunk(Math.max(CHUNK_SIZE,curIdx+30));
    setTimeout(function(){
      var r=splitRowEls[splitOpts.current.id];
      if(r){try{r.scrollIntoView({block:'center'});}catch(e){}}
      fetchVisibleEpg();
    },30);
  }
}
function updateSplitInfo(ch){
  if(!splitOpts||!ch)return;
  var en=!!splitOpts.en,now=Date.now(),slots=splitSlotMap[ch.id];
  var chEl=document.getElementById('cjSpCh'),qEl=document.getElementById('cjSpQ'),lEl=document.getElementById('cjSpLive');
  var showEl=document.getElementById('cjSpShow'),progEl=document.getElementById('cjSpProg'),fillEl=document.getElementById('cjSpProgFill'),subEl=document.getElementById('cjSpSub');
  if(!chEl)return;
  lEl.textContent=en?'LIVE':'EN VIVO';
  qEl.textContent=qualityTag(ch.name);
  chEl.textContent=(ch.channelNum>0?('#'+ch.channelNum+' · '):'')+ch.name;
  subEl.className='cj-split-sub';
  subEl.onclick=null;
  if(slots===undefined){
    showEl.textContent=en?'Loading guide…':'Consultando programación…';
    progEl.style.display='none';
    subEl.textContent=en?'Click the same channel again or the video for fullscreen.':'Toca el mismo canal o el video para pantalla completa.';
  }else if(!slots.length){
    showEl.textContent=en?'● Live broadcast · Direct signal':'● Emisión en vivo · Señal directa';
    progEl.style.display='none';
    subEl.textContent=en?'No TV guide for this channel · Press OK on Fullscreen or active channel to expand.':'Sin guía del proveedor para este canal · Pulsa OK en Pantalla completa o en el canal activo para ampliar.';
  }else{
    var cur=slots[0],nxt=null;
    for(var i=0;i<slots.length;i++){if(slots[i].startMs<=now&&(!slots[i].stopMs||slots[i].stopMs>now)){cur=slots[i];break;}}
    for(var j=0;j<slots.length;j++){if(slots[j].startMs>cur.startMs){nxt=slots[j];break;}}
    showEl.textContent=cur.title+'  ('+fmtTime(cur.startMs)+' — '+fmtTime(cur.stopMs)+')';
    if(cur.startMs>0&&cur.stopMs>cur.startMs&&now>=cur.startMs){
      progEl.style.display='block';
      fillEl.style.width=Math.max(2,Math.min(100,Math.round(((now-cur.startMs)/(cur.stopMs-cur.startMs))*100)))+'%';
    }else progEl.style.display='none';
    if(nxt){
      var arr=splitScheduleMode?'▴':'▾';
      subEl.className='cj-split-sub tap';
      subEl.textContent=(en?'Up next: ':'A continuación: ')+nxt.title+' ('+fmtTime(nxt.startMs)+')  ·  '+(en?'Schedule ':'Horarios ')+arr;
      subEl.onclick=function(){toggleScheduleMode(!splitScheduleMode,true);};
    }else{
      subEl.textContent=cur.desc||(en?'Click video or Fullscreen to expand.':'Toca el video o Pantalla completa para ampliar.');
    }
  }
}
function paintRowSlot(row,ch){
  if(!row||!ch)return;
  var en=!!(splitOpts&&splitOpts.en),isPlay=!!(splitOpts&&splitOpts.current&&splitOpts.current.id===ch.id);
  row.className='cj-epg-row'+(isPlay?' sel':'');
  var cSpan=row.firstChild;
  if(cSpan){var num=ch._dispNum||1;cSpan.textContent=(isPlay?'▶ ':'')+pad2(num)+'  '+ch.name;}
  while(row.childNodes.length>1)row.removeChild(row.lastChild);
  var slots=splitSlotMap[ch.id],tNow=Date.now();
  if(slots===undefined){
    var ld=document.createElement('span');ld.className='cj-epg-fallback';ld.textContent=en?'Loading…':'Consultando…';
    row.appendChild(ld);
  }else if(!slots.length){
    var fb=document.createElement('span');fb.className='cj-epg-fallback';
    fb.textContent=(en?'● Live · ':'● Emisión en vivo · ')+qualityTag(ch.name);
    row.appendChild(fb);
  }else{
    var rs=document.createElement('span');rs.className='cj-epg-rslots';
    slots.slice(0,4).forEach(function(sl,sIdx){
      var isAct=sIdx===0||(sl.startMs<=tNow&&(!sl.stopMs||sl.stopMs>tNow));
      var chip=document.createElement('span');chip.className='cj-epg-chip'+(isAct?' act':'');
      chip.textContent=fmtTime(sl.startMs)+'  '+sl.title;
      rs.appendChild(chip);
    });
    row.appendChild(rs);
  }
}
function appendRowsChunk(targetCount){
  if(!splitOpts)return;
  var listEl=document.getElementById('cjSpList');
  if(!listEl)return;
  var channels=splitOpts.channels||[];
  var limit=Math.min(channels.length,targetCount);
  if(splitRenderedCount>=limit)return;
  var frag=document.createDocumentFragment();
  for(var i=splitRenderedCount;i<limit;i++){
    (function(ch,idx){
      ch._dispNum=ch.channelNum>0?ch.channelNum:(idx+1);
      var row=document.createElement('button');row.type='button';row.setAttribute('data-ch-id',ch.id);
      var cSpan=document.createElement('span');cSpan.className='cj-epg-rch';
      row.appendChild(cSpan);
      paintRowSlot(row,ch);
      row.onclick=function(){
        if(splitOpts.current&&splitOpts.current.id===ch.id){
          unmountLiveSplit(true);
        }else{
          var old=splitOpts.current;
          splitOpts.current=ch;
          if(old&&splitRowEls[old.id])paintRowSlot(splitRowEls[old.id],old);
          paintRowSlot(row,ch);
          updateSplitInfo(ch);
          if(splitOpts.onSwitchChannel)splitOpts.onSwitchChannel(ch);
        }
      };
      splitRowEls[ch.id]=row;
      frag.appendChild(row);
    })(channels[i],i);
  }
  listEl.appendChild(frag);
  splitRenderedCount=limit;
}
function fetchVisibleEpg(){
  if(!splitActive||!splitOpts)return;
  var listEl=document.getElementById('cjSpList');
  if(!listEl)return;
  var channels=splitOpts.channels||[];
  if(listEl.scrollTop+listEl.clientHeight>=listEl.scrollHeight-220&&splitRenderedCount<channels.length){
    appendRowsChunk(splitRenderedCount+CHUNK_SIZE);
  }
  var topY=listEl.scrollTop-60,botY=listEl.scrollTop+listEl.clientHeight+120;
  var queue=[],seen=Object.create(null);
  if(splitOpts.current&&splitSlotMap[splitOpts.current.id]===undefined&&!splitPending[splitOpts.current.id]){
    queue.push(splitOpts.current);seen[splitOpts.current.id]=true;
  }
  for(var i=0;i<splitRenderedCount;i++){
    var ch=channels[i],row=splitRowEls[ch.id];
    if(!row)continue;
    var y=row.offsetTop;
    if(y+row.offsetHeight>=topY&&y<=botY){
      if(splitSlotMap[ch.id]===undefined&&!splitPending[ch.id]&&!seen[ch.id]){
        queue.push(ch);seen[ch.id]=true;
      }
    }
  }
  if(!queue.length)return;
  var myEp=splitEpoch,idx=0;
  queue.forEach(function(c){splitPending[c.id]=true;});
  function next(){
    if(myEp!==splitEpoch||!splitActive||idx>=queue.length)return;
    var ch=queue[idx++];
    fetchSlots(splitOpts.api,splitOpts.session,ch,function(slots){
      delete splitPending[ch.id];
      if(myEp!==splitEpoch||!splitActive)return;
      splitSlotMap[ch.id]=slots;
      splitAnyChecked=true;
      if(slots.length)splitAnyEpg=true;
      if(splitRowEls[ch.id])paintRowSlot(splitRowEls[ch.id],ch);
      if(splitOpts.current&&ch.id===splitOpts.current.id){
        if(slots.length&&!splitUserChoseChannels&&!splitScheduleMode){
          toggleScheduleMode(true,false);
        }else{
          updateHeader();
          updateSplitInfo(ch);
        }
      }else{
        updateHeader();
      }
      next();
    });
  }
  next();
}
function onSplitKeyDown(ev){
  if(!splitActive)return;
  var c=ev.keyCode||ev.which;
  if(c===10009||c===461||c===27){
    ev.preventDefault();ev.stopPropagation();
    var fn=splitOpts&&splitOpts.onExit;
    unmountLiveSplit(false);
    if(fn)fn();
    return;
  }
  if(c===458||c===82||c===457){
    ev.preventDefault();ev.stopPropagation();
    unmountLiveSplit(true);
    return;
  }
  if(c===427||c===33){ev.preventDefault();ev.stopPropagation();stepSplitChannel(1);return;}
  if(c===428||c===34){ev.preventDefault();ev.stopPropagation();stepSplitChannel(-1);return;}
  var act=document.activeElement;
  if(splitScheduleMode&&act&&act.classList&&act.classList.contains('cj-epg-sitem')){
    if(c===37){ev.preventDefault();ev.stopPropagation();stepSplitChannel(-1);return;}
    if(c===39){ev.preventDefault();ev.stopPropagation();stepSplitChannel(1);return;}
  }
}
function mountLiveSplit(opts){
  injectCss();
  var pEl=document.getElementById('player');
  if(!pEl||!opts||!opts.current)return;
  splitOpts=opts;
  splitActive=true;
  splitEpoch++;
  splitRowEls=Object.create(null);
  splitPending=Object.create(null);
  splitRenderedCount=0;
  splitUserChoseChannels=false;
  splitLastVidTap=0;
  splitScheduleMode=!!(splitSlotMap[opts.current.id]&&splitSlotMap[opts.current.id].length);
  var channels=opts.channels&&opts.channels.length?opts.channels:[opts.current];
  splitOpts.channels=channels;
  var ui=ensureSplitDom();
  ui.className='cj-split-ui';
  pEl.classList.add('cj-live-split');
  var en=!!opts.en;
  var bExp=document.getElementById('cjSpExpand'),bBk=document.getElementById('cjSpBack'),vb=document.getElementById('cjSplitVidBadge');
  var bPrev=document.getElementById('cjSpPrev'),bNext=document.getElementById('cjSpNext');
  bExp.textContent=en?'⛶ Fullscreen':'⛶ Pantalla completa';
  bBk.textContent=en?'← Back':'← Volver';
  vb.textContent=en?'● LIVE · PRESS OK FOR FULLSCREEN':'● EN VIVO · OK PARA PANTALLA COMPLETA';
  bExp.onclick=function(){unmountLiveSplit(true);};
  bBk.onclick=function(){var fn=splitOpts&&splitOpts.onExit;unmountLiveSplit(false);if(fn)fn();};
  if(bPrev){bPrev.style.display=channels.length>1?'':'none';bPrev.onclick=function(){stepSplitChannel(-1);};}
  if(bNext){bNext.style.display=channels.length>1?'':'none';bNext.onclick=function(){stepSplitChannel(1);};}
  var onHdrToggle=function(){
    if(splitScheduleMode)toggleScheduleMode(false,true);
    else if(splitOpts&&splitOpts.current&&splitSlotMap[splitOpts.current.id]&&splitSlotMap[splitOpts.current.id].length)toggleScheduleMode(true,true);
  };
  var bTitle=document.getElementById('cjSpBTitle'),mEl=document.getElementById('cjSpMode');
  if(bTitle){bTitle.tabIndex=0;bTitle.onclick=onHdrToggle;bTitle.onkeydown=function(e){if((e.keyCode||e.which)===13){e.preventDefault();onHdrToggle();}};}
  if(mEl)mEl.onclick=onHdrToggle;
  document.removeEventListener('keydown',onSplitKeyDown,true);
  document.addEventListener('keydown',onSplitKeyDown,true);

  var listEl=document.getElementById('cjSpList');
  listEl.textContent='';
  if(splitScheduleMode){
    renderScheduleView();
  }else{
    var curIdx=0;
    for(var i=0;i<channels.length;i++){if(channels[i].id===opts.current.id){curIdx=i;break;}}
    appendRowsChunk(Math.max(CHUNK_SIZE,curIdx+30));
  }
  listEl.onscroll=function(){
    clearTimeout(splitScrollTimer);
    splitScrollTimer=setTimeout(fetchVisibleEpg,130);
  };

  var mElVid=document.getElementById('media');
  if(mElVid){
    mElVid.removeEventListener('click',onMediaSplitClick,true);
    mElVid.removeEventListener('dblclick',onMediaSplitDblClick,true);
    mElVid.addEventListener('click',onMediaSplitClick,true);
    mElVid.addEventListener('dblclick',onMediaSplitDblClick,true);
  }
  syncTizenRect(true);
  updateHeader();
  updateSplitInfo(opts.current);
  setTimeout(function(){
    var bExpFocus=document.getElementById('cjSpExpand');
    if(bExpFocus){try{bExpFocus.focus();}catch(e){}}
    var selRow=splitRowEls[opts.current.id];
    if(selRow){
      try{selRow.scrollIntoView({block:'center'});}catch(e){}
    }
    fetchVisibleEpg();
  },50);
}
function updateLiveSplit(ch){
  if(!splitActive||!splitOpts||!ch)return;
  var old=splitOpts.current;
  splitOpts.current=ch;
  splitUserChoseChannels=false;
  var hasSl=!!(splitSlotMap[ch.id]&&splitSlotMap[ch.id].length);
  if(hasSl||splitScheduleMode){toggleScheduleMode(hasSl,false);fetchVisibleEpg();return;}
  if(old&&splitRowEls[old.id])paintRowSlot(splitRowEls[old.id],old);
  if(splitRowEls[ch.id]){
    paintRowSlot(splitRowEls[ch.id],ch);
    try{splitRowEls[ch.id].scrollIntoView({block:'nearest'});}catch(e){}
  }
  updateHeader();
  updateSplitInfo(ch);
  fetchVisibleEpg();
}
function unmountLiveSplit(expanded){
  var was=splitActive;
  splitActive=false;
  splitEpoch++;
  clearTimeout(splitScrollTimer);
  document.removeEventListener('keydown',onSplitKeyDown,true);
  var pEl=document.getElementById('player');
  if(pEl)pEl.classList.remove('cj-live-split');
  var ui=document.getElementById('cjSplitUi');
  if(ui)ui.className='cj-split-ui hidden';
  var mEl=document.getElementById('media');
  if(mEl){
    mEl.removeEventListener('click',onMediaSplitClick,true);
    mEl.removeEventListener('dblclick',onMediaSplitDblClick,true);
  }
  syncTizenRect(false);
  if(global.TVPlayer&&typeof global.TVPlayer.layout==='function'){try{global.TVPlayer.layout();}catch(e){}}
  if(was&&expanded&&splitOpts&&splitOpts.onExpand)splitOpts.onExpand();
}
function isLiveSplitActive(){return splitActive;}
function renderInline(opts){if(opts&&opts.container){opts.container.className='cj-epg-inline hidden';opts.container.textContent='';}}
function openGrid(opts){if(opts&&opts.channels&&opts.channels.length&&opts.onPlay)opts.onPlay(opts.initialChannel||opts.channels[0]);}
global.CJEpgStage={
  isPreviewEnabled:function(){return false;},
  clearCache:clearCache,
  fetchSlots:fetchSlots,
  renderInline:renderInline,
  openGrid:openGrid,
  mountLiveSplit:mountLiveSplit,
  updateLiveSplit:updateLiveSplit,
  unmountLiveSplit:unmountLiveSplit,
  isLiveSplitActive:isLiveSplitActive
};
})(this);
