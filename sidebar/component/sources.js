// Only group source metadata that actually exists. Topic labels are not document names.
export function sourceGroups(card,extraRecords=[]){
 const groups=new Map(),seen=new Set();
 for(const record of [...card.records,...extraRecords]){
  if(seen.has(record.id))continue;seen.add(record.id);
  const key=record.sourceDocumentId||JSON.stringify([record.sourceBlock??null,record.section??null,record.stage??null,record.date??null]);
  if(!groups.has(key)){
   const title=record.sourceTitle||record.section||'Patient record';
   const suffix=!record.sourceTitle&&record.date?` (${new Date(record.date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})})`:'';
   groups.set(key,{key,label:title+suffix,records:[]});
  }
  groups.get(key).records.push(record);
 }
 return [...groups.values()];
}
