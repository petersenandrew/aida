// Production-shaped input boundary. The host obtains facts and selects approved cards.
const allowedTypes=new Set(['info','list','metric','checklist','tracker','calendar']);
const categories=new Set(['background','clinical','care','education','discharge','updates']);
export function validateSidebarData(payload){
 if(!payload||!payload.patient||!['id','name','mrn'].every(k=>typeof payload.patient[k]==='string'&&payload.patient[k]))throw Error('patient requires id, name and mrn');
 if(!Array.isArray(payload.stages)||!payload.stages.length)throw Error('stages requires source snapshots');
 const stage=payload.stage??0;if(!Number.isInteger(stage)||!payload.stages[stage])throw Error('Invalid stage index');
 if(!['overview','discharge'].includes(payload.context))throw Error('Invalid information context');
 const records=new Map();payload.stages.forEach((s,index)=>{if(typeof s.label!=='string'||!Array.isArray(s.records))throw Error('Each stage requires label and records');for(const r of s.records){if(typeof r.id!=='string'||!r.id||records.has(r.id)||typeof r.label!=='string'||typeof r.value!=='string')throw Error('Source records require unique id, label and value');if(index<=stage)records.set(r.id,{...r,stage:index});}});
 function card(input){
  if(!input||typeof input.id!=='string'||!input.id||typeof input.title!=='string'||!allowedTypes.has(input.type)||!categories.has(input.category)||!Array.isArray(input.sourceIds)||!input.sourceIds.length)throw Error('Invalid approved card definition');
  const sourceIds=[...new Set(input.sourceIds)];if(sourceIds.some(id=>!records.has(id)))throw Error('Card cites unavailable or future source records');
  const c={...input,sourceIds,records:sourceIds.map(id=>records.get(id))};
  const cited=id=>sourceIds.includes(id)&&records.has(id);
  if(c.rows&&(!Array.isArray(c.rows)||c.rows.some(r=>!cited(r.sourceId))))throw Error('Rows require cited sourceId values');
  if(c.items&&(!Array.isArray(c.items)||c.items.some(item=>!cited(item.sourceId))))throw Error('List items require cited sourceId values');
  if(c.listItems&&(!Array.isArray(c.listItems)||c.listItems.some(item=>!cited(item.sourceId))))throw Error('List section items require cited sourceId values');
  if(c.listRecords){if(!Array.isArray(c.listRecords)||c.listRecords.some(r=>!cited(r.id)))throw Error('List sections require cited source records');c.listRecords=c.listRecords.map(r=>records.get(r.id));}
  if(c.type==='tracker'&&(!Array.isArray(c.nodes)||!c.nodes.length||c.nodes.some(n=>!cited(n.sourceId)||!['completed','in-progress','pending'].includes(n.status))))throw Error('Tracker requires source-backed nodes and explicit states');
  if(c.events&&(!Array.isArray(c.events)||c.events.some(event=>!cited(event.sourceId))))throw Error('Calendar events require cited sourceId values');
  if(c.type==='checklist'){if(!Array.isArray(c.tasks))throw Error('Checklist requires tasks');c.tasks=c.tasks.map(t=>{const source=records.get(t.sourceId);if(!source||!sourceIds.includes(t.sourceId)||typeof t.title!=='string'||typeof t.done!=='boolean')throw Error('Task requires a cited source, title and boolean state');return {...t,source};});}
  if(c.type==='metric'&&(!Array.isArray(c.metrics)||c.metrics.some(m=>!Array.isArray(m.series)||m.series.some(p=>!records.has(p.id)))))throw Error('Metrics require source-backed series');
  return c;
 }
 if(!Array.isArray(payload.cards))throw Error('cards must be supplied by the host selector');
 const cards=payload.cards.map(card);if(new Set(cards.map(c=>c.id)).size!==cards.length)throw Error('Card IDs must be unique');
 const optionalCards=(payload.optionalCards||[]).map(card);
 return {patient:{...payload.patient,stages:payload.stages.map((s,index)=>({...s,index,records:s.records.map(r=>({...r,stage:index}))}))},stage,context:payload.context,cards,optionalCards};
}
