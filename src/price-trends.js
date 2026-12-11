export function monthRange(first,last){
 const result=[]; let [year,month]=first.split('-').map(Number);
 while (`${year}-${String(month).padStart(2,'0')}`<=last){result.push(`${year}-${String(month).padStart(2,'0')}`);if(++month===13){month=1;year++}}
 return result;
}
export function comparePrices(series,baseline,latest){
 const a=series[baseline]?.price,b=series[latest]?.price;
 return {a,b,change:Number.isFinite(a)&&a>0&&Number.isFinite(b)?100*(b/a-1):null};
}
export function chartScale(values){
 const min=Math.min(...values),max=Math.max(...values);
 const spread=Math.max(100,max-min),raw=spread/12,mag=10**Math.floor(Math.log10(raw));
 const step=[1,2,2.5,5,10].map(n=>n*mag).find(v=>v>=raw);
 if(!Number.isFinite(min))return {min:0,max:100,step:10};
 return {min:Math.max(0,Math.floor((min-step)/step)*step),max:Math.ceil((max+step)/step)*step,step};
}
export function lineSegments(months,series){
 const result=[];let segment=[];
 for(const month of months){if(Number.isFinite(series[month]?.price))segment.push(month);else if(segment.length){result.push(segment);segment=[]}}
 if(segment.length)result.push(segment);return result;
}
