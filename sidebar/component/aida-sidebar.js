import {featureAssets,sidebarShell} from './shell.js';
import {infoRows,listItems} from './presentation.js';
import {chartReadings,canExpand,lineSegments} from './chart.js';
import {changedFields,mergeFields} from './updates.js';
import {sourceGroups} from './sources.js';
import {validateSidebarData} from './data-contract.js';
const CATEGORIES={"background": {"label": "Patient Background", "ink": "#DE4690", "glow": "#FFE5F3", "edge": ["#FED5E9", "#E38AB5"]}, "clinical": {"label": "Clinical Status & Safety", "ink": "#175190", "glow": "#D5E9FF", "edge": ["#C9E4FF", "#7BB3EC"]}, "care": {"label": "Treatment & Care", "ink": "#566B32", "glow": "#E5F8BF", "edge": ["#BBD684", "#92B544"]}, "education": {"label": "Education & Support", "ink": "#B65537", "glow": "#FFE9D7", "edge": ["#FEBE91", "#EF8E4A"]}, "discharge": {"label": "Discharge & Coordination", "ink": "#7500C0", "glow": "#E6DCFF", "edge": ["#C2A3FF", "#746299"]}, "updates": {"label": "Updates & Changes", "ink": "#D49900", "glow": "#FFF9B4"}};
/* aida: a card's 1px top edge in its category colours: darkest about 65% across, through the light tone,
   fading out to nothing at both sides, as in the design mock. (The spec's Figma stops, -240.07%, 94.64%
   and 240.07%, draw a near-solid line in CSS.) */
const edge=cat=>cat.edge?`;--edge:linear-gradient(to right,${cat.edge[0]}00 0%,${cat.edge[0]} 35%,${cat.edge[1]} 65%,${cat.edge[0]} 85%,${cat.edge[0]}00 100%)`:'';
const loadedFonts=new Map();
async function loadFonts(base){
 const key=base.href;if(loadedFonts.has(key))return loadedFonts.get(key);
 const promise=Promise.all([['Rajdhani','Bold',700],['Rajdhani','SemiBold',600],['Barlow','Regular',400],['Barlow','Medium',500],['Barlow','Bold',700],['BarlowCondensed','Regular',400],['BarlowCondensed','Medium',500],['BarlowCondensed','SemiBold',600],['BarlowCondensed','Bold',700]].map(async([family,file,weight])=>{const face=new FontFace('AidaPanel'+family,`url("${new URL('assets/'+family+'-'+file+'.ttf',base)}")`,{weight:String(weight)});await face.load();document.fonts.add(face);}));loadedFonts.set(key,promise);return promise;
}
/** Mount only the sidebar. Supply real records and approved card inputs through setData/load. */
export async function mountAidaSidebar(container,options={}){
 if(!(container instanceof HTMLElement))throw Error('Provide an HTMLElement container');
 const base=new URL(options.assetBase||'./',import.meta.url);
 const fetchText=async name=>{const r=await fetch(new URL(name,base));if(!r.ok)throw Error('Could not load aida asset '+name);return r.text();};
 const [manifest,baseCSS,shellCSS]=await Promise.all([fetchText('reference/asset-manifest.json').then(JSON.parse),fetchText('styles.css'),fetchText('sidebar-features.css'),loadFonts(base)]);
 const host=document.createElement('div');host.className='aida-sidebar-component';host.style.cssText='display:block;position:relative;width:100%;height:100%;min-height:0;contain:layout style;';container.append(host);
 const root=host.attachShadow({mode:'open'}),events=new AbortController(),listeners=new Set();
 let destroyed=false,requestAbort=null,currentRequest=0,toastTimer;/* aida: whether the running composition stacked a flat view, to restore it on cancel */let flatBeforeCompose=false,frozenBeforeCompose=false;
 const normalizeCSS=css=>css.replace(/url\(['"]?(\.\.?\/[^)'"\s]+)['"]?\)/g,(_,path)=>`url("${new URL(path,base)}")`).replace(/:root/g,':host').replace(/(?<![\/\w-])Rajdhani(?![-\w])/g,'AidaPanelRajdhani').replace(/(?<![\/\w-])Barlow(?![-\w])/g,'AidaPanelBarlow').replace(/(?<![\/\w-])BarlowCondensed(?![-\w])/g,'AidaPanelBarlowCondensed');
 const style=document.createElement('style');style.textContent=normalizeCSS(baseCSS+'\n'+shellCSS)+`\n:host{display:block;font:400 16px/normal AidaPanelBarlow,sans-serif;color:#2a2a2a}.embedded-sidebar{height:100%;width:100%;position:relative;overflow:hidden}.embedded-sidebar .shell-sidebar{position:absolute;inset:0;height:100%;width:100%;margin:0;border-radius:0}.embedded-sidebar #toast{position:absolute}.empty-context{padding:24px;color:#656262;font-size:14px}.embedded-sidebar dialog{position:absolute;max-height:calc(100% - 40px);width:calc(100% - 32px);margin:auto;z-index:20}.task[aria-busy=true]{opacity:.6;cursor:progress}`;root.append(style);
 const surface=document.createElement('section');surface.className='embedded-sidebar';surface.innerHTML='<div id="app"></div><dialog id="dialog" aria-label="Source records"></dialog><div id="toast" role="status" aria-live="polite"></div>';root.append(surface);
 const $=selector=>root.querySelector(selector),e=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const categories=CATEGORIES,asset=(node,name)=>{const entry=manifest[node+'-'+name];if(!entry)throw Error('Missing aida asset '+node+'-'+name);return new URL('assets/'+entry.file,base).href;};
 const icons={updatedNode:asset('405-1778','imgGroup7'),checked:asset('363-8580','imgProperty1Checked'),empty:asset('363-8580','imgProperty1No'),bullet:asset('363-9014','imgFrame170'),arrow:asset('363-8580','imgFrame143'),expand:asset('363-9127','imgEvaExpandFill'),ornament:asset('363-9127','imgGroup9'),complete:asset('363-9589','imgGroup'),tick:asset('363-9589','imgFrame84'),current:asset('363-9589','imgGroup2'),pending:asset('363-9589','imgGroup3'),/* aida: Eva Icons collapse-fill, the counterpart of the expand icon */collapse:new URL('assets/eva-collapse-fill.svg',base).href};
 const state={patient:{id:'',name:'',mrn:'',stages:[{label:'',records:[]}]},stage:0,shownStage:0,context:'overview',shownContext:'overview',cards:[],flags:{},hidden:[],extra:[],checks:{},frozen:false,stacked:false,expanded:[],menu:null,chart:{},dates:{},events:[],sidebarOpen:true,sidebarSelected:true,tagUpdated:false,stageNotice:null,regenerating:false,regenerationDone:false,regenerationStep:'',addOpen:false,addSelection:[],addOptions:[],externalOptions:[],tab:null,raw:null,optionalTopics:[],notFound:[],addPending:false,addAbort:null,addingTopics:[],loading:null,retrievalItems:[],retrievalStep:'',drag:null,normalHeights:{},updates:{},summaryIds:[],simulationRecords:[],detached:false,/* aida */versions:{},asOf:'',ownTasks:{},dataStale:false,composedTab:null};
 /* aida: screenshot build: the loading bar stays on screen */state.showProgress=Boolean(options.showProgress);
 const snapshot=(patient,index)=>patient.stages.slice(0,index+1).flatMap(s=>s.records);

let rendering=false;
const date=s=>s?new Date(s+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}):'Date not supplied';
function notify(t){$('#toast').textContent=t;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3300);}
function log(t){state.events.unshift({text:t,time:new Date().toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'})});}
function flag(id){return state.flags[id]||{};}
function sorted(){const base=state.cards.filter(c=>!state.hidden.some(h=>h.id===c.id)).map((c,i)=>({c,i})).sort((a,b)=>(flag(a.c.id).lock?0:flag(a.c.id).pin?1:2)-(flag(b.c.id).lock?0:flag(b.c.id).pin?1:2)||a.i-b.i).map(x=>x.c);/* aida: the summary lists the updates not yet read on cards still shown, and goes once none is left */const changes=state.summaryIds.map(id=>state.updates[id]).filter(x=>x&&!x.summaryVisited&&state.cards.some(c=>c.id===x.cardId)&&!state.hidden.some(c=>c.id===x.cardId));if(changes.length&&!state.hidden.some(c=>c.id==='update-summary')){const records=changes.flatMap(x=>x.records);base.unshift({id:'update-summary',title:'Updates Summary',category:'updates',type:'summary',records,sourceIds:records.map(r=>r.id),entries:changes});}return base;}
function recordDate(c){/* aida: undated records (an open task) are skipped; sort() would put them last */return [...new Set([...c.records,...(state.updates[c.id]?.records||[])].map(r=>r.timestamp||r.date).filter(Boolean))].sort().at(-1);}
function stamp(value){if(!value)return '';if(value.includes('T'))return new Date(value).toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});return date(value);}
function recordChange(card,description,records,fields={}){/* aida: no yellow tag while aida is the tab being looked at */if(!(state.sidebarOpen&&state.sidebarSelected))state.tagUpdated=true;const previous=state.updates[card.id];state.updates[card.id]={title:card.title,cardId:card.id,description,records,fields:mergeFields(previous?.read?{}:previous?.fields,fields),version:(previous?.version||0)+1,read:false,summaryVisited:false,reviewVersion:null};state.flags[card.id]={...flag(card.id),updated:true};const pending=Object.values(state.updates).filter(x=>!x.summaryVisited).map(x=>x.cardId);if(pending.length>1)state.summaryIds=pending;}
function startReview(id){const update=state.updates[id];if(update&&!update.read)update.reviewVersion=update.version;}
// aida: an update the nurse has seen: its card loses the update marking and leaves the Updates Summary
function markRead(id){const update=state.updates[id];if(!update||update.read)return;update.read=true;update.reviewVersion=null;update.summaryVisited=true;state.flags[id]={...flag(id),updated:false};if(state.summaryIds.every(key=>!state.updates[key]||state.updates[key].summaryVisited))state.summaryIds=[];log('Reviewed updates in '+update.title);}
function finishReview(id){const update=state.updates[id];if(!update||update.read||update.reviewVersion!==update.version)return;update.read=true;update.reviewVersion=null;state.flags[id]={...flag(id),updated:false};log('Reviewed updates in '+update.title);render();}

function changed(c,kind,key){return !state.updates[c.id]?.read&&(state.updates[c.id]?.fields?.[kind]?.includes(key)||false);}
function toggleOpen(id){const closing=state.expanded.includes(id);state.expanded=closing?state.expanded.filter(x=>x!==id):[...state.expanded,id];state.menu=null;if(closing)finishReview(id);else startReview(id);}
function taskState(t){return state.checks[t.id]??{done:t.done,local:false};}
const stageAssets=[1,2,3,4].map(n=>asset('258-2966','imgProperty1Stage'+n));
const actionAssets={dots:asset('363-9982','imgMageDotsHorizontalSquareFill'),close:asset('363-9984','imgCooliconsDiamondCloseFillRound'),pin:asset('363-9984','imgFrame192'),lock:asset('363-9984','imgFrame191'),remove:asset('363-9984','imgFrame190')};
const loadingAssets={stage:asset('346-6413','imgFrame140'),check:asset('346-6413','imgAkarIconsCheck'),spinner:asset('346-6413','imgFrame214'),large:asset('346-6424','imgEllipse26'),small:asset('346-6425','imgEllipse27')};
const shellAssets=featureAssets(asset);
const img=(url,cls='')=>`<img class="${cls}" src="${url}" alt="" draggable="false">`;
function ring(tasks){const n=tasks.length,done=tasks.filter(t=>taskState(t).done).length,C=226.2;return `<div class="ring" aria-label="${done} of ${n} tasks complete"><svg viewBox="0 0 82 82" aria-hidden="true"><circle cx="41" cy="41" r="36" fill="none" stroke="#c2a3ff" stroke-width="6"/><circle cx="41" cy="41" r="36" fill="none" stroke="#7500c0" stroke-width="6" stroke-dasharray="${C*(done/n||0)} ${C}" stroke-linecap="round"/></svg><span class="ring-label"><strong>${done}</strong> / ${n}</span></div>`;}
function tasks(c){return `<div class="task-section">Tasks</div><div class="tasks">${c.tasks.map(t=>{const x=taskState(t);return `<button class="task ${x.done?'done':''} ${changed(c,'tasks',t.title)?'field-updated':''}" data-action="check" data-card="${e(c.id)}" data-id="${e(t.id)}" role="checkbox" aria-checked="${x.done}">${img(x.done?icons.checked:icons.empty,'task-icon')}<span class="task-main"><span class="task-title">${e(t.title)}</span>${changed(c,'tasks',t.title)?'<span class="task-update-label">Updated</span>':''}${/* aida: only a done task has a time */!x.done?'':x.local?`<span class="task-time">${e(x.at)}</span>`:`<span class="task-time">${date(t.source.date)}</span>`}</span></button>`;}).join('')}</div>`;}
function info(c){const listIDs=new Set((c.listRecords||[]).map(r=>r.id));const rows=c.rows||infoRows(c.records.filter(r=>!listIDs.has(r.id)));const fields=rows.map(r=>`<div class="info-row ${changed(c,'rows',r.label)?'field-updated':''}"><span class="label">${e(r.label)}</span><span class="value">${e(r.value)}${r.status?`<span class="status row-status ${/pending/i.test(r.status)?'pending':'complete'}">${e(r.status)}</span>`:''}</span></div>`).join('');return fields+(c.listRecords?.length?`<div class="result-findings">${lists({...c,records:c.listRecords,items:c.listItems})}</div>`:'');}
function lists(c){return `<div class="list-items">${(c.items||listItems(c.records)).map(item=>`<div class="list-item ${changed(c,'list',item.title)?'field-updated':''}">${img(icons.bullet,'list-bullet')}<div class="list-item-content"><div class="list-heading">${e(item.title)}</div>${item.detail?`<div class="list-detail" title="${e(item.detail)}">${e(item.detail)}</div>`:''}<div class="record-date">${stamp(item.date)}</div></div></div>`).join('')}</div>`;}
function summaries(c){return (c.entries||[]).map(entry=>`<div class="summary-item"><p>${e(entry.description)}</p><button class="summary-target" data-action="jump-card" data-card="${e(entry.cardId)}">${e(entry.title)} →</button></div>`).join('');}
function metrics(c){const items=c.metrics||[];const selected=items.find(m=>m.key===state.chart[c.id]);const i=selected&&canExpand(selected)?items.indexOf(selected):-1;let begin=-1,end=-1;if(i>=0){const row=Math.floor(i/2);begin=row===Math.floor((items.length-1)/2)&&items.length%4!==0?Math.max(0,(row-1)*2):Math.floor(i/4)*4;end=Math.min(items.length,begin+4);}
 return `<div class="metric-grid">${items.map((m,j)=>{if(j===begin)return chart(c,items[i]);if(j>begin&&j<end)return '';const expandable=canExpand(m),tag=expandable?'button':'div';return `<${tag} class="metric-tile ${changed(c,'metrics',m.key)?'field-updated':''} ${expandable?'expandable':'static-metric'}" ${expandable?`data-action="chart" data-card="${e(c.id)}" data-id="${m.key}" aria-label="Expand ${e(m.label)} chart"`:''}>${expandable?img(icons.expand,'expand-icon'):''}<div class="metric-number">${e(m.value)} <small>${e(m.unit)}</small></div><div class="metric-label">${e(m.label)}<span class="metric-date">${date(m.date)}${m.time?' · '+m.time:''}</span></div><span class="metric-ornament">${img(icons.ornament)}</span></${tag}>`;}).join('')}</div>`;
}
function chart(c,m){const readings=chartReadings(m),valid=readings.filter(p=>p.numbers);const values=valid.flatMap(p=>p.numbers);const low=Math.min(...values),high=Math.max(...values),pad=Math.max((high-low)*.2,m.key==='temperature'?.5:1),min=low-pad,max=high+pad;const start=valid[0].at,end=valid.at(-1).at;const x=at=>end===start?195:42+(at-start)/(end-start)*300,y=v=>148-(v-min)/(max-min)*112;const ticks=Array.from({length:4},(_,j)=>min+(max-min)*j/3);const colors=['#7500c0','#c2a3ff'];const series=Array.from({length:m.key==='bp'?2:1},(_,column)=>lineSegments(readings,column).map(segment=>`${segment.length>1?`<path class="chart-line" d="${segment.map((p,i)=>(i?'L':'M')+x(p.at)+','+y(p.value)).join(' ')}" fill="none" stroke="${colors[column]}" stroke-width="2"/>`:''}${segment.map(p=>`<circle class="chart-dots" tabindex="0" cx="${x(p.at)}" cy="${y(p.value)}" r="3.5" fill="${colors[column]}" stroke="white" stroke-width="1"><title>${date(p.record.date)}${p.record.time?' '+p.record.time:''}: ${e(p.value)} ${e(m.unit)}</title></circle>`).join('')}`).join('')).join('');const labels=valid.length<=4?valid:[valid[0],valid[Math.floor(valid.length/2)],valid.at(-1)];
 const svg=`<svg viewBox="0 0 380 180" role="img" aria-label="${e(m.label)} recorded trend"><text x="5" y="16">${e(m.unit)}</text>${ticks.map(v=>`<line x1="40" x2="350" y1="${y(v)}" y2="${y(v)}" stroke="#efefef"/><text x="4" y="${y(v)+4}">${v.toFixed(m.key==='temperature'?1:0)}</text>`).join('')}${series}${labels.map(p=>`<text x="${x(p.at)}" y="174" text-anchor="middle">${date(p.date)}</text>`).join('')}</svg>`;
 return `<div class="chart-tile ${changed(c,'metrics',m.key)?'field-updated':''}"><div class="chart-heading"><div><div class="metric-number">${e(m.value)}<small>${e(m.unit)}</small></div><span class="metric-date">${date(m.date)}${m.time?' · '+m.time:''}</span></div><button data-action="chart" data-card="${e(c.id)}" data-id="${m.key}" aria-label="Collapse chart">${img(icons.collapse,'expand-icon')}</button></div><div class="chart-title">${e(m.label)} · trend</div>${svg}</div>`;
}
function tracker(c){const nodes=c.nodes||[];return `<div class="tracker" data-tracker><div class="tracker-track">${nodes.map((n,i)=>{const past=n.status==='completed',current=n.status==='in-progress';return `<div class="tracker-node ${past?'complete':current?'current':'pending'}"><div class="node-top"><div class="node-line"></div><div class="node-circle">${img(past?icons.complete:current?icons.current:icons.pending)}${past?img(icons.tick,'tick'):`<span>${i+1}</span>`}</div></div><div class="node-label">${e(n.label)}</div><div class="node-state">${e(n.statusLabel||(past?'Completed':current?'In progress':'Not Started'))}</div>${n.date?`<div class="node-date">${stamp(n.date)}</div>`:''}</div>`;}).join('')}</div></div>`;}
function calendar(c){const events=c.events||[];const chosen=state.dates[c.id]||events[0]?.date||state.patient.stages[state.shownStage].date;if(!chosen)return '<p class="calendar-events">Not found</p>';const base=new Date(chosen+'T12:00:00');base.setDate(base.getDate()-3);return `<div class="calendar-month"><span>${new Date(chosen+'T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'})}</span></div><div class="calendar-strip">${Array.from({length:7},(_,i)=>{const d=new Date(base);d.setDate(d.getDate()+i);const iso=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return `<button class="calendar-pill ${iso===chosen?'selected':''} ${events.some(event=>event.date===iso)?'has-event':''}" data-action="date" data-card="${e(c.id)}" data-id="${iso}" aria-label="${iso}"><span class="event-dot"></span><span class="date-inner"><b>${d.getDate()}</b><small>${d.toLocaleDateString('en-US',{weekday:'short'}).slice(0,1)}</small></span></button>`;}).join('')}</div><div class="calendar-events">${events.filter(event=>event.date===chosen).map(event=>`<p>${e(event.title)}${event.status?` <span class="status">${e(event.status)}</span>`:''}</p>`).join('')||'No event recorded for this date.'}</div>`;}
function sourceHTML(c){return `<span class="source-sentence">Source: ${sourceGroups(c,state.updates[c.id]?.records).map((group,index)=>`<button class="source-link" data-action="source" data-card="${e(c.id)}" data-source-index="${index}">${e(group.label)}</button>`).join(', ')} <span class="source-arrow" aria-hidden="true">${img(icons.arrow)}</span></span>`;}
function cardHTML(c){const cat=categories[c.category],f=flag(c.id),locked=f.lock||f.pin,closed=state.stacked&&!state.expanded.includes(c.id);const active=f.lock?'lock':f.pin?'pin':null;return `<article class="card ${state.expanded.includes(c.id)?'expanded':''} ${c.type==='checklist'?'checklist-card':''} ${cornerCard===c.id?'corner-in':''} ${state.menu===c.id?'menu-open':''} ${f.updated||c.type==='summary'?'is-updated':''}" style="--ink:${cat.ink};--glow:${cat.glow}${edge(cat)};--rest-height:${state.normalHeights[c.id]||400}px" data-card-id="${e(c.id)}" draggable="${!locked&&c.type!=='summary'}" tabindex="0" aria-label="${e(c.title)}"><div class="card-header"><div class="heading-block"><span class="category">${cat.label}</span>${/* aida: the timestamp sits right of the title, except on a checklist, whose progress ring has that side */(title=>c.type==='checklist'?title:`<div class="title-row">${title}</div>`)(`<h3>${e(c.title)}</h3>${closed?'':`<p class="timestamp">${stamp(recordDate(c))}</p>`}`)}</div>${c.type==='checklist'&&!closed?ring(c.tasks):''}${closed&&!active?'':`<button class="action-trigger ${active?'persistent action-'+active:''} ${state.menu===c.id?'open':''}" data-action="${active||'menu'}" data-card="${e(c.id)}" aria-label="${active?(active==='lock'?'Unlock':'Unpin')+' '+e(c.title):'Actions for '+e(c.title)}" aria-expanded="${state.menu===c.id}">${img(active?actionAssets[active]:state.menu===c.id?actionAssets.close:actionAssets.dots)}</button>`}</div>${state.menu===c.id&&!active&&!closed?`<div class="radial-actions"><button class="pin" data-action="pin" data-card="${e(c.id)}" aria-label="Pin card">${img(actionAssets.pin)}</button><button class="lock" data-action="lock" data-card="${e(c.id)}" aria-label="Lock card">${img(actionAssets.lock)}</button><button class="remove" data-action="remove" data-card="${e(c.id)}" aria-label="Remove card">${img(actionAssets.remove)}</button></div>`:''}${closed?'':`<div class="card-body">${({checklist:tasks,info,list:lists,summary:summaries,metric:metrics,tracker,calendar}[c.type])(c)}</div><footer class="card-footer">${sourceHTML(c)}</footer>`}</article>`;}
function sidebarHTML(){return sidebarShell(state,{e,img,asset:shellAssets,stageAssets,loadingAssets,cardHTML,sorted,retrievalHTML,stamp,date});}

function retrievalRows(){return state.retrievalItems.map(item=>`<div class="retrieval-row ${item.state}" data-topic="${e(item.topic)}"><span class="retrieval-topic">${item.state==='done'?img(loadingAssets.check,'retrieval-check'):item.state==='active'?img(loadingAssets.spinner,'retrieval-spinner'):'<span class="retrieval-wait"></span>'}<span>${e(item.topic)}</span></span><span class="retrieval-result">${item.state==='done'?e(item.result):item.state==='active'?e(item.activeResult||'Retrieving...'):'Waiting'}</span></div>`).join('');}
function retrievalHTML(){return `<section class="retrieval-screen" aria-label="Retrieving patient records"><div class="loading-orbits" aria-hidden="true"><div class="large-orb">${img(loadingAssets.large)}</div><div class="orb-track"><div class="small-orb">${img(loadingAssets.small)}</div></div></div><div class="retrieval-caption" role="status"><h3>Retrieving patient records</h3><p class="retrieval-subtitle">${e(state.retrievalStep)}</p></div><div class="retrieval-list">${retrievalRows()}</div></section>`;}

function bindDrag(){
 const eligible=id=>!state.regenerating&&id&&state.cards.some(c=>c.id===id)&&!flag(id).pin&&!flag(id).lock;
 let saved=null;
 const finish=()=>{if(!saved)return;state.ignoreClickUntil=Date.now()+250;state.drag=null;saved=null;render();};
 root.querySelectorAll('.card[draggable=true]').forEach(el=>{
  el.addEventListener('dragstart',ev=>{
   if(state.regenerating||ev.target.closest('button,a,input')){ev.preventDefault();return;}
   state.drag=el.dataset.cardId;state.menu=null;saved={};
   ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain',state.drag);
   root.querySelectorAll('.card').forEach(c=>{if(!state.stacked||c.classList.contains('expanded'))state.normalHeights[c.dataset.cardId]=c.offsetHeight;});
   // Keep the native drag source in the DOM while temporarily folding the other cards.
   const list=$('.card-list');list.classList.add('stacked','drag-sorting');
   root.querySelectorAll('.card').forEach(c=>{c.classList.toggle('dragging',c===el);c.classList.remove('expanded');});
  });
  el.addEventListener('dragover',ev=>{if(!eligible(state.drag))return;ev.preventDefault();ev.dataTransfer.dropEffect='move';el.classList.add('drag-over');});
  el.addEventListener('dragleave',()=>el.classList.remove('drag-over'));
  el.addEventListener('drop',ev=>{
   ev.preventDefault();const target=el.dataset.cardId,id=state.drag;
   if(!eligible(id)||!eligible(target)||target===id){finish();return;}
   const bounds=el.getBoundingClientRect(),after=ev.clientY>bounds.y+bounds.height/2;
   const card=state.cards.find(c=>c.id===id);state.cards=state.cards.filter(c=>c.id!==id);
   state.cards.splice(state.cards.findIndex(c=>c.id===target)+(after?1:0),0,card);
   log('Reordered '+card.title);finish();
  });
  el.addEventListener('dragend',finish);
 });
}

function publicState(){return {patientId:state.patient.id,context:state.context,shownContext:state.shownContext,stage:state.stage,shownStage:state.shownStage,open:state.sidebarOpen,selected:state.sidebarSelected,updated:state.tagUpdated,frozen:state.frozen,stacked:state.stacked,loading:Boolean(state.loading),cardIds:sorted().map(c=>c.id)};}
function emit(){if(destroyed)return;const value=publicState();options.onState?.(value);for(const callback of listeners)callback(value);host.dispatchEvent(new CustomEvent('aida-state',{detail:value,bubbles:true,composed:true}));}
function report(error){if(destroyed)return;options.onError?.(error);host.dispatchEvent(new CustomEvent('aida-error',{detail:{message:error.message},bubbles:true,composed:true}));notify(error.message);}
function render(preserve=true){if(destroyed)return;host.style.display=state.sidebarOpen?'block':'none';rendering=true;const scroll=preserve?$('.card-scroll')?.scrollTop||0:0,addScroll=$('.add-options')?.scrollTop||0;
 if(state.stageNotice)state.stageNotice.glowStartedAt??=performance.now();
 $('#app').innerHTML=!state.patient.id&&!state.loading?'<p class="empty-context" role="status">Select a patient to view aida.</p>':sidebarHTML();
 if($('.card-scroll'))$('.card-scroll').scrollTop=scroll;if($('.add-options'))$('.add-options').scrollTop=addScroll;
 root.querySelectorAll('[data-tracker]').forEach(t=>{const active=t.querySelector('.current');if(active)t.scrollLeft=active.offsetLeft-t.offsetLeft-t.clientWidth/2+60;});
 root.querySelectorAll('.card').forEach(c=>{if(!state.stacked||c.classList.contains('expanded'))state.normalHeights[c.dataset.cardId]=c.offsetHeight;});bindDrag();rendering=false;emit();watchReads();}
/* aida: an updated card is read once it has been on screen for a moment, or scrolled past: its
   marking fades, then clears. Only while aida is shown and settled. */
const READ_AFTER=2500,READ_FADE=900;let readObserver=null;const readTimers=new Map(),readVisible=new Set();
function stopReads(){readObserver?.disconnect();readObserver=null;for(const timer of readTimers.values())clearTimeout(timer);readTimers.clear();readVisible.clear();}
function acknowledge(id){clearTimeout(readTimers.get(id));readTimers.set(id,'done');const card=root.querySelector(`.card[data-card-id="${CSS.escape(id)}"]`);const finish=()=>{readTimers.delete(id);if(destroyed||!state.updates[id]||state.updates[id].read)return;markRead(id);render();};if(card&&!matchMedia('(prefers-reduced-motion: reduce)').matches){card.classList.add('update-fading');setTimeout(finish,READ_FADE);}else finish();}
function watchReads(){readObserver?.disconnect();readObserver=null;const scroller=$('.card-scroll');if(destroyed||!scroller||!state.sidebarOpen||!state.sidebarSelected||state.loading||state.regenerating||state.addOpen){stopReads();return;}
 readObserver=new IntersectionObserver(entries=>{for(const entry of entries){const id=entry.target.dataset.cardId,update=state.updates[id];if(!update||update.read||readTimers.get(id)==='done')continue;
  const shown=entry.intersectionRatio>=.6||entry.intersectionRect.height>=scroller.clientHeight*.6;
  if(shown){if(!readTimers.has(id))readTimers.set(id,setTimeout(()=>acknowledge(id),READ_AFTER));}else{clearTimeout(readTimers.get(id));readTimers.delete(id);}
  if(entry.isIntersecting)readVisible.add(id);else{if(readVisible.has(id)&&entry.rootBounds&&entry.boundingClientRect.bottom<=entry.rootBounds.top+1)acknowledge(id);readVisible.delete(id);}}},{root:scroller,threshold:[0,.6,1]});
 root.querySelectorAll('.card.is-updated:not([data-card-id="update-summary"])').forEach(card=>readObserver.observe(card));}
function installData(payload,{track=true}={}){
 const data=validateSidebarData(payload),same=state.patient.id===data.patient.id;
 if(same&&state.cards.some(c=>flag(c.id).lock&&!data.cards.some(next=>next.id===c.id)))throw Error('Composition must retain locked cards');
 const old=new Map(state.cards.map(c=>[c.id,c]));
 if(!same){state.flags={};state.hidden=[];state.extra=[];state.checks={};state.updates={};state.summaryIds=[];state.expanded=[];state.chart={};state.dates={};state.frozen=false;state.stageNotice=null;state.stacked=false;state.tagUpdated=false;state.simulationRecords=[];state.versions={};state.asOf='';state.ownTasks={};state.dataStale=false;}
 if(same&&data.context===state.shownContext&&!state.regenerating){const incoming=new Map(data.cards.map(c=>[c.id,c]));data.cards=[...state.cards.filter(c=>incoming.has(c.id)).map(c=>incoming.get(c.id)),...data.cards.filter(c=>!old.has(c.id))];}
 // aida: keep the composition as supplied, so Add Card can merge cards into it
 state.raw=payload;state.optionalTopics=Array.isArray(payload.optionalTopics)?payload.optionalTopics:[];if(!same)state.notFound=[];
 state.patient=data.patient;state.stage=state.shownStage=data.stage;state.context=state.shownContext=data.context;state.cards=data.cards;state.externalOptions=data.optionalCards;
 /* aida: only real EHR changes are updates. A record changed when its version differs from the one
    last seen, or, never seen before, when it was charted after the previous payload's chart time. A
    task the nurse ticked here or in the EHR is their own action, not news, while it still reads that way. */
 const records=new Map(data.patient.stages.flatMap(s=>s.records).map(r=>[r.id,r])),taskDone=new Map(data.cards.flatMap(c=>c.tasks||[]).map(t=>[t.sourceId,t.done]));
 for(const [id,done] of taskDone){if(state.checks[id]&&state.checks[id].done!==done)delete state.checks[id];if(id in state.ownTasks&&state.ownTasks[id]!==done)delete state.ownTasks[id];}
 const isChanged=id=>{const r=records.get(id);if(!r||(id in state.ownTasks&&state.ownTasks[id]===taskDone.get(id)))return false;return id in state.versions?state.versions[id]!==r.version:Boolean(state.asOf&&(r.timestamp||r.date||'')>state.asOf);};
 if(same&&track)for(const card of data.cards){const fields=changedFields(card,isChanged);if(Object.values(fields).some(a=>a.length))recordChange(card,`${card.title} has updated information.`,card.records.filter(r=>isChanged(r.id)),fields);}
 for(const r of records.values())state.versions[r.id]=r.version;if(typeof payload.asOf==='string'&&payload.asOf>state.asOf)state.asOf=payload.asOf;
}
function showDialog(title,body){const d=$('#dialog');d.innerHTML=`<div class="dialog-head"><h2>${e(title)}</h2><button data-action="close-dialog" aria-label="Close dialog">×</button></div>${body}`;if(!d.open)d.show();}
function showSource(card,group){if(options.onSourceNavigate&&group){Promise.resolve().then(()=>options.onSourceNavigate({patientId:state.patient.id,title:group.label,sourceKey:group.key,recordIds:group.records.map(r=>r.id)})).catch(report);return;}showDialog('Source records',`<p class="dialog-sub">${e(state.patient.name)} · ${e(card.title)}</p>${card.records.map(r=>`<div class="source-record"><b>${e(r.label)}</b><p>${e(r.value)}${r.detail?' · '+e(r.detail):''}</p><small>${e(r.id)}${r.timestamp||r.date?' · '+stamp(r.timestamp||r.date):''}</small></div>`).join('')}`);}
function showAdd(){if(state.loading||state.regenerating)return;
 // aida: optional topics are written on demand through requestCards; Not found stays visible and unavailable
 state.addOptions=typeof options.requestCards==='function'?state.optionalTopics.map(o=>({topic:o.topic,records:o.available&&!state.notFound.includes(o.topic)?[o]:[],exists:false})):state.externalOptions.map(card=>({topic:card.title,card,records:card.records,exists:sorted().some(c=>c.id===card.id)}));state.addSelection=[];state.addOpen=true;state.menu=null;render();}
function closeAdd(){state.addOpen=false;state.addSelection=[];render();$('.shell-footer [data-action=add]')?.focus({preventScroll:true});}
async function applyAdd(){
 if(state.addPending)return;
 for(const key of state.addSelection){if(key.startsWith('restore:')){const id=key.slice(8),card=state.hidden.find(c=>c.id===id);state.hidden=state.hidden.filter(c=>c.id!==id);if(card&&!state.cards.some(c=>c.id===id))state.cards.push(card);}else{const option=state.addOptions[+key.slice(6)];if(option?.card&&!option.exists&&!state.cards.some(c=>c.id===option.card.id)){state.cards.push(option.card);state.extra.push(option.card.id);}}}
 // aida: topics go to the host, which writes source-backed cards for them; an existing card it extends is updated, not duplicated.
 // The overlay closes at once and the cards are written in the background, with a Cancel in the pending strip.
 const topics=state.addSelection.filter(key=>key.startsWith('topic:')).map(key=>state.addOptions[+key.slice(6)]).filter(o=>o&&!o.card).map(o=>o.topic);
 closeAdd();
 if(!topics.length||typeof options.requestCards!=='function')return;
 const abort=new AbortController(),patientId=state.patient.id;
 state.addPending=true;state.addAbort=abort;state.addingTopics=topics;render();
 try{
  const result=await options.requestCards({patientId,context:state.shownContext,tab:state.tab,stage:state.shownStage,topics,existingCards:sorted().filter(c=>c.type!=='summary').map(c=>({id:c.id,title:c.title,about:c.about||c.title})),signal:abort.signal});
  if(abort.signal.aborted||destroyed||state.patient.id!==patientId)return;
  const notFound=Array.isArray(result?.notFound)?result.notFound:[];state.notFound=[...new Set([...state.notFound,...notFound])];
  const incoming=Array.isArray(result?.cards)?result.cards:[];
  if(incoming.length){const raw=state.raw,records=new Map(raw.stages[raw.stage].records.map(r=>[r.id,r]));for(const r of result.records||[])records.set(r.id,r);
   installData({...raw,stages:raw.stages.map((s,i)=>i===raw.stage?{...s,records:[...records.values()]}:s),cards:[...raw.cards.map(c=>incoming.find(n=>n.id===c.id)||c),...incoming.filter(n=>!raw.cards.some(c=>c.id===n.id))]});
   for(const card of incoming){state.hidden=state.hidden.filter(c=>c.id!==card.id);if(!state.extra.includes(card.id))state.extra.push(card.id);}}
  if(notFound.length)notify(`No source-backed information found for ${notFound.join(', ')}.`);
 }catch(error){if(!abort.signal.aborted&&!destroyed)report(error);}
 finally{if(state.addAbort===abort){state.addPending=false;state.addAbort=null;state.addingTopics=[];render();}}
}
// aida: stops writing Add Card cards; nothing from the request is applied
function cancelAdd(quiet=false){if(!state.addAbort)return;state.addAbort.abort();state.addPending=false;state.addAbort=null;state.addingTopics=[];if(!quiet){notify('Adding cards cancelled.');render();}}
function toggleFlag(id,key){state.flags[id]={...flag(id),[key]:!flag(id)[key]};state.menu=null;render();}
const MOTION={notice:260,stack:380,progress:300,complete:650};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function animateShell(element,frames,duration=MOTION.stack){if(!element||matchMedia('(prefers-reduced-motion: reduce)').matches)return;await element.animate(frames,{duration,easing:'cubic-bezier(.2,.7,.2,1)'}).finished.catch(()=>{});}
async function retractNotice(){const wrapper=$('.notice-wrapper');if(wrapper?.offsetHeight)await animateShell(wrapper,[{height:wrapper.offsetHeight+'px'},{height:'0px'}],MOTION.notice);}
async function changeStackMode(next){const before=new Map([...root.querySelectorAll('.card')].map(c=>[c.dataset.cardId,c.offsetHeight]));state.stacked=next;state.expanded=[];state.menu=null;render();await Promise.all([...root.querySelectorAll('.card')].map(c=>animateShell(c,[{height:(before.get(c.dataset.cardId)||c.offsetHeight)+'px'},{height:c.offsetHeight+'px'}])));}
function progress(status){if(destroyed)return;/* aida: the detected care stage, shown in the header as soon as it is known, before the cards */if(status&&Number.isInteger(status.stage)){const label=$('.care-stage'),dots=$('.stage-dots');if(label){label.textContent=String(status.label);label.classList.remove('identifying');}if(dots){dots.setAttribute('aria-label',`Stage ${status.stage+1} of ${stageAssets.length}`);const image=dots.querySelector('img');if(image)image.src=stageAssets[Math.min(status.stage,stageAssets.length-1)];}return;}if(typeof status==='string')state.retrievalStep=state.regenerationStep=status;else if(status){if(status.message)state.retrievalStep=state.regenerationStep=String(status.message);if(Array.isArray(status.items))state.retrievalItems=status.items;}const subtitle=$('.regeneration-subtitle')||$('.retrieval-subtitle');if(subtitle)subtitle.textContent=state.regenerationStep||state.retrievalStep;const list=$('.retrieval-list');if(list)list.innerHTML=retrievalRows();}
async function compose({initial=false,request={}}={}){
 if(state.regenerating||state.loading)return;
 if(typeof options.composeSidebar!=='function')throw Error('Connect composeSidebar to your EHR data and selection service');
 cancelAdd(true);/* aida */const token=++currentRequest,restoreFlat=!state.stacked,wasFrozen=state.frozen,composingTab=state.tab;requestAbort=new AbortController();flatBeforeCompose=restoreFlat;/* aida: regenerating releases Freeze, shown as soon as it starts; a failure or cancel restores it */frozenBeforeCompose=wasFrozen;state.frozen=false;
 state.loading=initial?'retrieve':'regenerate';state.regenerating=!initial;state.regenerationDone=false;state.addOpen=false;state.menu=null;
 try{
  if(!initial){await retractNotice();if(token!==currentRequest)return;state.stageNotice=null;}
  state.retrievalStep=state.regenerationStep='Retrieving patient records ...';render(false);
  if(!initial){await animateShell($('.regeneration-region'),[{height:'0px',opacity:0},{height:'86px',opacity:1}],MOTION.progress);await changeStackMode(true);}
  const payload=await options.composeSidebar({patientId:state.patient.id,context:state.context,stage:state.stage,lockedCardIds:state.cards.filter(c=>flag(c.id).lock).map(c=>c.id),optionalCardIds:[...state.extra],/* aida: */tab:state.tab,initial,removedCardIds:state.hidden.map(c=>c.id),lockedCards:state.cards.filter(c=>flag(c.id).lock).map(c=>({id:c.id,title:c.title,about:c.about||c.title})),...request},{signal:requestAbort.signal,report:progress});
  if(destroyed||token!==currentRequest)return;
  installData(payload);/* aida */state.composedTab=composingTab;state.dataStale=false;state.loading=initial?null:'regenerate';state.regenerating=!initial;state.regenerationDone=true;state.regenerationStep='Information organized. Sidebar ready.';render(false);
  if(!initial){await pause(MOTION.complete);if(destroyed||token!==currentRequest)return;await animateShell($('.regeneration-region'),[{height:'86px',opacity:1},{height:'0px',opacity:0}],MOTION.progress);}
  if(destroyed||token!==currentRequest)return;state.loading=null;state.regenerating=false;state.frozen=false;render(false);if(!initial&&restoreFlat)await changeStackMode(false);
 }catch(error){if(destroyed||token!==currentRequest)return;state.loading=null;state.regenerating=false;state.frozen=wasFrozen;render();report(error);throw error;}
}
async function changeTask(card,id){const task=card.tasks.find(t=>t.id===id),old=taskState(task),detail={patientId:state.patient.id,cardId:card.id,taskId:id,sourceRecordId:task.source.id,done:!old.done};
 /* aida: a tick still being saved takes no second click */if(state.checks[id]?.pending)return;
 host.dispatchEvent(new CustomEvent('aida-checklist-request',{detail,bubbles:true,composed:true}));
 if(typeof options.onChecklistChange!=='function'){notify('Awaiting EHR acknowledgement.');return;}
 /* aida: the tick shows at once with its time on the chart's clock, and goes back if the EHR refuses the change */const previous={check:state.checks[id],own:state.ownTasks[id],hadOwn:id in state.ownTasks};state.checks[id]={done:detail.done,local:true,pending:true,at:stamp(state.asOf||new Date().toISOString())};state.ownTasks[id]=detail.done;render();
 const restore=()=>{if(previous.check)state.checks[id]=previous.check;else delete state.checks[id];if(previous.hadOwn)state.ownTasks[id]=previous.own;else delete state.ownTasks[id];};
 try{const result=await options.onChecklistChange(detail);if(!result||typeof result.done!=='boolean')throw Error('EHR acknowledgement must include a boolean done state');if(destroyed||state.patient.id!==detail.patientId)return;state.checks[id]={done:result.done,local:true,origin:result.origin||null,at:result.timestamp?stamp(result.timestamp):''};/* aida: the nurse's own check is not an update */state.ownTasks[id]=result.done;render();}catch(error){if(!destroyed&&state.patient.id===detail.patientId){restore();render();report(Error(`Couldn't save "${task.title}", so it was undone: ${error.message}`));}}
}
function listen(type,handler,extra={}){root.addEventListener(type,handler,{...extra,signal:events.signal});}
document.addEventListener('pointerdown',ev=>{if(state.addOpen&&!ev.composedPath().includes(host))closeAdd();},{signal:events.signal});/* aida */
/* aida: the checklist's corner under the pointer (its progress ring, the actions button or the open
   menu) is kept here and drawn as .corner-in, so a re-render keeps the actions showing there */
let cornerCard=null;
function pointAt(id){if(id===cornerCard)return;root.querySelector(`.card[data-card-id="${CSS.escape(cornerCard||'')}"]`)?.classList.remove('corner-in');cornerCard=id;if(id)root.querySelector(`.card[data-card-id="${CSS.escape(id)}"]`)?.classList.add('corner-in');}
listen('pointerover',ev=>pointAt(ev.target.closest?.('.checklist-card .ring,.checklist-card .action-trigger,.checklist-card .radial-actions')?.closest('.card')?.dataset.cardId??null));
listen('pointerleave',()=>pointAt(null));
listen('click',ev=>{const card=ev.target.closest('.card');if(!card||state.drag||state.regenerating||state.addOpen)return;const action=ev.target.closest('[data-action]')?.dataset.action;if(['menu','pin','lock','remove'].includes(action))return;if(!state.stacked||state.expanded.includes(card.dataset.cardId))startReview(card.dataset.cardId);},{capture:true});
listen('pointerout',ev=>{if(state.drag||rendering||state.regenerating||state.addOpen)return;const card=ev.target.closest?.('.card'),next=ev.relatedTarget?.closest?.('.card');if(card?.isConnected&&card.dataset.cardId!==next?.dataset.cardId)finishReview(card.dataset.cardId);});
listen('focusout',ev=>{if(state.drag||rendering||state.regenerating||state.addOpen)return;const card=ev.target.closest?.('.card'),next=ev.relatedTarget?.closest?.('.card');if(card?.isConnected&&card.dataset.cardId!==next?.dataset.cardId)finishReview(card.dataset.cardId);});
listen('pointermove',ev=>{if(state.drag||rendering||state.regenerating||state.addOpen)return;const id=ev.target.closest('.card')?.dataset.cardId;for(const [key,update] of Object.entries(state.updates))if(key!==id&&!update.read&&update.reviewVersion===update.version)finishReview(key);});
listen('click',async ev=>{try{/* aida: a click outside the Add panel closes it */if(state.addOpen&&!ev.target.closest('.add-panel')&&!ev.target.closest('[data-action=add]')){closeAdd();if(ev.target.closest('.add-overlay'))return;}const button=ev.target.closest('[data-action]');if(!button){const c=ev.target.closest('.card');if(c&&state.stacked&&!state.regenerating&&!state.addOpen&&!ev.target.closest('.card-body,.card-footer')&&Date.now()>(state.ignoreClickUntil||0)){toggleOpen(c.dataset.cardId);render();}return;}
 const action=button.dataset.action,id=button.dataset.id,card=sorted().find(c=>c.id===button.dataset.card);
 if(action==='close-dialog'){$('#dialog').close();return;}if(action==='cancel-add'){cancelAdd();return;}if(state.regenerating||state.loading)return;
 if(action==='menu'){state.menu=state.menu===card.id?null:card.id;render();}
 else if(action==='pin'||action==='lock')toggleFlag(card.id,action);
 else if(action==='remove'){state.hidden.push(card);state.menu=null;render();}
 else if(action==='add')state.addOpen?closeAdd():showAdd();
 else if(action==='close-add')closeAdd();
 else if(action==='apply-add')applyAdd();
 else if(action==='add-source')showSource({title:'Available information',records:state.addOptions.flatMap(o=>o.records)});
 else if(action==='source'){const group=sourceGroups(card,state.updates[card.id]?.records)[+button.dataset.sourceIndex];if(group)showSource({...card,title:group.label,records:group.records},group);}
 else if(action==='check')await changeTask(card,id);
 else if(action==='chart'){if(canExpand(card.metrics.find(m=>m.key===id))){state.chart[card.id]=state.chart[card.id]===id?null:id;render();}}
 else if(action==='date'){state.dates[card.id]=id;render();}
 else if(action==='stack')await changeStackMode(!state.stacked);
 else if(action==='freeze'){/* aida: Unfreeze asks only about a new care stage; a tab or chart change while frozen regenerates, and nothing changed just unfreezes */if(state.frozen){if(state.stage!==state.shownStage){state.stageNotice={kind:'unfreeze',target:state.stage};render();}else if(state.dataStale||state.context!==state.shownContext||JSON.stringify(state.tab)!==JSON.stringify(state.composedTab))await compose();else{state.frozen=false;render();}}else{await retractNotice();state.stageNotice=null;state.frozen=true;state.addOpen=false;render();}}
 else if(action==='keep-freeze'){await retractNotice();state.stageNotice=null;state.frozen=true;render();}
 else if(action==='confirm-stage')await compose();
 else if(action==='jump-card'){/* aida: by the link's own card id; a card no longer shown just has its update read */const target_id=button.dataset.card;markRead(target_id);state.menu=null;if(!state.cards.some(c=>c.id===target_id)||state.hidden.some(c=>c.id===target_id)){render();return;}if(state.stacked&&!state.expanded.includes(target_id))state.expanded.push(target_id);render();const target=root.querySelector(`[data-card-id="${CSS.escape(target_id)}"]`);target?.scrollIntoView({behavior:'smooth',block:'center'});target?.focus({preventScroll:true});}
 }catch(error){report(error);}});
listen('change',ev=>{if(!ev.target.matches('[data-add-key]'))return;const key=ev.target.dataset.addKey;state.addSelection=ev.target.checked?[...new Set([...state.addSelection,key])]:state.addSelection.filter(k=>k!==key);ev.target.parentElement.querySelector('.choice-image img').src=ev.target.checked?shellAssets.checked:shellAssets.empty;$('.add-submit').disabled=!state.addSelection.length;});
listen('keydown',ev=>{if(ev.key==='Escape'&&state.addOpen){closeAdd();return;}if(ev.key==='Escape'&&$('#dialog').open){$('#dialog').close();return;}if(ev.key==='Escape'&&state.menu){state.menu=null;render();}if(['Enter',' '].includes(ev.key)&&ev.target.matches('.card')&&state.stacked&&!state.regenerating&&!state.addOpen){ev.preventDefault();toggleOpen(ev.target.dataset.cardId);render();}});
const controller={
 setData(payload){if(state.loading||state.regenerating){++currentRequest;requestAbort?.abort();state.loading=null;state.regenerating=false;}installData(payload);render(false);},
 load(request={}){const next=request.patientId||state.patient.id,previous=state.patient.id||state.requestPatientId;if(next&&previous&&next!==previous){++currentRequest;requestAbort?.abort();/* aida: the previous patient's Add Card stops too */cancelAdd(true);state.patient={id:'',name:'',mrn:'',stages:[{label:'',records:[]}]};state.stage=state.shownStage=0;state.cards=[];state.flags={};state.hidden=[];state.extra=[];state.checks={};state.updates={};state.summaryIds=[];state.expanded=[];state.chart={};state.dates={};state.frozen=false;state.stageNotice=null;state.stacked=false;state.menu=null;state.addOpen=false;state.loading=null;state.regenerating=false;state.tagUpdated=false;state.externalOptions=[];state.simulationRecords=[];/* aida */state.versions={};state.asOf='';state.ownTasks={};state.dataStale=false;state.composedTab=null;state.sidebarOpen=true;state.sidebarSelected=true;}state.requestPatientId=next;/* aida: */if(request.tab)state.tab=request.tab;if(request.context)state.context=request.context;return compose({initial:!state.patient.id,request});},
 async setContext(context,tab=state.tab){if(!['overview','discharge'].includes(context))throw Error('Unknown information context');if(state.loading||state.regenerating)throw Error('Wait for the current request');
 // aida: any EHR tab change regenerates (Freeze holds it), not only a change of information context
 const sameTab=JSON.stringify(tab)===JSON.stringify(state.tab);if(context===state.context&&sameTab)return;state.context=context;state.tab=tab;if(state.frozen){emit();return;}await compose();},
 proposeStage(index){if(!Number.isInteger(index)||!state.patient.stages[index])throw Error('Unknown proposed stage');if(state.loading||state.regenerating)throw Error('Wait for the current request');state.stage=index;/* aida: proposing the shown stage withdraws an earlier proposal */if(index===state.shownStage)state.stageNotice=null;else if(!state.frozen)state.stageNotice={kind:'stage',target:index};render();},
 // aida: a task the nurse changed in the EHR itself; shown as their action, not as an update
 setTask(taskId,done,timestamp){state.checks[taskId]={done:Boolean(done),local:true,origin:'EHR',at:timestamp?stamp(timestamp):''};state.ownTasks[taskId]=Boolean(done);render();},
 // aida: the chart changed while frozen; Unfreeze regenerates instead of only releasing Freeze
 markStale(){state.dataStale=true;},
 // aida: stops a running composition, keeping the cards shown before it, so a hidden sidebar composes nothing
 cancel(){if(!state.loading&&!state.regenerating)return false;++currentRequest;requestAbort?.abort();if(state.regenerating&&flatBeforeCompose){state.stacked=false;state.expanded=[];}state.frozen=frozenBeforeCompose;state.loading=null;state.regenerating=false;render(false);return true;},
 open(){state.sidebarOpen=true;state.sidebarSelected=true;state.tagUpdated=false;render();},close(){state.sidebarOpen=false;state.sidebarSelected=false;render();},
 setActive(active){state.sidebarSelected=Boolean(active);/* aida: selecting aida clears the yellow tag, as opening it does */if(active)state.tagUpdated=false;emit();watchReads();},getState:publicState,getCards:()=>structuredClone(sorted()),
 subscribe(callback){listeners.add(callback);callback(publicState());return()=>listeners.delete(callback);},
 destroy(){if(destroyed)return;destroyed=true;stopReads();++currentRequest;requestAbort?.abort();events.abort();clearTimeout(toastTimer);listeners.clear();host.remove();}
};
render(false);return controller;
}
