/* CJ Radio v.1 for LG webOS 1.0.63 — TV-native focusable UI, safe play() without Promise crash, DOM-attached audio/HLS, Back key support */
(function(g){
  'use strict';
  var MIRRORS=['https://de1.api.radio-browser.info','https://nl1.api.radio-browser.info','https://at1.api.radio-browser.info','https://fi1.api.radio-browser.info'];
  var FALLBACK_EC=[
    {id:'fb_ec_1',name:'Radio La Red 102.1 FM (Quito)',url:'https://streamingecuador.net:8000/lared',originalUrl:'https://streamingecuador.net:8000/lared',countryCode:'EC',codec:'MP3',bitrate:128},
    {id:'fb_ec_2',name:'Radio Canela 106.5 FM (Ecuador)',url:'https://streamingecuador.net:8010/radiocanela',originalUrl:'https://streamingecuador.net:8010/radiocanela',countryCode:'EC',codec:'AAC',bitrate:128},
    {id:'fb_ec_3',name:'Radio Diblu 88.9 FM (Guayaquil)',url:'https://streamingecuador.net:9002/stream',originalUrl:'https://streamingecuador.net:9002/stream',countryCode:'EC',codec:'AAC',bitrate:128},
    {id:'fb_ec_4',name:'FM Mundo 98.1 (Quito)',url:'https://makrodigital.com:8028/fmmundo',originalUrl:'https://makrodigital.com:8028/fmmundo',countryCode:'EC',codec:'MP3',bitrate:128},
    {id:'fb_intl_1',name:'SomaFM Groove Salad (Ambient)',url:'https://ice1.somafm.com/groovesalad-128-mp3',originalUrl:'https://ice1.somafm.com/groovesalad-128-mp3',countryCode:'US',codec:'MP3',bitrate:128},
    {id:'fb_intl_2',name:'SomaFM Lush (Chill)',url:'https://ice1.somafm.com/lush-128-mp3',originalUrl:'https://ice1.somafm.com/lush-128-mp3',countryCode:'US',codec:'MP3',bitrate:128}
  ];
  var K_FAV='cj_radio_favs_v1', K_CUSTOM='cj_radio_custom_v1', K_OV='cj_radio_overrides_v1', K_REC='cj_radio_recents_v1', K_COUNTRY='cj_radio_country_v1';
  var audio=null, queue=[], idx=-1, cur=null, sleepTimer=null, onAnyUpdate=null, prevFocus=null;

  function ensureMedia(){
    if(audio&&audio.parentNode)return audio;
    var el=document.getElementById('cjRadioAudioEl');
    if(!el){
      el=document.createElement('video');
      el.id='cjRadioAudioEl';
      el.setAttribute('playsinline','');
      el.preload='none';
      el.style.cssText='position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
      if(document.body)document.body.appendChild(el);
    }
    audio=el;
    audio.onplaying=function(){if(onAnyUpdate)onAnyUpdate();syncMiniBar();};
    audio.onpause=function(){if(onAnyUpdate)onAnyUpdate();syncMiniBar();};
    audio.onwaiting=function(){if(cur&&onAnyUpdate)onAnyUpdate('Conectando con '+cur.name+'…');};
    audio.onerror=handleAudioError;
    return audio;
  }

  function safePlay(el){
    try{
      var p=el.play();
      if(p&&typeof p.catch==='function')p.catch(function(){});
    }catch(e){}
  }

  function loadJson(k,def){try{var v=JSON.parse(localStorage.getItem(k)||'null');return v!==null?v:def;}catch(e){return def;}}
  function saveJson(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
  function validUrl(u){u=String(u||'').trim();return u.length<=2048&&!/\s/.test(u)&&/^https?:\/\//i.test(u);}
  function getSavedCountry(){var c=loadJson(K_COUNTRY,null);return (c&&c.code)?c:{code:'EC',name:'Ecuador'};}

  function fetchMirrors(path,cb){
    var i=0;
    function next(){
      if(i>=MIRRORS.length){cb(new Error('Directorio no disponible'));return;}
      var x=new XMLHttpRequest();
      x.open('GET',MIRRORS[i++]+path,true);
      x.timeout=7000;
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
    var uuids=favs.filter(function(f){return f&&f.id&&String(f.id).indexOf('custom_')!==0&&String(f.id).indexOf('fb_')!==0;}).map(function(f){return f.id;});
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
    if(!cur||overlayOpen){if(bar&&bar.parentNode)bar.parentNode.removeChild(bar);return;}
    if(!bar){
      bar=document.createElement('div');
      bar.id='cjRadioMiniBar';
      bar.style.cssText='position:fixed;right:24px;bottom:22px;z-index:2147483630;background:#0d1524;color:#f8fafc;border:2px solid #f5c96a;border-radius:16px;padding:12px 18px;display:flex;align-items:center;box-shadow:0 10px 28px rgba(0,0,0,.65);font-size:22px;';
      var lbl=document.createElement('button');
      lbl.id='cjRadioMiniLbl'; lbl.type='button';
      lbl.style.cssText='background:none;border:0;color:#f5c96a;font-size:22px;font-weight:800;cursor:pointer;text-align:left;max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-height:44px;margin-right:12px;padding:4px 8px;';
      lbl.onclick=function(){open();};
      var pBtn=document.createElement('button');
      pBtn.id='cjRadioMiniPlay'; pBtn.type='button';
      pBtn.style.cssText='padding:8px 16px;border-radius:10px;border:0;background:#f5c96a;color:#080c14;font-weight:800;cursor:pointer;font-size:22px;min-height:46px;margin-right:8px;';
      pBtn.onclick=function(){togglePlayPause();};
      var sBtn=document.createElement('button');
      sBtn.type='button'; sBtn.textContent='Detener';
      sBtn.style.cssText='padding:8px 16px;border-radius:10px;border:1px solid #334155;background:#162234;color:#f8fafc;cursor:pointer;font-size:20px;min-height:46px;';
      sBtn.onclick=function(){stop();};
      bar.appendChild(lbl); bar.appendChild(pBtn); bar.appendChild(sBtn);
      document.body.appendChild(bar);
    }
    var lblEl=document.getElementById('cjRadioMiniLbl');
    var pEl=document.getElementById('cjRadioMiniPlay');
    var paused=!audio||audio.paused;
    if(lblEl)lblEl.textContent='Radio: '+cur.name+' · '+(paused?'En pausa':'En vivo');
    if(pEl)pEl.textContent=paused?'Reproducir':'Pausar';
  }

  function loadStream(el,url){
    el.pause();
    while(el.firstChild)el.removeChild(el.firstChild);
    el.removeAttribute('src');
    if(/\.m3u8(?:[?#]|$)/i.test(url)){
      var s=document.createElement('source');
      s.src=url; s.type='application/x-mpegURL';
      el.appendChild(s);
      el.load();
    }else{
      el.src=url;
      el.load();
    }
    el.muted=false;
    el.volume=1;
    safePlay(el);
  }

  function playStation(st,list,onUpdate){
    var el=ensureMedia();
    if(list&&list.length){queue=list;idx=-1;for(var i=0;i<list.length;i++){if(list[i].id===st.id){idx=i;break;}}if(idx<0)idx=0;}
    cur=Object.assign({},st,{_retried:false});
    recordRecent(st);
    if(onUpdate)onUpdate('Conectando con '+st.name+'…');
    loadStream(el,st.url);
    syncMiniBar();
  }

  function togglePlayPause(){
    if(!cur)return;
    var el=ensureMedia();
    if(el.paused)safePlay(el); else el.pause();
    if(onAnyUpdate)onAnyUpdate();
    syncMiniBar();
  }

  function stop(){
    if(audio){
      audio.pause();
      while(audio.firstChild)audio.removeChild(audio.firstChild);
      audio.removeAttribute('src');
      try{audio.load();}catch(e){}
    }
    cur=null;
    if(onAnyUpdate)onAnyUpdate();
    syncMiniBar();
  }

  function handleAudioError(){
    if(!cur)return;
    if(!cur._retried&&cur.id&&String(cur.id).indexOf('custom_')!==0&&String(cur.id).indexOf('fb_')!==0){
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
              loadStream(ensureMedia(),nu);
              if(onAnyUpdate)onAnyUpdate('Reconectando con '+cur.name+'…');
              syncMiniBar();
              return;
            }
          }
          if(onAnyUpdate)onAnyUpdate('Emisora no disponible ahora: '+cur.name+'. Prueba otra emisora.');
        });
        return;
      }
    }
    if(onAnyUpdate)onAnyUpdate('Emisora no disponible ahora: '+cur.name+'. Prueba otra emisora.');
  }

  function closeOverlay(){
    var ov=document.getElementById('cjRadioOverlay');
    if(ov&&ov.parentNode)ov.parentNode.removeChild(ov);
    onAnyUpdate=null;
    syncMiniBar();
    if(prevFocus&&document.body.contains(prevFocus)){try{prevFocus.focus();}catch(e){}}
    prevFocus=null;
  }

  function open(opts){
    opts=opts||{};
    ensureMedia();
    prevFocus=document.activeElement;
    var old=document.getElementById('cjRadioOverlay');
    if(old&&old.parentNode)old.parentNode.removeChild(old);

    var ov=document.createElement('div');
    ov.id='cjRadioOverlay';
    ov.style.cssText='position:fixed;top:0;left:0;right:0;bottom:0;width:100%;height:100%;z-index:2147483640;background:#070b12;color:#f8fafc;display:flex;flex-direction:column;padding:22px 30px;font-family:"Segoe UI",Roboto,Arial,sans-serif;font-size:24px;overflow:hidden;';

    function mkBtn(t,fn,gold,idAttr){
      var b=document.createElement('button');
      b.type='button';
      if(idAttr)b.id=idAttr;
      b.textContent=t;
      b.style.cssText='padding:10px 18px;margin:0 10px 6px 0;min-height:54px;border-radius:14px;border:2px solid '+(gold?'#ffe39c':'rgba(255,255,255,.14)')+';cursor:pointer;font-size:22px;font-weight:800;'+(gold?'background:linear-gradient(135deg,#f8d27a,#d59a32);color:#070a10;':'background:#131d2f;color:#f8fafc;');
      b.onclick=fn;
      return b;
    }

    function rtr(es,en){return g.CJI18n?g.CJI18n.tr(es,en):es;}
    var head=document.createElement('div');
    head.style.cssText='display:flex;align-items:center;flex-shrink:0;margin-bottom:12px;';
    var closeBtn=mkBtn(rtr('Volver','Back'),closeOverlay,false,'cjRadioClose');
    var title=document.createElement('strong');
    title.textContent='CJ '+rtr('Radio','Radio')+' v.1  ·  '+rtr('Radio Gratis','Free Radio');
    title.style.cssText='flex:1;color:#f5c96a;font-size:30px;margin:0 14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    head.appendChild(closeBtn);
    head.appendChild(title);
    head.appendChild(mkBtn(rtr('+ Emisora','+ Station'),addCustom,true));
    ov.appendChild(head);

    var savedC=getSavedCountry();
    var selCountry={code:opts.countryCode||savedC.code,name:opts.countryName||savedC.name};
    var mode=opts.mode||'country', stations=[];

    var bar=document.createElement('div');
    bar.style.cssText='display:flex;flex-wrap:wrap;align-items:center;flex-shrink:0;margin-bottom:10px;';
    var countryBtn=mkBtn(selCountry.name+' ▾',function(){chooseCountry();},false);
    bar.appendChild(countryBtn);
    [['world',rtr('Mundial','Worldwide')],['fav',rtr('Favoritos','Favorites')],['rec',rtr('Recientes','Recents')],['custom',rtr('Mis radios','My stations')]].forEach(function(pair){
      bar.appendChild(mkBtn(pair[1],function(){mode=pair[0];loadList();},false));
    });
    var qIn=document.createElement('input');
    qIn.type='text';
    qIn.readOnly=true;
    qIn.setAttribute('data-cj-tv-input','1');
    qIn.placeholder=rtr('Buscar emisora o género…','Search station or genre…');
    qIn.style.cssText='flex:1;min-width:260px;min-height:54px;margin:0 10px 6px 0;padding:10px 16px;border-radius:14px;border:2px solid rgba(255,255,255,.18);background:#0c1320;color:#fff;font-size:22px;';
    qIn.addEventListener('blur',function(){qIn.readOnly=true;qIn.removeAttribute('data-cj-editing');});
    qIn.addEventListener('click',function(){if(qIn.readOnly){qIn.readOnly=false;qIn.setAttribute('data-cj-editing','1');qIn.focus();}});
    bar.appendChild(qIn);
    bar.appendChild(mkBtn(rtr('Buscar','Search'),function(){searchRemote(qIn.value.trim());},true));
    ov.appendChild(bar);

    var status=document.createElement('div');
    status.style.cssText='flex-shrink:0;font-size:21px;font-weight:700;color:#94a3b8;margin-bottom:10px;';
    ov.appendChild(status);

    var listBox=document.createElement('div');
    listBox.style.cssText='flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;padding:4px 8px 12px 2px;';
    ov.appendChild(listBox);

    var player=document.createElement('div');
    player.style.cssText='flex-shrink:0;margin-top:12px;padding:14px 20px;border-radius:18px;background:#111a2b;border:2px solid #f5c96a;display:flex;align-items:center;flex-wrap:wrap;';
    var nowTxt=document.createElement('div');
    nowTxt.style.cssText='flex:1;min-width:300px;font-size:24px;font-weight:800;color:#fff;margin-right:14px;';
    function syncPlayer(msg){
      if(msg){nowTxt.textContent=msg;return;}
      var paused=!audio||audio.paused;
      nowTxt.textContent=cur?(cur.name+'  ·  '+(paused?rtr('En pausa','Paused'):rtr('Reproduciendo en vivo','Playing live'))):rtr('Selecciona una emisora','Select a station');
    }
    onAnyUpdate=syncPlayer;
    player.appendChild(nowTxt);
    player.appendChild(mkBtn(rtr('Anterior','Previous'),function(){if(queue.length){idx=(idx-1+queue.length)%queue.length;playStation(queue[idx],queue,syncPlayer);}}));
    player.appendChild(mkBtn(rtr('Pausa / Play','Pause / Play'),togglePlayPause,true));
    player.appendChild(mkBtn('⏹',stop));
    player.appendChild(mkBtn('Siguiente',function(){if(queue.length){idx=(idx+1)%queue.length;playStation(queue[idx],queue,syncPlayer);}}));
    player.appendChild(mkBtn('Favorito',function(){if(cur){toggleFav(cur);render();}}));
    player.appendChild(mkBtn('30 min',function(){clearTimeout(sleepTimer);sleepTimer=setTimeout(stop,1800000);status.textContent='Temporizador activo: se detendrá en 30 minutos.';}));
    ov.appendChild(player);

    function render(){
      listBox.textContent='';
      var favs=loadJson(K_FAV,[]);
      if(!stations.length){
        var emp=document.createElement('p');
        emp.style.cssText='color:#cbd5e1;font-size:24px;padding:18px;';
        emp.textContent='No hay emisoras en esta vista. Prueba otro país o pulsa Mundial.';
        listBox.appendChild(emp);
        syncPlayer();
        return;
      }
      stations.forEach(function(st){
        var row=document.createElement('div');
        row.style.cssText='display:flex;align-items:center;margin-bottom:10px;';
        var isFav=favs.some(function(f){return f.id===st.id;});
        var isCur=cur&&cur.id===st.id;
        var playBtn=document.createElement('button');
        playBtn.type='button';
        playBtn.className='radio-row';
        var meta=(st.countryCode||'')+(st.codec?' · '+st.codec.toUpperCase():'')+(st.bitrate?' · '+st.bitrate+' kbps':'');
        playBtn.textContent=(isCur?'▶ ':'')+(isFav?'★ ':'')+st.name+(meta?'  ('+meta+')':'');
        playBtn.style.cssText='flex:1;text-align:left;justify-content:flex-start;min-height:62px;padding:12px 18px;margin-right:10px;border-radius:14px;border:2px solid '+(isCur?'#f5c96a':'rgba(255,255,255,.1)')+';background:'+(isCur?'rgba(245,201,106,.2)':'#121b2c')+';color:#f8fafc;font-size:23px;font-weight:700;';
        playBtn.onclick=function(){playStation(st,stations,syncPlayer);render();};
        var favBtn=mkBtn(isFav?'★':'☆',function(){toggleFav(st);render();},isFav);
        favBtn.style.margin='0';
        favBtn.style.minWidth='68px';
        row.appendChild(playBtn);
        row.appendChild(favBtn);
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
      status.textContent='Cargando países disponibles…';
      fetchMirrors('/json/countries?order=stationcount&reverse=true&limit=80',function(err,arr){
        if(err||!Array.isArray(arr)||!arr.length){status.textContent='No se pudo cargar la lista de países.';return;}
        listBox.textContent='';
        status.textContent='Elige un país ('+arr.length+' disponibles):';
        var sorted=arr.slice().sort(function(a,b){
          if((a.iso_3166_1||'')==='EC')return -1;
          if((b.iso_3166_1||'')==='EC')return 1;
          return (b.stationcount||0)-(a.stationcount||0);
        });
        sorted.forEach(function(c){
          var code=String(c.iso_3166_1||'').toUpperCase();
          var name=String(c.name||code).trim();
          if(!code)return;
          var btn=mkBtn(name+' ('+(c.stationcount||0)+' emisoras)',function(){
            selCountry={code:code,name:name};
            saveJson(K_COUNTRY,selCountry);
            countryBtn.textContent=name+' ▾';
            mode='country'; loadList();
          },false);
          btn.style.width='100%'; btn.style.justifyContent='flex-start'; btn.style.margin='0 0 8px 0';
          listBox.appendChild(btn);
        });
        var first=listBox.querySelector('button');
        if(first)first.focus();
      });
    }

    function loadList(){
      if(mode==='fav'){
        stations=applyOv(loadJson(K_FAV,[]));
        status.textContent='Favoritos: '+stations.length;
        render();
        refreshFavUrls(function(updated){
          if(updated>0){stations=applyOv(loadJson(K_FAV,[]));status.textContent='Favoritos: '+stations.length+' ('+updated+' actualizadas)';render();}
        });
        return;
      }
      if(mode==='rec'){stations=applyOv(loadJson(K_REC,[]));status.textContent='Recientes: '+stations.length;render();return;}
      if(mode==='custom'){stations=applyOv(loadJson(K_CUSTOM,[]));status.textContent='Mis radios: '+stations.length;render();return;}
      status.textContent='Consultando directorio de emisoras…';
      var q='/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=40'+(mode==='country'?'&countrycode='+encodeURIComponent(selCountry.code):'');
      fetchMirrors(q,function(err,arr){
        if(err||!Array.isArray(arr)||!arr.length){
          stations=applyOv(FALLBACK_EC);
          status.textContent='Emisoras recomendadas listas ('+stations.length+')';
          render();
          var fb=listBox.querySelector('button'); if(fb)fb.focus();
          return;
        }
        stations=mapApi(arr);
        if(!stations.length)stations=applyOv(FALLBACK_EC);
        status.textContent=(mode==='country'?selCountry.name+': ':'Mundial: ')+stations.length+' emisoras · Pulsa OK en cualquiera para escuchar';
        render();
        var first=listBox.querySelector('button');
        if(first)first.focus();
      });
    }

    function searchRemote(q){
      if(!q){loadList();return;}
      status.textContent='Buscando "'+q+'"…';
      fetchMirrors('/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=40&name='+encodeURIComponent(q),function(err,arr){
        if(err){status.textContent='Sin conexión al directorio.';return;}
        stations=mapApi(arr);
        status.textContent='Resultados: '+stations.length;
        render();
        var first=listBox.querySelector('button');
        if(first)first.focus();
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

    document.body.appendChild(ov);
    syncMiniBar();
    closeBtn.focus();
    loadList();
  }

  g.CJRadio={
    open:open,
    close:closeOverlay,
    stop:stop,
    togglePlayPause:togglePlayPause,
    isPlaying:function(){return !!audio&&!audio.paused&&!!cur;},
    current:function(){return cur?{name:String(cur.name||''),playing:!!(audio&&!audio.paused)}:null;},
    getFavorites:function(){return applyOv(loadJson(K_FAV,[]));},
    playFavorite:function(st){var list=applyOv(loadJson(K_FAV,[]));playStation(st,list);},
    refreshFavorites:refreshFavUrls
  };
})(this);
