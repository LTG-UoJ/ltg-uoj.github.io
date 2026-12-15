/* Browser-only Google Sheets data access and rendering. No backend required. */
'use strict';
window.LTGMountSheets = function () {
 const root = document.querySelector('[data-sheet]');
 if (!root) return;
 const kind = root.dataset.sheet, cfg = LTG_SHEETS[kind];
 const status = root.querySelector('.sync');
 status.setAttribute('role','status');
 const cacheKey = `ltg-members-v4:${cfg.id}:${cfg.tabs.join('|')}`;
 const text = v => String(v ?? '').trim();
 const norm = v => text(v).toLowerCase().replace(/[^a-z0-9]/g,'');
 const aliases = {
 title:'name|title|project name|project title|paper title|publication title|dataset name|tool name|model name|resource name|full name|student name|member name|collaborator name',
 description:'description|abstract|summary|overview|about|bio|research interests',category:'category|type|resource type|publication type|member type|student type|degree|programme|program',status:'status|project status|collaboration status',year:'year|publication year|date',authors:'authors|author',venue:'venue|journal|conference|publisher',role:'role|designation|position',department:'department',organisation:'organisation|organization|institution|affiliation|university',country:'country|country name',latitude:'latitude|lat',longitude:'longitude|lon|lng',language:'languages|language',modality:'type|modality|modal|media type',license:'license|licence',size:'size|dataset size',funding:'funding|funding agency|funder',duration:'duration|period',start:'start|start date|start year|from',end:'end|end date|end year|to|until|ending date|collaboration end|collaboration end date',investigators:'members|investigators|team|researchers|project lead',email:'email|email address',photo:'picture|photo|image|photo url|image url|profile photo',url:'link|url|website|profile|profile link|project link|publication link|resource link',doi:'doi|doi link',pdf:'pdf|pdf link',download:'download|download link',code:'github|repository|code|github link',demo:'demo|demo link',docs:'documentation|documentation link',scholar:'google scholar|scholar',orcid:'orcid|orcid link',bibtex:'bibtex|bibtex citation',project:'project',contributors:'contributors',apa:'publication in APA'};
 const known = new Set(Object.values(aliases).flatMap(x=>x.split('|').map(norm)));
 const val = (row,key) => (aliases[key]||key).split('|').map(k=>text(row[norm(k)])).find(Boolean)||'';
 const meaningful = v => v && !['-','–','—','0'].includes(v);
 function convert(headers, rows, tab) {
   const keys=headers.map(norm).filter(Boolean);
   if (!keys.some(k=>known.has(k)) || new Set(keys).size!==keys.length) throw new Error(`Unrecognized or duplicate headers: ${tab}`);
   return {title:tab,rows:rows.map(line=>Object.fromEntries(headers.map((h,i)=>[norm(h),text(line[i])]).filter(([k,v])=>k&&v))).filter(r=>Object.keys(r).length)};
 }
 function csvRows(s) {
   const rows=[];let row=[],field='',quoted=false;
   s=s.replace(/^\uFEFF/,'');
   for(let i=0;i<s.length;i++){let c=s[i];if(quoted){if(c==='"'&&s[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}else if(c==='"'&&!field)quoted=true;else if(c===','){row.push(field);field='';}else if(c==='\r'||c==='\n'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}
   if(quoted)throw new Error('Incomplete CSV');if(field||row.length){row.push(field);rows.push(row);}return rows;
 }
 async function getText(url){const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error(`HTTP ${r.status}`);return r.text();}
 // Published HTML sometimes supports cross-origin retrieval. Discover tab IDs only when available.
 async function publishedTabs(){
   const html=await getText(cfg.publishedUrl);const found=new Map();
   for(const m of html.matchAll(/items\s*\.\s*push\s*\(\s*\{([\s\S]*?)\}\s*\)/g)){
     const name=m[1].match(/["']?name["']?\s*:\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/), gid=m[1].match(/["']?gid["']?\s*:\s*["']?(\d+)/)||m[1].match(/[?&]gid=(\d+)/);
     if(name&&gid){let n=name[1].slice(1,-1);try{if(name[1][0]==='"')n=JSON.parse(name[1]);}catch{}found.set(n,gid[1]);}
   }
   const doc=new DOMParser().parseFromString(html,'text/html');for(const e of doc.querySelectorAll('[id^="sheet-button-"]')){const gid=e.id.match(/^sheet-button-(\d+)$/)?.[1];if(gid&&text(e.textContent))found.set(text(e.textContent),gid);}
   return found;
 }
 async function publishedCsv(tab,gid){const u=new URL(cfg.publishedUrl.replace(/\/pubhtml(?:\?.*)?$/,'/pub'));u.searchParams.set('output','csv');if(gid!=null){u.searchParams.set('gid',gid);u.searchParams.set('single','true');}const raw=await getText(u);if(/^\s*</.test(raw))throw Error('Expected CSV, received HTML');const [headers,...rows]=csvRows(raw);if(!headers)throw Error('Missing CSV headers');return convert(headers,rows,tab);}
 // Google's Visualization API supports JSONP, so the browser need not bypass CORS.
 let seq=0;
 function gviz(tab){return new Promise((resolve,reject)=>{
   const callback=`ltgSheetCallback_${Date.now()}_${++seq}`, script=document.createElement('script');let done=false;
   const finish=(err,result)=>{if(done)return;done=true;clearTimeout(timer);script.remove();delete window[callback];err?reject(err):resolve(result);};
   const timer=setTimeout(()=>finish(Error(`Timed out: ${tab}`)),15000);
   window[callback]=response=>{try{if(response.status!=='ok'||!response.table)throw Error(response.errors?.[0]?.message||`Google rejected ${tab}`);const t=response.table;finish(null,convert(t.cols.map(c=>c.label||''),t.rows.map(r=>t.cols.map((_,i)=>r.c?.[i]?.f??r.c?.[i]?.v??'')),tab));}catch(e){finish(e);}};
   const u=new URL(`https://docs.google.com/spreadsheets/d/${cfg.id}/gviz/tq`);u.searchParams.set('sheet',tab);u.searchParams.set('headers','1');u.searchParams.set('tqx',`out:json;responseHandler:${callback}`);u.searchParams.set('_ltg',Date.now());script.src=u.href;script.onerror=()=>finish(Error(`Could not load ${tab}`));document.head.append(script);
 });}
 // The new models tab is optional until it is created. A missing tab must not
 // stop the existing datasets and tools from refreshing.
 let optionalData=new Map(), optionalUnavailable=[];
 const retainedTabs=new Map(), tabStamps=new Map(); let failedTabs=[];
 if(kind==='members'){try{for(const tab of JSON.parse(document.querySelector('#ltg-members-seed').textContent))retainedTabs.set(tab.title,tab);}catch(e){console.warn('Member snapshot unavailable',e);}}

 async function pull(){
   const required=cfg.tabs, optional=cfg.optionalTabs||[], all=[...required,...optional];
   const results=await Promise.allSettled(all.map(gviz));
   let published;
   async function fallback(tab){
     if(!published)published=publishedTabs().catch(()=>new Map());
     const found=await published, gids=new Map(Object.entries(cfg.tabGids||{}));
     for(const [k,v] of found)gids.set(k,v);
     if(all.length===1&&!gids.has(tab))gids.set(tab,null);
     if(!gids.has(tab))throw Error(`Published tab unavailable: ${tab}`);
     return publishedCsv(tab,gids.get(tab));
   }
   const resolved=await Promise.allSettled(all.map((tab,i)=>results[i].status==='fulfilled'?Promise.resolve(results[i].value):fallback(tab)));
   const tabs=[];optionalUnavailable=[];failedTabs=[];
   if(kind==='members'){
     for(let i=0;i<all.length;i++){
       const name=all[i],result=resolved[i];
       if(result.status==='fulfilled'){retainedTabs.set(name,result.value);tabStamps.set(name,Date.now());}
       else {failedTabs.push(name);console.warn('LTG member tab '+name,result.reason);}
       if(retainedTabs.has(name))tabs.push(retainedTabs.get(name));
     }
     if(failedTabs.length===all.length)throw Error('All member tabs unavailable');
     return tabs;
   }
   for(let i=0;i<all.length;i++){
     const tab=all[i],r=resolved[i];
     if(required.includes(tab)){if(r.status!=='fulfilled')throw r.reason;tabs.push(r.value);}
     else if(r.status==='fulfilled'){optionalData.set(tab,r.value);tabs.push(r.value);}
     else {optionalUnavailable.push(tab);if(optionalData.has(tab))tabs.push(optionalData.get(tab));}
   }
   return tabs;
 }
 function node(tag,cls,str){const n=document.createElement(tag);if(cls)n.className=cls;if(str!==undefined)n.textContent=str;return n;}
 function safeUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}}
 function doi(value){return safeUrl(value)||(/^10\.\d{4,9}\/\S+$/.test(value)?`https://doi.org/${value}`:'');}
 function group(tab,r){const cat=val(r,'category'),s=`${cat} ${tab} ${val(r,'role')} ${r.degree||''} ${r.programme||''} ${r.program||''}`.toLowerCase();if(kind==='projects')return val(r,'status')||cat||(meaningful(val(r,'end'))?'Completed':'Ongoing');if(kind==='publications')return (`${val(r,'year')} ${val(r,'apa')} ${tab}`).match(/\b(?:19|20)\d{2}\b/)?.[0]||'Year not specified';if(kind==='resources'){const t=norm(tab);return t==='models'||t==='model'?'Models':t==='datasets'||t==='dataset'?'Datasets':t==='tools'||t==='toolssoftware'?'Tools & software':/model/.test(t)?'Models':/dataset|corpus|corpora/.test(t)?'Datasets':'Tools & software';}if(norm(tab)==='members'){const roles=[val(r,'project'),val(r,'role'),cat];return roles.some(v=>/^(?:group\s+)?(?:lead|leader|director|head)$/i.test(v.trim()))?'Group lead':'Research team';}if(norm(tab)==='collaborators')return 'Collaborators';if(/group lead|group leader|director/.test(s))return 'Group lead';if(/collaborat|advisor|adviser|partner/.test(s))return 'Collaborators';if(/\bvisit(?:ing|or|ors)?\b/.test(s))return 'Visiting students';if(/\bintern(?:s|ship|ships)?\b/.test(s))return 'Interns';if(/\bph\.?\s*d\b|doctoral|doctorate/.test(s))return 'PhD students';if(/\bm\.?\s*phil\b/.test(s))return 'MPhil students';if(/post[\s-]*grad|masters?|m\.?sc\.?\b/.test(s))return 'Postgraduate students';if(/under[\s-]*grad|bachelor/.test(s))return 'Undergraduate students';if(/student/.test(s))return 'Other students';return 'Research team';}
 const resourceColumns=['Resource','Languages','Modality','Description & details','Access'];
 function resourceRow(r,cat,title){
   const row=node('tr');row.dataset.record='';row.dataset.category=cat;row.setAttribute('role','row');
   function cell(label,tag='td'){const td=node(tag);td.setAttribute('role',tag==='th'?'rowheader':'cell');if(tag==='th')td.scope='row';else td.dataset.label=label;const value=node('div','resource-value');td.append(value);row.append(td);return value;}
   function put(v,raw){if(meaningful(raw))v.append(document.createTextNode(raw));else{const dash=node('span','missing-value','—');dash.setAttribute('aria-label','Not specified');v.append(dash);}}
   const name=cell(resourceColumns[0],'th');name.append(node('span','resource-name',title));const contributors=val(r,'contributors');if(meaningful(contributors))name.append(node('span','resource-secondary',`Contributors: ${contributors}`));
   put(cell(resourceColumns[1]),val(r,'language'));put(cell(resourceColumns[2]),val(r,'modality'));
   const description=cell(resourceColumns[3]);const desc=val(r,'description');if(meaningful(desc))description.append(node('p','resource-description',desc));
   for(const [label,key] of [['Size','size'],['Licence','license']]){const value=val(r,key);if(meaningful(value))description.append(node('span','resource-secondary',`${label}: ${value}`));}if(!description.childElementCount)put(description,'');
   const access=cell(resourceColumns[4]), links=node('div','record-links'), seen=new Set();
   for(const [label,value] of [['Access resource',val(r,'url')],['Download',val(r,'download')],['Repository',val(r,'code')],['Demo',val(r,'demo')],['Documentation',val(r,'docs')],['DOI',doi(val(r,'doi'))]]){const url=safeUrl(value);if(url&&!seen.has(url)){seen.add(url);const l=node('a','',label);l.href=url;links.append(l);}}
   if(links.childElementCount)access.append(links);else put(access,'');return row;
 }
 function resourceTable(keys,groups){
   const table=node('table','resource-table');table.setAttribute('role','table');table.setAttribute('aria-label','Research resources');
   const head=node('thead'),header=node('tr');head.setAttribute('role','rowgroup');header.setAttribute('role','row');
   for(const label of resourceColumns){const th=node('th','',label);th.scope='col';th.setAttribute('role','columnheader');header.append(th);}head.append(header);table.append(head);
   for(const title of keys){const records=groups.get(title)||[],body=node('tbody','record-group resource-section');body.dataset.resourceCategory=title;body.setAttribute('role','rowgroup');
     const heading=node('tr','resource-group-heading'),th=node('th','',title);th.scope='rowgroup';th.colSpan=5;th.setAttribute('role','rowheader');heading.append(th);body.append(heading);
     if(records.length)body.append(...records);else{const row=node('tr','resource-empty-row'),cell=node('td','resource-empty',title==='Models'&&optionalUnavailable.includes('models')?'No models available in the current listing.':'No entries listed yet.');cell.colSpan=5;row.append(cell);body.append(row);}table.append(body);
   }return table;
 }
 // Ignore repeated spreadsheet header rows, including those found in an older cache.
 function repeatedResourceHeader(r){const title=norm(val(r,'title'));if(!aliases.title.split('|').map(norm).includes(title))return false;return Object.entries(r).filter(([key,value])=>key!==''&&text(value)).filter(([key,value])=>norm(key)===norm(value)).length>=2;}
 function record(r,cat){const title=kind==='publications'?(val(r,'apa')||val(r,'title')):val(r,'title');if(!title)return null;if(kind==='resources')return resourceRow(r,cat,title);const a=node('article','record');a.dataset.record='';a.dataset.category=cat;const meta=[],links=node('div','record-links'),details=node('dl','member-details');const field=(label,k)=>{const v=val(r,k);if(meaningful(v))meta.push(`${label}: ${v}`);};const add=(label,v)=>{const url=safeUrl(v);if(url){const l=node('a','',label);l.href=url;links.append(l);}};
 if(kind==='members'){a.dataset.collaborationStatus=val(r,'status');a.dataset.end=val(r,'end');a.dataset.country=val(r,'country');a.dataset.latitude=val(r,'latitude');a.dataset.longitude=val(r,'longitude');const url=safeUrl(val(r,'photo'));if(url){const im=node('img','member-photo');im.loading='lazy';im.alt='';im.src=url;a.append(im);}const line=(label,v)=>{if(!meaningful(v))return;const row=node('div','member-field');row.append(node('dt','',label),node('dd','',v));details.append(row);};const project=val(r,'project'),marker=/^(leader|member)$/i.test(project);line('Role',val(r,'role')||(marker?(project.toLowerCase()==='leader'?'Group lead':'Research team member'):''));line('Department',val(r,'department'));line('Organisation',val(r,'organisation'));if(!marker)line('Project',project);const start=val(r,'start'),end=val(r,'end');line('Duration',val(r,'duration')||(meaningful(start)&&meaningful(end)?`${start} – ${end}`:meaningful(start)?`From ${start}`:meaningful(end)?`Until ${end}`:''));add('Profile',val(r,'url'));add('Google Scholar',val(r,'scholar'));const orcid=val(r,'orcid');add('ORCID',safeUrl(orcid)||(/^\d{4}-\d{4}-\d{4}-[\dX]{4}$/.test(orcid)?`https://orcid.org/${orcid}`:''));const email=val(r,'email');if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!/[?&#]/.test(email)){const l=node('a','',email);l.href='mailto:'+email;links.append(l);}}
 else if(kind==='publications'){meta.push(...['authors','venue','year'].map(k=>val(r,k)).filter(Boolean));field('Type','category');field('Project','project');add('DOI',doi(val(r,'doi')));add('PDF',val(r,'pdf'));add('Publication',val(r,'url'));add('Code',val(r,'code'));}
 else { [['Funding','funding'],['Period','duration'],['Start','start'],['End','end'],['Investigators','investigators'],['Status','status']].forEach(([l,k])=>field(l,k));add('Project website',val(r,'url'));add('Repository',val(r,'code'));}
 a.append(node(kind==='publications'&&val(r,'apa')?'p':'h3',kind==='publications'&&val(r,'apa')?'apa-citation':'',title));if(details.childElementCount)a.append(details);if(meta.length)a.append(node('p','meta',meta.join(' · ')));if(val(r,'description'))a.append(node('p','',val(r,'description')));if(links.childElementCount)a.append(links);if(kind==='publications'&&val(r,'bibtex')){const d=node('details'),p=node('pre','',val(r,'bibtex'));p.style.whiteSpace='pre-wrap';d.append(node('summary','','Citation'),p);a.append(d);}return a;}
 let lastRendered='';
 function render(tabs){const fingerprint=JSON.stringify([tabs,optionalUnavailable]);if(fingerprint===lastRendered)return;const groups=new Map();for(const tab of tabs)for(const [sourceOrder,r] of tab.rows.entries()){if(kind==='resources'&&repeatedResourceHeader(r))continue;if(['publish','public','published','visible','visibility'].some(k=>['no','false','0','private','draft','hidden'].includes(text(r[k]).toLowerCase())))continue;const c=group(tab.title,r),a=record(r,c);if(a){a.dataset.sourceOrder=String(sourceOrder);if(!groups.has(c))groups.set(c,[]);groups.get(c).push(a);}}
   const order=kind==='members'?["Group lead", "Research team", "PhD students", "MPhil students", "Postgraduate students", "Visiting students", "Undergraduate students", "Interns", "Other students", "Collaborators"]:kind==='resources'?['Datasets','Tools & software','Models']:[];const rank=x=>order.includes(x)?order.indexOf(x):order.length;const keys=kind==='resources'?order:[...groups.keys()].sort((a,b)=>kind==='publications'?(b==='Year not specified'?-1:a==='Year not specified'?1:b.localeCompare(a)):rank(a)-rank(b)||a.localeCompare(b));
   const old=root.querySelector('[data-directory]')||root.querySelector('.empty');const focus=document.activeElement;const focusKey=focus?.matches('[data-search]')?'[data-search]':focus?.matches('[data-group]')?'[data-group]':null;const caret=focusKey==='[data-search]'?[focus.selectionStart,focus.selectionEnd]:null;
   const d=node('div');d.dataset.directory='';d.innerHTML='<div class="controls"><label>Search<input type="search" data-search></label><label>Filter<select data-group><option value="">All</option></select></label></div><p class="count" data-count aria-live="polite"></p><p class="no-results" data-no-results hidden>No matching entries.</p><div class="pagination" data-pagination hidden><button data-prev>Previous</button><span data-page></span><button data-next>Next</button></div>';d.querySelector('[data-search]').placeholder=`Search ${kind}`;const sel=d.querySelector('[data-group]'),page=d.querySelector('[data-pagination]');for(const k of keys){const o=node('option','',k);o.value=k;sel.append(o);if(kind==='resources')continue;const section=node('section','record-group'),list=node('div','record-list '+({members:'members-grid',resources:'resource-grid',publications:'pub-list'}[kind]||''));list.append(...groups.get(k));section.append(node('h2','',k),list);d.insertBefore(section,page);}
   if(kind==='resources')d.insertBefore(resourceTable(keys,groups),page);
   if(old)old.replaceWith(d);else root.append(d);initList();if(focusKey){const next=d.querySelector(focusKey);next.focus({preventScroll:true});if(caret&&caret[0]!=null)next.setSelectionRange(...caret);}lastRendered=fingerprint;
 }
 let stamp=0, running=false, lastAttempt=0, disposed=false;
 try{const cached=JSON.parse(localStorage.getItem(cacheKey)||'null');if(cached&&Array.isArray(cached.tabs)&&Number.isFinite(cached.stamp)){for(const t of cached.tabs)if((cfg.optionalTabs||[]).includes(t.title))optionalData.set(t.title,t);if(kind==='members')for(const tab of cached.tabs){retainedTabs.set(tab.title,tab);const saved=cached.tabStamps?.[tab.title];if(Number.isFinite(saved))tabStamps.set(tab.title,saved);}render(cached.tabs);stamp=cached.stamp;status.textContent=`Cached research listings · last retrieved ${new Date(stamp).toLocaleString()}`;}}catch{}
 const refreshButton=document.querySelector('#ltg-member-refresh');
 function describeTabs(){return cfg.tabs.map(name=>{const tab=retainedTabs.get(name),stamp=tabStamps.get(name);return `${name}: ${tab?.rows.length??0} rows (${failedTabs.includes(name)?'retained; fetch failed':stamp?'live':'initial'})`;}).join(' · ');}
 async function refresh(){if(running||disposed)return;running=true;lastAttempt=Date.now();if(refreshButton){refreshButton.disabled=true;refreshButton.textContent='Refreshing…';status.textContent='Retrieving members from Google Sheets…';}try{const tabs=await pull();if(disposed)return;render(tabs);stamp=Date.now();try{localStorage.setItem(cacheKey,JSON.stringify({tabs,stamp,tabStamps:Object.fromEntries(tabStamps)}));}catch{}status.textContent=kind==='members'?`${failedTabs.length?'Partial Google Sheets refresh':'Google Sheets updated'} · ${new Date(stamp).toLocaleString()} · ${describeTabs()}`:`Google Sheets · last retrieved ${new Date(stamp).toLocaleString()}`+(optionalUnavailable.length?` · ${optionalUnavailable.join(', ')} tab unavailable; previous entries retained`:'');}catch(e){console.warn('LTG Google Sheets refresh failed:',e);status.textContent=kind==='members'?`Live refresh unavailable · showing saved listings · ${describeTabs()}`:stamp?`Live refresh unavailable · showing data retrieved ${new Date(stamp).toLocaleString()}`:'Live refresh unavailable · showing initial research listings';}finally{running=false;if(refreshButton){refreshButton.disabled=false;refreshButton.textContent='Refresh members';}}}
 refreshButton?.addEventListener('click',refresh);
 const onVisibility=()=>{if(!document.hidden&&Date.now()-lastAttempt>=LTG_REFRESH_MS)refresh();};refresh();const interval=setInterval(refresh,LTG_REFRESH_MS);document.addEventListener('visibilitychange',onVisibility);window.addEventListener('online',refresh);return ()=>{disposed=true;clearInterval(interval);document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('online',refresh);};
};
if(!window.LTG_SHEETS_MANUAL_MOUNT)window.LTGMountSheets();
