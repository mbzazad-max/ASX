'use strict';
const q=(a,p)=>{if(!a.length)return null;const b=a.slice().sort((x,y)=>x-y),i=(b.length-1)*p;return b[Math.floor(i)]+(b[Math.ceil(i)]-b[Math.floor(i)])*(i-Math.floor(i));};
function rsi(c){
 if(c.length<8)throw Error('RSI needs eight closes');
 let g=0,l=0;const r=Array(c.length).fill(null);
 for(let i=1;i<c.length;i++){const d=c[i]-c[i-1];if(i<=7){g+=Math.max(d,0)/7;l+=Math.max(-d,0)/7;}else{g=(6*g+Math.max(d,0))/7;l=(6*l+Math.max(-d,0))/7;}if(i>=7)r[i]=l===0?100:100-100/(1+g/l);}
 return {r,g,l};
}
function forecast(rows){
 const c=rows.map(x=>x.c),{r,g,l}=rsi(c),ex=[];
 for(let i=7;i<c.length;i++){const z=r[i]<=30?'L':r[i]>=70?'H':null;if(z&&ex.at(-1)?.z!==z)ex.push({i,z});}
 if(!ex.length)throw Error('No alternating RSI extremes');
 const last=ex.at(-1),elapsed=c.length-1-last.i,price=c.at(-1),target=last.z==='L'?70:30,want=target===70?1:-1;
 const pairs=ex.slice(0,-1).map((p,i)=>({...p,end:ex[i+1].i,bars:ex[i+1].i-p.i,move:c[ex[i+1].i]/c[p.i]-1}));
 const same=pairs.filter(p=>p.z===last.z),opp=pairs.filter(p=>p.z!==last.z),comp=same.filter(p=>p.bars>elapsed);
 const median=q(same.map(p=>p.bars),.5),stage=elapsed===0?0:elapsed<median/2?1:2;
 const rule=stage===0?'B':'D',hit=same.length?same.filter(p=>Math.sign(p.move)===want).length/same.length:null;
 const trigger=z=>{const k=z/(100-z),d=6*(k*l-g);return price+(d>=0?d:d/k);};
 const range=(a,transform)=>a.length?[.25,.5,.75].map(p=>transform(q(a,p))):null;
 const B=same.length>=10?range(same.map(p=>p.move),m=>c[last.i]*(1+m)):null;
 const ms=Math.log(price/c[last.i]),neighbors=comp.map(p=>({ms:Math.log(c[p.i+elapsed]/c[p.i]),rem:Math.log(c[p.end]/c[p.i+elapsed])})).sort((a,b)=>Math.abs(a.ms-ms)-Math.abs(b.ms-ms)).slice(0,15);
 const D=same.length>=10&&neighbors.length>=5?range(neighbors.map(p=>p.rem),x=>price*Math.exp(x)):null;
 const selected=rule==='B'?B:D,confirmed=hit!==null&&hit>=.55&&selected!==null&&(rule!=='B'||Math.sign(B[1]-c[last.i])===want);
 return {price,rsi:r.at(-1),r,elapsed,target,stage,rule,hit,count:same.length,comp:comp.length,anchor:rows[last.i].date,trigger30:trigger(30),trigger70:trigger(70),remaining:same.length>=10&&comp.length>=5?range(comp.map(p=>p.bars-elapsed),x=>Math.max(1,Math.round(x))):null,opposite:opp.length>=10?Math.round(q(opp.map(p=>p.bars),.5)):null,B,D,selected,confirmed,neighbors:neighbors.length,history:same.slice(-6).reverse().map(p=>({from:rows[p.i].date,to:rows[p.end].date,bars:p.bars,move:p.move}))};
}
module.exports={rsi,forecast,q};
