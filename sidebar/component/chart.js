// A chart opens only for at least two distinct, valid recorded measurements.
export function readingTime(p){
 if(p.timestamp&&Number.isFinite(Date.parse(p.timestamp)))return Date.parse(p.timestamp);
 const base=Date.parse(p.date+'T12:00:00');if(!Number.isFinite(base))return NaN;
 if(p.time){const m=p.time.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);if(m){let h=+m[1];if(m[3])h=h%12+(/^PM$/i.test(m[3])?12:0);if(h<24&&+m[2]<60)return Date.parse(`${p.date}T${String(h).padStart(2,'0')}:${m[2]}:00`);}}
 return base;
}
export function chartReadings(m){const seen=new Set();return (m.series||[]).filter(p=>{const key=p.id||`${p.date}-${p.time||''}-${p.value}`;if(seen.has(key))return false;seen.add(key);return Number.isFinite(readingTime(p));}).map(p=>({...p,at:readingTime(p),numbers:p.value==null?null:m.key==='bp'?(/^\d+(?:\.\d+)?\/\d+(?:\.\d+)?$/.test(String(p.value))?String(p.value).split('/').map(Number):null):(/^\d+(?:\.\d+)?$/.test(String(p.value))?[Number(p.value)]:null)})).sort((a,b)=>a.at-b.at);}
export function canExpand(m){return chartReadings(m).filter(p=>p.numbers).length>1;}
export function lineSegments(points,column){const out=[];let current=[];for(const p of points){if(!p.numbers){if(current.length)out.push(current);current=[];}else current.push({at:p.at,value:p.numbers[column],record:p});}if(current.length)out.push(current);return out;}
