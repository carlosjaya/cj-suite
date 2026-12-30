/* CJ XPlayer v.1 · Crisp Vector SVG Icon System for LG webOS (zero broken/monochrome emojis) */
(function(g){'use strict';
var P={
  home:'<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5z"/>',
  live:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M8 21h8M12 19v2"/><polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none"/>',
  vod:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 4v16M17 4v16M3 9h4M17 9h4M3 15h4M17 15h4"/><polygon points="10.5,9.5 14.8,12 10.5,14.5" fill="currentColor" stroke="none"/>',
  series:'<rect x="5" y="7" width="16" height="13" rx="2.5"/><path d="M3 15V5a2 2 0 0 1 2-2h11"/><polygon points="11,11 16,13.5 11,16" fill="currentColor" stroke="none"/>',
  radio:'<rect x="3" y="8" width="18" height="12" rx="3"/><path d="M7 8l9-4"/><circle cx="9" cy="14" r="2.5"/><path d="M14 12h4M14 16h4"/>',
  guide:'<rect x="3" y="4" width="18" height="17" rx="2.5"/><path d="M8 2v4M16 2v4M3 10h18M7 14h4M13 14h4M7 18h4"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4.5l2 2.2H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>',
  star:'<polygon points="12,2.5 15.1,8.8 22,9.8 17,14.6 18.2,21.5 12,18.2 5.8,21.5 7,14.6 2,9.8 8.9,8.8" fill="currentColor"/>',
  play:'<circle cx="12" cy="12" r="9.5"/><polygon points="10,8.2 16.5,12 10,15.8" fill="currentColor" stroke="none"/>',
  clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5.5l3.8 2.2"/>',
  sparkle:'<path d="M12 2l2.3 6.7L21 11l-6.7 2.3L12 20l-2.3-6.7L3 11l6.7-2.3L12 2z" fill="currentColor"/>',
  remote:'<rect x="6" y="2.5" width="12" height="19" rx="3"/><circle cx="12" cy="9" r="2"/><path d="M9.5 14h5M10 17h4"/>',
  settings:'<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1z"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 20.5c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  globe:'<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5a14 14 0 0 1 0 19M12 2.5a14 14 0 0 0 0 19"/>',
  shield:'<path d="M12 2.5l8 3.2v5.8c0 5-3.4 8.8-8 10-4.6-1.2-8-5-8-10V5.7l8-3.2z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .8c0 1.8-2.5 2.2-2.5 3.6"/><circle cx="12" cy="17.2" r="1" fill="currentColor" stroke="none"/>',
  chat:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v9A2.5 2.5 0 0 1 17.5 17H9l-5 4v-4.5z"/>',
  wifi:'<path d="M2.5 9a13.5 13.5 0 0 1 19 0M6 12.8a8.8 8.8 0 0 1 12 0M9.6 16.4a3.6 3.6 0 0 1 4.8 0"/><circle cx="12" cy="19.5" r="1.2" fill="currentColor" stroke="none"/>',
  doc:'<path d="M6 3h8l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5M8 12h8M8 16h6"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4.2-4.2"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  back:'<path d="M15 5l-7 7 7 7"/>'
};
var C={
  home:'#f5c96a',live:'#38bdf8',vod:'#818cf8',series:'#c084fc',radio:'#34d399',guide:'#fbbf24',
  folder:'#f5c96a',star:'#fbbf24',play:'#34d399',clock:'#60a5fa',sparkle:'#f472b6',
  remote:'#f5c96a',settings:'#cbd5e1',user:'#93c5fd',globe:'#38bdf8',shield:'#34d399',
  help:'#60a5fa',chat:'#4ade80',wifi:'#38bdf8',doc:'#94a3b8',search:'#f5c96a',lock:'#f59e0b',back:'#f5c96a'
};
function svg(name,size,color){
  var p=P[name]||P.folder,sz=size||26,col=color||C[name]||'#f5c96a';
  return '<svg class="cj-svg" width="'+sz+'" height="'+sz+'" viewBox="0 0 24 24" fill="none" stroke="'+col+'" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
}
function cleanText(t){
  return String(t||'').replace(/^[\u2600-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF\u24C2\u25B6\u2605\u2606\u2713\u2715\u25CF\u2022\uFE0F\s]+/g,'').trim();
}
function setBtn(el,iconName,label,size){
  if(!el)return;
  var txt=label!==undefined?String(label):cleanText(el.textContent);
  el.setAttribute('data-cj-icon',iconName);
  el.innerHTML='<span class="cj-ico-wrap">'+svg(iconName,size||26)+'</span><span class="cj-ico-lbl"></span>';
  var sp=el.querySelector('.cj-ico-lbl');
  if(sp)sp.textContent=txt;
}
function decorateStatic(){
  var map=[
    ['homeFavorites','star',32],['homeContinue','play',32],['homeHistory','clock',32],['homeRecent','sparkle',32],
    ['homeGuide','guide',30],['homeRadio','radio',30],['homeRemote','remote',30],['homeAccounts','user',30],
    ['settings','settings',24],['remoteCatalog','remote',24],['language','globe',24],
    ['settingsLogin','settings',24],['remoteLogin','remote',24],['radioLogin','radio',24],['helpLogin','help',24],
    ['licenseLogin','shield',24],['supportLogin','chat',24],['networkLogin','wifi',24],['profiles','user',24],
    ['legalLogin','doc',24],['backSeries','back',24]
  ];
  map.forEach(function(item){
    var el=document.getElementById(item[0]);
    if(el)setBtn(el,item[1],cleanText(el.textContent),item[2]);
  });
}
g.CJIcons={svg:svg,setBtn:setBtn,cleanText:cleanText,decorateStatic:decorateStatic};
})(window);
