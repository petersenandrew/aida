// Only group source metadata that actually exists. Topic labels are not document names.
export function sourceGroups(card,extraRecords=[]){
 const groups=new Map(),seen=new Set();
 for(const record of [...card.records,...extraRecords]){
  if(seen.has(record.id))continue;seen.add(record.id);
  const simulated=Boolean(record.simulated);
  const key=simulated?'simulation':record.sourceDocumentId||JSON.stringify([record.sourceBlock??null,record.section??null,record.stage??null,record.date??null]);
  if(!groups.has(key)){
   const title=simulated?'Simulated updates':record.sourceTitle||record.section||'Patient Persona';
   const suffix=!simulated&&!record.sourceTitle&&record.date?` (${new Date(record.date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})})`:'';
   groups.set(key,{key,label:title+suffix,records:[]});
  }
  groups.get(key).records.push(record);
 }
 return [...groups.values()];
}
