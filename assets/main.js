'use strict';
const menu=document.querySelector('.menu'), nav=document.querySelector('nav');
menu?.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});
let filterState={q:'',group:'',page:1};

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
  if(!groups.has(cat))groups.set(cat,[]);groups.get(cat).push({a,cat,fields});
  network.push({category:cat,organisation:fields.Organisation,country:a.dataset.country,latitude:a.dataset.latitude,longitude:a.dataset.longitude});
 }
 sections.forEach(s=>s.remove());const page=root.querySelector('[data-pagination]'),select=root.querySelector('[data-group]');select.replaceChildren(new Option('All',''));
 const specs=[['Research Team',['Group lead','Research team']],['Research Students & Visitors',['PhD students','MPhil students','Postgraduate students','Visiting students']],['Interns & Undergraduate Students',['Interns','Undergraduate students','Other students']],['Collaborators',['Collaborators']]];
 for(const [title,categories] of specs){
  const section=make('section','record-group member-section');section.append(make('h2','member-section-title',title));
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
  if(table.querySelector('[data-record]')){section.append(table);root.insertBefore(section,page);}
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
 const pages=Math.max(1,Math.ceil(matches.length/size));filterState.page=Math.min(filterState.page,pages);const visible=new Set(matches.slice((filterState.page-1)*size,filterState.page*size));records.forEach(r=>r.hidden=!visible.has(r));root.querySelectorAll('.record-group, .member-subgroup').forEach(s=>{const entries=[...s.querySelectorAll('[data-record]')];s.hidden=s.dataset.resourceCategory&&!entries.length?!!q||!!g&&g!==s.dataset.resourceCategory:!entries.some(r=>!r.hidden);});
 root.querySelector('[data-count]').textContent=`${matches.length} ${matches.length===1?'entry':'entries'}`;root.querySelector('[data-no-results]').hidden=matches.length!==0;root.querySelector('[data-pagination]').hidden=pages<=1;root.querySelector('[data-page]').textContent=`Page ${filterState.page} of ${pages}`;root.querySelector('[data-prev]').disabled=filterState.page===1;root.querySelector('[data-next]').disabled=filterState.page===pages;}
 function change(){filterState={q:search.value,group:group.value,page:1};apply();}
 search.addEventListener('input',change);group.addEventListener('change',change);root.querySelector('[data-prev]').addEventListener('click',()=>{filterState.page--;apply()});root.querySelector('[data-next]').addEventListener('click',()=>{filterState.page++;apply()});apply();
}
initList();
