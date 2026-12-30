(function(g){'use strict';
var api=g.XtreamAPI,account=null,rows=[],epoch=0,MAX=20000,TTL=120000;
function clear(){epoch++;rows=[];account=null;}
function scope(s){if(account!==s){clear();account=s;}}
function get(k){for(var i=0;i<rows.length;i++)if(rows[i].k===k){var x=rows.splice(i,1)[0];if(Date.now()-x.t>TTL)return null;rows.push(x);return x.v;}return null;}
function put(k,v){if(!Array.isArray(v)||v.length>MAX)return;rows=rows.filter(function(x){return x.k!==k;});rows.push({k:k,v:v,t:Date.now()});var n=rows.reduce(function(a,x){return a+x.v.length;},0);while(rows.length>10||n>MAX)n-=rows.shift().v.length;}
function wrap(name){var old=api[name];api[name]=function(s,a,b,c){var args=Array.prototype.slice.call(arguments),done=args.pop();scope(s);var key=JSON.stringify(name==='episodes'?[name,a.id,a.category]:name==='entries'?[name,a,b]:[name,a]),hit=get(key),start=epoch;if(hit!==null){var t=setTimeout(function(){if(start===epoch)done(null,hit);},0);return {abort:function(){clearTimeout(t);}};}args.push(function(err,result){if(!err&&start===epoch&&account===s)put(key,result);done(err,result);});return old.apply(api,args);};}
['categories','entries','episodes'].forEach(wrap);api.clearCatalogCache=clear;
var queue=[],active=0,limit=4,scheduled=false,failed=Object.create(null);
function schedule(){if(scheduled)return;scheduled=true;setTimeout(function(){scheduled=false;pump();},0);}
function pump(){while(active<limit&&queue.length){var job=queue.shift();if(!document.documentElement.contains(job.img))continue;launch(job);}}
function launch(job){var img=job.img,url=job.url,ended=false,timer;active++;
function end(ok){if(ended)return;ended=true;clearTimeout(timer);img.onload=img.onerror=null;active--;if(!ok){img.style.display='none';img.removeAttribute('src');if(Object.keys(failed).length>=256)failed=Object.create(null);failed[url]=Date.now()+60000;}schedule();}
img.onload=function(){end(true);};img.onerror=function(){end(false);};timer=setTimeout(function(){end(false);},8000);img.src=url;
}
g.CJPosterQueue={load:function(img,url){if((failed[url]||0)>Date.now()){img.style.display='none';return;}queue.push({img:img,url:url});schedule();},cancelPending:function(){queue=[];}};
})(this);
