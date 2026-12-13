/* Geographical markers use the same equirectangular projection as Natural Earth. */
'use strict';
const LTG_INSTITUTIONS = [
 {pattern:/university of jaffna/i,name:'University of Jaffna, Sri Lanka',lat:9.68454,lon:80.02271,home:true},
 {pattern:/university of konstan[zc]e?|universität konstanz/i,name:'University of Konstanz, Germany',lat:47.68998,lon:9.18842},
 {pattern:/utrecht university|university of utrecht|universiteit utrecht/i,name:'Utrecht University, Netherlands',lat:52.08453,lon:5.17552}
];
function updateNetworkMap(records){
 const host=document.getElementById('network-map');if(!host)return;
 const S='http://www.w3.org/2000/svg',el=(tag,attrs={})=>{const n=document.createElementNS(S,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));return n;};
 const html=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
 const normalize=s=>String(s||'').trim().toLowerCase();
 const countries={...LTG_COUNTRY_POINTS,'Singapore':[1.3521,103.8198],'Malta':[35.9375,14.3754],'Bahrain':[26.0667,50.5577],'Maldives':[4.1755,73.5093],'Mauritius':[-20.3484,57.5522],'Luxembourg':[49.8153,6.1296],'Hong Kong':[22.3193,114.1694],'Liechtenstein':[47.166,9.5554],'Andorra':[42.5063,1.5218]};
 const cp=Object.entries(countries), aliases={'united states of america':'United States of America','usa':'United States of America','us':'United States of America','united states':'United States of America','uk':'United Kingdom','united kingdom':'United Kingdom','the netherlands':'Netherlands','czech republic':'Czechia','south korea':'South Korea','viet nam':'Vietnam','united arab emirates':'United Arab Emirates','uae':'United Arab Emirates','republic of korea':'South Korea','russian federation':'Russia','czechia':'Czechia','czech republic':'Czechia','holland':'Netherlands','england':'United Kingdom','scotland':'United Kingdom','wales':'United Kingdom','northern ireland':'United Kingdom','türkiye':'Turkey','republic of ireland':'Ireland','north macedonia':'Macedonia','democratic republic of the congo':'Dem. Rep. Congo','south sudan':'S. Sudan','dominican republic':'Dominican Rep.','bosnia and herzegovina':'Bosnia and Herz.','ivory coast':"Côte d'Ivoire",'eswatini':'eSwatini','east timor':'Timor-Leste'};
 const points=new Map(),unknown=new Set();
 const home=LTG_INSTITUTIONS[0];points.set(home.name,{...home,roles:new Set(['LTG home institution']),approx:false});
 for(const r of records){if(!['Visiting students','Collaborators'].includes(r.category)||!r.organisation)continue;
  const known=LTG_INSTITUTIONS.find(i=>i.pattern.test(r.organisation)),lat=Number(r.latitude),lon=Number(r.longitude);let loc;
  if(String(r.latitude||'').trim()&&String(r.longitude||'').trim()&&Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180){loc={lat,lon,name:r.organisation,approx:false};}
  else if(known){loc={...known,approx:false};}
  else {const raw=normalize(r.country||r.organisation.split(',').at(-1)),country=aliases[raw]||cp.find(([k])=>normalize(k)===raw)?.[0]||cp.find(([k])=>raw.endsWith(' '+normalize(k))&&normalize(k).length>3)?.[0];if(country&&countries[country]){const [lat,lon]=countries[country];loc={lat,lon,name:r.organisation,approx:true,country};}}
  if(!loc){unknown.add(r.organisation);continue;}
  const key=loc.home?home.name:loc.approx?'country:'+loc.country:'institution:'+loc.lat.toFixed(4)+','+loc.lon.toFixed(4);if(!points.has(key))points.set(key,{...loc,roles:new Set(),institutions:new Set()});const point=points.get(key);if(!point.institutions)point.institutions=new Set([point.name]);point.institutions.add(r.organisation);point.roles.add(r.category==='Visiting students'?'Visiting researchers & students':'Collaborators');
 }
 const svg=el('svg',{viewBox:'0 0 1080 540',class:'network-svg',role:'group','aria-label':'World map of LTG research institutions'});
 svg.append(el('rect',{width:1080,height:540,fill:'#f2f6f7'}));
 for(const d of LTG_WORLD_PATHS)svg.append(el('path',{d,fill:'#dce4e3',stroke:'#fff','stroke-width':'.75','fill-rule':'evenodd'}));
 const frame=html('div','network-frame');frame.append(svg);const tip=html('div','network-tooltip');tip.setAttribute('role','tooltip');tip.hidden=true;frame.append(tip);
 const legend=html('div','network-legend');for(const [cls,t] of [['home','LTG'],['partner','Institution'],['approx','Approximate country location']]){const item=html('span','legend-item');item.append(html('i','legend-dot '+cls),document.createTextNode(t));legend.append(item);}
 const list=html('div','network-institutions');list.setAttribute('aria-label','Institutions on the map');const info=html('p','network-selection','Select an institution or map marker.');info.setAttribute('aria-live','polite');
 let pinned=null;const markerLayer=el('g');svg.append(markerLayer);const entries=[...points.values()];
 function show(p,marker,pin=false){if(pin)pinned=p;tip.textContent=(p.institutions?[...p.institutions].join(' · '):p.name)+' · '+[...p.roles].join(', ')+(p.approx?' · Approximate country location: '+p.country:'');tip.hidden=false;const m=marker.getBoundingClientRect(),f=frame.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(f.width-tip.offsetWidth-8,m.left-f.left+m.width/2-tip.offsetWidth/2))+'px';tip.style.top=Math.max(4,m.top-f.top-tip.offsetHeight-9)+'px';info.textContent=tip.textContent;}
 function hide(p){if(pinned!==p)tip.hidden=true;}
 for(const p of entries){const x=(p.lon+180)*3,y=(90-p.lat)*3;const g=el('g',{class:'network-marker '+(p.home?'home':p.approx?'approx':'partner'),tabindex:'0',role:'button','aria-label':(p.institutions?[...p.institutions].join(' · '):p.name)+(p.approx?', approximate country location':'')});const title=el('title');title.textContent=p.institutions?[...p.institutions].join(' · '):p.name;g.append(title);g.append(el('circle',{cx:x,cy:y,r:10,class:'hit'}),el('circle',{cx:x,cy:y,r:p.home?5:4,class:'dot'}));if(p.home){const label=el('text',{x:x+9,y:y+3,class:'network-label'});label.textContent='LTG';g.append(label);}markerLayer.append(g);g.addEventListener('pointerenter',()=>show(p,g));g.addEventListener('pointerleave',()=>hide(p));g.addEventListener('focus',()=>show(p,g));g.addEventListener('blur',()=>hide(p));g.addEventListener('click',()=>show(p,g,true));g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show(p,g,true);}if(e.key==='Escape'){pinned=null;tip.hidden=true;}});
 const b=html('button','network-institution',(p.institutions?[...p.institutions].join(' · '):p.name)+(p.approx?' (approximate: '+p.country+')':''));b.type='button';b.addEventListener('click',()=>{pinned=p;show(p,g,true);});list.append(b);
 }
 const controls=html('div','network-controls');const reset=html('button','','World view'),zoom=html('button','','Zoom to institutions');reset.type=zoom.type='button';reset.onclick=()=>{svg.setAttribute('viewBox','0 0 1080 540');pinned=null;tip.hidden=true;};zoom.onclick=()=>{const xs=entries.map(p=>(p.lon+180)*3),ys=entries.map(p=>(90-p.lat)*3);let x=Math.min(...xs)-35,y=Math.min(...ys)-35,w=Math.max(...xs)-x+35,h=Math.max(...ys)-y+35;w=Math.max(w,100);h=Math.max(h,65);svg.setAttribute('viewBox',`${x} ${y} ${w} ${h}`);pinned=null;tip.hidden=true;};controls.append(reset,zoom);
 host.replaceChildren(controls,frame,legend,list,info);if(unknown.size){host.append(html('p','network-source','Not mapped (country or coordinates needed): '+[...unknown].join('; ')));}
}
