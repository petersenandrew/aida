// Generic presentation only. The host supplies structured rows/items or factual records.
export function infoRows(records){return records.flatMap(r=>r.presentationRows||[{label:r.label,value:r.value,status:r.status||'',sourceId:r.id,date:r.date}]);}
export function listItems(records){return records.flatMap(r=>r.presentationItems||[{title:r.value,detail:r.detail||'',date:r.timestamp||r.date,sourceId:r.id}]);}
