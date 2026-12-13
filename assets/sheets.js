/* Browser-only Google Sheets data access and rendering. No backend required. */
'use strict';
(() => {
 const root = document.querySelector('[data-sheet]');
 if (!root) return;
 const kind = root.dataset.sheet, cfg = LTG_SHEETS[kind];
 const status = root.querySelector('.sync');
 status.setAttribute('role','status');
 const cacheKey = `ltg-sheets-v3:${cfg.id}:${cfg.tabs.join('|')}`;
 const text = v => String(v ?? '').trim();
 const norm = v => text(v).toLowerCase().replace(/[^a-z0-9]/g,'');
 const aliases = {
 title:'name|title|project name|project title|paper title|publication title|dataset name|tool name|resource name|full name|student name|member name|collaborator name',
 description:'description|abstract|summary|overview|about|bio|research interests',category:'category|type|resource type|publication type|member type|student type|degree|programme|program',status:'status|project status',year:'year|publication year|date',authors:'authors|author',venue:'venue|journal|conference|publisher',role:'role|designation|position',department:'department',organisation:'organisation|organization|institution|affiliation|university',country:'country|country name',latitude:'latitude|lat',longitude:'longitude|lon|lng',language:'language|languages',license:'license|licence',size:'size|dataset size',funding:'funding|funding agency|funder',duration:'duration|period',start:'start|start date|start year|from',end:'end|end date|end year|to',investigators:'members|investigators|team|researchers|project lead',email:'email|email address',photo:'picture|photo|image|photo url|image url|profile photo',url:'link|url|website|profile|profile link|project link|publication link|resource link',doi:'doi|doi link',pdf:'pdf|pdf link',download:'download|download link',code:'github|repository|code|github link',demo:'demo|demo link',docs:'documentation|documentation link',scholar:'google scholar|scholar',orcid:'orcid|orcid link',bibtex:'bibtex|bibtex citation',project:'project',contributors:'contributors',apa:'publication in APA'};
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
 async function pull(){
   // Start the direct named-tab queries immediately. If any fail, try the published exports.
   const direct=Promise.all(cfg.tabs.map(gviz));
   try{return await direct;}catch(first){const found=await publishedTabs().catch(()=>new Map());const tabs=new Map(Object.entries(cfg.tabGids||{}));for(const [k,v] of found)tabs.set(k,v);if(cfg.tabs.length===1&&!tabs.has(cfg.tabs[0]))tabs.set(cfg.tabs[0],null);if(cfg.tabs.some(t=>!tabs.has(t)))throw first;return Promise.all([...tabs].map(([t,g])=>publishedCsv(t,g)));}
 }
 function node(tag,cls,str){const n=document.createElement(tag);if(cls)n.className=cls;if(str!==undefined)n.textContent=str;return n;}
 function safeUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}}
 function doi(value){return safeUrl(value)||(/^10\.\d{4,9}\/\S+$/.test(value)?`https://doi.org/${value}`:'');}
 function group(tab,r){const cat=val(r,'category'),s=`${cat} ${tab} ${val(r,'role')} ${r.degree||''} ${r.programme||''} ${r.program||''}`.toLowerCase();if(kind==='projects')return val(r,'status')||cat||(meaningful(val(r,'end'))?'Completed':'Ongoing');if(kind==='publications')return (`${val(r,'year')} ${val(r,'apa')} ${tab}`).match(/\b(?:19|20)\d{2}\b/)?.[0]||'Year not specified';if(kind==='resources')return /dataset|corpus|corpora|data set/.test(s)?'Datasets':/tool|software|model|application/.test(s)?'Tools & software':cat||tab;if(/group lead|group leader|director/.test(s)||(tab.toLowerCase()==='members'&&val(r,'project').toLowerCase()==='leader'))return 'Group lead';if(/collaborat|advisor|adviser|partner/.test(s))return 'Collaborators';if(/\bvisit(?:ing|or|ors)?\b/.test(s))return 'Visiting students';if(/\bintern(?:s|ship|ships)?\b/.test(s))return 'Interns';if(/\bph\.?\s*d\b|doctoral|doctorate/.test(s))return 'PhD students';if(/\bm\.?\s*phil\b/.test(s))return 'MPhil students';if(/post[\s-]*grad|masters?|m\.?sc\.?\b/.test(s))return 'Postgraduate students';if(/under[\s-]*grad|bachelor/.test(s))return 'Undergraduate students';if(/student/.test(s))return 'Other students';return 'Research team';}
 function record(r,cat){const title=kind==='publications'?(val(r,'apa')||val(r,'title')):val(r,'title');if(!title)return null;const a=node('article','record');a.dataset.record='';a.dataset.category=cat;const meta=[],links=node('div','record-links'),details=node('dl','member-details');const field=(label,k)=>{const v=val(r,k);if(meaningful(v))meta.push(`${label}: ${v}`);};const add=(label,v)=>{const url=safeUrl(v);if(url){const l=node('a','',label);l.href=url;links.append(l);}};
 if(kind==='members'){a.dataset.country=val(r,'country');a.dataset.latitude=val(r,'latitude');a.dataset.longitude=val(r,'longitude');const url=safeUrl(val(r,'photo'));if(url){const im=node('img','member-photo');im.loading='lazy';im.alt='';im.src=url;a.append(im);}const line=(label,v)=>{if(!meaningful(v))return;const row=node('div','member-field');row.append(node('dt','',label),node('dd','',v));details.append(row);};const project=val(r,'project'),marker=/^(leader|member)$/i.test(project);line('Role',val(r,'role')||(marker?(project.toLowerCase()==='leader'?'Group lead':'Research team member'):''));line('Department',val(r,'department'));line('Organisation',val(r,'organisation'));if(!marker)line('Project',project);const start=val(r,'start'),end=val(r,'end');line('Duration',val(r,'duration')||(meaningful(start)&&meaningful(end)?`${start} – ${end}`:meaningful(start)?`From ${start}`:meaningful(end)?`Until ${end}`:''));add('Profile',val(r,'url'));add('Google Scholar',val(r,'scholar'));const orcid=val(r,'orcid');add('ORCID',safeUrl(orcid)||(/^\d{4}-\d{4}-\d{4}-[\dX]{4}$/.test(orcid)?`https://orcid.org/${orcid}`:''));const email=val(r,'email');if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!/[?&#]/.test(email)){const l=node('a','',email);l.href='mailto:'+email;links.append(l);}}
 else if(kind==='publications'){meta.push(...['authors','venue','year'].map(k=>val(r,k)).filter(Boolean));field('Type','category');field('Project','project');add('DOI',doi(val(r,'doi')));add('PDF',val(r,'pdf'));add('Publication',val(r,'url'));add('Code',val(r,'code'));}
 else if(kind==='resources'){[['Language','language'],['Size','size'],['Licence','license'],['Contributors','contributors']].forEach(([l,k])=>field(l,k));[['Access resource','url'],['Download','download'],['Repository','code'],['Demo','demo'],['Documentation','docs']].forEach(([l,k])=>add(l,val(r,k)));add('DOI',doi(val(r,'doi')));}
 else { [['Funding','funding'],['Period','duration'],['Start','start'],['End','end'],['Investigators','investigators'],['Status','status']].forEach(([l,k])=>field(l,k));add('Project website',val(r,'url'));add('Repository',val(r,'code'));}
 a.append(node(kind==='publications'&&val(r,'apa')?'p':'h3',kind==='publications'&&val(r,'apa')?'apa-citation':'',title));if(details.childElementCount)a.append(details);if(meta.length)a.append(node('p','meta',meta.join(' · ')));if(val(r,'description'))a.append(node('p','',val(r,'description')));if(links.childElementCount)a.append(links);if(kind==='publications'&&val(r,'bibtex')){const d=node('details'),p=node('pre','',val(r,'bibtex'));p.style.whiteSpace='pre-wrap';d.append(node('summary','','Citation'),p);a.append(d);}return a;}
 let lastRendered='';
 function render(tabs){const fingerprint=JSON.stringify(tabs);if(fingerprint===lastRendered)return;const groups=new Map();for(const tab of tabs)for(const r of tab.rows){if(['publish','public','published','visible','visibility'].some(k=>['no','false','0','private','draft','hidden'].includes(text(r[k]).toLowerCase())))continue;const c=group(tab.title,r),a=record(r,c);if(a){if(!groups.has(c))groups.set(c,[]);groups.get(c).push(a);}}
   const order=kind==='members'?["Group lead", "Research team", "PhD students", "MPhil students", "Postgraduate students", "Visiting students", "Undergraduate students", "Interns", "Other students", "Collaborators"]:kind==='resources'?['Datasets','Tools & software']:[];const rank=x=>order.includes(x)?order.indexOf(x):order.length;const keys=[...groups.keys()].sort((a,b)=>kind==='publications'?(b==='Year not specified'?-1:a==='Year not specified'?1:b.localeCompare(a)):rank(a)-rank(b)||a.localeCompare(b));
   const old=root.querySelector('[data-directory]')||root.querySelector('.empty');const focus=document.activeElement;const focusKey=focus?.matches('[data-search]')?'[data-search]':focus?.matches('[data-group]')?'[data-group]':null;const caret=focusKey==='[data-search]'?[focus.selectionStart,focus.selectionEnd]:null;
   const d=node('div');d.dataset.directory='';d.innerHTML='<div class="controls"><label>Search<input type="search" data-search></label><label>Filter<select data-group><option value="">All</option></select></label></div><p class="count" data-count aria-live="polite"></p><p class="no-results" data-no-results hidden>No matching entries.</p><div class="pagination" data-pagination hidden><button data-prev>Previous</button><span data-page></span><button data-next>Next</button></div>';d.querySelector('[data-search]').placeholder=`Search ${kind}`;const sel=d.querySelector('[data-group]'),page=d.querySelector('[data-pagination]');for(const k of keys){const o=node('option','',k);o.value=k;sel.append(o);const section=node('section','record-group'),list=node('div','record-list '+({members:'members-grid',resources:'resource-grid',publications:'pub-list'}[kind]||''));list.append(...groups.get(k));section.append(node('h2','',k),list);d.insertBefore(section,page);}
   if(old)old.replaceWith(d);else root.append(d);initList();if(focusKey){const next=d.querySelector(focusKey);next.focus({preventScroll:true});if(caret&&caret[0]!=null)next.setSelectionRange(...caret);}lastRendered=fingerprint;
 }
 let stamp=0, running=false, lastAttempt=0;
 try{const cached=JSON.parse(localStorage.getItem(cacheKey)||'null');if(cached&&Array.isArray(cached.tabs)&&Number.isFinite(cached.stamp)){render(cached.tabs);stamp=cached.stamp;status.textContent=`Cached research listings · last retrieved ${new Date(stamp).toLocaleString()}`;}}catch{}
 async function refresh(){if(running)return;running=true;lastAttempt=Date.now();try{const tabs=await pull();render(tabs);stamp=Date.now();try{localStorage.setItem(cacheKey,JSON.stringify({tabs,stamp}));}catch{}status.textContent=`Google Sheets · last retrieved ${new Date(stamp).toLocaleString()}`;}catch(e){console.warn('LTG Google Sheets refresh failed:',e);status.textContent=stamp?`Live refresh unavailable · showing data retrieved ${new Date(stamp).toLocaleString()}`:'Live refresh unavailable · showing initial research listings';}finally{running=false;}}
 refresh();setInterval(refresh,LTG_REFRESH_MS);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastAttempt>=LTG_REFRESH_MS)refresh();});window.addEventListener('online',refresh);
})();
