(function(g){'use strict';
var owner=null,sections=Object.create(null),TTL=300000;
function clear(){owner=null;sections=Object.create(null);}
function state(s,k,signature){if(owner!==s){clear();owner=s;}var v=sections[k];if(!v||v.signature!==signature||Date.now()-v.time>TTL)v=sections[k]={signature:signature,time:Date.now(),total:null,folders:Object.create(null),recent:null};return v;}
function collect(rows,allowed,alive,done){var i=0,total=0,ids=Object.create(null),folders=Object.create(null),seen=Object.create(null);function step(){if(!alive())return;var start=Date.now(),end=Math.min(i+1000,rows.length);while(i<end){var e=rows[i++];if(e&&e.id!=null&&allowed(e)){var id=String(e.id),cat=String(e.category==null?'0':e.category),key=JSON.stringify([cat,id]);if(!ids[id]){ids[id]=true;total++;}if(!seen[key]){seen[key]=true;folders[cat]=(folders[cat]||0)+1;}}if(Date.now()-start>=10)break;}if(i<rows.length)setTimeout(step,0);else done({total:total,folders:folders});}setTimeout(step,0);}
function remember(s,k,signature,cat,data){var v=state(s,k,signature);if(cat==='*'){v.total=data.total;v.folders=data.folders;}else if(cat==='__recent')v.recent=data.total;else v.folders[cat]=data.total;return v;}
function value(v,cat){if(cat==='*')return v.total;if(cat==='__recent')return v.recent;if(Object.prototype.hasOwnProperty.call(v.folders,cat))return v.folders[cat];return v.total!==null?0:null;}
g.CJCounts={clear:clear,state:state,collect:collect,remember:remember,value:value};})(this);
