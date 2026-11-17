// Changes are identified by presentation-field identity, independently of topic/category.
import {infoRows,listItems} from './presentation.js';
export function diffFields(before,after){
 const changed=(a,b,key,value)=>{const previous=new Map(a.map(x=>[key(x),value(x)]));return b.filter(x=>previous.get(key(x))!==value(x)).map(key);};
 const rowData=c=>c.rows||infoRows(c.records.filter(r=>!(c.listRecords||[]).some(l=>l.id===r.id)));
 return {
  rows:changed(rowData(before),rowData(after),r=>r.label,r=>JSON.stringify([r.value,r.status])),
  metrics:changed(before.metrics||[],after.metrics||[],m=>m.key,m=>String(m.value)),
  list:changed(listItems(before.listRecords||before.records),listItems(after.listRecords||after.records),x=>x.title,x=>x.detail),
  tasks:changed(before.tasks||[],after.tasks||[],t=>t.title,t=>JSON.stringify([t.done,t.detail])),
 };
}
export function mergeFields(previous={},next={}){return Object.fromEntries([...new Set([...Object.keys(previous),...Object.keys(next)])].map(key=>[key,[...new Set([...(previous[key]||[]),...(next[key]||[])])]]));}
