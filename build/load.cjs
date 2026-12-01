'use strict';
const fs=require('node:fs'),path=require('node:path');
const files={'1D':'ASX_DLY_CBA, 1D_c2e08.csv','1W':'ASX_DLY_CBA, 1W_345cf.csv'};
function load(root,tf,asof){
 const lines=fs.readFileSync(path.join(root,files[tf]),'utf8').trim().split(/\r?\n/);
 if(lines.shift().toLowerCase()!=='time,open,high,low,close,volume')throw Error('Unexpected CSV header');
 let prev=0;
 return lines.map(line=>{
 const [date,...nums]=line.split(','),m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
 if(!m||nums.length!==5||nums.some(x=>!x.trim()||!Number.isFinite(+x)))throw Error('Invalid row: '+line);
 const t=Date.UTC(+m[3],+m[1]-1,+m[2]),[o,h,l,c,v]=nums.map(Number),d=new Date(t);
 if(d.getUTCMonth()!==+m[1]-1||d.getUTCDate()!==+m[2]||t<=prev||l<=0||h<Math.max(o,c,l)||l>Math.min(o,c)||v<0||[0,6].includes(d.getUTCDay()))throw Error('Invalid or unordered candle: '+line);
 prev=t;return {date:d.toISOString().slice(0,10),t:tf==='1W'?(t/1000-((d.getUTCDay()+6)%7)*86400):t/1000,o,h,l,c,v};
 }).filter(r=>tf==='1D'?r.t*1000<=asof:r.t*1000+4*86400000<=asof);
}
module.exports={load,files};
