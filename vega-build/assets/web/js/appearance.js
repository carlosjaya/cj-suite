(function(g){'use strict';
var key='cj_appearance_v1';
function capable(){var ua=navigator.userAgent||'',m=/Chrom(?:e|ium)\/(\d+)/.exec(ua);if(!m||Number(m[1])<76||!g.CSS||!CSS.supports||!CSS.supports('display','grid'))return false;return !(navigator.deviceMemory&&navigator.deviceMemory<2);}
function preferred(){try{var p=localStorage.getItem(key);return /^(auto|premium|lite)$/.test(p)?p:'auto';}catch(e){return 'auto';}}
function apply(){var p=preferred(),premium=p!=='lite'&&capable();document.documentElement.className=(document.documentElement.className||'').replace(/\bcj-(lite|premium)\b/g,'').trim()+' '+(premium?'cj-premium':'cj-lite');return premium?'premium':'lite';}
function set(p){if(!/^(auto|premium|lite)$/.test(p)||p==='premium'&&!capable())return false;try{localStorage.setItem(key,p);}catch(e){return false;}apply();return true;}
g.CJAppearance={capable:capable,preferred:preferred,apply:apply,set:set};apply();})(this);
