/* CJ114 LG webOS v1.0.58: resilient local IPv4 discovery, multi-subnet fallback, ECDH commitment, QR & six-digit SAS. */
(function(g){'use strict';
var gen=0,requests=[],timer=null,mode="",saved=null,vaultQueue=Promise.resolve(),vaultDirty=false;
var LAST_HOST_KEY='cj_lg_remote_last_host',LAST_TV_IP_KEY='cj_lg_remote_last_tv_ip';
function stop(){mode="";gen++;clearTimeout(timer);requests.slice().forEach(function(x){try{x.abort();}catch(e){}});requests=[];}
function bytes(s){var a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a;}
function hex(a){return Array.prototype.map.call(new Uint8Array(a),function(n){return ('0'+n.toString(16)).slice(-2);}).join('');}
function unhex(s){return new Uint8Array(s.match(/../g).map(function(n){return parseInt(n,16);}));}
function privateIP(s){var a=String(s||'').split('.');return a.length===4&&a.every(function(n){return /^\d{1,3}$/.test(n)&&+n<=255;})&&(+a[0]===10||+a[0]===192&&+a[1]===168||+a[0]===172&&+a[1]>=16&&+a[1]<=31);}
function readMem(k){try{return localStorage.getItem(k)||'';}catch(e){return '';}}
function writeMem(k,v){try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k);}catch(e){}}
function pickIP(r){
  if(!r)return '';
  if(typeof r==='string'){try{r=JSON.parse(r);}catch(e){return '';}}
  var w=r.wired&&r.wired.ipAddress,f=r.wifi&&r.wifi.ipAddress;
  if(r.wired&&r.wired.state==='connected'&&privateIP(w))return w;
  if(r.wifi&&r.wifi.state==='connected'&&privateIP(f))return f;
  return privateIP(w)?w:(privateIP(f)?f:'');
}
function webrtcIP(){
  return new Promise(function(resolve){
    var RTCP=g.RTCPeerConnection||g.webkitRTCPeerConnection||g.mozRTCPeerConnection;
    if(!RTCP){resolve('');return;}
    var done=false,pc=null,to=setTimeout(function(){finish('');},1500);
    function finish(ip){if(done)return;done=true;clearTimeout(to);try{if(pc)pc.close();}catch(e){}resolve(privateIP(ip)?ip:'');}
    try{
      pc=new RTCP({iceServers:[]});
      try{pc.createDataChannel('cj');}catch(e){}
      pc.onicecandidate=function(ev){
        if(!ev||!ev.candidate||!ev.candidate.candidate){return;}
        var m=/(\d{1,3}(?:\.\d{1,3}){3})/.exec(ev.candidate.candidate);
        if(m&&privateIP(m[1]))finish(m[1]);
      };
      var p=pc.createOffer();
      if(p&&p.then){p.then(function(o){return pc.setLocalDescription(o);}).catch(function(){finish('');});}
      else{pc.createOffer(function(o){pc.setLocalDescription(o,function(){},function(){});},function(){finish('');});}
    }catch(e){finish('');}
  });
}
function lunaStatus(uri){
  return new Promise(function(resolve){
    var done=false,b=null,to=setTimeout(function(){finish('');},1800);
    function finish(ip){if(done)return;done=true;clearTimeout(to);if(b)try{b.cancel();}catch(e){}resolve(privateIP(ip)?ip:'');}
    try{
      if(g.webOS&&g.webOS.service){
        g.webOS.service.request(uri,{method:'getStatus',onSuccess:function(r){finish(pickIP(r));},onFailure:function(){finish('');}});
        return;
      }
      if(g.PalmServiceBridge){
        b=new g.PalmServiceBridge();
        b.onservicecallback=function(msg){finish(pickIP(msg));};
        b.call(uri+'/getStatus','{}');
        return;
      }
    }catch(e){}
    finish('');
  });
}
function localIP(){
  return new Promise(function(resolve,reject){
    function ok(ip){writeMem(LAST_TV_IP_KEY,ip);resolve(ip);}
    try{
      if(g.webapis&&g.webapis.network){
        var sip=g.webapis.network.getIp();
        if(privateIP(sip)){ok(sip);return;}
      }
    }catch(e){}
    lunaStatus('luna://com.webos.service.connectionmanager').then(function(ip){
      if(privateIP(ip)){ok(ip);return;}
      return lunaStatus('luna://com.palm.connectionmanager').then(function(ip2){
        if(privateIP(ip2)){ok(ip2);return;}
        return webrtcIP().then(function(ip3){
          if(privateIP(ip3)){ok(ip3);return;}
          var cached=readMem(LAST_TV_IP_KEY);
          if(privateIP(cached)){resolve(cached);return;}
          reject(Error('No se pudo detectar la IP del TV.'));
        });
      });
    });
  });
}
function get(host,path,ms,token,absolute){
  return new Promise(function(resolve,reject){
    if(token!==gen){reject(Error('Cancelado'));return;}
    var x=new XMLHttpRequest(),done=false;
    requests.push(x);
    function end(ok,v){if(done)return;done=true;var i=requests.indexOf(x);if(i>=0)requests.splice(i,1);if(ok)resolve(v);else reject(Error('Sin respuesta'));}
    try{
      x.open('GET','http://'+host+':38113/'+(absolute?path:'cj114/'+path),true);
      x.timeout=ms;
      x.onload=function(){try{if(x.status!==200||x.responseText.length>1024)throw Error();end(true,JSON.parse(x.responseText));}catch(e){end(false);}};
      x.onerror=x.ontimeout=x.onabort=function(){end(false);};
      x.send();
    }catch(e){end(false);}
  });
}
function scanSubnet(prefix,skipIp,token,check){
  return new Promise(function(resolve,reject){
    var next=1,active=0,found=false;
    function pump(){
      if(found)return;
      if(token!==gen){found=true;reject(Error('Cancelado'));return;}
      if(next>254&&active===0){reject(Error('Sin celular en '+prefix+'0/24'));return;}
      while(active<32&&next<=254&&!found){
        var host=prefix+next++;
        if(host===skipIp)continue;
        active++;
        (function(h){
          (check?check(h):get(h,'discover',750,token).then(function(r){return r&&r.service==='CJ114';}))
            .then(function(ok){if(!found&&ok){found=true;writeMem(LAST_HOST_KEY,h);resolve(h);}},function(){})
            .then(function(){active--;pump();});
        })(host);
      }
    }
    pump();
  });
}
function scan(ip,token,check){
  var prefixes=[];
  function addPrefix(addr){
    if(!privateIP(addr))return;
    var p=addr.split('.').slice(0,3).join('.')+'.';
    if(prefixes.indexOf(p)<0)prefixes.push(p);
  }
  var lastHost=readMem(LAST_HOST_KEY);
  addPrefix(ip);
  addPrefix(lastHost);
  if(!prefixes.length){
    ['192.168.1.','192.168.0.','192.168.100.','192.168.2.','10.0.0.'].forEach(function(p){if(prefixes.indexOf(p)<0)prefixes.push(p);});
  }
  var probeFirst=privateIP(lastHost)?(check?check(lastHost):get(lastHost,'discover',900,token).then(function(r){return r&&r.service==='CJ114';})).then(function(ok){return ok?lastHost:null;}).catch(function(){return null;}):Promise.resolve(null);
  return probeFirst.then(function(fast){
    if(token!==gen)throw Error('Cancelado');
    if(fast){writeMem(LAST_HOST_KEY,fast);return fast;}
    var idx=0;
    function nextNet(){
      if(token!==gen)return Promise.reject(Error('Cancelado'));
      if(idx>=prefixes.length)return Promise.reject(Error('No se encontró CJ XRemote. Abre Controlar LG / Samsung en el celular o ingresa su IP manualmente.'));
      var p=prefixes[idx++];
      return scanSubnet(p,ip,token,check).catch(function(){return nextNet();});
    }
    return nextNet();
  });
}
function db(){return new Promise(function(ok,bad){if(!g.indexedDB){bad(Error('Almacenamiento no disponible'));return;}var r=g.indexedDB.open('cj_remote_r115',1);r.onupgradeneeded=function(){r.result.createObjectStore('vault');};r.onsuccess=function(){ok(r.result);};r.onerror=function(){bad(r.error);};});}
function read(d,k){return new Promise(function(ok,bad){var r=d.transaction('vault','readonly').objectStore('vault').get(k);r.onsuccess=function(){ok(r.result);};r.onerror=function(){bad(r.error);};});}
function write(d,k,v){return new Promise(function(ok,bad){var t=d.transaction('vault','readwrite'),s=t.objectStore('vault');if(v===null)s.delete(k);else s.put(v,k);t.oncomplete=ok;t.onerror=t.onabort=function(){bad(t.error);};});}
function key(d){return read(d,'key').then(function(k){if(k)return k;return g.crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']).then(function(k){return write(d,'key',k).then(function(){return k;});});});}
function store(v){saved=v;vaultDirty=true;if(v&&v.host)writeMem(LAST_HOST_KEY,v.host);vaultQueue=vaultQueue.catch(function(){}).then(function(){return db().then(function(d){return (v?key(d).then(function(k){var iv=g.crypto.getRandomValues(new Uint8Array(12));return g.crypto.subtle.encrypt({name:'AES-GCM',iv:iv},k,bytes(JSON.stringify(v))).then(function(data){return write(d,'auth',{iv:iv,data:data});});}):write(d,'auth',null)).then(function(){d.close();},function(e){d.close();throw e;});});});return vaultQueue.then(function(){if(saved===v)vaultDirty=false;},function(e){if(saved===v)vaultDirty=true;throw e;});}
function load(){if(saved)return Promise.resolve(saved);return vaultQueue.catch(function(){}).then(db).then(function(d){return read(d,'auth').then(function(v){if(!v)return null;return key(d).then(function(k){return g.crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv},k,v.data);}).then(function(b){var a=JSON.parse(String.fromCharCode.apply(null,new Uint8Array(b)));return privateIP(a.host)&&/^[0-9a-f]{32}$/.test(a.secret)?a:null;});}).then(function(v){d.close();saved=v;return v;},function(e){d.close();throw e;});}).catch(function(){return null;});}
function attach(v,dispatch,report){if(v&&v.host)writeMem(LAST_HOST_KEY,v.host);if(vaultDirty||!saved||saved.host!==v.host||saved.secret!==v.secret)store(v).catch(function(){report("Vínculo temporal: no se pudo guardar de forma segura.");});g.CJRemoteTV.connect(v.host,v.secret,dispatch,report,function(reason){resume(dispatch,report,reason);});}
function resume(dispatch,report,reason){stop();mode='resume';var token=gen;return load().then(function(v){if(token!==gen)return false;if(!v){report('Sin vínculo guardado. Abre CJ XRemote y vincula de nuevo.');return false;}report('Reconectando con '+v.host+':38113'+(reason?' · '+reason:''));var c=g.crypto;if(!c||!c.subtle||!c.getRandomValues){report('Cifrado no disponible en este TV');return false;}var s=c.subtle;return s.digest('SHA-256',new Uint8Array([1].concat(Array.prototype.slice.call(unhex(v.secret))))).then(function(raw){return s.importKey('raw',raw,{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}).then(function(k){function check(h){var n=hex(c.getRandomValues(new Uint8Array(16)));return s.sign('HMAC',k,bytes('CJ115:probe:'+n)).then(function(tag){return get(h,'cj115/probe/'+n+'/'+hex(tag),850,token,true);}).then(function(r){if(!/^[0-9a-f]{32}$/.test(r.boot)||!/^[0-9a-f]{64}$/.test(r.tag))return false;return s.verify('HMAC',k,unhex(r.tag),bytes('CJ115:ok:'+n+':'+r.boot));}).catch(function(){return false;});}var misses=0;function attempt(){if(token!==gen)return;check(v.host).then(function(ok){if(token!==gen)return;if(ok){misses=0;return v.host;}if(++misses<8){timer=setTimeout(attempt,900);return null;}misses=0;return localIP().catch(function(){return '';}).then(function(ip){return scan(ip,token,check);});}).then(function(h){if(token!==gen||!h)return;mode='';attach({host:h,secret:v.secret},dispatch,report);},function(){if(token===gen){report('Sin respuesta autenticada del celular. Abre Controlar LG / Samsung o vuelve a vincular.');timer=setTimeout(attempt,1500);}});}attempt();return true;});}).catch(function(){if(token===gen)report('No se pudo restaurar la vinculación segura.');return false;});}
function forget(){stop();g.CJRemoteTV.stop();writeMem(LAST_HOST_KEY,'');store(null).catch(function(){});}
function pair(host,token,show,report,dispatch){var c=g.crypto,s=c.subtle,pub,salt,commit,otherCommit,keys,deadline=Date.now()+120000;function digest(v){return s.digest('SHA-256',bytes(v)).then(hex);}return s.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']).then(function(k){keys=k;salt=hex(c.getRandomValues(new Uint8Array(16)));return s.exportKey('spki',k.publicKey);}).then(function(p){pub=hex(p);return digest('CJ114:commit:'+pub+':'+salt);}).then(function(v){commit=v;return get(host,'hello/'+commit,3500,token);}).then(function(r){if(!/^[0-9a-f]{64}$/.test(r.commit))throw Error('Respuesta de vinculación inválida');otherCommit=r.commit;return get(host,'reveal/'+pub+'/'+salt,3500,token);}).then(function(r){if(!/^[0-9a-f]{182}$/.test(r.pub)||!/^[0-9a-f]{32}$/.test(r.salt))throw Error('Respuesta de vinculación inválida');return digest('CJ114:commit:'+r.pub+':'+r.salt).then(function(v){if(v!==otherCommit)throw Error('No coincide la verificación de seguridad');return s.importKey('spki',unhex(r.pub),{name:'ECDH',namedCurve:'P-256'},false,[]);}).then(function(k){return s.deriveBits({name:'ECDH',public:k},keys.privateKey,256);}).then(function(shared){var t=hex(shared)+':'+pub+':'+salt+':'+r.pub+':'+r.salt;return Promise.all([digest('CJ114:key:'+t),digest('CJ114:pin:'+t)]);});}).then(function(v){if(token!==gen)return;var secret=v[0].slice(0,32),pin=('000000'+(parseInt(v[1].slice(0,8),16)%1000000)).slice(-6);show(pin);function wait(){if(token!==gen)return;if(Date.now()>deadline){report('Código vencido. Vuelve a buscar.');return;}get(host,'status/'+commit,1800,token).then(function(r){if(token!==gen)return;if(r.approved===true){mode='';attach({host:host,secret:secret},dispatch,report);return;}timer=setTimeout(wait,850);},function(){if(token===gen)timer=setTimeout(wait,850);});}wait();});}
function startQR(show,report,dispatch){
  stop();g.CJRemoteTV.stop();mode='pair';
  var token=gen,c=g.crypto,s=c&&c.subtle,keys,pub,salt,commit,qrSecret,deadline=Date.now()+120000;
  function digest(v){return s.digest('SHA-256',bytes(v)).then(hex);}
  function alive(){if(token!==gen||Date.now()>=deadline)throw Error('Código QR vencido. Genera otro.');}
  if(!s||!c.getRandomValues){report('Cifrado no disponible en este TV');return;}
  s.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']).then(function(k){
    alive();keys=k;salt=hex(c.getRandomValues(new Uint8Array(16)));qrSecret=hex(c.getRandomValues(new Uint8Array(16)));
    return s.exportKey('spki',k.publicKey);
  }).then(function(p){
    pub=hex(p);return digest('CJ114:commit:'+pub+':'+salt);
  }).then(function(v){
    alive();commit=v;
    show('CJTVSTART1|'+commit+'|'+qrSecret);
    report('Escanea este QR desde Controlar LG / Samsung en el celular (120 s).');
    return localIP().catch(function(){return '';});
  }).then(function(ip){
    function attempt(){
      alive();
      return scan(ip,token,function(h){
        return get(h,'discover/'+commit,950,token).then(function(r){return r&&r.service==='CJ114';}).catch(function(){return false;});
      }).catch(function(){
        alive();
        return new Promise(function(ok){timer=setTimeout(ok,450);}).then(attempt);
      });
    }
    return attempt();
  }).then(function(host){
    alive();var otherCommit;
    return get(host,'hello/'+commit,3500,token).then(function(r){
      alive();if(!/^[0-9a-f]{64}$/.test(r.commit))throw Error('Respuesta inválida');
      otherCommit=r.commit;return get(host,'reveal/'+pub+'/'+salt,3500,token);
    }).then(function(r){
      alive();if(!/^[0-9a-f]{182}$/.test(r.pub)||!/^[0-9a-f]{32}$/.test(r.salt)||!/^[0-9a-f]{64}$/.test(r.qrProof))throw Error('Prueba QR inválida');
      return digest('CJ114:commit:'+r.pub+':'+r.salt).then(function(v){
        if(v!==otherCommit)throw Error('No coincide la verificación de seguridad');
        return s.importKey('spki',unhex(r.pub),{name:'ECDH',namedCurve:'P-256'},false,[]);
      }).then(function(k){
        return s.deriveBits({name:'ECDH',public:k},keys.privateKey,256);
      }).then(function(shared){
        var t=hex(shared)+':'+pub+':'+salt+':'+r.pub+':'+r.salt;
        return s.importKey('raw',unhex(qrSecret),{name:'HMAC',hash:'SHA-256'},false,['verify']).then(function(k){
          return s.verify('HMAC',k,unhex(r.qrProof),bytes('CJ116:qr:'+t));
        }).then(function(ok){if(!ok)throw Error('Prueba QR no autenticada');return digest('CJ114:key:'+t);});
      });
    }).then(function(secret){
      alive();
      return get(host,'status/'+commit,1800,token).then(function(r){
        alive();if(r.approved!==true)throw Error('El celular no aprobó el vínculo');
        mode='';attach({host:host,secret:secret.slice(0,32)},dispatch,report);
      });
    });
  }).catch(function(e){if(token===gen)report(e.message||'No se pudo vincular por QR.');});
}
function start(show,report,dispatch){
  stop();g.CJRemoteTV.stop();mode='pair';var token=gen;
  if(!g.crypto||!g.crypto.subtle||!g.crypto.getRandomValues){report('Este TV no dispone del cifrado necesario.');return;}
  report('Buscando celular en tu red local…');
  localIP().catch(function(){return '';}).then(function(ip){return scan(ip,token);}).then(function(host){
    if(token===gen)return pair(host,token,show,report,dispatch);
  }).catch(function(e){if(token===gen)report(e.message||'No se pudo vincular.');});
}
function pairHost(hostIp,show,report,dispatch){
  var h=String(hostIp||'').trim().replace(/:38113$/,'');
  if(!privateIP(h)){report('Introduce la IP local DEL CELULAR (puerto 38113).');return;}
  stop();g.CJRemoteTV.stop();mode='pair';var token=gen;
  if(!g.crypto||!g.crypto.subtle||!g.crypto.getRandomValues){report('Este TV no dispone del cifrado necesario.');return;}
  report('Conectando con '+h+'…');
  get(h,'discover',2200,token).then(function(r){
    if(!r||r.service!=='CJ114')throw Error('No respondió CJ XRemote en '+h);
    writeMem(LAST_HOST_KEY,h);
    if(token===gen)return pair(h,token,show,report,dispatch);
  }).catch(function(e){if(token===gen)report(e.message||'No se pudo vincular con '+h);});
}
g.CJPairTV={start:start,startQR:startQR,pairHost:pairHost,localIP:localIP,stop:stop,resume:resume,forget:forget,cancelPair:function(){if(mode==='pair')stop();}};
})(this);
