'use strict';
const menu=document.querySelector('.menu'), nav=document.querySelector('nav');
menu?.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});
let filterState={q:'',group:'',page:1};

// Sort by the displayed full name, ignoring common academic honorifics.
const memberCollator = new Intl.Collator('en', {sensitivity:'base',numeric:true});
function memberNameKey(name){return String(name||'').trim().replace(/^(?:(?:prof(?:essor)?|dr|mr|mrs|ms|miss)\.?\s+)+/i,'');}
// Explicit status takes precedence. A year-only end means the end of that year.
function collaborationFinished(status,end,duration,now=new Date()){
 const state=String(status||'').trim().toLowerCase();
 if(/^(?:completed|complete|finished|ended|former|inactive|past|closed|terminated|not active)(?:\s+collaboration)?$/.test(state))return true;
 if(/^(?:active|ongoing|current|in progress|continuing)(?:\s+collaboration)?$/.test(state))return false;
 let value=String(end||'').trim();
 if(!value){const period=String(duration||'').trim();const years=period.match(/\b(?:19|20)\d{2}\b/g)||[];
  if(/^(?:until|to|ended)\b/i.test(period))value=period.replace(/^(?:until|to|ended)\s*/i,'');
  else if(years.length>=2&&!/\b(?:present|ongoing|current|now)\b/i.test(period))value=period.split(/\s*(?:–|—)\s*|\s+-\s+|\s+to\s+/i).at(-1);
  if(years.length>=2&&value===period)value=years.at(-1);
 }
 if(!value||/^(?:[-–—]+|present|ongoing|current|now|n\/?a|tbd|none)$/i.test(value))return false;
 let date; const year=value.match(/^(?:19|20)\d{2}$/);
 const isoMonth=value.match(/^((?:19|20)\d{2})[-/](\d{1,2})$/);
 const gv=value.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})(?:,.*)?\)$/);
 if(year)date=new Date(+value,11,31);
 else if(isoMonth&&+isoMonth[2]>=1&&+isoMonth[2]<=12)date=new Date(+isoMonth[1],+isoMonth[2],0);
 else if(gv)date=new Date(+gv[1],+gv[2],+gv[3]);
 else if(/^[A-Za-z]+\s+(?:19|20)\d{2}$/.test(value)){const d=new Date(value+' 01');date=Number.isNaN(+d)?null:new Date(d.getFullYear(),d.getMonth()+1,0);}
 else if(/^\d{4}-\d{2}-\d{2}$/.test(value)){const [y,m,d]=value.split('-').map(Number);date=new Date(y,m-1,d);}
 else if(/\b(?:19|20)\d{2}\b/.test(value))date=new Date(value);
 if(!date||Number.isNaN(+date)){const y=value.match(/\b(?:19|20)\d{2}\b/g)?.at(-1);if(y)date=new Date(+y,11,31);}
 const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
 return !!date&&!Number.isNaN(+date)&&date<=today;
}

// Convert member records into the same academic layout after every live refresh.
function layoutMembers(root){
 if(!root.closest('[data-sheet="members"]'))return;
 const sections=[...root.querySelectorAll('.record-group')];
 if(sections.some(s=>s.querySelector('.member-table')))return;
 const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
 const groups=new Map(),network=[];
 const duration=s=>{const years=String(s||'').match(/(?:19|20)\d{2}/g)||[];if(years.length>1)return `${years[0]}–${years.at(-1)}`;if(years.length===1)return /^until/i.test(s)?`–${years[0]}`:`${years[0]} –`;return '';};
 const fallback='data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2080%2080%22%3E%3Crect%20width%3D%2280%22%20height%3D%2280%22%20rx%3D%225%22%20fill%3D%22%23e9eef0%22%2F%3E%3Ccircle%20cx%3D%2240%22%20cy%3D%2229%22%20r%3D%2213%22%20fill%3D%22%238b9fa8%22%2F%3E%3Cpath%20d%3D%22M14%2071c0-17%2011-27%2026-27s26%2010%2026%2027%22%20fill%3D%22%238b9fa8%22%2F%3E%3C%2Fsvg%3E';
 const names={'Group lead':'Group Lead','Research team':'Research Team','PhD students':'PhD Students','MPhil students':'MPhil Students','Postgraduate students':'Postgraduate Students (degree unspecified)','Visiting students':'Visiting Researchers & Students','Interns':'Interns','Undergraduate students':'Undergraduate Students','Other students':'Other Students','Collaborators':'Collaborators'};
 for(const section of sections)for(const a of section.querySelectorAll('article[data-record]')){
  const cat=a.dataset.category,fields=Object.fromEntries([...a.querySelectorAll('.member-field')].map(f=>[f.querySelector('dt').textContent,f.querySelector('dd').textContent]));
  if(!groups.has(cat))groups.set(cat,[]);groups.get(cat).push({a,cat,fields,sourceOrder:Number(a.dataset.sourceOrder ?? groups.get(cat).length),finished:cat==='Collaborators'&&collaborationFinished(a.dataset.collaborationStatus||fields.Status,a.dataset.end,fields.Duration)});
  network.push({category:cat,organisation:fields.Organisation,country:a.dataset.country,latitude:a.dataset.latitude,longitude:a.dataset.longitude});
 }
 // Preserve the spreadsheet order for the research team (lead remains in its own first subgroup).
 for(const [cat,records] of groups){if(cat==='Group lead'||cat==='Research team'){records.sort((x,y)=>x.sourceOrder-y.sourceOrder);continue;}records.sort((x,y)=>(cat==='Collaborators'?Number(x.finished)-Number(y.finished):0)||memberCollator.compare(memberNameKey(x.a.querySelector('h3').textContent),memberNameKey(y.a.querySelector('h3').textContent)));}
 sections.forEach(s=>s.remove());const page=root.querySelector('[data-pagination]'),select=root.querySelector('[data-group]');select.replaceChildren(new Option('All',''));
 const specs=[['Research Team',['Group lead','Research team']],['Research Students & Visitors',['PhD students','MPhil students','Postgraduate students','Visiting students']],['Interns & Undergraduate Students',['Interns','Undergraduate students','Other students']],['Collaborators',['Collaborators']]];
 for(const [title,categories] of specs){
  const section=make('section','record-group member-section');if(title==='Collaborators')section.dataset.unpaginated='';section.append(make('h2','member-section-title',title));
  const table=make('table','member-table all-members-table');table.setAttribute('role','table');table.setAttribute('aria-label',title);
  const head=make('thead'),header=make('tr');head.setAttribute('role','rowgroup');header.setAttribute('role','row');
  for(const label of ['Name & photo','Organisation','Research project','Duration','Profile']){const th=make('th','',label);th.scope='col';th.setAttribute('role','columnheader');header.append(th);}head.append(header);table.append(head);
  for(const cat of categories){const records=groups.get(cat)||[];if(!records.length)continue;select.add(new Option(names[cat],cat));const body=make('tbody','member-subgroup');body.setAttribute('role','rowgroup');
   if(categories.length>1&&title!=='Research Team'){const sub=make('tr','member-subheading');const th=make('th','',names[cat]);th.colSpan=5;th.scope='rowgroup';sub.append(th);body.append(sub);}
   for(const {a,fields} of records){const row=make('tr');row.dataset.record='';row.dataset.category=cat;row.setAttribute('role','row');const name=make('th');name.scope='row';name.setAttribute('role','rowheader');
    const person=make('div','member-identity');let photo=a.querySelector('.member-photo');if(!photo){photo=make('img','member-photo');photo.src=fallback;}photo.alt='';photo.loading='lazy';photo.addEventListener('error',()=>{if(photo.src!==fallback)photo.src=fallback;},{once:true});if(photo.complete&&!photo.naturalWidth)photo.src=fallback;
    const identity=make('div','member-identity-text');identity.append(make('span','member-name',a.querySelector('h3').textContent));const role=cat==='Group lead'?'Group Lead':fields.Role|| (cat==='Research team'?'Research Team Member':cat==='Collaborators'?'Collaborator':names[cat]);identity.append(make('span','member-secondary',role));if(fields.Role&&fields.Role.toLowerCase()!==role.toLowerCase())identity.append(make('span','member-secondary',fields.Role));person.append(photo,identity);name.append(person);row.append(name);
    function cell(label,value,extra,links){const td=make('td');td.setAttribute('role','cell');const ml=make('span','mobile-label',label);ml.setAttribute('aria-hidden','true');const v=make('div','cell-value',value||'');for(const e of (Array.isArray(extra)?extra:[extra]))if(e)v.append(make('span','member-secondary',e));if(links)v.append(links);if(!v.textContent.trim()){const dash=make('span','missing-value','—');dash.setAttribute('aria-label','Not specified');v.append(dash);td.classList.add('missing-cell');}td.append(ml,v);row.append(td);}
    const country=a.dataset.country;cell('Organisation',fields.Organisation,[fields.Department,country&&!fields.Organisation?.toLowerCase().includes(country.toLowerCase())?country:'']);cell('Research project',fields.Project,a.querySelector('p')?.textContent);cell('Duration',duration(fields.Duration));cell('Profile','',null,a.querySelector('.record-links'));body.append(row);
   }table.append(body);
  }
  if(table.querySelector('[data-record]')){section.append(table);if(title==='Collaborators')root.append(section);else root.insertBefore(section,page);}
 }
 if(typeof updateNetworkMap==='function')updateNetworkMap(network);
}

function initList(){
 const root=document.querySelector('[data-directory]'); if(!root)return;
 layoutMembers(root);
 const search=root.querySelector('[data-search]'),group=root.querySelector('[data-group]');
 if(!search||!group)return;
 search.value=filterState.q; if([...group.options].some(o=>o.value===filterState.group))group.value=filterState.group; else filterState.group='';
 const records=[...root.querySelectorAll('[data-record]')], size=24;
 function apply(){const q=search.value.trim().toLocaleLowerCase(),g=group.value;const matches=records.filter(r=>(!q||r.textContent.toLocaleLowerCase().includes(q))&&(!g||r.dataset.category===g));
 const isMembers=!!root.closest('[data-sheet="members"]');const pinned=isMembers?matches.filter(r=>['Group lead','Research team','Collaborators'].includes(r.dataset.category)):[];const paged=isMembers?matches.filter(r=>!['Group lead','Research team','Collaborators'].includes(r.dataset.category)):matches;const pages=Math.max(1,Math.ceil(paged.length/size));filterState.page=Math.min(filterState.page,pages);const visible=new Set([...pinned,...paged.slice((filterState.page-1)*size,filterState.page*size)]);records.forEach(r=>r.hidden=!visible.has(r));root.querySelectorAll('.record-group, .member-subgroup').forEach(s=>{const entries=[...s.querySelectorAll('[data-record]')];s.hidden=s.dataset.resourceCategory&&!entries.length?!!q||!!g&&g!==s.dataset.resourceCategory:!entries.some(r=>!r.hidden);});
 root.querySelector('[data-count]').textContent=`${matches.length} ${matches.length===1?'entry':'entries'}`;root.querySelector('[data-no-results]').hidden=matches.length!==0;root.querySelector('[data-pagination]').hidden=pages<=1;root.querySelector('[data-page]').textContent=`${isMembers?'Other members · ':''}Page ${filterState.page} of ${pages}`;root.querySelector('[data-prev]').disabled=filterState.page===1;root.querySelector('[data-next]').disabled=filterState.page===pages;}
 function change(){filterState={q:search.value,group:group.value,page:1};apply();}
 search.addEventListener('input',change);group.addEventListener('change',change);root.querySelector('[data-prev]').addEventListener('click',()=>{filterState.page--;apply()});root.querySelector('[data-next]').addEventListener('click',()=>{filterState.page++;apply()});apply();
}
initList();
