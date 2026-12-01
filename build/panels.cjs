'use strict';
const esc=x=>String(x??'—').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const money=x=>Number.isFinite(x)?'A$'+x.toFixed(2):'—';
const pct=x=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(1)+'%':'—';
const rate=x=>Number.isFinite(x)?x+'%':'—';
const table=(headers,rows)=>'<div class="scroll"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const card=(title,body)=>'<div class="card"><h2>'+esc(title)+'</h2>'+body+'</div>';
const details=(title,body)=>'<details class="card"><summary>'+esc(title)+'</summary>'+body+'</details>';
const p=x=>'<p>'+esc(x)+'</p>';
const ns=[20,50,100,200],day=86400000;
function chart(title,rows,values,rsi=false){
 const points=values.slice(-180),dates=rows.slice(-180),valid=points.filter(Number.isFinite);
 if(!valid.length)return '';
 const lo=rsi?0:Math.min(...valid)*.99,hi=rsi?100:Math.max(...valid)*1.01;
 const x=i=>54+720*i/Math.max(1,points.length-1),y=v=>18+160*(hi-v)/Math.max(.0001,hi-lo);
 const grid=(rsi?[0,30,50,70,100]:[lo,(lo+hi)/2,hi]).map(v=>'<line x1="54" x2="774" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#dce2e9" stroke-dasharray="4 4"/><text x="4" y="'+(y(v)+4)+'" font-size="11" fill="#586878">'+v.toFixed(rsi?0:2)+'</text>').join('');
 const poly=points.map((v,i)=>Number.isFinite(v)?x(i).toFixed(2)+','+y(v).toFixed(2):'').filter(Boolean).join(' ');
 return card(title,'<svg role="img" aria-label="'+esc(title)+'" viewBox="0 0 800 205" style="width:100%;height:auto;max-height:280px">'+grid+'<polyline fill="none" stroke="#2557d6" stroke-width="2" points="'+poly+'"/><text x="54" y="199" font-size="11" fill="#586878">'+esc(dates[0].date)+'</text><text x="774" y="199" text-anchor="end" font-size="11" fill="#586878">'+esc(dates.at(-1).date)+'</text></svg>');
}
function datesFrom(date,n,weekly){
 let t=Date.parse(date+'T00:00:00Z');if(weekly)t+=4*day;
 for(let i=0;i<n;i++){t+=day*(weekly?7:1);while(!weekly&&[0,6].includes(new Date(t).getUTCDay()))t+=day;}
 return new Date(t).toISOString().slice(0,10);
}
function rsiPanel(id,r,rows){
 const weekly=id==='Weekly',last=rows.at(-1).date,dates=r.remaining?.map(n=>datesFrom(last,n,weekly)),targetPrice=r.confirmed?money(r.selected[1]):'Unconfirmed';
 const tiles=[['Last closed price',money(r.price),'Wilder RSI(7): '+r.rsi.toFixed(2)],['Next alternating target','RSI '+r.target,'From RSI '+(r.target===30?70:30)+' · '+r.elapsed+' candles elapsed · Stage '+r.stage],['Expected target date',dates?.[1]??'Unavailable',dates?dates[0]+' to '+dates[2]+' · estimated trading dates':'Insufficient history'],['Expected target price',targetPrice,r.confirmed?money(r.selected[0])+' – '+money(r.selected[2]):'Direction confirmation '+(r.hit*100).toFixed(2)+'% · minimum 55%']];
 const forecastCards='<div class="grid">'+tiles.map(t=>'<div class="card"><small>'+esc(t[0])+'</small><h2>'+esc(t[1])+'</h2>'+p(t[2])+'</div>').join('')+'</div>';
 return '<section id="'+id+'"><h1>'+id+' RSI Forecast</h1>'+p(rows.length+' closed candles since '+rows[0].date+' · Last candle '+last)+forecastCards+(!r.confirmed?card(id+' price diagnostic — not a confirmed forecast',table(['Rule','Median','Historical interquartile range'],[['B',money(r.B?.[1]),money(r.B?.[0])+' – '+money(r.B?.[2])],['D',money(r.D?.[1]),money(r.D?.[0])+' – '+money(r.D?.[2])]])):'')+'<div class="grid">'+card('Exact next-candle triggers',table(['Target','Required close'],[['RSI 30',money(r.trigger30)],['RSI 70',money(r.trigger70)]])+p('Mathematical trigger, not a forecast.'))+card('Historical confirmation',p(r.count+' completed same-direction swings · '+r.comp+' longer than current swing')+p('Last zone: '+r.anchor+' · Rule '+r.rule)+p(dates&&r.opposite?'Following opposite target date (RSI '+(100-r.target)+'): '+datesFrom(last,r.remaining[1]+r.opposite,weekly)+' · price not yet forecast':'Following target unavailable'))+'</div>'+'<div class="chartpair">'+chart('Price history',rows,rows.map(x=>x.c))+chart('RSI(7) history',rows,r.r,true)+'</div>'+card('Historical rule comparison',p('Mean absolute percentage error, chronological forecasts at stage entry points. Only swings completed before each anchor are used. Both rules use the same evaluation samples.')+table(['Stage','Rule B','Rule D','No change','Samples'],r.comparison.map(x=>[x.stage,...[x.B,x.D,x.baseline].map(v=>v==null?'—':v.toFixed(2)+'%'),x.n]))+p('Rule '+r.rule+' selected at stage '+r.stage+'. Price requires at least 10 comparison samples, lower error than no change, and direction confirmation.'))+card('Recent completed same-direction swings',table(['From','To','Candles','Price move'],r.history.map(x=>[x.from,x.to,x.bars,pct(x.move*100)])))+p('Ranges are historical interquartile ranges, not confidence intervals. Daily dates exclude weekends; exchange holidays are not yet applied.')+'</section>';
}
function best(w){return w.fast.signs.filter(x=>x.id!=='div'&&x.n>=15).reduce((a,b)=>!a||b.moved>a.moved?b:a,null)?.id;}
function watch(w,c){
 const f=w.fast,b=best(w),e=f.extreme,s=w.extreme,div=f.divergence,wd=w.divergence;
 const fastRows=f.signs.map(x=>[(x.id===b?'★ ':'')+x.label,x.fired,money(x.btc),pct(x.btc_chg),rate(x.moved),rate(x.held),x.lag,pct(x.btc_by),pct(x.btc30)+' / '+rate(x.btc30_up),x.n]);
 const base=f.base;fastRows.push(['Baseline',e?.day,money(e?.v),'—',rate(base.moved),rate(base.held),base.lag,pct(base.btc_by),pct(base.btc30)+' / '+rate(base.btc30_up),base.n]);
 const slowRows=w.steps.map(x=>[x.label,x.fired,money(x.btc),x.fired?(x.on_now?'Active':'Since reversed'):'Not fired',rate(x.moved),rate(x.stayed),x.days,pct(x.btc_typ),x.n]);
 return '<h1>'+esc(w.kind==='bottom'?'Bottom watch':'Top watch')+'</h1>'+card('Early warning · 30 trading sessions',p((e?.day??'—')+' · '+money(e?.v)+' · '+(e?.days_ago??'—')+' sessions since extreme')+p(f.status)+table(['Sign','Fired','Price','Move','Then ±10%','Held 60 sessions','Median lag','Median move','30 sessions after / % up','Seen'],fastRows)+p(div?'Daily RSI divergence: '+div.prev_day+' · RSI '+div.prev_rsi+' → '+div.rsi+' · '+(div.divergence?'Yes':'No'):'Daily RSI divergence: no comparison available'))+card('Swing confirmation · 90 trading sessions',p((s?.day??'—')+' · '+money(s?.v)+' · '+w.fired+' of 6 fired · move to now '+pct(w.btc_now_chg)+' · No time expiry.')+p(w.status)+table(['Sign','Fired','Price','Status','Then ±20%','Held 120 sessions','Median lag','Median move','Seen'],slowRows)+(w.previous?p('Previous episode: '+w.previous.extreme.day+' · '+money(w.previous.extreme.v)+' · '+w.previous.fired+'/6 signs'):'')+p(wd?'Weekly RSI divergence: '+wd.prev_week+' '+money(wd.prev_close)+' RSI '+wd.prev_rsi+' vs '+wd.week+' '+money(wd.close)+' RSI '+wd.rsi+' · Proximity '+(wd.near?'Yes':'No')+' · Divergence '+(wd.divergence?'Yes':'No'):'Weekly RSI divergence: no comparison available')+table(['Unfired swing sign','Current comparison level'],w.steps.filter(x=>!x.fired).map(x=>[x.label,money(x.level??(x.id==='x2050'?c.now.daily[50].sma:null))])));
}
function cyclePanel(c,D,W){
 const l=c.now,read=c.read,weekEnd=new Map();for(const x of D){const t=x.t-((new Date(x.t*1000).getUTCDay()+6)%7)*86400;weekEnd.set(new Date(t*1000).toISOString().slice(0,10),x.date);}
 const hist=a=>table(['Week ending','Read','Close'],a.slice().reverse().map(x=>[weekEnd.get(x.week)??x.week,x.verdict,money(x.close)]));
 const ck=[['Weekly close vs 100W',read.week_close,l.weekly[100].sma],['50W vs 100W',l.weekly[50].sma,l.weekly[100].sma],... [50,20,200].map(n=>['Weekly close vs '+n+'W',read.week_close,l.weekly[n].sma]),...[50,20].map(n=>['Daily close vs '+n+'D',l.usdtd,l.daily[n].sma])].map(([k,a,b])=>[k,a>b?'✓':'✗',money(a),money(b)]);ck.push(['Held near prior low',read.checks.reject.ok?'✓':'✗',money(read.checks.reject.v),read.checks.reject.label]);
 const swingHead=['Type','Extreme','Price','Early ★','Fast signs','20D','50D','20W','50W','Sessions','Move','Next price'];
 const signal=x=>x?.day?x.day+' / '+pct(x.btc_chg):'—';
 const sw=c.swings.slice().reverse().map(x=>[x.kind==='top'?'Top':'Bottom',x.extreme.day,money(x.extreme.usdtd),signal(x.fast.find(a=>a.id===best(x.kind==='top'?c.top_watch:c.bottom_watch))),x.fast.filter(a=>a.day).length+'/6',...['d20','d50','w20','w50'].map(id=>signal(x.slow.find(a=>a.id===id))),x.open?'now · '+x.so_far.days:x.next.days,pct((x.next??x.so_far).usdtd_chg),money(x.next?.usdtd??l.usdtd)]);
 const sma=table(['SMA','Daily level / gap','Weekly level / gap','Forming week level / gap'],ns.map(n=>[n,money(l.daily[n].sma)+' / '+pct(l.daily[n].pct),money(l.weekly[n].sma)+' / '+pct(l.weekly[n].pct),l.forming_week?money(l.forming_week.sma[n])+' / '+pct(l.forming_week.pct[n]):'—']));
 const names={price_50w:'Weekly / 50W',price_100w:'Weekly / 100W',price_200w:'Weekly / 200W',w20_w50:'20W / 50W',w50_w100:'50W / 100W',w20_w100:'20W / 100W',d50_d200:'50D / 200D'};
 const crosses=table(['Cross','Direction','Last date (weekly label)','Close'],Object.entries(c.crosses).flatMap(([k,a])=>['up','down'].map(dir=>{const x=a.filter(r=>r.dir===dir).at(-1);return [names[k],dir==='up'?'Above':'Below',x?.day,money(x?.usdtd)];})));
 const phases=table(['Start','Phase','Close'],c.regimes.map(r=>[r.from,r.name,money(D.find(x=>x.date===r.from)?.c)]));
 const behavior=c.regimes.slice().reverse().map(r=>details(r.name+' · '+r.from+' – '+(r.to??'now'),table(['SMA','Above','Crosses','Support held','Resistance held','Up/down stack'],['daily','weekly'].flatMap(tf=>ns.map(n=>[n+(tf==='daily'?'D':'W'),rate(r[tf][n].above),r[tf][n].crosses,r[tf][n].support.join('/'),r[tf][n].resistance.join('/'),rate(r[tf].stack.up)+' / '+rate(r[tf].stack.down)]))))).join('');
 const prev=[...c.analog.pasts,c.analog.now];
 const analog=table(['Phase','Top','Low','Low price','Drawdown','Weeks since top / to low'],prev.map(a=>[a.label,a.top,a.peak?.day,money(a.peak?.usdtd),pct(a.drawdown),a.weeks_since_top??a.weeks_top_to_peak]));
 const startYear=D.filter(x=>x.date.slice(0,4)<D.at(-1).date.slice(0,4)).at(-1),startMonth=D.filter(x=>x.date.slice(0,7)<D.at(-1).date.slice(0,7)).at(-1),high=Math.max(...D.map(x=>x.c));
 return '<section id="cycle"><h1>CBA Cycle</h1>'+p('Source: CBA daily and weekly history · RSI(14) · ASX sessions')+card("This week's read",'<h2>'+esc(read.verdict)+'</h2>'+p(money(l.usdtd)+' · YTD '+pct(startYear?(l.usdtd/startYear.c-1)*100:null)+' · MTD '+pct(startMonth?(l.usdtd/startMonth.c-1)*100:null)+' · From highest close '+pct((l.usdtd/high-1)*100))+p(read.why)+table(['Check','Result','Actual','Level'],ck))+card('Last eight weeks',hist(read.history))+details('Every historical regime change',hist(read.record))+watch(c.bottom_watch,c)+watch(c.top_watch,c)+card('Every top and bottom',table(swingHead,sw.slice(0,10))+details('Show all swings',table(swingHead,sw)))+card('Where it sits now',sma+crosses)+'<h2 id="history">Historical records</h2>'+card('Fixed candidate cycle phases',phases)+card('SMA behaviour by fixed candidate phase',behavior)+card('Past bear comparisons',analog)+'</section>';
}
module.exports={rsiPanel,cyclePanel};
