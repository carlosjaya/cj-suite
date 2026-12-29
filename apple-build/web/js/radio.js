(function(g){
  'use strict';
  var MIRRORS=['https://de1.api.radio-browser.info','https://nl1.api.radio-browser.info','https://at1.api.radio-browser.info','https://fi1.api.radio-browser.info'];
  var FALLBACK_EC=[
    {id:'fb_ec_1',name:'Radio La Red 102.1 FM (Quito)',url:'https://streamingecuador.net:8000/lared',originalUrl:'https://streamingecuador.net:8000/lared',countryCode:'EC',codec:'MP3',bitrate:128},
    {id:'fb_ec_2',name:'Radio Canela 106.5 FM (Ecuador)',url:'https://streamingecuador.net:8010/radiocanela',originalUrl:'https://streamingecuador.net:8010/radiocanela',countryCode:'EC',codec:'AAC',bitrate:128},
    {id:'fb_ec_3',name:'Radio Diblu 88.9 FM (Guayaquil)',url:'https://streamingecuador.net:9002/stream',originalUrl:'https://streamingecuador.net:9002/stream',countryCode:'EC',codec:'AAC',bitrate:128},
    {id:'fb_ec_4',name:'FM Mundo 98.1 (Quito)',url:'https://makrodigital.com:8028/fmmundo',originalUrl:'https://makrodigital.com:8028/fmmundo',countryCode:'EC',codec:'MP3',bitrate:128},
    {id:'fb_intl_1',name:'SomaFM Groove Salad (Ambient)',url:'https://ice1.somafm.com/groovesalad-128-mp3',originalUrl:'https://ice1.somafm.com/groovesalad-128-mp3',countryCode:'US',codec:'MP3',bitrate:128}
  ];
  var K_FAV='cj_radio_favs_v1', K_CUSTOM='cj_radio_custom_v1', K_OV='cj_radio_overrides_v1', K_REC='cj_radio_recents_v1', K_COUNTRY='cj_radio_country_v1';
  var audio=new Audio(); audio.preload='none';
  var cjWakeLock=null;
  function cjKeepAwake(on){
    try{if(g.cjDesktop&&typeof g.cjDesktop.keepAwake==='function')g.cjDesktop.keepAwake(!!on);}catch(e){}
    try{
      if(g.navigator&&g.navigator.wakeLock&&g.navigator.wakeLock.request){
        if(on&&!cjWakeLock){g.navigator.wakeLock.request('screen').then(function(l){cjWakeLock=l;l.addEventListener('release',function(){cjWakeLock=null;});}).catch(function(){});}
        else if(!on&&cjWakeLock){cjWakeLock.release().catch(function(){});cjWakeLock=null;}
      }
    }catch(e){}
  }
  function cjSyncWake(){
    var active=!audio.paused&&!audio.ended;
    if(!active&&g.document){var vids=g.document.querySelectorAll('video');for(var i=0;i<vids.length;i++){if(!vids[i].paused&&!vids[i].ended){active=true;break;}}}
    cjKeepAwake(active);
  }
  ['playing','pause','ended','error'].forEach(function(ev){
    audio.addEventListener(ev,cjSyncWake);
    if(g.document)g.document.addEventListener(ev,cjSyncWake,true);
  });
  var queue=[], idx=-1, cur=null, sleepTimer=null, onAnyUpdate=null;

  function proxied(u){return (g.XtreamPlatform&&g.XtreamPlatform.url)?g.XtreamPlatform.url(u):u;}
  function loadJson(k,def){try{var v=JSON.parse(localStorage.getItem(k)||'null');return v!==null?v:def;}catch(e){return def;}}
  function saveJson(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
  function validUrl(u){u=String(u||'').trim();return u.length<=2048&&!/\s/.test(u)&&/^(?:https?|rtsp|rtmp):\/\//i.test(u);}
  function getSavedCountry(){var c=loadJson(K_COUNTRY,null);return (c&&c.code)?c:{code:'EC',name:'Ecuador'};}

  function fetchMirrors(path,cb){
    var i=0;
    function next(){
      if(i>=MIRRORS.length){cb(new Error('Directorio no disponible'));return;}
      var x=new XMLHttpRequest();
      x.open('GET',proxied(MIRRORS[i++]+path),true);
      x.timeout=10000;
      x.onload=function(){
        if(x.status===200){try{cb(null,JSON.parse(x.responseText));return;}catch(e){}}
        next();
      };
      x.onerror=x.ontimeout=next;
      try{x.send();}catch(e){next();}
    }
    next();
  }

  function applyOv(list){
    var ov=loadJson(K_OV,{});
    return (list||[]).map(function(s){
      var m=ov[s.id];
      return m?Object.assign({},s,{url:m.url,originalUrl:s.originalUrl||s.url}):s;
    });
  }

  function toggleFav(st){
    var favs=loadJson(K_FAV,[]);
    var exists=favs.some(function(f){return f.id===st.id;});
    favs=exists?favs.filter(function(f){return f.id!==st.id;}):[st].concat(favs).slice(0,150);
    saveJson(K_FAV,favs);
    return !exists;
  }

  function recordRecent(st){
    var rec=loadJson(K_REC,[]).filter(function(r){return r.id!==st.id;});
    saveJson(K_REC,[st].concat(rec).slice(0,40));
  }

  function refreshFavUrls(cb){
    var favs=loadJson(K_FAV,[]);
    var uuids=favs.filter(function(f){return f&&f.id&&String(f.id).indexOf('custom_')!==0;}).map(function(f){return f.id;});
    if(!uuids.length){if(cb)cb(0);return;}
    fetchMirrors('/json/stations/byuuid?uuids='+encodeURIComponent(uuids.slice(0,50).join(',')),function(err,arr){
      if(err||!Array.isArray(arr)){if(cb)cb(0);return;}
      var byId={};
      arr.forEach(function(o){if(o&&o.stationuuid&&validUrl(o.url_resolved||o.url))byId[o.stationuuid]=o.url_resolved||o.url;});
      var updated=0;
      var next=favs.map(function(f){
        var nu=byId[f.id];
        if(nu&&nu!==f.url){updated++;return Object.assign({},f,{url:nu,originalUrl:nu});}
        return f;
      });
      if(updated>0)saveJson(K_FAV,next);
      if(cb)cb(updated);
    });
  }

  function syncMiniBar(){
    var bar=document.getElementById('cjRadioMiniBar');
    var overlayOpen=!!document.getElementById('cjRadioOverlay');
    if(!cur||overlayOpen){if(bar)bar.remove();return;}
    if(!bar){
      bar=document.createElement('div');
      bar.id='cjRadioMiniBar';
      bar.style.cssText='position:fixed;right:14px;bottom:14px;z-index:2147483630;background:#0c1522;color:#f3f5fa;border:1px solid #efc46e;border-radius:10px;padding:8px 12px;display:flex;align-items:center;gap:8px;box-shadow:0 6px 22px rgba(0,0,0,.55);font-family:sans-serif;max-width:92vw;';
      var lbl=document.createElement('button');
      lbl.id='cjRadioMiniLbl'; lbl.type='button';
      lbl.style.cssText='background:none;border:none;color:#efc46e;font-size:12px;font-weight:bold;cursor:pointer;text-align:left;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      lbl.onclick=function(){open();};
      var pBtn=document.createElement('button');
      pBtn.id='cjRadioMiniPlay'; pBtn.type='button';
      pBtn.style.cssText='padding:5px 9px;border-radius:6px;border:1px solid #2b3d54;background:#efc46e;color:#0c1522;font-weight:bold;cursor:pointer;font-size:12px;';
      pBtn.onclick=function(){togglePlayPause();};
      var sBtn=document.createElement('button');
      sBtn.type='button'; sBtn.textContent='⏹';
      sBtn.style.cssText='padding:5px 9px;border-radius:6px;border:1px solid #2b3d54;background:#162234;color:#f3f5fa;cursor:pointer;font-size:12px;';
      sBtn.onclick=function(){stop();};
      bar.appendChild(lbl); bar.appendChild(pBtn); bar.appendChild(sBtn);
      document.body.appendChild(bar);
    }
    var lblEl=document.getElementById('cjRadioMiniLbl');
    var pEl=document.getElementById('cjRadioMiniPlay');
    if(lblEl)lblEl.textContent='📻 '+cur.name+' · '+(audio.paused?'En pausa':'En vivo');
    if(pEl)pEl.textContent=audio.paused?'▶':'⏸';
  }

  function playStation(st,list,onUpdate){
    if(list&&list.length){queue=list;idx=list.findIndex(function(x){return x.id===st.id;});if(idx<0)idx=0;}
    cur=Object.assign({},st,{_retried:false}); recordRecent(st);
    audio.src=proxied(st.url);
    audio.play().catch(function(){});
    if(onUpdate)onUpdate();
    syncMiniBar();
  }

  function togglePlayPause(){
    if(!cur)return;
    if(audio.paused)audio.play().catch(function(){});
    else audio.pause();
    if(onAnyUpdate)onAnyUpdate();
    syncMiniBar();
  }

  function stop(){
    audio.pause();audio.src='';cur=null;
    if(onAnyUpdate)onAnyUpdate();
    syncMiniBar();
  }

  audio.onplaying=audio.onpause=function(){if(onAnyUpdate)onAnyUpdate();syncMiniBar();};
  audio.onerror=function(){
    if(!cur)return;
    if(!cur._retried&&cur.id&&String(cur.id).indexOf('custom_')!==0){
      var ov=loadJson(K_OV,{});
      if(!ov[cur.id]){
        cur._retried=true;
        var targetId=cur.id;
        fetchMirrors('/json/stations/byuuid?uuids='+encodeURIComponent(targetId),function(err,arr){
          if(!err&&Array.isArray(arr)&&arr[0]&&validUrl(arr[0].url_resolved||arr[0].url)){
            var nu=arr[0].url_resolved||arr[0].url;
            if(nu!==cur.url){
              cur.url=nu; cur.originalUrl=nu;
              var favs=loadJson(K_FAV,[]).map(function(f){return f.id===targetId?Object.assign({},f,{url:nu,originalUrl:nu}):f;});
              saveJson(K_FAV,favs);
              audio.src=proxied(nu); audio.play().catch(function(){});
              if(onAnyUpdate)onAnyUpdate('URL actualizada automáticamente');
              syncMiniBar();
              return;
            }
          }
          if(onAnyUpdate)onAnyUpdate('⚠ '+cur.name+' · Temporalmente no disponible');
        });
        return;
      }
    }
    if(onAnyUpdate)onAnyUpdate('⚠ '+cur.name+' · Temporalmente no disponible');
  };

  function open(opts){
    opts=opts||{};
    var old=document.getElementById('cjRadioOverlay');
    if(old)old.remove();
    var ov=document.createElement('div');
    ov.id='cjRadioOverlay';
    ov.style.cssText='position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483640;background:#0c1522;color:#f3f5fa;display:flex;flex-direction:column;padding:46px 18px 14px 18px;font-family:sans-serif;overflow:hidden;';

    var head=document.createElement('div');
    head.style.cssText='display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;';
    function mkBtn(t,fn,gold){
      var b=document.createElement('button'); b.type='button'; b.textContent=t;
      b.style.cssText='padding:8px 13px;border-radius:10px;border:1px solid #2b3d54;cursor:pointer;font-size:12.5px;'+(gold?'background:#efc46e;color:#0c1522;font-weight:bold;':'background:#162234;color:#f3f5fa;');
      b.onclick=fn; return b;
    }
    function rtr(es,en){return g.CJI18n?g.CJI18n.tr(es,en):es;}
    var title=document.createElement('strong');
    title.textContent='📻 CJ '+rtr('Radio','Radio')+' v.1 · '+rtr('Independiente (0 sesiones IPTV · Gratis)','Independent (0 IPTV sessions · Free)');
    title.style.cssText='flex:1;color:#efc46e;font-size:16px;';
    function closeRadioOverlay(){ov.remove();onAnyUpdate=null;syncMiniBar();document.removeEventListener('keydown',onRadioEsc);}
    function onRadioEsc(ev){if(ev.key==='Escape')closeRadioOverlay();}
    document.addEventListener('keydown',onRadioEsc);
    head.appendChild(mkBtn('‹ '+rtr('Cerrar Radio','Close Radio'),closeRadioOverlay,true));
    head.appendChild(title);
    head.appendChild(mkBtn(rtr('+ Emisora','+ Station'),addCustom));
    head.appendChild(mkBtn('⇄ M3U/PLS',importExport));
    head.appendChild(mkBtn('?',function(){alert('CJ Radio funciona sin cuenta IPTV y sigue activo aunque caduque el período de prueba.\n\n• Pulsa el botón de país (ej. Ecuador ▾) para elegir emisoras de cualquier país del mundo.\n• Al entrar a ★ Favoritos, las URLs se actualizan automáticamente si una emisora cambió.\n• Pulsa + Emisora para agregar una URL directa (MP3/AAC/HLS) o ✏ URL para editar/restaurar.');}));
    ov.appendChild(head);

    var savedC=getSavedCountry();
    var selCountry={code:opts.countryCode||savedC.code,name:opts.countryName||savedC.name};
    var mode=opts.mode||'country', tag='', stations=[];
    var bar=document.createElement('div'); bar.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;';
    var countryBtn=mkBtn((selCountry.code==='EC'?'🇪🇨 ':'🌍 ')+selCountry.name+' ▾',function(){chooseCountry();});
    bar.appendChild(countryBtn);
    [['world','🌍 '+rtr('Mundial','Worldwide')],['fav','★ '+rtr('Favoritos','Favorites')],['rec','🕘 '+rtr('Recientes','Recents')],['custom','⚙ '+rtr('Mis radios','My stations')]].forEach(function(pair){
      bar.appendChild(mkBtn(pair[1],function(){mode=pair[0];loadList();}));
    });
    var qIn=document.createElement('input'); qIn.placeholder=rtr('Buscar emisora o género…','Search station or genre…');
    qIn.style.cssText='flex:1;min-width:160px;padding:7px 10px;border-radius:8px;border:1px solid #2b3d54;background:#162234;color:#fff;';
    bar.appendChild(qIn);
    bar.appendChild(mkBtn(rtr('Buscar','Search'),function(){searchRemote(qIn.value.trim());}));
    ov.appendChild(bar);

    var status=document.createElement('div'); status.style.cssText='font-size:12px;color:#9eafc4;margin-bottom:6px;';
    ov.appendChild(status);

    var listBox=document.createElement('div'); listBox.style.cssText='flex:1;overflow:auto;display:grid;gap:6px;align-content:start;';
    ov.appendChild(listBox);

    var player=document.createElement('div');
    player.style.cssText='margin-top:8px;padding:10px;border-radius:10px;background:#162234;border:1px solid #efc46e;display:flex;align-items:center;gap:8px;flex-wrap:wrap;';
    var nowTxt=document.createElement('div'); nowTxt.style.cssText='flex:1;min-width:180px;font-size:13px;';
    function syncPlayer(msg){
      if(msg){nowTxt.textContent=msg;return;}
      nowTxt.textContent=cur?('📻 '+cur.name+' · '+(audio.paused?rtr('En pausa','Paused'):rtr('Reproduciendo en vivo','Playing live'))):('📻 '+rtr('Selecciona una emisora','Select a station'));
    }
    onAnyUpdate=syncPlayer;
    player.appendChild(nowTxt);
    player.appendChild(mkBtn('⏮',function(){if(queue.length){idx=(idx-1+queue.length)%queue.length;playStation(queue[idx],queue,syncPlayer);}}));
    player.appendChild(mkBtn('▶/⏸',togglePlayPause,true));
    player.appendChild(mkBtn('⏹',stop));
    player.appendChild(mkBtn('⏭',function(){if(queue.length){idx=(idx+1)%queue.length;playStation(queue[idx],queue,syncPlayer);}}));
    player.appendChild(mkBtn('★ Fav',function(){if(cur){toggleFav(cur);render();}}));
    player.appendChild(mkBtn('🔇',function(){audio.muted=!audio.muted;}));
    player.appendChild(mkBtn('⏲ 30m',function(){clearTimeout(sleepTimer);sleepTimer=setTimeout(stop,1800000);status.textContent=rtr('Temporizador activo: 30 minutos.','Sleep timer active: 30 minutes.');}));
    ov.appendChild(player);

    function render(){
      listBox.textContent='';
      var favs=loadJson(K_FAV,[]);
      stations.forEach(function(st){
        var row=document.createElement('div');
        row.style.cssText='display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:8px;background:#162234;border:1px solid #24344c;';
        var info=document.createElement('div'); info.style.cssText='flex:1;cursor:pointer;';
        var isFav=favs.some(function(f){return f.id===st.id;});
        var strong=document.createElement('strong'); strong.textContent=(isFav?'★ ':'')+st.name;
        var sub=document.createElement('div'); sub.style.fontSize='11px'; sub.style.color='#9eafc4';
        sub.textContent=(st.countryCode||'')+(st.codec?' · '+st.codec.toUpperCase():'')+(st.bitrate?' · '+st.bitrate+' kbps':'');
        info.appendChild(strong); info.appendChild(sub);
        info.onclick=function(){playStation(st,stations,syncPlayer);};
        row.appendChild(info);
        row.appendChild(mkBtn('★',function(){toggleFav(st);render();}));
        row.appendChild(mkBtn('✏ URL',function(){editUrl(st);}));
        listBox.appendChild(row);
      });
      syncPlayer();
    }

    function mapApi(arr){
      return applyOv((arr||[]).filter(function(o){return o.stationuuid&&o.name&&validUrl(o.url_resolved||o.url);}).map(function(o){
        var u=o.url_resolved||o.url;
        return {id:o.stationuuid,name:o.name,url:u,originalUrl:u,countryCode:o.countrycode||'',codec:o.codec||'',bitrate:o.bitrate||0};
      }));
    }

    function chooseCountry(){
      status.textContent='Cargando países disponibles en el mundo…';
      fetchMirrors('/json/countries?order=stationcount&reverse=true&limit=120',function(err,arr){
        if(err||!Array.isArray(arr)||!arr.length){status.textContent='No se pudo cargar la lista de países.';return;}
        listBox.textContent='';
        status.textContent='Selecciona un país ('+arr.length+' disponibles):';
        var sorted=arr.slice().sort(function(a,b){
          if((a.iso_3166_1||'')==='EC')return -1;
          if((b.iso_3166_1||'')==='EC')return 1;
          return (b.stationcount||0)-(a.stationcount||0);
        });
        sorted.forEach(function(c){
          var code=String(c.iso_3166_1||'').toUpperCase();
          var name=String(c.name||code).trim();
          if(!code)return;
          var btn=mkBtn((code==='EC'?'🇪🇨 ':'🌍 ')+name+' ('+(c.stationcount||0)+' emisoras)',function(){
            selCountry={code:code,name:name};
            saveJson(K_COUNTRY,selCountry);
            countryBtn.textContent=(code==='EC'?'🇪🇨 ':'🌍 ')+name+' ▾';
            mode='country'; loadList();
          });
          btn.style.width='100%'; btn.style.textAlign='left';
          listBox.appendChild(btn);
        });
      });
    }

    function loadList(){
      if(mode==='fav'){
        stations=applyOv(loadJson(K_FAV,[]));
        status.textContent='Favoritos: '+stations.length+' · Verificando URLs…';
        render();
        refreshFavUrls(function(updated){
          stations=applyOv(loadJson(K_FAV,[]));
          status.textContent='Favoritos: '+stations.length+(updated>0?' ('+updated+' URLs actualizadas)':'');
          render();
        });
        return;
      }
      if(mode==='rec'){stations=applyOv(loadJson(K_REC,[]));status.textContent='Recientes: '+stations.length;render();return;}
      if(mode==='custom'){stations=applyOv(loadJson(K_CUSTOM,[]));status.textContent='Mis radios: '+stations.length;render();return;}
      status.textContent='Consultando directorio mundial Radio Browser…';
      var q='/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=50'+(mode==='country'?'&countrycode='+encodeURIComponent(selCountry.code):'')+(tag?'&tag='+encodeURIComponent(tag):'');
      fetchMirrors(q,function(err,arr){
        if(err){status.textContent='Directorio no disponible.';return;}
        stations=mapApi(arr);
        status.textContent=(mode==='country'?selCountry.name+': ':'Mundial: ')+stations.length+' emisoras';
        render();
      });
    }

    function searchRemote(q){
      if(!q){loadList();return;}
      status.textContent='Buscando "'+q+'"…';
      fetchMirrors('/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=50&name='+encodeURIComponent(q),function(err,arr){
        if(err){status.textContent='Sin conexión al directorio.';return;}
        stations=mapApi(arr);
        status.textContent='Resultados: '+stations.length;
        render();
      });
    }

    function addCustom(){
      var nm=window.prompt('Nombre de la emisora:'); if(!nm||!nm.trim())return;
      var u=window.prompt('URL directa de transmisión (MP3/AAC/HLS):'); if(!validUrl(u)){alert('URL inválida.');return;}
      var list=loadJson(K_CUSTOM,[]);
      list.unshift({id:'custom_'+Date.now(),name:nm.trim(),url:u.trim(),originalUrl:u.trim(),countryCode:'CUSTOM'});
      saveJson(K_CUSTOM,list);
      mode='custom'; loadList();
    }

    function editUrl(st){
      var u=window.prompt('Editar URL de '+st.name+'\nOriginal: '+(st.originalUrl||st.url),st.url);
      if(u===null)return;
      u=u.trim();
      var ovMap=loadJson(K_OV,{});
      if(!u){delete ovMap[st.id];saveJson(K_OV,ovMap);loadList();return;}
      if(!validUrl(u)){alert('URL inválida.');return;}
      ovMap[st.id]={url:u};
      saveJson(K_OV,ovMap);
      loadList();
    }

    function importExport(){
      var choice=window.prompt('1 = Importar M3U/PLS pegado\n2 = Exportar Mis radios + Favoritos (M3U)');
      if(choice==='1'){
        var raw=window.prompt('Pega aquí la lista M3U o PLS:');
        if(!raw||/#EXT-X-TARGETDURATION|#EXT-X-MEDIA-SEQUENCE/.test(raw)){alert('Lista inválida o manifiesto HLS.');return;}
        var added=[], custom=loadJson(K_CUSTOM,[]), pending='';
        raw.split(/\r?\n/).forEach(function(ln){
          ln=ln.trim();
          if(ln.indexOf('#EXTINF:')===0)pending=ln.split(',').slice(1).join(',').trim();
          else if(/^https?:\/\//i.test(ln)){
            if(!custom.some(function(c){return c.url===ln;})){
              added.push({id:'custom_'+Date.now()+'_'+added.length,name:pending||ln,url:ln,originalUrl:ln,countryCode:'CUSTOM'});
            }
            pending='';
          }else if(/^File\d+=/i.test(ln)){
            var fu=ln.slice(ln.indexOf('=')+1).trim();
            if(validUrl(fu)&&!custom.some(function(c){return c.url===fu;})){
              added.push({id:'custom_'+Date.now()+'_'+added.length,name:fu,url:fu,originalUrl:fu,countryCode:'CUSTOM'});
            }
          }
        });
        saveJson(K_CUSTOM,added.concat(custom));
        alert('Importadas '+added.length+' emisoras.');
        mode='custom'; loadList();
      }else if(choice==='2'){
        var all=loadJson(K_CUSTOM,[]).concat(loadJson(K_FAV,[]));
        var out=['#EXTM3U'].concat(all.map(function(s){return '#EXTINF:-1,'+s.name+'\n'+s.url;})).join('\n');
        window.prompt('Copia tu lista M3U (sin credenciales IPTV):',out);
      }
    }

    document.body.appendChild(ov);
    syncMiniBar();
    loadList();
  }

  g.CJRadio={
    open:open,
    stop:stop,
    togglePlayPause:togglePlayPause,
    isPlaying:function(){return !audio.paused&&!!cur;},
    current:function(){return cur?{name:String(cur.name||''),playing:!audio.paused}:null;},
    getFavorites:function(){return applyOv(loadJson(K_FAV,[]));},
    playFavorite:function(st){var list=applyOv(loadJson(K_FAV,[]));playStation(st,list);},
    refreshFavorites:refreshFavUrls
  };
})(this);
