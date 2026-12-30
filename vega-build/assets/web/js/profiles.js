(function(g){'use strict';
var dbp,keyp,queue=Promise.resolve();
function db(){if(!dbp)dbp=new Promise(function(ok,bad){var r=indexedDB.open('cj_profiles_v1',1);r.onupgradeneeded=function(){r.result.createObjectStore('vault');};r.onsuccess=function(){ok(r.result);};r.onerror=function(){bad(r.error);};});return dbp;}
function get(k){return db().then(function(d){return new Promise(function(ok,bad){var r=d.transaction('vault','readonly').objectStore('vault').get(k);r.onsuccess=function(){ok(r.result);};r.onerror=function(){bad(r.error);};});});}
function put(k,v){return db().then(function(d){return new Promise(function(ok,bad){var t=d.transaction('vault','readwrite');t.objectStore('vault').put(v,k);t.oncomplete=function(){ok();};t.onerror=t.onabort=function(){bad(t.error);};});});}
function key(){if(!keyp)keyp=get('key').then(function(k){if(k)return k;return g.crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']).then(function(k){return put('key',k).then(function(){return k;});});});return keyp;}
function encode(s){var a=new Uint8Array(s.length*2);for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);a[i*2]=c&255;a[i*2+1]=c>>>8;}return a;}
function decode(b){var a=new Uint8Array(b),s='';for(var i=0;i<a.length;i+=2)s+=String.fromCharCode(a[i]|a[i+1]<<8);return s;}
function load(){return get('state').then(function(v){if(!v)return {profiles:[],last:null};return key().then(function(k){return g.crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv},k,v.data);}).then(function(b){return JSON.parse(decode(b));});});}
function save(profiles,last){var snapshot=JSON.stringify({profiles:profiles,last:last});queue=queue.catch(function(){}).then(function(){return key().then(function(k){var iv=g.crypto.getRandomValues(new Uint8Array(12));return g.crypto.subtle.encrypt({name:'AES-GCM',iv:iv},k,encode(snapshot)).then(function(data){return put('state',{iv:iv,data:data});});});});return queue;}
g.CJProfiles={load:load,save:save};})(window);
