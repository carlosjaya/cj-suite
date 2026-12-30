(function(global){'use strict';
var PREF_KEY='cj_live_preview_mode';
var cache=Object.create(null);
var cacheOrder=[];
var MAX_CACHE=64;
var TTL_MS=300000;
var inlineEpoch=0;
var styleInjected=false;

function isPreviewEnabled(){
  try{var v=localStorage.getItem(PREF_KEY);return v===null?true:v==='1';}catch(e){return true;}
}
function setPreviewEnabled(on){
  try{localStorage.setItem(PREF_KEY,on?'1':'0');}catch(e){}
}
function togglePreviewMode(){
  var next=!isPreviewEnabled();
  setPreviewEnabled(next);
  return next;
}
function clearCache(){
  cache=Object.create(null);
  cacheOrder=[];
}
function pad2(n){return n<10?'0'+n:String(n);}
function fmtTime(ms){
  if(!ms||ms<=0)return '--:--';
  var d=new Date(ms);
  return pad2(d.getHours())+':'+pad2(d.getMinutes());
}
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
        for(var i=0;i<bin.length;i++){
          var h=bin.charCodeAt(i).toString(16);
          esc+='%'+(h.length<2?'0'+h:h);
        }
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
    var r=rows[i];
    if(!r)continue;
    var st=parseTs(r.start_timestamp,r.start);
    var en=parseTs(r.stop_timestamp,r.end);
    if(en>0&&en<=now)continue;
    var title=decodeB64Utf8(r.title);
    if(!title)continue;
    var desc=decodeB64Utf8(r.description).slice(0,180);
    out.push({title:title,startMs:st,stopMs:en,desc:desc});
    if(out.length>=8)break;
  }
  out.sort(function(a,b){return (a.startMs||0)-(b.startMs||0);});
  return out;
}
function cacheKey(session,ch){
  return String((session&&session.server)||'')+'|'+String((session&&session.user)||'')+'|'+String((ch&&ch.id)||'');
}
function getCached(k){
  var hit=cache[k];
  if(hit&&(Date.now()-hit.t)<TTL_MS)return hit.slots;
  return null;
}
function putCached(k,slots){
  if(!cache[k])cacheOrder.push(k);
  cache[k]={t:Date.now(),slots:slots};
  while(cacheOrder.length>MAX_CACHE){
    var old=cacheOrder.shift();
    if(old&&old!==k)delete cache[old];
  }
}
function fetchSlots(api,session,ch,cb){
  if(!session||!ch||!ch.id||(session.kind&&session.kind!=='xtream')||!api||!api.epg){
    cb([]);return null;
  }
  var k=cacheKey(session,ch);
  var hit=getCached(k);
  if(hit!==null){cb(hit);return null;}
  return api.epg(session,ch.id,function(err,rows){
    var parsed=err?[]:parseRows(rows);
    putCached(k,parsed);
    cb(parsed);
  });
}
function imgUrlFor(src){
  if(!src||!/^https?:\/\//i.test(src))return '';
  if(/^http:\/\//i.test(src)&&typeof location!=='undefined'&&location.protocol==='https:'&&global.XtreamPlatform&&global.XtreamPlatform.url){
    return global.XtreamPlatform.url(src);
  }
  return src;
}
function injectCss(){
  if(styleInjected||!document.head)return;
  styleInjected=true;
  var st=document.createElement('style');
  st.id='cjEpgStageCss';
  st.textContent=
    '.cj-epg-inline{margin:6px 0 10px;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,rgba(14,23,40,.95),rgba(10,16,28,.96));border:1px solid rgba(0,212,255,.32);box-shadow:0 8px 24px rgba(0,0,0,.35);display:flex;flex-wrap:wrap;gap:12px;align-items:center;}'+
    '.cj-epg-inline.hidden{display:none !important;}'+
    '.cj-epg-in-thumb{width:96px;height:62px;border-radius:10px;background:#0a111d;border:1px solid rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;position:relative;}'+
    '.cj-epg-in-thumb img{max-width:86%;max-height:86%;object-fit:contain;}'+
    '.cj-epg-in-body{flex:1 1 260px;min-width:0;}'+
    '.cj-epg-in-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:3px;}'+
    '.cj-epg-pill-live{background:#059669;color:#ecfdf5;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;letter-spacing:.3px;}'+
    '.cj-epg-pill-q{background:rgba(56,189,248,.16);color:#7dd3fc;border:1px solid rgba(56,189,248,.35);font-size:11px;font-weight:700;padding:1px 7px;border-radius:999px;}'+
    '.cj-epg-in-ch{color:#94a3b8;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'+
    '.cj-epg-in-title{color:#f8fafc;font-size:16px;font-weight:700;margin:0 0 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'+
    '.cj-epg-prog{width:100%;max-width:440px;height:5px;border-radius:999px;background:rgba(148,163,184,.22);overflow:hidden;margin:4px 0 5px;}'+
    '.cj-epg-prog>span{display:block;height:100%;background:linear-gradient(90deg,#00d4ff,#38bdf8);border-radius:999px;}'+
    '.cj-epg-in-sub{color:#cbd5e1;font-size:12px;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'+
    '.cj-epg-in-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}'+
    '.cj-epg-btn-pri{background:linear-gradient(135deg,#00d4ff,#38bdf8) !important;color:#06101b !important;font-weight:700 !important;border:none !important;border-radius:9px !important;padding:8px 14px !important;cursor:pointer;}'+
    '.cj-epg-btn-sec{background:rgba(30,41,59,.92) !important;color:#e2e8f0 !important;border:1px solid rgba(148,163,184,.3) !important;border-radius:9px !important;padding:8px 12px !important;cursor:pointer;}'+
    '.cj-epg-btn-sec:focus,.cj-epg-btn-pri:focus,.cj-epg-row:focus{outline:2px solid #00d4ff !important;outline-offset:2px;}'+
    '.cj-epg-ov{position:fixed;inset:0;z-index:9990;background:rgba(6,10,19,.94);display:flex;align-items:center;justify-content:center;padding:14px;}'+
    '.cj-epg-ov.hidden{display:none !important;}'+
    '.cj-epg-dlg{width:min(1180px,96vw);max-height:92vh;overflow:hidden;display:flex;flex-direction:column;gap:10px;padding:16px;border-radius:16px;background:#0b101b;border:1px solid rgba(0,212,255,.36);box-shadow:0 20px 60px rgba(0,0,0,.65);color:#f8fafc;}'+
    '.cj-epg-hdr{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}'+
    '.cj-epg-hdr h2{margin:0;font-size:18px;font-weight:700;color:#f8fafc;}'+
    '.cj-epg-mode{font-size:11.5px;font-weight:700;padding:4px 10px;border-radius:999px;background:rgba(16,34,53,.95);border:1px solid rgba(56,189,248,.4);color:#38bdf8;}'+
    '.cj-epg-mode.ok{color:#34d399;border-color:rgba(52,211,153,.45);}'+
    '.cj-epg-mode.noepg{color:#94a3b8;border-color:rgba(148,163,184,.35);}'+
    '.cj-epg-thdr{display:grid;grid-template-columns:220px repeat(4,1fr);gap:6px;padding:6px 10px;border-radius:8px;background:#0f172a;font-size:12px;font-weight:700;color:#94a3b8;align-items:center;}'+
    '.cj-epg-thdr .now{color:#00d4ff;}'+
    '.cj-epg-list{flex:1 1 auto;overflow-y:auto;display:flex;flex-direction:column;gap:6px;padding-right:2px;}'+
    '.cj-epg-row{display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:8px 10px;border-radius:10px;background:#0f172a;border:1px solid rgba(255,255,255,.09);color:#e2e8f0;cursor:pointer;}'+
    '.cj-epg-row.sel{background:#12293e;border-color:#00d4ff;}'+
    '.cj-epg-rch{width:210px;flex-shrink:0;font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'+
    '.cj-epg-rslots{flex:1 1 auto;min-width:0;display:flex;gap:6px;overflow-x:auto;}'+
    '.cj-epg-chip{flex:0 0 auto;max-width:240px;padding:5px 9px;border-radius:7px;background:#182235;border:1px solid rgba(255,255,255,.08);font-size:12px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'+
    '.cj-epg-chip.act{background:rgba(0,212,255,.16);border-color:rgba(0,212,255,.55);color:#e0f2fe;font-weight:700;}'+
    '.cj-epg-fallback{flex:1 1 auto;padding:5px 10px;border-radius:7px;background:#162032;color:#94a3b8;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'+
    '.cj-epg-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}'+
    '@media (max-width:760px){.cj-epg-thdr{display:none;}.cj-epg-rch{width:135px;font-size:12px;}.cj-epg-in-thumb{width:68px;height:48px;}}';
  document.head.appendChild(st);
}
function fillCardBody(opts,slots,els){
  var ch=opts.channel,en=!!opts.en,q=qualityTag(ch.name),now=Date.now();
  els.chLine.textContent=(ch.channelNum>0?('#'+ch.channelNum+' · '):'')+ch.name+(opts.folderName?(' · '+opts.folderName):'');
  els.qBadge.textContent=q;
  if(slots===null){
    els.title.textContent=ch.name;
    els.progWrap.style.display='none';
    els.sub.textContent=en?'Checking EPG… · Click again for fullscreen':'Consultando guía EPG… · 2do clic: pantalla completa';
    return;
  }
  if(!slots.length){
    els.title.textContent=ch.name;
    els.progWrap.style.display='none';
    els.sub.textContent=en?'● Live broadcast · No provider EPG · Click again for fullscreen':'● Emisión en vivo · Sin guía del proveedor · 2do clic: pantalla completa';
    return;
  }
  var cur=slots[0],nxt=null;
  for(var i=0;i<slots.length;i++){
    if(slots[i].startMs<=now&&(!slots[i].stopMs||slots[i].stopMs>now)){cur=slots[i];break;}
  }
  for(var j=0;j<slots.length;j++){
    if(slots[j].startMs>cur.startMs){nxt=slots[j];break;}
  }
  els.title.textContent=cur.title;
  if(cur.startMs>0&&cur.stopMs>cur.startMs&&now>=cur.startMs){
    var pct=Math.max(2,Math.min(100,Math.round(((now-cur.startMs)/(cur.stopMs-cur.startMs))*100)));
    els.progWrap.style.display='block';
    els.progFill.style.width=pct+'%';
  }else{
    els.progWrap.style.display='none';
  }
  var parts=[fmtTime(cur.startMs)+' — '+fmtTime(cur.stopMs)];
  if(nxt)parts.push((en?'Up next: ':'A continuación: ')+nxt.title+' ('+fmtTime(nxt.startMs)+')');
  else parts.push(en?'Click again for fullscreen':'2do clic: pantalla completa');
  els.sub.textContent=parts.join('  ·  ');
}
function renderInline(opts){
  injectCss();
  var box=opts&&opts.container;
  if(!box)return;
  if(!opts.channel){
    inlineEpoch++;
    box.className='cj-epg-inline hidden';
    box.textContent='';
    return;
  }
  var myEpoch=++inlineEpoch;
  var ch=opts.channel,en=!!opts.en;
  box.className='cj-epg-inline';
  box.textContent='';

  var thumb=document.createElement('div');thumb.className='cj-epg-in-thumb';
  var iu=imgUrlFor(ch.image);
  if(iu){
    var im=document.createElement('img');im.src=iu;im.alt='';im.onerror=function(){im.style.display='none';};
    thumb.appendChild(im);
  }else{
    var sp=document.createElement('span');sp.style.cssText='font-size:24px;';sp.textContent='📺';thumb.appendChild(sp);
  }
  var body=document.createElement('div');body.className='cj-epg-in-body';
  var top=document.createElement('div');top.className='cj-epg-in-top';
  var pLive=document.createElement('span');pLive.className='cj-epg-pill-live';pLive.textContent=en?'LIVE':'EN VIVO';
  var pQ=document.createElement('span');pQ.className='cj-epg-pill-q';pQ.textContent=qualityTag(ch.name);
  var chLine=document.createElement('span');chLine.className='cj-epg-in-ch';
  top.appendChild(pLive);top.appendChild(pQ);top.appendChild(chLine);

  var title=document.createElement('div');title.className='cj-epg-in-title';
  var progWrap=document.createElement('div');progWrap.className='cj-epg-prog';progWrap.style.display='none';
  var progFill=document.createElement('span');progWrap.appendChild(progFill);
  var sub=document.createElement('p');sub.className='cj-epg-in-sub';
  body.appendChild(top);body.appendChild(title);body.appendChild(progWrap);body.appendChild(sub);

  var acts=document.createElement('div');acts.className='cj-epg-in-actions';
  var bPlay=document.createElement('button');bPlay.type='button';bPlay.className='cj-epg-btn-pri';bPlay.textContent=en?'▶ Fullscreen':'▶ Pantalla completa';
  bPlay.onclick=function(){if(opts.onPlay)opts.onPlay(ch);};
  acts.appendChild(bPlay);
  if(opts.onOpenGrid){
    var bGrid=document.createElement('button');bGrid.type='button';bGrid.className='cj-epg-btn-sec';bGrid.textContent=en?'📅 EPG Guide':'📅 Guía EPG';
    bGrid.onclick=function(){opts.onOpenGrid(ch);};
    acts.appendChild(bGrid);
  }
  if(opts.onFav){
    var bFav=document.createElement('button');bFav.type='button';bFav.className='cj-epg-btn-sec';
    bFav.textContent=(opts.isFav&&opts.isFav(ch))?(en?'★ Saved':'★ Favorito'):(en?'☆ Favorite':'☆ Favorito');
    bFav.onclick=function(){var nowFav=opts.onFav(ch);bFav.textContent=nowFav?(en?'★ Saved':'★ Favorito'):(en?'☆ Favorite':'☆ Favorito');};
    acts.appendChild(bFav);
  }
  box.appendChild(thumb);box.appendChild(body);box.appendChild(acts);

  var els={chLine:chLine,qBadge:pQ,title:title,progWrap:progWrap,progFill:progFill,sub:sub};
  fillCardBody(opts,null,els);
  fetchSlots(opts.api,opts.session,ch,function(slots){
    if(myEpoch!==inlineEpoch)return;
    fillCardBody(opts,slots,els);
  });
}
function openGrid(opts){
  injectCss();
  var channels=(opts&&opts.channels)||[];
  if(!channels.length)return;
  var en=!!opts.en,pageSize=6;
  var initIdx=0;
  if(opts.initialChannel){
    for(var i=0;i<channels.length;i++){if(channels[i].id===opts.initialChannel.id){initIdx=i;break;}}
  }
  var page=Math.floor(initIdx/pageSize);
  var totalPages=Math.max(1,Math.ceil(channels.length/pageSize));
  var selected=channels[initIdx];
  var confirmedId=selected.id;
  var gridEpoch=0;
  var slotMap=Object.create(null);
  var prevFocus=document.activeElement;

  var ov=document.getElementById('cjEpgOverlay');
  if(!ov){ov=document.createElement('div');ov.id='cjEpgOverlay';document.body.appendChild(ov);}
  ov.className='cj-epg-ov';
  ov.textContent='';

  var dlg=document.createElement('div');dlg.className='cj-epg-dlg';ov.appendChild(dlg);
  var hdr=document.createElement('div');hdr.className='cj-epg-hdr';
  var h2=document.createElement('h2');h2.textContent='📺 '+(en?'Live TV Guide':'Guía TV')+(opts.folderName?' · '+opts.folderName:'');
  var modePill=document.createElement('span');modePill.className='cj-epg-mode';modePill.textContent=en?'● LOADING EPG…':'● CARGANDO EPG…';
  hdr.appendChild(h2);hdr.appendChild(modePill);dlg.appendChild(hdr);

  var pvBox=document.createElement('div');pvBox.className='cj-epg-inline';pvBox.style.margin='0';dlg.appendChild(pvBox);

  var thdr=document.createElement('div');thdr.className='cj-epg-thdr';
  var half=1800000,nowMs=Date.now(),base=Math.floor(nowMs/half)*half;
  var t0=document.createElement('span');t0.className='now';t0.textContent=(en?'TODAY · ':'HOY · ')+fmtTime(nowMs);thdr.appendChild(t0);
  for(var ti=0;ti<4;ti++){
    var ts=document.createElement('span');if(ti===0)ts.className='now';ts.textContent=fmtTime(base+ti*half);thdr.appendChild(ts);
  }
  dlg.appendChild(thdr);

  var listEl=document.createElement('div');listEl.className='cj-epg-list';dlg.appendChild(listEl);

  var foot=document.createElement('div');foot.className='cj-epg-foot';
  var bPrev=document.createElement('button');bPrev.type='button';bPrev.className='cj-epg-btn-sec';bPrev.textContent=en?'← Previous':'← Anterior';
  var lblPage=document.createElement('span');lblPage.style.cssText='font-size:12.5px;color:#94a3b8;';
  var bNext=document.createElement('button');bNext.type='button';bNext.className='cj-epg-btn-sec';bNext.textContent=en?'Next →':'Siguiente →';
  var bClose=document.createElement('button');bClose.type='button';bClose.className='cj-epg-btn-sec';bClose.textContent=en?'✕ Close':'✕ Cerrar';
  var navGrp=document.createElement('div');navGrp.style.cssText='display:flex;gap:8px;align-items:center;';
  navGrp.appendChild(bPrev);navGrp.appendChild(lblPage);navGrp.appendChild(bNext);
  foot.appendChild(navGrp);foot.appendChild(bClose);dlg.appendChild(foot);

  function close(){
    gridEpoch++;
    ov.className='cj-epg-ov hidden';
    ov.textContent='';
    document.removeEventListener('keydown',onKey,true);
    if(prevFocus&&prevFocus.focus)try{prevFocus.focus();}catch(e){}
  }
  function onKey(ev){
    if(ev.key==='Escape'||ev.key==='Back'||ev.keyCode===27||ev.keyCode===461||ev.keyCode===10009){
      ev.preventDefault();ev.stopPropagation();close();
    }
  }
  document.addEventListener('keydown',onKey,true);
  bClose.onclick=close;

  function drawPreview(ch){
    selected=ch;
    renderInline({
      container:pvBox,
      api:opts.api,
      session:opts.session,
      channel:ch,
      folderName:opts.folderName,
      en:en,
      isFav:opts.isFav,
      onPlay:function(c){close();if(opts.onPlay)opts.onPlay(c);},
      onFav:opts.onFav
    });
  }
  function drawRows(allLoaded,anyHas){
    listEl.textContent='';
    var start=page*pageSize;
    var slice=channels.slice(start,start+pageSize);
    lblPage.textContent=(page+1)+' / '+totalPages+' ('+channels.length+')';
    bPrev.disabled=page<=0;
    bNext.disabled=page>=totalPages-1;
    thdr.style.display=(!allLoaded||anyHas)?'':'none';
    if(!allLoaded){modePill.className='cj-epg-mode';modePill.textContent=en?'● LOADING EPG…':'● CARGANDO EPG…';}
    else if(anyHas){modePill.className='cj-epg-mode ok';modePill.textContent=en?'● EPG ACTIVE':'● EPG ACTIVO';}
    else{modePill.className='cj-epg-mode noepg';modePill.textContent=en?'● LIVE MODE (NO EPG)':'● MODO SIN EPG';}

    var tNow=Date.now();
    slice.forEach(function(ch,idx){
      var row=document.createElement('button');row.type='button';
      row.className='cj-epg-row'+(ch.id===selected.id?' sel':'');
      var num=ch.channelNum>0?ch.channelNum:(start+idx+1);
      var chCol=document.createElement('span');chCol.className='cj-epg-rch';
      chCol.textContent=pad2(num)+'  '+ch.name;
      row.appendChild(chCol);
      var slots=slotMap[ch.id];
      if(slots===undefined){
        var ld=document.createElement('span');ld.className='cj-epg-fallback';ld.textContent=en?'Loading…':'Consultando…';
        row.appendChild(ld);
      }else if(!slots.length){
        var fb=document.createElement('span');fb.className='cj-epg-fallback';
        fb.textContent=(en?'● Live broadcast · No provider guide [':'● Emisión en vivo · Sin programación del proveedor [')+qualityTag(ch.name)+']';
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
      row.onfocus=function(){if(selected.id!==ch.id){confirmedId=null;drawPreview(ch);}};
      row.onclick=function(){
        if(confirmedId===ch.id){close();if(opts.onPlay)opts.onPlay(ch);}
        else{confirmedId=ch.id;drawPreview(ch);drawRows(allLoaded,anyHas);}
      };
      listEl.appendChild(row);
    });
  }
  function loadPage(){
    var myEp=++gridEpoch;
    var start=page*pageSize;
    var slice=channels.slice(start,start+pageSize);
    if(slice.length&&!slice.some(function(c){return c.id===selected.id;})){selected=slice[0];confirmedId=selected.id;}
    var doneCnt=0,anyHas=false;
    slice.forEach(function(c){if(slotMap[c.id]!==undefined){doneCnt++;if(slotMap[c.id].length)anyHas=true;}});
    drawPreview(selected);
    drawRows(doneCnt===slice.length,anyHas);
    if(doneCnt===slice.length)return;
    var idx=0;
    function next(){
      if(myEp!==gridEpoch||idx>=slice.length)return;
      var ch=slice[idx++];
      if(slotMap[ch.id]!==undefined){next();return;}
      fetchSlots(opts.api,opts.session,ch,function(slots){
        if(myEp!==gridEpoch)return;
        slotMap[ch.id]=slots;
        var dc=0,ah=false;
        slice.forEach(function(c){if(slotMap[c.id]!==undefined){dc++;if(slotMap[c.id].length)ah=true;}});
        if(ch.id===selected.id)drawPreview(ch);
        drawRows(dc===slice.length||ah,ah);
        next();
      });
    }
    next();
  }
  bPrev.onclick=function(){if(page>0){page--;loadPage();}};
  bNext.onclick=function(){if(page<totalPages-1){page++;loadPage();}};
  loadPage();
  setTimeout(function(){var f=listEl.querySelector('.sel')||bClose;if(f&&f.focus)f.focus();},40);
}
global.CJEpgStage={
  isPreviewEnabled:isPreviewEnabled,
  setPreviewEnabled:setPreviewEnabled,
  togglePreviewMode:togglePreviewMode,
  clearCache:clearCache,
  fetchSlots:fetchSlots,
  renderInline:renderInline,
  openGrid:openGrid
};
})(this);
