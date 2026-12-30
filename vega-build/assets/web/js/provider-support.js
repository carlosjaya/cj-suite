(function(g){'use strict';
var MAX=30;
function key(acct,hash){return 'cj_provider_support_'+hash(encodeURIComponent(JSON.stringify([String(acct.kind||'xtream'),String(acct.server||''),String(acct.user||'')])));}
function cleanName(v){return String(v||'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,80);}
function phone(v){v=String(v||'').trim();if(!v)return '';if(!/^\+[0-9 ()-]+$/.test(v))return null;v=v.replace(/[ ()-]/g,'');return /^\+[1-9][0-9]{6,14}$/.test(v)?v:null;}
function num(v){return typeof v==='number'&&isFinite(v)&&v>=0&&Math.floor(v)===v&&v<=9007199254740991?v:null;}
function event(v){if(!v||num(v.at)===null||v.at<=0||v.at>8640000000000000||num(v.active)===null||num(v.expected)===null)return null;return {at:v.at,active:v.active,limit:num(v.limit),free:num(v.free),expected:v.expected};}
function read(storage,k){try{var x=JSON.parse(storage.getItem(k)||'{}')||{};return {name:cleanName(x.name),phone:phone(x.phone)||'',history:Array.isArray(x.history)?x.history.map(event).filter(Boolean).slice(0,MAX):[]};}catch(e){return {name:'',phone:'',history:[]};}}
function write(storage,k,x){try{storage.setItem(k,JSON.stringify(x));return true;}catch(e){return false;}}
function saveContact(storage,k,name,number){var p=phone(number);if(p===null)return {ok:false,invalid:true};var x=read(storage,k);x.name=cleanName(name);x.phone=p;return {ok:write(storage,k,x),invalid:false};}
function record(storage,k,u,expected,at){var s=g.CJConnections.state(u),v=event({at:at,active:s.active,limit:s.limit,free:s.free,expected:expected});if(!v||v.active<=v.expected)return false;var x=read(storage,k);x.history.unshift(v);x.history=x.history.slice(0,MAX);return write(storage,k,x);}
function clear(storage,k){var x=read(storage,k);x.history=[];return write(storage,k,x);}
function val(v){return v===null?'No informado':String(v);}
function report(v){v=event(v);if(!v)return '';return 'Aviso de conexiones IPTV — CJ XPlayer v.1\nFecha y hora local: '+new Date(v.at).toLocaleString()+'\nEn uso: '+v.active+' · Permitidas: '+val(v.limit)+' · Disponibles: '+val(v.free)+(v.limit!==null&&v.limit>0&&v.active>v.limit?'\nLímite de suscripción superado: '+(v.active-v.limit)+' conexión(es) en exceso.':'')+'\nMáximo esperado: '+v.expected+'\nPor favor, verificar las conexiones simultáneas y la seguridad de mi cuenta. Si no corresponden a mi uso habitual, agradeceré sus indicaciones.\nDatos informados por el proveedor; no identifican dispositivos ni confirman accesos no autorizados.';}
g.CJProviderSupport={key:key,phone:phone,read:read,saveContact:saveContact,record:record,clear:clear,report:report};
})(this);
