// aida: a field is changed when the EHR record it cites changed, not when a card is merely written
// differently or starts showing information that was already in the chart. isChanged(recordId) decides.
import {infoRows,listItems} from './presentation.js';
export function changedFields(c,isChanged){
 const listIDs=new Set((c.listRecords||[]).map(r=>r.id));
 const rows=c.type==='info'?c.rows||infoRows(c.records.filter(r=>!listIDs.has(r.id))):[];
 const items=c.type==='list'?c.items||listItems(c.records):c.listRecords?.length?c.listItems||listItems(c.listRecords):[];
 return {
  rows:rows.filter(r=>isChanged(r.sourceId)).map(r=>r.label),
  metrics:(c.metrics||[]).filter(m=>m.series.some(p=>isChanged(p.id))).map(m=>m.key),
  list:items.filter(x=>isChanged(x.sourceId)).map(x=>x.title),
  tasks:(c.tasks||[]).filter(t=>isChanged(t.sourceId)).map(t=>t.title),
  nodes:(c.nodes||[]).filter(n=>isChanged(n.sourceId)).map(n=>n.label),
  events:(c.events||[]).filter(x=>isChanged(x.sourceId)).map(x=>x.title),
 };
}
export function mergeFields(previous={},next={}){return Object.fromEntries([...new Set([...Object.keys(previous),...Object.keys(next)])].map(key=>[key,[...new Set([...(previous[key]||[]),...(next[key]||[])])]]));}
