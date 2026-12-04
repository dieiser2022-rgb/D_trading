'use strict';
const $ = (s, parent=document) => parent.querySelector(s);
const $$ = (s, parent=document) => [...parent.querySelectorAll(s)];
const esc = (x='') => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = x => Number.isFinite(+x) ? +x : 0;
const money = (v, currency='USD') => `${v<0?'−':'+'}${currency==='BRL'?'R$':'$'} ${Math.abs(num(v)).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const amount = (v, currency='USD') => `${currency==='BRL'?'R$':'$'} ${num(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const fnum=(v,d=2)=>num(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const localDate = (d=new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const datePt = (s) => {if(!s)return '—'; const [y,m,d]=s.split('-');return `${d}/${m}/${y}`};
const pct = x => `${fnum(x,1)}%`;
const col = x => num(x)>0?'positive':num(x)<0?'negative':'';
const imgSrc = s => typeof s==='string' && s.startsWith('/uploads/')?s:'';
const timefmt = s => {s=Math.max(0,Math.floor(s||0));return [Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(x=>String(x).padStart(2,'0')).join(':')};
const formatWeek = (s) => ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][new Date(s+'T12:00:00').getDay()];
const fields = {'date':'date','start':'start','end':'end','asset':'asset','market':'market','direction':'direction','strategy':'strategy','accountId':'accountId','accountType':'accountType','entry':'entry','exit':'exit','stop':'stop','mfePoints':'mfePoints','afterExitPoints':'afterExitPoints','target1':'target1','target2':'target2','target3':'target3','pnl':'pnl','fees':'fees','risk':'risk','rr':'rr','timeframe':'timeframe','trend':'trend','notes':'notes','analysis':'analysis','planning':'planning','psychology':'psychology','review':'review','good':'good','improve':'improve','mistakes':'mistakes','lessons':'lessons','followed':'followed','impulsive':'impulsive','revenge':'revenge','confidence':'confidence','discipline':'discipline','tag':'tag','currency':'currency'};
const basePrefs={skin:'trader-pro',theme:'dark',primary:'#dc192b',columns:5,preset:'Padrão',compact:false,blocks:['equity','distribution','assets','strategies','weekdays','hours','metrics','performance']};
let S={trades:[],accounts:[],strategies:[],books:[],sessions:[],timer:{running:0,elapsed:0},settings:{}};
let P={...basePrefs};
let tradeSaveInProgress=false;
let dashboardAccount='all';
let page='feed', formTab='Análise', draft={}, editingId=null, calendarAt=new Date(), selectedDay='', activeBook=null;
let calendarAccount='all';
let study={tradeId:null,index:0,tool:'pen',color:'#fe4d4d',width:4,undo:[]};
let lastReportDates={start:'',end:''};
const tabs=['Análise','Básico','Resultado','Psicologia','Planejamento','Contexto','Revisão'];

async function api(path,data){let r=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});let j;try{j=await r.json()}catch(e){throw new Error('Resposta inválida do servidor')};if(!r.ok)throw new Error(j.error||'Falha na operação');return j}
async function reload(){S=await api('/api/state');P={...basePrefs,...(S.settings.preferences||{})};applyPrefs();updateTimer();return S}
function toast(message){$('#toastRoot').innerHTML=`<div class="toast">${esc(message)}</div>`;setTimeout(()=>{$('#toastRoot').innerHTML=''},4300)}
async function run(fn){try{await fn()}catch(e){console.error(e);toast(e.message||'Erro inesperado')}}
function applyPrefs(){document.documentElement.setAttribute('data-theme',P.theme);document.documentElement.style.setProperty('--primary',P.primary);document.documentElement.style.setProperty('--columns',P.columns);$('#shell').className='shell '+(P.compact?'compact ':'')+'view-'+({'Padrão':'standard','Compacto':'compact','Analítico':'analytic','Minimalista':'minimal'}[P.preset]||'standard');const pro=S.settings.profile||{};const av=$('#avatarMini');if(pro.avatar){av.style.backgroundImage=`url('${imgSrc(pro.avatar)}')`;av.textContent=''}else{av.style.backgroundImage='';av.textContent=(pro.name||'DT').split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase()}}
async function saveSettings(key,value){await api('/api/settings',{key,value});S.settings[key]=value;if(key==='preferences'){P={...basePrefs,...value};applyPrefs()}}
function nav(p){page=p;$('#sidebar').classList.remove('open');$$('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===p));render()}
function header(title,subtitle,actions=''){return `<div class="page-head"><div><h1>${title}</h1><p class="muted">${subtitle}</p></div>${actions?`<div class="actions">${actions}</div>`:''}</div>`}
function btn(label,action,variant='',attrs=''){return `<button class="btn ${variant}" data-action="${action}" ${attrs}>${label}</button>`}
function cardTitle(t){return `<h3 class="section-title">${esc(t)}</h3>`}
function blank(title,message,action='',label=''){return `<div class="empty"><span class="emoji">▧</span><strong>${esc(title)}</strong><p>${esc(message)}</p>${action?btn(label,action,'primary'):''}</div>`}
function activeTrades(){return S.trades.filter(t=>!t.noTrade).sort((a,b)=>(a.date+' '+(a.start||'')+' '+String(a.id).padStart(10,'0')).localeCompare(b.date+' '+(b.start||'')+' '+String(b.id).padStart(10,'0')))}
function financialEnabled(t){return t.financialEnabled!==false}
function tradeOutcome(t){
 if(!financialEnabled(t)&&t.signalOutcome==='win')return 1;
 if(!financialEnabled(t)&&t.signalOutcome==='loss')return -1;
 if(!financialEnabled(t)&&t.signalOutcome==='be')return 0;
 const v=num(t.pnl)-num(t.fees);return v>.005?1:v<-.005?-1:0;
}
function tnet(t){return financialEnabled(t)?num(t.pnl)-num(t.fees):0}
function onlyFinancialTrades(t){return t.filter(financialEnabled)}
function groupOutcome(t){const v=t.groupOutcome||(!financialEnabled(t)?t.signalOutcome:'auto');return v==='win'?1:v==='loss'?-1:v==='be'?0:tradeOutcome(t)}
function sentGroupTrades(items){const m=new Map();for(const t of items){if(t.sentToGroup!==true&&financialEnabled(t))continue;const key=t.multiTradeGroup?'group:'+t.multiTradeGroup:'trade:'+t.id;const p=m.get(key);if(!p||(t.sentToGroup&&!p.sentToGroup)||(!!t.sentToGroup===!!p.sentToGroup&&!financialEnabled(t)&&financialEnabled(p)))m.set(key,t)}return [...m.values()]}
function groupReportRows(items,keyFn){const map=new Map();for(const t of items){const key=String(keyFn(t)||'Não informado');if(!map.has(key))map.set(key,{key,n:0,w:0,l:0,b:0});const r=map.get(key),v=groupOutcome(t);r.n++;if(v>0)r.w++;else if(v<0)r.l++;else r.b++}return [...map.values()].sort((a,b)=>b.n-a.n)}
function groupReportTable(title,rows){return '<h2>'+esc(title)+'</h2><table><thead><tr><th>Grupo</th><th>Trades</th><th>WIN</th><th>LOSS</th><th>BE</th><th>Win Rate</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.key)+'</td><td>'+r.n+'</td><td>'+r.w+'</td><td>'+r.l+'</td><td>'+r.b+'</td><td>'+pct(r.n?r.w/r.n*100:0)+'</td></tr>').join('')+'</tbody></table>'}
function groupPrint(start,end){
 if(!start||!end||start>end)throw Error('Período inválido');
 const items=sentGroupTrades(activeTrades().filter(t=>t.date>=start&&t.date<=end)),wins=items.filter(t=>groupOutcome(t)>0).length,losses=items.filter(t=>groupOutcome(t)<0).length;
 const cards='<div class="cards">'+[['Pontos (Grupo Grátis)',points],['Alvos atingidos (Grupo Grátis)',targets],['Sinais',items.length],['WIN',wins],['LOSS',losses],['BE',items.length-wins-losses],['Win Rate',pct(items.length?wins/items.length*100:0)]].map(([k,v])=>'<div class="card"><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div>';
 const scored=items.filter(t=>t.freeGroupRecord===true),targets=scored.reduce((sum,t)=>sum+Number(t.freeGroupTargets||0),0),points=scored.reduce((sum,t)=>sum+Number(t.freeGroupPoints||0),0);
 const groupCalendar=reportCalendar(items,start,end,'signals');
 const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório do Grupo de Sinais</title><style>body{font:13px Arial,sans-serif;color:#171717;padding:25px;max-width:1050px;margin:auto}.cards{display:grid;grid-template-columns:repeat(5,1fr);gap:9px}.card{border:1px solid #ddd;padding:12px;border-radius:8px}.card small{display:block}.card strong{font-size:22px}h2{margin-top:22px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ddd;padding:8px;text-align:left}.print-calendar-month{break-inside:avoid;page-break-inside:avoid;margin:14px 0 23px}.print-calendar-month h3{font-size:13px;text-align:center;text-transform:capitalize;margin:9px}.print-calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.print-calendar-weekday{text-align:center;color:#64748b;font-size:9px;font-weight:700;padding:4px 0}.print-calendar-cell,.print-calendar-empty{min-height:52px;border:1px solid #e3e7ec;border-radius:5px;padding:5px 3px;text-align:center;display:flex;flex-direction:column;justify-content:center;gap:3px;overflow:hidden}.print-calendar-cell b{font-size:11px}.print-calendar-cell span{font-size:10px;font-weight:700;overflow-wrap:anywhere}.print-calendar-cell small{font-size:8px;overflow-wrap:anywhere}.print-calendar-cell.positive{background:#e6f7ee;border-color:#a6dec2;color:#087d53}.print-calendar-cell.negative{background:#fff0f2;border-color:#edb3bc;color:#b72c40}.print-calendar-cell.neutral{background:#f5f6f8}.print-calendar-cell.outside{opacity:.4}@media print{body{padding:5mm}}</style></head><body><h1>D_Trading — Grupo de Sinais</h1><p>'+esc(datePt(start))+' a '+esc(datePt(end))+'</p><p>Somente WIN, LOSS, BE e Win Rate. Sem resultados financeiros, curva de capital ou payoff. A pontuação do Grupo Grátis é registrada em pontos, nunca em dólares. Um sinal replicado em várias contas é contado uma vez.</p>'+cards+groupCalendar+groupReportTable('Por ativo',groupReportRows(items,t=>t.asset))+groupReportTable('Por estratégia',groupReportRows(items,t=>t.strategy))+groupReportTable('Por horário',groupReportRows(items,t=>t.start?t.start.slice(0,2)+'h':'Sem horário'))+'</body></html>';
 const popup=window.open('','_blank');if(!popup)throw Error('Permita janelas de impressão');popup.document.open();popup.document.write(html);popup.document.close();popup.focus();setTimeout(()=>popup.print(),350);closeModal();
}
function grouped(trades,fn){const r=new Map;for(const t of trades){const k=fn(t);r.set(k,(r.get(k)||0)+tnet(t))}return [...r.entries()].map(([key,value])=>({key,value})).sort((a,b)=>b.value-a.value)}
function metrics(trades=activeTrades()){
 const cash=trades.map(tnet),financial=trades.filter(financialEnabled),financialCash=financial.map(tnet),wins=financialCash.filter(v=>v>.005),losses=financialCash.filter(v=>v<-.005),signalWins=trades.filter(t=>tradeOutcome(t)>0).length,signalLosses=trades.filter(t=>tradeOutcome(t)<0).length,grossPos=wins.reduce((a,b)=>a+b,0),grossNeg=-losses.reduce((a,b)=>a+b,0),sum=cash.reduce((a,b)=>a+b,0);
 let balance=0,high=0,dd=0,winStreak=0,lossStreak=0,maxWins=0,maxLoss=0;const points=[0];
 for(let i=0;i<cash.length;i++){const v=cash[i],result=tradeOutcome(trades[i]);balance+=v;high=Math.max(high,balance);dd=Math.max(dd,high-balance);points.push(balance);winStreak=result>0?winStreak+1:0;lossStreak=result<0?lossStreak+1:0;maxWins=Math.max(maxWins,winStreak);maxLoss=Math.max(maxLoss,lossStreak)}
 const days=new Map;
 const anyFinancial=financial.length>0;
 for(const t of trades){
  if(anyFinancial&&!financialEnabled(t))continue;
  const contribution=anyFinancial?tnet(t):tradeOutcome(t);
  days.set(t.date,(days.get(t.date)||0)+contribution);
 }
 const daysWin=[...days.values()].filter(x=>x>0).length;
 const ret={count:cash.length,net:sum,gross:grossPos,winrate:trades.length?(signalWins/trades.length)*100:0,pf:grossNeg?grossPos/grossNeg:(grossPos?Infinity:0),avgGain:wins.length?grossPos/wins.length:0,avgLoss:losses.length?(-grossNeg/losses.length):0,best:financialCash.length?Math.max(...financialCash):0,worst:financialCash.length?Math.min(...financialCash):0,expectancy:financial.length?sum/financial.length:0,drawdown:dd,avgRR:0,consistency:days.size?daysWin/days.size*100:0,winStreak:maxWins,lossStreak:maxLoss,equity:points,days,wins:signalWins,losses:signalLosses,financialCount:financial.length,signalOnlyCount:trades.length-financial.length,balance};
 const rrs=financial.filter(t=>isFinite(+t.rr) && String(t.rr??'').trim()!=='' && +t.rr!==0).map(t=>+t.rr);
 ret.avgRR=rrs.length?rrs.reduce((a,b)=>a+b,0)/rrs.length:0;
 // Soma os multiplos de risco (R) realizados de cada operacao.
 let totalR=0,winR=0,lossR=0,validR=0;
 ret.rCurve=[0];
 for(const trade of financial){
  const rawRisk=String(trade.risk??'').trim().replace(',','.');
  const risk=rawRisk===''?NaN:Number(rawRisk);
  if(Number.isFinite(risk)&&risk!==0){
   const r=tnet(trade)/Math.abs(risk);
   if(Number.isFinite(r)){
    totalR+=r;
    if(r>0)winR+=r;
    else if(r<0)lossR+=Math.abs(r);
    validR++;
   }
  }
  ret.rCurve.push(totalR);
 }
 ret.payoffAcumuladoR=validR?totalR:null;
 ret.winrateMin=wins.length&&losses.length&&ret.avgGain>0&&ret.avgLoss<0?Math.abs(ret.avgLoss)/(ret.avgGain+Math.abs(ret.avgLoss))*100:null;
 ret.totalGainR=winR;
 ret.totalLossR=lossR;
 ret.validR=validR;
 ret.missingR=financial.length-validR;
 // Payoff por resultado líquido: win e loss médios (loss em magnitude positiva).
 ret.payoffWin=wins.length?grossPos/wins.length:null;
 ret.payoffLoss=losses.length?grossNeg/losses.length:null;
 ret.payoffRatio=ret.payoffWin!==null&&ret.payoffLoss!==null&&ret.payoffLoss>0?ret.payoffWin/ret.payoffLoss:null;
 let accumulatedWin=0,accumulatedLoss=0;
 ret.payoffCurve=trades.map(trade=>{
  const value=tnet(trade);
  if(value>.005)accumulatedWin+=value;
  else if(value<-.005)accumulatedLoss+=Math.abs(value);
  return {wins:accumulatedWin,losses:accumulatedLoss,balance:accumulatedWin-accumulatedLoss};
 });
 return ret;
}
function stat(name,value,icon,cls=''){return `<div class="card stat"><div class="eyebrow">${esc(name)}<i>${icon}</i></div><div class="value ${cls}">${value}</div></div>`}
function chartLine(values,height=245){
 if(!values.length||values.length<2)return blank('Sem dados','Registre operações para visualizar a curva de capital.');
 const last=values[values.length-1],curveColor=last>0?'#10b981':last<0?'#ef4444':'#94a3b8',gradientId=last>0?'capitalgrad-positive':last<0?'capitalgrad-negative':'capitalgrad-neutral';
 let w=1100,h=height,pad=32,min=Math.min(0,...values),max=Math.max(...values,0),r=Math.max(1,max-min),x=i=>pad+(i/(values.length-1))*(w-pad*2),y=v=>h-pad-((v-min)/r)*(h-pad*2);
 let path=values.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+','+y(v).toFixed(2)).join(' '),area=path+` L${x(values.length-1)},${h-pad} L${x(0)},${h-pad} Z`;
 const grid=Array.from({length:5},(_,i)=>{const yy=pad+i*(h-2*pad)/4,v=max-i*(max-min)/4;return `<line x1="${pad}" y1="${yy}" x2="${w-pad}" y2="${yy}" stroke="var(--line)" stroke-dasharray="4 4"/><text x="${pad-9}" y="${yy+3}" text-anchor="end" fill="var(--sub)" font-size="11">${fnum(v,0)}</text>`}).join('');
 return `<div class="chart"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Curva de capital"><defs><linearGradient id="${gradientId}" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="${curveColor}" stop-opacity=".20"/><stop offset="100%" stop-color="${curveColor}" stop-opacity=".01"/></linearGradient></defs>${grid}<path d="${area}" fill="url(#${gradientId})"/><path d="${path}" fill="none" stroke="${curveColor}" stroke-width="2.8" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
}
function chartBars(items,limit=8){if(!items.length)return blank('Sem dados','As estatísticas serão exibidas quando houver operações.');const set=items.slice(0,limit),m=Math.max(1,...set.map(x=>Math.abs(x.value)));return set.map(({key,value})=>`<div class="bar-row"><span title="${esc(key)}">${esc(String(key).slice(0,19))}</span><div class="bar-track"><div class="bar-fill ${value<0?'loss':''}" style="width:${Math.max(1,Math.abs(value)/m*100)}%"></div></div><b class="${col(value)}">${money(value)}</b></div>`).join('')}
function performanceGroups(trades,kind){
 const groups=new Map;let omitted=0;
 for(const trade of trades){
  let key;
  if(kind==='hour'){
   const match=String(trade.start||'').trim().match(/^([01]\d|2[0-3]):[0-5]\d/);
   if(!match){omitted++;continue}
   key=match[1]+':00–'+match[1]+':59';
  }else key=String(trade.strategy||'').trim()||'Sem estratégia';
  if(!groups.has(key))groups.set(key,{key,count:0,wins:0,net:0,rsum:0,rcount:0});
  const g=groups.get(key),v=tnet(trade);g.count++;g.net+=v;if(tradeOutcome(trade)>0)g.wins++;
  const raw=String(trade.risk??'').trim().replace(',','.'),risk=raw===''?NaN:Number(raw);
  if(financialEnabled(trade)&&Number.isFinite(risk)&&risk>0){g.rsum+=v/risk;g.rcount++}
 }
 return {rows:[...groups.values()].sort((a,b)=>kind==='hour'?a.key.localeCompare(b.key):b.net-a.net),omitted};
}
function performanceTable(trades,kind){
 const data=performanceGroups(trades,kind),rows=data.rows,heading=kind==='hour'?'Análise por horário de entrada':'Performance por estratégia';
 const hint=kind==='hour'?'Agrupado pela hora de entrada registrada, sem converter fuso horário.':'Comparação de resultados financeiros e em R por estratégia.';
 if(!rows.length)return `<div class="card subcard"><h3>${heading}</h3>${blank('Sem dados',kind==='hour'?'Informe o horário de entrada nas operações.':'Registre operações para comparar estratégias.')}</div>`;
 return `<div class="card subcard"><h3>${heading}</h3><p class="muted">${hint}</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;text-align:left"><thead><tr><th style="padding:8px 5px">${kind==='hour'?'Horário':'Estratégia'}</th><th>Trades</th><th>Acerto</th><th>Resultado</th><th>Saldo R</th></tr></thead><tbody>${rows.map(g=>`<tr style="border-top:1px solid var(--line)"><td style="padding:9px 5px">${esc(g.key)}</td><td>${g.count}</td><td>${pct(g.wins/g.count*100)}</td><td class="${col(g.net)}">${money(g.net)}</td><td class="${col(g.rsum)}">${g.rcount?fnum(g.rsum)+'R':'—'}${g.rcount<g.count?' <small class="muted">('+g.rcount+'/'+g.count+')</small>':''}</td></tr>`).join('')}</tbody></table></div>${data.omitted?'<p class="muted">'+data.omitted+' operação(ões) sem hora válida foram excluídas.</p>':''}<p class="muted">Saldo R usa somente operações com risco informado. Compare amostras semelhantes.</p></div>`;
}
function donut(m){if(!m.count)return blank('Sem dados','Adicione trades para ver ganhos e perdas.');let n=m.wins+m.losses;let win=n?m.wins/n*100:0;return `<div style="display:flex;align-items:center;justify-content:center;gap:28px;min-height:195px;flex-wrap:wrap"><div style="width:155px;height:155px;border-radius:50%;background:conic-gradient(var(--mint) 0 ${win}%,var(--red) ${win}% 100%);display:grid;place-items:center"><div style="width:103px;height:103px;border-radius:50%;background:var(--surface);display:grid;place-items:center;font-size:21px;font-weight:750">${pct(m.winrate)}</div></div><div><p class="positive">● ${m.wins} Win</p><p class="negative">● ${m.losses} Loss</p><p class="muted">${m.count-m.wins-m.losses} Break Even</p></div></div>`}
function accountOf(t){return S.accounts.find(a=>String(a.id)===String(t.accountId))}
function isFreeGroupAccountName(name){
 return (/^grupo\s+gratis(?:\s*\(|\s*[-–:]|$)/).test(String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase());
}
function isFreeGroupDraft(t){
 const acc=S.accounts.find(a=>String(a.id)===String(t.accountId));
 return isFreeGroupAccountName(acc?.name);
}
function freeGroupOutcome(targets,points){
 const count=Number(targets),score=Number(points);
 return count>0||score>0?'win':score<0?'loss':'be';
}
function freeGroupForm(){
 return '<div class="card pad"><h3>Grupo Grátis · Registro de sinais</h3><p class="muted">Preencha apenas os alvos atingidos e a pontuação. Não entra em P&L, curva de capital ou payoff em R.</p><div class="form-grid">'+field('Data','date','date')+
 '<div class="field"><label>Quantos alvos bateu?</label><select data-field="freeGroupTargets"><option value="">Selecione</option>'+[0,1,2,3].map(n=>'<option value="'+n+'" '+(String(draft.freeGroupTargets??'')===String(n)?'selected':'')+'>'+n+(n===1?' alvo':' alvos')+'</option>').join('')+'</select></div>'+
 field('Pontuação','freeGroupPoints','number','step="any" placeholder="Ex.: 800 ou -100"')+
 '</div></div>';
}
function freeGroupStatistics(items){
 const list=[...items].filter(t=>t.freeGroupRecord===true).sort((a,b)=>(a.date+' '+(a.start||'')).localeCompare(b.date+' '+(b.start||'')));
 const valid=list.filter(t=>Number.isFinite(Number(t.freeGroupPoints))&&Number.isFinite(Number(t.freeGroupTargets)));
 const points=valid.reduce((v,t)=>v+Number(t.freeGroupPoints),0),targets=valid.reduce((v,t)=>v+Number(t.freeGroupTargets),0);
 const wins=valid.filter(t=>groupOutcome(t)>0).length,losses=valid.filter(t=>groupOutcome(t)<0).length,be=valid.length-wins-losses;
 const distribution=[0,1,2,3].map(n=>valid.filter(t=>Number(t.freeGroupTargets)===n).length);
 let cumul=0;const curve=[0,...valid.map(t=>(cumul+=Number(t.freeGroupPoints)))];
 return {list,valid,points,targets,wins,losses,be,count:valid.length,rate:valid.length?wins/valid.length*100:0,distribution,curve};
}
function freeGroupAccountOptions(current){return '<label for="dashboardAccountSelect">Estatísticas da conta</label><select id="dashboardAccountSelect" style="margin-top:8px;min-height:36px"><option value="all">Todas as contas (financeiro)</option>'+S.accounts.map(a=>'<option value="'+a.id+'" '+(String(current)===String(a.id)?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select>';}
function freeGroupDashboard(accountId){
 const ac=S.accounts.find(a=>String(a.id)===String(accountId)),data=freeGroupStatistics(activeTrades().filter(t=>String(t.accountId)===String(accountId)));
 const cards=[['SINAIS',data.count,''],['PONTUAÇÃO TOTAL',fnum(data.points)+' pts',col(data.points)],['ALVOS ATINGIDOS',data.targets,'positive'],['WIN',data.wins,'positive'],['LOSS',data.losses,'negative'],['BE / 0X0',data.be,''],['WIN RATE',pct(data.rate),'']];
 const bars=[0,1,2,3].map(n=>'<div class="data-row"><span>'+n+' alvo'+(n===1?'':'s')+'</span><b>'+data.distribution[n]+' sinais</b></div>').join('');
 return header('Dashboard · '+(ac?.name||'Grupo Grátis'),'Estatísticas de alvos e pontuação — sem valores financeiros · Atualização 04/12',btn('▧ Relatório','report')+btn('⊕ Novo sinal','newTrade','primary'))+
 '<div class="card" style="margin-bottom:12px">'+freeGroupAccountOptions(accountId)+'</div>'+
 '<div class="stats">'+cards.map(([label,value,cls])=>stat(label,value,'◎',cls)).join('')+'</div>'+
 '<div class="card chart-card"><h3>Curva de Pontuação Acumulada</h3>'+chartLine(data.curve)+'</div>'+
 '<div class="grid2"><div class="card subcard"><h3>Alvos por sinal</h3>'+bars+'</div><div class="card subcard"><h3>Resumo de resultados</h3><div class="data-row"><span>Pontos médios por sinal</span><b>'+fnum(data.count?data.points/data.count:0)+' pts</b></div><div class="data-row"><span>Sinais registrados</span><b>'+data.count+'</b></div><p class="muted">Esta visualização é exclusiva do Grupo Grátis. Não movimenta capital, P&L ou payoff em R.</p></div></div>';
}
function accountName(t){return accountOf(t)?.name||'Conta removida'}
function recentList(trades,limit=6){if(!trades.length)return blank('Nenhuma operação','Registre sua primeira operação.','newTrade','Nova operação');return [...trades].reverse().slice(0,limit).map(t=>`<div class="data-row" style="padding:9px 0;cursor:pointer" data-action="details" data-id="${t.id}"><span>${datePt(t.date)} · <strong>${esc(t.asset)}</strong> · ${esc(t.direction)}</span><b class="${col(tnet(t))}">${money(tnet(t))}</b></div>`).join('')}
function dashboard(){if(S.accounts.some(a=>String(a.id)===String(dashboardAccount)&&isFreeGroupAccountName(a.name)))return freeGroupDashboard(dashboardAccount);const allTrades=onlyFinancialTrades(activeTrades()),t=dashboardAccount==='all'?allTrades:allTrades.filter(x=>String(x.accountId)===String(dashboardAccount)),m=metrics(t),hours=grouped(t,x=>(x.start||'—').slice(0,2)+'h'),accountSet=S.accounts.map(a=>({name:a.name,capital:a.initial_capital,balance:num(a.initial_capital)+allTrades.filter(x=>String(x.accountId)===String(a.id)).reduce((s,x)=>s+tnet(x),0)}));
 const payoffAcumulado=m.payoffAcumuladoR;
 const financialSummary=m.financialCount>0;
 const trendClass=value=>value>0.000001?'positive':value< -0.000001?'negative':'';
 const stats=[['LUCRO LÍQUIDO',m.financialCount?amount(m.net):'—','$',m.financialCount?trendClass(m.net):''],['WIN RATE',pct(m.winrate),'◎',m.winrateMin===null?'':m.winrate>=m.winrateMin?'positive':'negative'],['WIN RATE MÍN. (EMPATE)',m.winrateMin===null?'—':pct(m.winrateMin),'◎',''],['PROFIT FACTOR',m.financialCount?(m.pf===Infinity?'∞':fnum(m.pf)):'—','↗',!m.financialCount?'':m.pf>1?'positive':m.pf<1?'negative':''],['TOTAL TRADES',m.count,'▥',''],['WINS / LOSSES',m.wins+' / '+m.losses,'◎',''],['MÉDIA GAIN',amount(m.avgGain),'↗',trendClass(m.avgGain)],['MÉDIA LOSS',amount(m.avgLoss),'↘',trendClass(m.avgLoss)],['PAYOFF ACUMULADO',payoffAcumulado===null?'—':fnum(payoffAcumulado)+'R','⇄',payoffAcumulado===null?'':trendClass(payoffAcumulado)],['MELHOR TRADE',amount(m.best),'♙',trendClass(m.best)],['PIOR TRADE',amount(m.worst),'ϟ',trendClass(m.worst)],['EXPECTATIVA',amount(m.expectancy),'∿',trendClass(m.expectancy)],['DRAWDOWN MÁX',amount(m.drawdown),'↘',m.drawdown>0?'negative':''],['MÉDIA R:R',fnum(m.avgRR),'%',trendClass(m.avgRR)]];
 const blocks={equity:`<div class="card chart-card">${cardTitle('Curva de Capital')}${chartLine(m.equity)}</div>`,distribution:`<div class="card subcard"><h3>Distribuição Win / Loss</h3>${donut(m)}</div>`,assets:`<div class="card subcard"><h3>Profit por Ativo</h3>${chartBars(grouped(t,x=>x.asset))}</div>`,strategies:`<div class="card subcard"><h3>Profit por Estratégia</h3>${chartBars(grouped(t,x=>x.strategy||'Sem estratégia'))}</div>`,weekdays:`<div class="card subcard"><h3>Profit por Dia da Semana</h3>${chartBars(grouped(t,x=>formatWeek(x.date)))}</div>`,hours:`<div class="card subcard"><h3>Resultado por Horário</h3>${chartBars(hours)}</div>`,metrics:`<div class="card subcard"><h3>Métricas Profissionais</h3>${[['Drawdown máximo',amount(m.drawdown)],['Seq. vitórias',m.winStreak],['Seq. derrotas',m.lossStreak],['Expectativa por trade',amount(m.expectancy)],['Consistência',pct(m.consistency)],['Média R:R',fnum(m.avgRR)],['Profit factor',m.pf===Infinity?'∞':fnum(m.pf)],['Payoff acumulado (R)',m.payoffAcumuladoR===null?'—':fnum(m.payoffAcumuladoR)+'R'],['Win Rate mínimo (empate)',m.winrateMin===null?'—':pct(m.winrateMin)],['Payoff Win',m.payoffWin===null?'—':amount(m.payoffWin)],['Payoff Loss',m.payoffLoss===null?'—':amount(m.payoffLoss)],['Payoff Win / Loss',m.payoffRatio===null?'—':fnum(m.payoffRatio)],['Tempo total de estudo',timefmt(S.sessions.reduce((s,r)=>s+num(r.seconds),0))]].map(([k,v])=>`<div class="data-row"><span>${k}</span><b>${v}</b></div>`).join('')}</div>`,performance:`<div class="card subcard"><h3>Análise de Performance</h3>${(()=>{const ba=grouped(t,x=>x.asset),st=grouped(t,x=>x.strategy||'Sem estratégia'),hr=hours;return [['Melhor ativo',ba[0]?.key||'—'],['Pior ativo',ba.at(-1)?.key||'—'],['Melhor estratégia',st[0]?.key||'—'],['Pior estratégia',st.at(-1)?.key||'—'],['Melhor horário',hr[0]?.key||'—'],['Pior horário',hr.at(-1)?.key||'—']].map(([k,v])=>`<div class="data-row"><span>${k}</span><b>${esc(v)}</b></div>`).join('')})()}</div>`};
 const b=(P.blocks||basePrefs.blocks).filter(x=>blocks[x]);const outer=b.filter(x=>x!=='equity');
 return header('Dashboard','Visão geral da sua performance',btn('▧ Relatório','report')+btn('📷 Colocar foto','editProfile')+btn('⊕ Nova Operação','newTrade','primary'))+
  `<div class="card" style="margin-bottom:12px"><label for="dashboardAccountSelect">Estatísticas da conta</label><select id="dashboardAccountSelect" style="margin-top:8px;min-height:36px"><option value="all">Todas as contas</option>${S.accounts.map(a=>`<option value="${a.id}" ${String(dashboardAccount)===String(a.id)?'selected':''}>${esc(a.name)}</option>`).join('')}</select><p class="muted">As operações registradas em mais de uma conta aparecem separadamente nas estatísticas de cada conta. Contas sem agregação financeira contam WIN/LOSS, mas não somam dinheiro nem payoff em R.</p></div>`+
 `<div class="stats">${stats.map(x=>stat(...x)).join('')}</div>`+
 (b.includes('equity')?blocks.equity:'')+
 `<div class="card chart-card"><h3 class="section-title">Payoff acumulado • R líquido</h3><p class="muted">Cada trade: (resultado − taxas) ÷ risco informado. Somamos os ganhos em R e descontamos as perdas em R.</p><div class="data-row"><span>Payoff acumulado</span><b class="${col(payoffAcumulado??0)}">${payoffAcumulado===null?'—':fnum(payoffAcumulado)+'R'}</b></div>${chartLine(m.rCurve)}<div class="data-row"><span>R ganhos</span><b class="positive">+${fnum(m.totalGainR)}R</b></div><div class="data-row"><span>R perdidos</span><b class="negative">−${fnum(m.totalLossR)}R</b></div>${m.missingR?'<p class="muted">'+m.missingR+' operação(ões) sem risco válido ficaram fora do cálculo em R.</p>':''}</div>`+
 `<div class="grid2">${performanceTable(t,'strategy')}${performanceTable(t,'hour')}</div>`+
 `<div class="grid2">${outer.filter(x=>x!=='strategies'&&x!=='hours').map(x=>blocks[x]).join('')}</div>`+
 `<div class="grid2"><div class="card subcard"><h3>Operações recentes</h3>${recentList(t)}</div><div class="card subcard"><h3>Capital por conta</h3>${accountSet.length?accountSet.map(a=>`<div class="data-row"><span>${esc(a.name)} <small>(Inicial: ${amount(a.capital)})</small></span><b>${amount(a.balance)}</b></div>`).join(''):blank('Nenhuma conta cadastrada','Na primeira operação você informa o capital inicial da conta.')}</div></div>`;
}
function field(label,name,type='text',extra=''){const v=draft[name]??'';return `<div class="field"><label for="f_${name}">${esc(label)}</label><input id="f_${name}" type="${type}" data-field="${name}" value="${esc(v)}" ${extra}></div>`}
function area(label,name,placeholder='',rows=4){return `<div class="field field-full"><label>${esc(label)}</label><textarea data-field="${name}" rows="${rows}" placeholder="${esc(placeholder)}">${esc(draft[name]||'')}</textarea></div>`}
function selectField(label,name,values,placeholder='Selecione'){const val=draft[name]||'';return `<div class="field"><label>${esc(label)}</label><select data-field="${name}"><option value="">${esc(placeholder)}</option>${values.map(x=>{let value=Array.isArray(x)?x[0]:x,display=Array.isArray(x)?x[1]:x;return `<option value="${esc(value)}" ${String(val)===String(value)?'selected':''}>${esc(display)}</option>`}).join('')}</select></div>`}
function extraAccountPicker(){
 if(editingId||S.accounts.length<2)return '';
 const chosen=new Set((draft.extraAccounts||[]).map(String));
 const accounts=S.accounts.filter(a=>String(a.id)!==String(draft.accountId));
 return `<div class="field field-full" style="margin-top:8px"><label>Replicar em outras contas (opcional)</label><p class="muted">Escolha se cada conta deve somar valores ao capital ou contar somente WIN/LOSS, como um grupo de sinais.</p><div style="display:grid;gap:10px;margin-top:12px">${accounts.map(a=>{
  const id=String(a.id),on=chosen.has(id),v=draft.multiOverrides?.[id]||{};
  return `<div style="border:1px solid var(--line);border-radius:10px;padding:12px">
   <label style="display:flex;gap:9px;align-items:center"><input type="checkbox" data-extra-account="${id}" ${on?'checked':''}><strong>${esc(a.name)}</strong> <small class="muted">${esc(a.currency)}</small></label>
   ${on?`<label style="display:flex;gap:8px;align-items:center;margin:10px 0"><input type="checkbox" data-extra-financial="${id}" ${v.financialEnabled!==false?'checked':''}>Agregar valores financeiros desta conta</label>
   ${v.financialEnabled===false?`<div class="field"><label>Resultado do sinal</label><select data-extra-outcome="${id}"><option value="auto" ${(!v.signalOutcome||v.signalOutcome==='auto')?'selected':''}>Usar resultado da operação principal</option><option value="win" ${v.signalOutcome==='win'?'selected':''}>WIN</option><option value="loss" ${v.signalOutcome==='loss'?'selected':''}>LOSS</option><option value="be" ${v.signalOutcome==='be'?'selected':''}>BE / 0x0</option></select></div>`:`<div class="form-grid"><div class="field"><label>Risco (opcional)</label><input type="number" step="any" data-extra-value="risk" data-extra-id="${id}" placeholder="Igual à principal" value="${esc(v.risk??'')}"></div><div class="field"><label>Resultado bruto (opcional)</label><input type="number" step="any" data-extra-value="pnl" data-extra-id="${id}" placeholder="Igual à principal" value="${esc(v.pnl??'')}"></div><div class="field"><label>Taxas (opcional)</label><input type="number" step="any" data-extra-value="fees" data-extra-id="${id}" placeholder="Igual à principal" value="${esc(v.fees??'')}"></div></div>`}`:''}
   </div>`;
 }).join('')}</div></div>`;
}
function imgsHtml(){return `<div class="field field-full"><label>Prints do gráfico</label><div class="upload" data-action="uploadImage">↥ &nbsp; Clique para anexar prints (PNG, JPG, WEBP) ou cole com <b>Ctrl + V</b></div><div class="helper">As imagens ficam salvas somente neste computador. Limite: 14 MB por imagem.</div><div class="thumbs">${(draft.images||[]).map((src,i)=>`<div class="thumb"><img src="${esc(src)}" data-action="previewDraft" data-index="${i}" alt="Print ${i+1}"><button class="remove" data-action="removeDraftImage" data-index="${i}" title="Excluir print">✕</button></div>`).join('')}</div></div>`}
function tabContent(){switch(formTab){
case 'Análise':return `<div class="form-grid">${imgsHtml()}${area('Texto da Análise','analysis','Explique sua leitura de mercado, contexto, motivos da entrada, regiões importantes, gerenciamento planejado e observações relevantes...',7)}</div>`;
case 'Básico':return `<div class="form-grid">${field('Data','date','date')}${field('Horário de entrada','start','time')}${field('Horário de saída','end','time')}<div class="field"><label>Duração</label><input type="text" value="${duration(draft.start,draft.end)}" disabled></div>${field('Ativo','asset','text','list="assetSuggest" placeholder="Ex.: NASDAQ, XAUUSD, USTEC"')}${selectField('Mercado','market',['Futuros','Forex','CFD','Ações','Opções','Criptomoedas','Outros'])}${selectField('Tipo de Operação','direction',['Compra','Venda'])}<div class="field"><label>Estratégia</label><div class="chiprow"><select data-field="strategy" style="flex:1;min-width:130px"><option value="">Selecione</option>${S.strategies.map(x=>`<option ${draft.strategy===x.name?'selected':''}>${esc(x.name)}</option>`).join('')}</select><button class="btn small" data-action="addStrategy" title="Cadastrar e salvar estratégia">+ Nova</button></div></div><div class="field"><label>Tipo de Conta</label><input value="${esc(S.accounts.find(a=>String(a.id)===String(draft.accountId))?.kind||'Definido pela conta')}" disabled></div><div class="field"><label>Nome da Conta</label><div class="chiprow"><select data-field="accountId" style="flex:1;min-width:130px"><option value="">Selecione</option>${S.accounts.map(a=>`<option value="${a.id}" ${String(draft.accountId)===String(a.id)?'selected':''}>${esc(a.name)} · ${esc(a.kind)} · ${amount(a.initial_capital,a.currency)}</option>`).join('')}</select><button class="btn small" data-action="addAccount">+ Nova</button></div></div><datalist id="assetSuggest"><option value="NASDAQ"><option value="USTEC"><option value="XAUUSD"><option value="US30"><option value="ES"><option value="NQ"><option value="SPX"><option value="DXY"></datalist>${extraAccountPicker()}<div class="field field-full" style="border:1px solid var(--line);padding:12px;border-radius:10px"><label style="display:flex;align-items:center;gap:8px"><input type="checkbox" data-field="sentToGroup" ${draft.sentToGroup?'checked':''}> Enviei este trade ao grupo de sinais</label><small class="muted">Contará somente WIN/LOSS no relatório do grupo; não altera capital ou payoff.</small>${draft.sentToGroup?`<label>Resultado do sinal</label><select data-field="groupOutcome"><option value="auto" ${(!draft.groupOutcome||draft.groupOutcome==='auto')?'selected':''}>Mesmo resultado da operação</option><option value="win" ${draft.groupOutcome==='win'?'selected':''}>WIN</option><option value="loss" ${draft.groupOutcome==='loss'?'selected':''}>LOSS</option><option value="be" ${draft.groupOutcome==='be'?'selected':''}>BE / 0x0</option></select>`:''}</div></div><p class="info-note" style="margin-top:18px">Uma conta nova exige informar o capital inicial. Você pode cadastrar quantas contas e estratégias quiser, e elas ficarão disponíveis nos próximos trades.</p>`;
case 'Resultado':return `<div class="form-grid">${field('Preço de Entrada','entry','number','step="any"')}${field('Preço de Saída','exit','number','step="any"')}${field('Preço do Stop','stop','number','step="any"')}${field('Pontos que o preço avançou a favor após minha saída','afterExitPoints','number','min="0" step="any" placeholder="Ex.: 80"')}<div class="field field-full"><small class="muted">Informe somente o movimento favorável adicional depois da saída. O limite analisado é 5 vezes o risco em pontos (distância entre entrada e stop). ${afterExitRiskPoints(draft)?'1R = '+fnum(afterExitRiskPoints(draft))+' pts · limite = '+fnum(5*afterExitRiskPoints(draft))+' pts':'Preencha entrada e stop para definir o limite de 5R.'}</small></div><div class="field field-full"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-field="financialEnabled" ${draft.financialEnabled!==false?'checked':''}>Agregar valores financeiros desta conta</label><small class="muted">Desmarque se for um sinal. Nesse caso, a conta conta WIN/LOSS sem somar dinheiro ou R.</small>${draft.financialEnabled===false?`<label>Resultado do sinal</label><select data-field="signalOutcome"><option value="auto" ${(!draft.signalOutcome||draft.signalOutcome==='auto')?'selected':''}>Pelo resultado bruto informado</option><option value="win" ${draft.signalOutcome==='win'?'selected':''}>WIN</option><option value="loss" ${draft.signalOutcome==='loss'?'selected':''}>LOSS</option><option value="be" ${draft.signalOutcome==='be'?'selected':''}>BE / 0x0</option></select>`:''}</div>${field('Risco Financeiro ($)','risk','number','step="any" placeholder="Ex.: 30"')}${field('Resultado Financeiro Bruto ($)','pnl','number','step="any" placeholder="Ex.: 50 ou -20"')}${field('Custos / Taxas ($)','fees','number','step="any" placeholder="Ex.: 1.20"')}<div class="field"><label>Resultado em Pontos</label><input id="computedPoints" disabled></div><div class="field"><label>Resultado Líquido</label><input id="computedNet" disabled></div><div class="field"><label>Resultado % sobre capital inicial</label><input id="computedPct" disabled></div><div class="field"><label>Resultado R:R (calculado pelo risco)</label><input id="computedRR" disabled></div><p class="info-note field-full">O P&L informado é o resultado bruto da posição. O líquido desconta as taxas. O resultado em pontos respeita Compra/Venda. Para calcular o R:R realizado, informe o risco financeiro da operação.</p></div>`;
case 'Psicologia':return `<div class="form-grid">${selectField('Seguiu seu plano?','followed',['Sim','Não','Parcialmente'])}${selectField('Operou por impulso?','impulsive',['Não','Sim'])}${selectField('Fez revenge trade?','revenge',['Não','Sim'])}${field('Confiança (0 a 10)','confidence','number','min="0" max="10"')}${field('Disciplina (0 a 10)','discipline','number','min="0" max="10"')}${area('Emoções e comportamento','psychology','Como você se sentiu durante a operação?')}</div>`;
case 'Planejamento':return `<div class="form-grid">${field('Alvo 1','target1','number','step="any"')}${field('Alvo 2','target2','number','step="any"')}${field('Alvo 3','target3','number','step="any"')}${area('Gerenciamento e plano de execução','planning','Sua hipótese, invalidadores, parciais, gerenciamento e limites...',5)}</div>`;
case 'Contexto':return `<div class="form-grid">${selectField('Timeframe','timeframe',['15 Segundos','30 Segundos','1 Minuto','2 Minutos','3 Minutos','5 Minutos','15 Minutos','30 Minutos','1 Hora','4 Horas','Diário','Semanal'])}${selectField('Tendência do Mercado','trend',['Alta','Baixa','Lateral'])}${area('Contexto de mercado','notes','Ex.: tendência, notícias, suporte, resistência, VWAP, GEX...',5)}</div>`;
case 'Revisão':return `<div class="form-grid">${area('Análise pós-operação','review','O trade se desenvolveu como você esperava?')}${area('O que fez bem','good')}${area('O que precisa melhorar','improve')}${area('Erros cometidos','mistakes')}${area('Aprendizados','lessons')}<div class="field field-full"><label>Nota geral</label><div class="star-rating">${[1,2,3,4,5].map(n=>`<button type="button" data-action="rate" data-val="${n}" class="${num(draft.rating)>=n?'on':''}">★</button>`).join('')}</div></div>${field('Tags (separadas por vírgula)','tag','text','placeholder="Ex.: setup A, manhã, tendência"')}<div class="field"><label>Favoritar este trade</label><div class="switch-row"><input type="checkbox" data-field="favorite" ${draft.favorite?'checked':''}> <span class="muted">Destacar no Feed</span></div></div>${imgsHtml()}</div>`;
}}
function duration(start,end){if(!start||!end)return 'Calculada automaticamente';const [a,b]=[start,end].map(s=>{let x=s.split(':').map(Number);return x[0]*60+x[1]});let v=b-a;if(v<0)v+=1440;return `${Math.floor(v/60)?Math.floor(v/60)+'h ':''}${v%60}min`}
function newTrade(){draft={date:localDate(),start:'',end:'',asset:'',market:'Futuros',direction:'Compra',strategy:'',accountId:S.accounts[0]?.id||'',images:[],pnl:'',fees:'',financialEnabled:true,sentToGroup:false,groupOutcome:'auto',noTrade:false,rating:3};editingId=null;formTab='Análise';nav('operation')}
function editTrade(id){const t=S.trades.find(x=>x.id===+id);if(!t)return;draft=structuredClone(t);editingId=t.id;formTab='Análise';nav('operation')}
function operation(){
 const free=isFreeGroupDraft(draft)&&!draft.noTrade;
 const selector='<div class="card pad" style="margin-bottom:12px"><div class="field"><label>Conta da operação</label><select data-field="accountId"><option value="">Selecione a conta</option>'+S.accounts.map(ac=>'<option value="'+ac.id+'" '+(String(draft.accountId)===String(ac.id)?'selected':'')+'>'+esc(ac.name)+'</option>').join('')+'</select></div></div>';
 return `<div class="form-wrap">${header(editingId?'Editar Operação':'Análise / Operação',free?'Registro simplificado do Grupo Grátis':'Registre todos os detalhes do trade',btn('← Voltar ao Feed','goFeed',''))}${selector}${free?freeGroupForm():`<div class="notice"><input type="checkbox" data-field="noTrade" ${draft.noTrade?'checked':''}><div><strong>Hoje não operei</strong><small>Marque se decidiu não operar neste dia. Registra um dia sem operações, sem interferir nos resultados financeiros.</small></div></div>${draft.noTrade?`<div class="card pad"><div class="form-grid">${field('Data','date','date')}${area('Por que não operei?','notes','Sua decisão e aprendizados do dia...',3)}</div></div>`:`<div class="tabbar">${tabs.map(t=>`<button data-action="tab" data-tab="${esc(t)}" class="${formTab===t?'active':''}">${esc(t)}</button>`).join('')}</div><div class="card pad">${tabContent()}</div>`}`}<div class="form-actions">${btn('Cancelar','goFeed')}${btn(editingId?'Salvar alterações':free?'Registrar sinal':'Registrar Operação','saveTrade','primary')}</div></div>`;
}
function computed(){const points=(num(draft.exit)-num(draft.entry))*(draft.direction==='Venda'?-1:1),net=num(draft.pnl)-num(draft.fees),risk=Math.abs(num(draft.risk)),account=S.accounts.find(x=>String(x.id)===String(draft.accountId));const rr=risk?net/risk:0;draft.rr=risk?String(rr):'';if($('#computedPoints'))$('#computedPoints').value=(draft.exit!==''&&draft.entry!==''?fnum(points):'—');if($('#computedNet'))$('#computedNet').value=amount(net);if($('#computedPct'))$('#computedPct').value=account?.initial_capital?`${pct(net/account.initial_capital*100)} (capital inicial)`:'—';if($('#computedRR'))$('#computedRR').value=risk?`${fnum(rr)} R`:'—'}
async function uploadImages(files){for(let f of files){if(!f.type.startsWith('image/')){toast('Use uma imagem PNG, JPG, WEBP ou GIF');continue}let data=await readData(f);let p=await api('/api/upload',{data});draft.images??=[];draft.images.push(p.path)}render()}
function readData(file){return new Promise((ok,fail)=>{let r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>fail(new Error('Erro de leitura do arquivo'));r.readAsDataURL(file)})}
async function saveTrade(){
 if(tradeSaveInProgress)return;
 tradeSaveInProgress=true;
 try{
 draft.date ||= localDate();draft.images||=[];
 let p={...draft};delete p.id;delete p.extraAccounts;delete p.multiOverrides;
 p.accountId=p.accountId?Number(p.accountId):null;
 if(isFreeGroupDraft(p)&&!p.noTrade){
  const rawCount=String(p.freeGroupTargets??'').trim(),rawPoints=String(p.freeGroupPoints??'').trim().replace(',','.');
  if(!/^[0-3]$/.test(rawCount))throw Error('Selecione quantos alvos foram atingidos (0 a 3)');
  if(!rawPoints||!Number.isFinite(Number(rawPoints)))throw Error('Informe a pontuação do sinal');
  const targets=Number(rawCount),points=Number(rawPoints);
  p={...p,freeGroupRecord:true,freeGroupTargets:targets,freeGroupPoints:points,financialEnabled:false,sentToGroup:true,groupOutcome:freeGroupOutcome(targets,points),signalOutcome:freeGroupOutcome(targets,points),risk:'',pnl:'',fees:'',rr:'',asset:'Grupo Grátis',images:[]};
  for(const key of ['entry','exit','stop','afterExitPoints','mfePoints','target1','target2','target3'])p[key]='';
  if(!p.accountId)throw Error('Selecione a conta Grupo Grátis');
  await api('/api/trades',{id:editingId,trade:p});
  await reload();toast(editingId?'Sinal atualizado':'Sinal do Grupo Grátis registrado');nav('feed');return;
 }
 if(!p.noTrade){
  p.financialEnabled=p.financialEnabled!==false;
  p.rr=p.financialEnabled&&num(p.risk)?String((num(p.pnl)-num(p.fees))/Math.abs(num(p.risk))):'';
  if(!p.asset?.trim())throw Error('Informe o ativo na aba Básico');
  if(!p.accountId)throw Error('Escolha uma conta na aba Básico, ou cadastre uma nova');if(String(p.afterExitPoints??'').trim()!==''){
   const post=Number(String(p.afterExitPoints).replace(',','.'));
   const unit=afterExitRiskPoints(p);
   if(!Number.isFinite(post)||post<0)throw Error('Informe pontos após saída válidos (zero ou positivo)');
   if(!unit)throw Error('Preencha preços de entrada e stop diferentes para calcular 5R após a saída');
   if(post>unit*5+1e-7)throw Error('O movimento após saída não pode ultrapassar 5R ('+fnum(unit*5)+' pontos).');
  }
 }
 const extra=(!editingId&&!p.noTrade)?[...new Set((draft.extraAccounts||[]).map(Number))].filter(id=>id!==p.accountId):[];
 if(extra.length){
  const selected=[{accountId:p.accountId},...extra.map(id=>{
   const v=draft.multiOverrides?.[String(id)]||{};
   const account={accountId:id,financialEnabled:v.financialEnabled!==false,signalOutcome:v.signalOutcome||'auto'};
   for(const key of ['risk','pnl','fees'])if(String(v[key]??'').trim()!=='')account[key]=String(v[key]).trim();
   return account;
  })];
  await api('/api/trades/multi',{trade:p,accounts:selected});
 }else await api('/api/trades',{id:editingId,trade:p});
 await reload();
 toast(editingId?'Operação atualizada':extra.length?'Operação registrada em '+(extra.length+1)+' contas':'Operação registrada com sucesso');
 nav('feed');
 }finally{tradeSaveInProgress=false;}
}
function feed(){const t=[...S.trades].sort((a,b)=>((b.date||'')+(b.start||'')).localeCompare((a.date||'')+(a.start||'')));
 return header('Feed','Suas operações recentes',btn('⊕ Nova Operação','newTrade','primary'))+(t.length?`<div class="feed-grid">${t.map(x=>`<article class="card feed-card" data-action="details" data-id="${x.id}"><div class="feed-top"><div><strong>${esc(x.noTrade?'Não operei':x.asset)}</strong> <span class="pill">${esc(x.strategy||'Sem estratégia')}</span> ${x.favorite?'⭐':''}</div><strong class="${col(tnet(x))}">${x.noTrade?'—':financialEnabled(x)?money(tnet(x)):tradeOutcome(x)>0?'WIN':tradeOutcome(x)<0?'LOSS':'BE'}</strong></div><div class="feed-info"><span>▦ ${datePt(x.date)}</span><span>◷ ${esc(x.start||'—')}</span><span>${esc(x.market||'')}</span><span>${esc(x.direction||'')}</span><span>${esc(accountName(x))}</span></div>${x.images?.length?`<div class="feed-pic" data-action="study" data-id="${x.id}" data-index="0"><img src="${esc(x.images[0])}" alt="Print do trade ${esc(x.asset)}"></div>`:`<div class="feed-pic empty-pic">${x.noTrade?'Dia sem operação':'Sem print anexado'}</div>`}<div class="feed-footer"><span class="muted">${esc((x.analysis||x.review||'').slice(0,100))}</span><a data-action="details" data-id="${x.id}">Ver detalhes →</a></div></article>`).join('')}</div>`:blank('Seu feed está vazio','Adicione sua primeira operação para começar a registrar o histórico.','newTrade','Registrar operação'))}
function details(id){const t=S.trades.find(x=>x.id===+id);if(!t)return;let rating='★'.repeat(num(t.rating))+'☆'.repeat(5-num(t.rating));let durationText=duration(t.start,t.end);return `<div class="form-wrap">${header(esc(t.asset||'Dia sem operações'),`${datePt(t.date)} · ${esc(t.start||'—')}–${esc(t.end||'—')}`,btn('✎ Editar','editTrade','',`data-id="${t.id}"`)+btn('♜ Excluir','deleteTrade','danger',`data-id="${t.id}"`))}<div class="details-top ${tnet(t)<0?'negative':''}"><small style="font-size:11px;display:block;opacity:.7">${financialEnabled(t)?'RESULTADO LÍQUIDO':'RESULTADO DO SINAL'}</small>${t.noTrade?'Não operei':financialEnabled(t)?money(tnet(t)):tradeOutcome(t)>0?'WIN · sem agregação financeira':tradeOutcome(t)<0?'LOSS · sem agregação financeira':'BE · sem agregação financeira'}</div><div class="details-layout"><div class="card"><h3>Informações</h3>${[['Mercado',t.market],['Direção',t.direction],['Estratégia',t.strategy],['Ativo',t.asset],['Duração',durationText],['Timeframe',t.timeframe],['Conta',accountName(t)]].map(([l,v])=>`<div class="data-row"><span>${l}</span><b>${esc(v||'—')}</b></div>`).join('')}</div><div class="card"><h3>Gerenciamento</h3>${[['Entrada',t.entry],['Saída',t.exit],['Stop',t.stop],['Risco',t.risk?amount(t.risk):'—'],['P&L bruto',amount(t.pnl)],['Taxas',amount(t.fees)],['Alvo 1',t.target1],['Alvo 2',t.target2],['Alvo 3',t.target3],['R:R realizado',t.rr?fnum(t.rr)+' R':'—']].map(([l,v])=>`<div class="data-row"><span>${l}</span><b>${esc(v??'—')}</b></div>`).join('')}</div><div class="card"><h3>Psicologia</h3>${[['Seguiu plano',t.followed],['Impulso',t.impulsive],['Revenge',t.revenge],['Confiança',t.confidence?`${t.confidence}/10`:'—'],['Disciplina',t.discipline?`${t.discipline}/10`:'—']].map(([l,v])=>`<div class="data-row"><span>${l}</span><b>${esc(v||'—')}</b></div>`).join('')}</div><div class="card"><h3>Avaliação</h3><div class="rating" style="font-size:23px;margin:20px 0">${rating}</div><p class="muted">${esc(t.tag||'Sem tags')}</p></div></div><div class="card pad" style="margin-top:15px"><h3 class="section-title">Análises e aprendizados</h3>${[['Análise pré-trade','analysis'],['Planejamento','planning'],['Contexto','notes'],['Psicologia','psychology'],['Revisão','review'],['O que fez bem','good'],['Melhorias','improve'],['Erros','mistakes'],['Aprendizados','lessons']].filter(x=>t[x[1]]).map(([l,k])=>`<h4>${l}</h4><p style="white-space:pre-wrap;line-height:1.65">${esc(t[k])}</p>`).join('')||'<p class="muted">Nenhuma anotação adicionada.</p>'}${t.images?.length?`<h4>Prints</h4><div class="thumbs">${t.images.map((x,i)=>`<div class="thumb"><img src="${esc(x)}" data-action="study" data-id="${t.id}" data-index="${i}"></div>`).join('')}</div>`:''}</div></div>`}
function calendarPayoff(trades){
 let total=0,count=0;
 const entries=[];
 for(const t of trades.filter(financialEnabled)){
  const raw=String(t.risk??'').trim().replace(',','.');
  const risk=raw===''?NaN:Number(raw);
  const hasPnl=t.pnl!==null&&t.pnl!==undefined&&String(t.pnl).trim()!=='';
  const valid=hasPnl&&Number.isFinite(risk)&&risk>0;
  const r=valid?tnet(t)/risk:null;
  if(valid&&Number.isFinite(r)){total+=r;count++;}
  entries.push({trade:t,r:valid&&Number.isFinite(r)?r:null,risk:valid?risk:null});
 }
 return {total,count,missing:trades.filter(financialEnabled).length-count,complete:count===trades.filter(financialEnabled).length&&count>0,entries};
}
function calendarPayoffDisplay(p){
 return p.complete?fnum(p.total)+'R':p.count||p.missing?'—':'—';
}
function calendarPayoffAudit(p){
 if(!p.missing)return '';
 return '<p class="muted" style="margin:7px 0">Payoff incompleto: '+p.count+' de '+(p.count+p.missing)+' operação(ões) com risco e resultado válidos. Preencha os campos ausentes para calcular o R total do dia.</p>';
}

function freeGroupCalendar(accountId){
 const ac=S.accounts.find(a=>String(a.id)===String(accountId)),name=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(calendarAt),year=calendarAt.getFullYear(),month=calendarAt.getMonth(),prefix=year+'-'+String(month+1).padStart(2,'0'),first=new Date(year,month,1).getDay(),last=new Date(year,month+1,0).getDate();
 const monthItems=activeTrades().filter(t=>String(t.accountId)===String(accountId)&&t.freeGroupRecord===true&&t.date?.startsWith(prefix)),m=freeGroupStatistics(monthItems);
 const cells=Array.from({length:first},()=>'<div class="cal-cell"></div>').concat(Array.from({length:last},(_,i)=>{const day=i+1,date=prefix+'-'+String(day).padStart(2,'0'),items=monthItems.filter(t=>t.date===date),points=items.reduce((v,t)=>v+Number(t.freeGroupPoints||0),0),targets=items.reduce((v,t)=>v+Number(t.freeGroupTargets||0),0);
 return '<button class="cal-cell '+(items.length?(points>0?'gain':points<0?'lose':''):'')+(selectedDay===date?' chosen':'')+'" data-action="calendarDay" data-date="'+date+'"><span class="daynum">'+day+'</span>'+(items.length?'<b class="'+col(points)+'">'+(points>0?'+':'')+fnum(points)+' pts</b><small>'+targets+' alvos · '+items.length+' sinais</small>':'')+'</button>';}));
 const selected=selectedDay?monthItems.filter(t=>t.date===selectedDay):[],dayStats=freeGroupStatistics(selected);
 return header('Calendário · '+(ac?.name||'Grupo Grátis'),'Pontuação e alvos por dia · Atualização 04/12')+
 '<div class="card" style="margin-bottom:12px"><label for="calendarAccountSelect">Visualizar calendário da conta</label><select id="calendarAccountSelect"><option value="all">Todas as contas (financeiro)</option>'+S.accounts.map(a=>'<option value="'+a.id+'" '+(String(calendarAccount)===String(a.id)?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></div>'+
 '<div class="calendar-top"><div class="card"><label>Sinais do mês</label><strong>'+m.count+'</strong></div><div class="card"><label>Pontuação do mês</label><strong class="'+col(m.points)+'">'+fnum(m.points)+' pts</strong></div><div class="card"><label>Alvos do mês</label><strong>'+m.targets+'</strong></div><div class="card"><label>Win Rate</label><strong>'+pct(m.rate)+'</strong></div></div>'+
 '<div class="card calendar-card"><div class="cal-head">'+btn('‹','prevMonth','small')+'<strong>'+esc(name)+'</strong>'+btn('›','nextMonth','small')+'</div><div class="cal-grid">'+['DOM','SEG','TER','QUA','QUI','SEX','SÁB'].map(x=>'<div class="cal-week">'+x+'</div>').join('')+cells.join('')+'</div></div>'+
 (selectedDay?'<div class="card day-detail"><div class="feed-top"><strong>'+datePt(selectedDay)+'</strong>'+btn('✕','closeDay','small')+'</div><div class="data-row"><span>Pontos do dia</span><b class="'+col(dayStats.points)+'">'+fnum(dayStats.points)+' pts</b></div><div class="data-row"><span>Alvos do dia</span><b>'+dayStats.targets+'</b></div>'+selected.map(t=>'<div class="day-item" data-action="details" data-id="'+t.id+'"><b>'+Number(t.freeGroupTargets||0)+' alvo(s)</b><span class="'+col(Number(t.freeGroupPoints||0))+'">'+fnum(Number(t.freeGroupPoints||0))+' pts</span></div>').join('')+'</div>':'');
}
function calendar(){if(S.accounts.some(a=>String(a.id)===String(calendarAccount)&&isFreeGroupAccountName(a.name)))return freeGroupCalendar(calendarAccount);const year=calendarAt.getFullYear(),month=calendarAt.getMonth(),first=new Date(year,month,1).getDay(),last=new Date(year,month+1,0).getDate(),name=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(calendarAt),prefix=`${year}-${String(month+1).padStart(2,'0')}`;
 const dayTrades=onlyFinancialTrades(activeTrades()).filter(t=>t.date.startsWith(prefix)&&(calendarAccount==='all'||String(t.accountId)===String(calendarAccount))),metric=metrics(dayTrades),today=localDate();const current=selectedDay.startsWith(prefix)?selectedDay:'';
 const cells=Array.from({length:first},()=>`<button class="cal-cell" disabled></button>`).concat(Array.from({length:last},(_,i)=>{const day=i+1,s=`${prefix}-${String(day).padStart(2,'0')}`,list=dayTrades.filter(t=>t.date===s),v=list.reduce((a,x)=>a+tnet(x),0),dayR=calendarPayoff(list),noOps=S.trades.some(t=>t.date===s && t.noTrade);
 return `<button class="cal-cell ${list.length?(v>0?'gain':v<0?'lose':''):''} ${s===today?'today':''} ${current===s?'chosen':''}" data-action="calendarDay" data-date="${s}"><span class="daynum">${day}</span>${list.length?`<b class="${col(v)}">${list.some(financialEnabled)?money(v):'Sinais: '+list.filter(x=>tradeOutcome(x)>0).length+' WIN / '+list.filter(x=>tradeOutcome(x)<0).length+' LOSS'}</b><small>${list.length} op.</small><small class="${dayR.complete?col(dayR.total):''}" title="${dayR.complete?'Payoff em R do dia completo':'Payoff incompleto: '+dayR.count+'/'+list.length+' operações válidas'}">Payoff: ${calendarPayoffDisplay(dayR)}${dayR.missing?' ⚠':''}</small>`:noOps?'<small>Não operei</small>':''}</button>`}));
 const selected=selectedDay ? onlyFinancialTrades(S.trades).filter(t=>t.date===selectedDay&&(calendarAccount==='all'||String(t.accountId)===String(calendarAccount))) : [];
 const selectedPayoff=calendarPayoff(selected.filter(t=>!t.noTrade));
 const selectedWin=selected.filter(t=>!t.noTrade&&tradeOutcome(t)>0).length,selectedLoss=selected.filter(t=>!t.noTrade&&tradeOutcome(t)<0).length;
 return header('Calendário','Visualize seus resultados diários')+`<div class="card" style="margin-bottom:12px"><label for="calendarAccountSelect">Visualizar calendário da conta</label><select id="calendarAccountSelect"><option value="all">Todas as contas (financeiro)</option>${S.accounts.map(a=>`<option value="${a.id}" ${String(calendarAccount)===String(a.id)?'selected':''}>${esc(a.name)}</option>`).join('')}</select></div><div class="calendar-top"><div class="card"><label>Trades do Mês</label><strong>${metric.count}</strong></div><div class="card"><label>P&L do Mês</label><strong class="${col(metric.net)}">${money(metric.net)}</strong></div><div class="card"><label>Win Rate</label><strong class="primary-text">${pct(metric.winrate)}</strong></div></div><div class="card calendar-card"><div class="cal-head">${btn('‹','prevMonth','small')}<strong style="text-transform:capitalize">${esc(name)}</strong>${btn('›','nextMonth','small')}</div><div class="cal-grid">${['DOM','SEG','TER','QUA','QUI','SEX','SÁB'].map(x=>`<div class="cal-week">${x}</div>`).join('')}${cells.join('')}</div></div>${selectedDay?`<div class="card day-detail"><div class="feed-top"><strong>Operações de ${datePt(selectedDay)}</strong><div class="actions"><b class="${col(selected.reduce((s,t)=>s+tnet(t),0))}">${money(selected.reduce((s,t)=>s+tnet(t),0))}</b><small class="muted">Sinais: ${selectedWin} WIN / ${selectedLoss} LOSS</small><b class="${selectedPayoff.complete?col(selectedPayoff.total):''}" title="Payoff em R do dia">Payoff: ${calendarPayoffDisplay(selectedPayoff)}${selectedPayoff.missing?' ⚠':''}</b>${btn('✕','closeDay','small')}</div></div>${selected.length?calendarPayoffAudit(selectedPayoff)+selected.map(t=>`<div class="day-item" data-action="details" data-id="${t.id}"><span><b>${esc(t.noTrade?'Não operei':t.asset)}</b> · ${esc(t.direction||'')} <small>(${esc(t.start||'—')})</small></span><div style="display:flex;flex-direction:column;align-items:flex-end;gap:3px"><b class="${col(tnet(t))}">${t.noTrade?'—':money(tnet(t))}</b><small class="${col(calendarPayoff([t]).total)}">R: ${calendarPayoff([t]).complete?fnum(calendarPayoff([t]).total)+'R':'— · risco/resultado pendente'}</small></div></div>`).join(''):'<p class="muted">Nenhuma operação registrada nessa data.</p>'}</div>`:''}`
}
const planBase={daily:'',weekly:'',monthly:'',risk:'1',dailyLoss:'',weeklyLoss:'',maxTrades:'',rules:'',strategies:'',checklist:['Analisar o contexto','Estou emocionalmente bem','Notícias verificadas','Mercado respeitando meu setup','Estou seguindo meu plano'],checked:[]};
function plan(){const p={...planBase,...(S.settings.plan||{})};const pf=(label,k,placeholder='')=>`<div class="field"><label>${label}</label><input data-plan="${k}" value="${esc(p[k])}" placeholder="${esc(placeholder)}"></div>`;return `<div class="plan-grid">${header('Plano de Trade','Seu planejamento operacional — salvo localmente')}
 <div class="card"><h3>◎ Objetivos</h3><div class="grid3">${pf('Meta diária','daily','Ex.: $200')}${pf('Meta semanal','weekly','Ex.: $1.000')}${pf('Meta mensal','monthly','Ex.: $4.000')}</div></div>
 <div class="card"><h3>◷ Gestão de Risco</h3><div class="form-grid">${pf('Risco por operação (%)','risk','Ex.: 1')}${pf('Loss diário','dailyLoss','Ex.: $300 ou 3 trades')}${pf('Loss semanal','weeklyLoss','Ex.: $1.000')}${pf('Máx. de operações por dia','maxTrades','Ex.: 5')}</div></div>
 <div class="card"><h3>☷ Regras Operacionais</h3><div class="field"><textarea data-plan="rules" rows="5">${esc(p.rules)}</textarea></div></div>
 <div class="card"><h3>▤ Estratégias Permitidas</h3><div class="field"><textarea data-plan="strategies" rows="4">${esc(p.strategies)}</textarea></div></div>
 <div class="card"><h3>☑ Checklist Pré-Mercado</h3>${p.checklist.map((x,i)=>`<div class="checklist-item"><input type="checkbox" data-action="checkPlan" data-index="${i}" ${p.checked.includes(i)?'checked':''}><span style="flex:1;${p.checked.includes(i)?'text-decoration:line-through;color:var(--sub)':''}">${esc(x)}</span><button class="iconbtn" title="Excluir item" data-action="removeChecklist" data-index="${i}">♜</button></div>`).join('')}<div class="chiprow"><input id="newChecklist" class="btn" style="flex:1;text-align:left;font-weight:400" placeholder="Adicionar item ao checklist...">${btn('+ Adicionar','addChecklist','small')}</div></div></div>`}
function books(){return header('Livros','Sua biblioteca particular de PDFs',btn('+ Adicionar Livro','addBook','primary'))+(S.books.length?`<div class="book-grid">${S.books.map(b=>`<div class="card book-card"><div class="book-cover">▥</div><strong>${esc(b.title)}</strong><small class="muted">Página ${b.current_page}${b.page_count?' de '+b.page_count:''}</small><div class="actions">${btn('Continuar leitura','readBook','primary small',`data-id="${b.id}"`)}${btn('♜','deleteBook','small',`data-id="${b.id}" title="Excluir livro"`)}</div></div>`).join('')}</div>`:blank('Sua biblioteca está vazia','Adicione PDFs para ler no próprio diário, mantendo um marcador da página atual.','addBook','Adicionar PDF'))}
function bookReader(){const b=S.books.find(x=>x.id===+activeBook);if(!b)return books();return `<div class="page-head"><div><h1>Leitura: ${esc(b.title)}</h1><p class="muted">Ambiente de leitura focada, com acompanhamento da página</p></div>${btn('← Biblioteca','backBooks')}</div><div class="reading-bar"><span>Página salva:</span><input id="bookPage" type="number" min="1" max="${b.page_count||9999}" value="${b.current_page}" style="width:95px" class="btn"><button class="btn" data-action="savePage">Salvar página</button>${btn('Modo tela cheia','fullReader')}<span class="muted">Use o zoom e a navegação do leitor de PDF.</span></div><iframe id="readerFrame" class="reading-frame" src="${esc(b.file)}#page=${b.current_page}&toolbar=1&navpanes=0" title="Leitura de ${esc(b.title)}"></iframe><p class="helper">O visual interno do PDF depende do leitor do seu navegador. Salve a página acima para continuar de onde parou.</p>`}
function cloudPanel(){
 const c=S.cloud||{}, pending=num(c.pending), conflicts=num(c.conflicts);
 const state=c.signed_in ? (c.last_error?'Problema de conexão':'Conectado à nuvem') : 'Somente local';
 return `<div class="card setting-panel cloud-panel"><h3>☁ Sincronização Casa ↔ Escritório</h3>
 <p class="muted">O diário continua salvando neste PC e envia as alterações para seu Supabase ao conectar à internet. Use o mesmo login nos dois computadores.</p>
 <div class="cloud-summary"><b class="${c.last_error?'negative':c.signed_in?'positive':''}">${esc(state)}</b>
 <span>${c.signed_in?'Usuário: '+esc(c.email):'Dados continuam disponíveis offline'}</span></div>
 ${c.signed_in ? `<p class="helper">Pendências locais: <strong>${pending}</strong> · Conflitos a resolver: <strong>${conflicts}</strong> · Última sincronização: ${esc(c.last_sync?c.last_sync.replace('T',' '):'ainda não realizada')}</p>
 <div class="actions">${btn('↻ Sincronizar agora','cloudSync','primary')}${btn('Sair da nuvem','cloudLogout')}</div>
 ${c.last_error?`<p class="cloud-error">${esc(c.last_error)}</p>`:''}
 ${conflicts?`<div class="cloud-conflicts"><h3>Revisar conflitos antes de continuar</h3><p class="muted">O mesmo registro mudou nos dois computadores. Escolha conscientemente qual versão deseja manter.</p><div id="cloudConflictItems">${btn('Carregar conflitos','cloudConflicts')}</div></div>`:''}`:
 `<div class="form-grid" style="margin-top:15px">
 <div class="field field-full"><label>URL do projeto Supabase</label><input id="cloudUrl" autocomplete="off" placeholder="https://seu-projeto.supabase.co" value="${esc(c.url||savedCloudPublic().url||'')}"></div>
 <div class="field field-full"><label>Chave publishable pública (NUNCA a chave secret/service_role)</label><input id="cloudKey" autocomplete="off" spellcheck="false" placeholder="sb_publishable_..." value="${esc(savedCloudPublic().key||'')}"></div>
 <div class="field"><label>E-mail</label><input id="cloudEmail" type="email" autocomplete="username" placeholder="seu@email.com" value="${esc(c.email||savedCloudPublic().email||'')}"></div>
 <div class="field"><label>Senha da conta</label><input id="cloudPassword" type="password" autocomplete="current-password" placeholder="Sua senha"></div>
 </div><div class="actions" style="margin-top:15px">${btn('Conectar e sincronizar','cloudLogin','primary')}${btn('Criar conta com este e-mail','cloudSignup')}</div>
 <p class="helper">Primeiro crie um projeto Supabase e execute o arquivo SETUP_SUPABASE.sql no SQL Editor. A senha não é salva; no Windows a sessão é protegida com DPAPI.</p>
 ${c.last_error?`<p class="cloud-error">${esc(c.last_error)}</p>`:''}`}
 <p class="helper">As cópias de segurança ZIP continuam importantes. Não sincronize diretamente o arquivo diario.db por Google Drive ou OneDrive.</p>
 </div>`;
}
function settings(){const names={equity:'Curva de Capital',distribution:'Distribuição Win/Loss',assets:'Performance por Ativo',strategies:'Profit por Estratégia',weekdays:'Profit por Dia',hours:'Tempo / Horários',metrics:'Métricas Profissionais',performance:'Análise de Performance'};const palettes=[['Índigo','#635cf6'],['Azul','#3274ed'],['Verde','#009b78'],['Roxo','#8c58f6'],['Rosa','#f43b90'],['Laranja','#f97316'],['Ciano','#04a5c7'],['Cinza','#373c45']];
 return `<div class="form-narrow">${header('Configurações','Personalize seu dashboard e aparência')}${cloudPanel()}<div class="card setting-panel"><h3>▦ Editor de Layout</h3><p class="split-label">PRESETS</p><div class="preset-list">${['Padrão','Compacto','Analítico','Minimalista'].map(n=>`<button class="btn small ${P.preset===n?'active':''}" data-action="preset" data-val="${n}">${n}</button>`).join('')}</div><p class="split-label" style="margin-top:19px">COLUNAS DO DASHBOARD</p><div class="preset-list">${[2,3,4,5,6].map(n=>`<button class="btn small ${+P.columns===n?'active':''}" data-action="columns" data-val="${n}">${n}</button>`).join('')}</div><p class="split-label" style="margin-top:22px">CARDS EXIBIDOS NO DASHBOARD</p><p class="helper">Arraste os cartões para mudar sua ordem no Dashboard.</p><div class="setting-tiles">${[...new Set([...(P.blocks||[]),...Object.keys(names)])].map(k=>`<label class="setting-tile" draggable="true" data-reorder="${k}" title="Arraste para reorganizar"><input type="checkbox" data-block="${k}" ${(P.blocks||[]).includes(k)?'checked':''}>${names[k]}</label>`).join('')}</div></div><div class="card setting-panel"><h3>◉ Aparência</h3><p class="split-label">TEMA</p><div class="preset-list">${['light','dark'].map(t=>`<button class="btn small ${P.theme===t?'active':''}" data-action="theme" data-val="${t}">${t==='light'?'☼ Claro':'☾ Escuro'}</button>`).join('')}</div><p class="split-label" style="margin-top:21px">COR PRINCIPAL</p><div class="chiprow">${palettes.map(([l,c])=>`<button class="color-dot ${P.primary===c?'active':''}" title="${l}" data-action="primary" data-val="${c}" style="background:${c}"></button>`).join('')}<input id="customColor" type="color" value="${P.primary}" title="Cor personalizada"></div><p class="split-label" style="margin-top:24px">MODO COMPACTO</p><label class="switch-row"><input id="compactToggle" type="checkbox" ${P.compact?'checked':''}> Reduzir espaçamentos</label><div class="separator"></div>${btn('Restaurar padrões','resetPrefs')}</div>
 <div class="card setting-panel"><h3>◷ Contas e Estratégias</h3><p class="muted">Salve contas com capital inicial e estratégias para reutilizar no cadastro das operações.</p><div class="actions" style="margin-top:15px">${btn('+ Nova Conta','addAccount','primary small')}${btn('+ Nova Estratégia','addStrategy','small')}</div><div class="grid2" style="margin-top:15px"><div>${S.accounts.map(a=>`<div class="data-row"><span>${esc(a.name)} <small>(${amount(a.initial_capital,a.currency)})</small></span><button class="iconbtn" title="Excluir conta" data-action="deleteAccount" data-id="${a.id}">♜</button></div>`).join('')}</div><div>${S.strategies.map(a=>`<div class="data-row"><span>${esc(a.name)}</span><button class="iconbtn" title="Excluir estratégia" data-action="deleteStrategy" data-id="${a.id}">♜</button></div>`).join('')}</div></div></div>
 <div class="card setting-panel"><h3>♧ Segurança e Backup</h3><p class="muted">Exporte um ZIP com os dados, prints e livros. Recomendamos guardar cópias fora desta pasta.</p><div class="actions" style="margin-top:17px">${btn('↓ Fazer backup completo','backup','primary')}${btn('↑ Restaurar backup','restoreBackup')}</div><p class="helper">Ao restaurar, os registros atuais serão substituídos pelo backup. Uma cópia do banco anterior será mantida em data/backup_antes_restaurar.db.</p></div></div>`}
function profile(){const p=S.settings.profile||{},m=metrics(),days=[...m.days],bestDay=days.length?Math.max(...days.map(x=>x[1])):0,worstDay=days.length?Math.min(...days.map(x=>x[1])):0,totalSecs=S.sessions.reduce((s,x)=>s+num(x.seconds),0),months=new Set([...m.days.keys()].map(x=>x.slice(0,7))).size,weeks=new Set([...m.days.keys()].map(x=>{let d=new Date(x+'T12:00:00');d.setDate(d.getDate()-(d.getDay()+6)%7);return localDate(d)})).size;return `<div class="form-narrow">${header('Perfil','Seu espaço de evolução como trader',btn('✎ Editar perfil','editProfile'))}<div class="card profile-top"><div class="avatar-large" ${p.avatar?`style="background-image:url('${esc(p.avatar)}')"`:''}>${p.avatar?'':esc((p.name||'DT').split(/\s+/).map(x=>x[0]).slice(0,2).join(''))}</div><div style="flex:1"><strong>${esc(p.name||'Meu Perfil')}</strong><p class="muted">${esc(p.email||'Perfil local • sem login obrigatório')}</p><small class="muted">${esc(p.bio||'Evoluindo!')}</small></div></div><div class="smallspace"></div><div class="stats" style="grid-template-columns:repeat(3,1fr)">${stat('Lucro acumulado',amount(m.net),'↗','positive')}${stat('Win Rate',pct(m.winrate),'◎','primary-text')}${stat('Profit Factor',m.pf===Infinity?'∞':fnum(m.pf),'▤')}${stat('RR médio',fnum(m.avgRR),'◷')}${stat('Total de Trades',m.count,'▥')}${stat('Tempo de Tela',timefmt(totalSecs),'◷')}</div><div class="card chart-card">${cardTitle('Curva de Capital')}${chartLine(m.equity,220)}</div><div class="card subcard" style="margin-bottom:15px"><h3>Resumo de Performance</h3><div class="grid3">${[['Melhor dia',amount(bestDay)],['Pior dia',amount(worstDay)],['Média diária',amount(days.length?m.net/days.length:0)],['Média semanal',amount(m.net/Math.max(1,weeks))],['Média mensal',amount(m.net/Math.max(1,months))],['Capital inicial total',amount(S.accounts.reduce((a,c)=>a+num(c.initial_capital),0))]].map(([l,v])=>`<div><p class="muted">${l}</p><strong>${v}</strong></div>`).join('')}</div></div>${btn('Abrir calendário','goCalendar')}</div>`}
function openModal(title,body,footer=''){$('#modalRoot').innerHTML=`<div class="modal-bg" id="modalBackdrop"><div class="modal-box" role="dialog" aria-modal="true"><div class="modal-top"><h2>${esc(title)}</h2><button class="iconbtn" data-action="closeModal">✕</button></div>${body}${footer?`<div class="form-actions">${footer}</div>`:''}</div></div>`}
function closeModal(){$('#modalRoot').innerHTML=''}
function modalAccount(){openModal('Cadastrar nova conta',`<div class="form-grid"><div class="field"><label>Nome da conta *</label><input id="newAccountName" placeholder="Ex.: FTMO 10K"></div><div class="field"><label>Tipo de conta</label><select id="newAccountKind"><option>Pessoal</option><option>Mesa proprietária</option><option>Demo</option><option>Corretora</option></select></div><div class="field"><label>Capital inicial *</label><input id="newAccountCapital" type="number" min="0" step="any" placeholder="Ex.: 10000"></div><div class="field"><label>Moeda</label><select id="newAccountCurrency"><option value="USD">USD ($)</option><option value="BRL">BRL (R$)</option><option value="EUR">EUR (€)</option></select></div></div><p class="info-note" style="margin-top:16px">O capital inicial é necessário para calcular a evolução e o saldo dessa conta. Contas de moedas diferentes serão tratadas separadamente; o Dashboard consolida os valores numéricos sem conversão cambial.</p>`,btn('Cancelar','closeModal')+btn('Salvar Conta','saveAccount','primary'))}
function modalStrategy(){openModal('Cadastrar nova estratégia',`<div class="field"><label>Nome da estratégia *</label><input id="newStrategyName" placeholder="Ex.: Variação do Ajuste"></div>`,btn('Cancelar','closeModal')+btn('Salvar Estratégia','saveStrategy','primary'))}
function modalProfile(){const p=S.settings.profile||{};openModal('Editar perfil',`<div class="form-grid"><div class="field"><label>Nome</label><input id="proName" value="${esc(p.name||'')}"></div><div class="field"><label>E-mail (opcional)</label><input id="proEmail" type="email" value="${esc(p.email||'')}"></div><div class="field field-full"><label>Bio</label><textarea id="proBio">${esc(p.bio||'')}</textarea></div><div class="field field-full"><label>Foto de perfil</label><input type="file" id="profileImage" accept="image/*"><small class="muted">Opcional. O arquivo será guardado localmente.</small></div></div>`,btn('Cancelar','closeModal')+btn('Salvar Perfil','saveProfile','primary'))}
function reportGroupStats(trades,keyFn){const groups=new Map();for(const t of trades){const key=String(keyFn(t)||'Não informado');if(!groups.has(key))groups.set(key,{key,n:0,w:0,net:0,r:0,rcount:0});const g=groups.get(key),v=tnet(t);g.n++;g.net+=v;if(tradeOutcome(t)>0)g.w++;const raw=String(t.risk??'').trim().replace(',','.');const risk=raw===''?NaN:Number(raw);if(financialEnabled(t)&&Number.isFinite(risk)&&risk>0){g.r+=v/risk;g.rcount++;}}return [...groups.values()].sort((a,b)=>b.net-a.net);}
function reportBarSection(title,items){if(!items.length)return '<h2>'+esc(title)+'</h2><p class="note">Sem dados.</p>';const mx=Math.max(1,...items.map(g=>Math.abs(g.net)));return '<h2>'+esc(title)+'</h2><table><thead><tr><th>Grupo</th><th>Trades</th><th>Win Rate</th><th>Resultado</th><th>R total</th></tr></thead><tbody>'+items.map(g=>'<tr><td>'+esc(g.key)+'<div class="bar-bg"><div class="bar-run '+(g.net<0?'down':'')+'" style="width:'+Math.max(1,Math.abs(g.net)/mx*100)+'%"></div></div></td><td>'+g.n+'</td><td>'+pct(g.w/g.n*100)+'</td><td class="'+(g.net<0?'neg':'pos')+'">'+money(g.net)+'</td><td>'+(g.rcount?fnum(g.r)+'R':'—')+'</td></tr>').join('')+'</tbody></table>';}
function afterExitRiskPoints(t){
 const entry=Number(String(t.entry??'').trim().replace(',','.'));
 const stop=Number(String(t.stop??'').trim().replace(',','.'));
 if(String(t.entry??'').trim()===''||String(t.stop??'').trim()===''||!Number.isFinite(entry)||!Number.isFinite(stop)||entry===stop)return null;
 return Math.abs(entry-stop);
}
function afterExitAnalysis(t){
 const raw=String(t.afterExitPoints??'').trim().replace(',','.');
 if(!raw)return null;
 const points=Number(raw),riskPoints=afterExitRiskPoints(t);
 if(!Number.isFinite(points)||points<0||!riskPoints)return null;
 return {points,riskPoints,multiple:Math.min(5,points/riskPoints),limit:5*riskPoints,hit5:points>=5*riskPoints};
}
function afterExitReport(items){
 const valid=items.map(afterExitAnalysis).filter(Boolean);
 const avg=valid.length?valid.reduce((sum,x)=>sum+x.multiple,0)/valid.length:0;
 const arr=[0,1,2,3,4,5].map(n=>({label:n===5?'5R':'≥'+n+'R',count:valid.filter(x=>x.multiple>=n).length}));
 const bars=valid.length?'<div class="after-exit-bars">'+arr.slice(1).map(x=>'<div><span>'+x.label+'</span><div style="flex:1;background:#e8edf2;height:10px;border-radius:6px;overflow:hidden"><div style="height:100%;width:'+(x.count/valid.length*100)+'%;background:#059669"></div></div><b>'+x.count+'</b></div>').join('')+'</div>':'';
 return '<h2>Movimento favorável após a saída (limite 5R)</h2><div class="cards"><div class="card"><small>Trades com dados válidos</small><strong>'+valid.length+'</strong></div><div class="card"><small>Média após saída</small><strong>'+(valid.length?fnum(avg)+'R':'—')+'</strong></div><div class="card"><small>Alcançaram 5R</small><strong>'+valid.filter(x=>x.hit5).length+'</strong></div><div class="card"><small>Não preenchidos / risco inválido</small><strong>'+(items.length-valid.length)+'</strong></div></div>'+bars+'<p class="note">Movimento favorável adicional medido a partir da saída. O risco de 1R é a distância entre entrada e stop, em pontos. O indicador é limitado a 5R, não altera o lucro realizado, capital ou payoff. Só considera registros com preços de entrada, stop e pontos pós-saída válidos.</p>';
}
function reportStopBlock(items){const stops=items.filter(t=>t.stoppedOut===true),v=stops.map(t=>String(t.mfePoints??'').trim()).filter(Boolean).map(Number).filter(n=>Number.isFinite(n)&&n>=0);const avg=v.length?v.reduce((a,b)=>a+b,0)/v.length:null;return '<h2>Análise dos stops</h2><div class="cards"><div class="card"><small>Stops confirmados</small><strong>'+stops.length+'</strong></div><div class="card"><small>Com pontos preenchidos</small><strong>'+v.length+'</strong></div><div class="card"><small>Média de pontos favoráveis</small><strong>'+(avg===null?'—':fnum(avg))+'</strong></div><div class="card"><small>Stops com avanço / avanço zero</small><strong>'+v.filter(n=>n>0).length+' / '+v.filter(n=>n===0).length+'</strong></div></div><p class="note">Apenas stops marcados explicitamente. Pontos favoráveis antes do stop são MFE, não ganho realizado; registros antigos não são classificados automaticamente.</p>';}
function reportSvgCurve(values,title,unit=''){
 if(!values||values.length<2)return '<h2>'+esc(title)+'</h2><p class="note">Sem operações suficientes para gerar a curva.</p>';
 const w=720,h=220,left=76,right=74,top=23,bottom=38;
 const lo=Math.min(0,...values),hi=Math.max(0,...values),range=Math.max(1,hi-lo);
 const x=i=>left+i/(values.length-1)*(w-left-right);
 const y=v=>top+(hi-v)/range*(h-top-bottom);
 const points=values.map((v,i)=>x(i).toFixed(1)+','+y(v).toFixed(1)).join(' ');
 const last=values[values.length-1],color=last>0?'#059669':last<0?'#dc2626':'#64748b';
 const fmt=v=>(v<0?'−':'')+(unit==='$'?'$ ':'')+Math.abs(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+(unit==='$'?'':unit);
 const yTicks=[0,.25,.5,.75,1].map(f=>{
  const level=lo+(hi-lo)*f,yy=y(level).toFixed(1);
  return '<line x1="'+left+'" x2="'+(w-right)+'" y1="'+yy+'" y2="'+yy+'" stroke="#e3e7ee" stroke-dasharray="3 5"/><text x="'+(left-10)+'" y="'+(Number(yy)+4)+'" text-anchor="end" font-size="11" fill="#64748b">'+esc(fmt(level))+'</text>';
 }).join('');
 const lastY=y(last);
 const endLabel='<text x="'+(w-right+9)+'" y="'+Math.max(top+10,Math.min(h-bottom-3,lastY+4))+'" font-size="12" font-weight="700" fill="'+color+'">'+esc(fmt(last))+'</text>';
 return '<section class="report-curve-section"><h2>'+esc(title)+'</h2><div class="report-curve-frame"><svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" role="img" aria-label="'+esc(title)+'" style="display:block;width:100%;height:auto;max-height:none;overflow:visible">'+yTicks+'<polyline points="'+points+'" fill="none" stroke="'+color+'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="'+x(values.length-1).toFixed(1)+'" cy="'+lastY.toFixed(1)+'" r="4" fill="'+color+'"/>'+endLabel+'<text x="'+left+'" y="'+(h-9)+'" fill="#64748b" font-size="11">Início</text><text x="'+(w-right)+'" y="'+(h-9)+'" text-anchor="end" fill="#64748b" font-size="11">Fim · '+(values.length-1)+' trades</text></svg></div><p class="note">Saldo acumulado final: <strong style="color:'+color+'">'+esc(fmt(last))+'</strong>. Cada ponto representa uma operação encerrada.</p></section>';
}
function reportMetricGlossary(){
 const entries=[
 ['Resultado líquido','Soma dos ganhos e perdas, descontando as taxas registradas.'],
 ['Trades','Quantidade de operações no período e nas contas selecionadas.'],
 ['Win Rate','Percentual de operações que fecharam com resultado positivo.'],
 ['Win Rate mínimo','Taxa de acerto necessária para empatar, considerando ganho e perda médios.'],
 ['Profit Factor','Total dos ganhos dividido pelo valor absoluto das perdas. Acima de 1 é positivo.'],
 ['Payoff acumulado (R)','Soma dos resultados em R: lucro ou prejuízo líquido de cada trade dividido pelo seu risco.'],
 ['Expectativa','Lucro ou prejuízo líquido médio por operação.'],
 ['Drawdown máximo','Maior queda do resultado acumulado em relação a um pico anterior.'],
 ['Melhor / pior operação','Maior ganho e maior perda líquida de um único trade.'],
 ['Média Gain / Loss','Ganho médio das operações vencedoras e perda média das perdedoras.'],
 ['Payoff Win / Loss','Relação entre ganho médio e tamanho absoluto da perda média.'],
 ['Consistência','Percentual de dias com saldo positivo entre os dias em que houve trades.'],
 ['RR médio','Média dos múltiplos risco-retorno registrados nas operações.'],
 ['Curva de capital','Evolução do resultado financeiro líquido acumulado no período, partindo de zero.'],
 ['Movimento após saída','Pontos adicionais favoráveis depois da saída, expressos em R pela distância entrada-stop e limitados a 5R.']
 ];
 return '<section class="report-glossary"><h2>Entenda as métricas</h2><div class="report-glossary-grid">'+entries.map(([label,desc])=>'<div><strong>'+esc(label)+':</strong> '+esc(desc)+'</div>').join('')+'</div><p>Observação: resultados de diferentes moedas são somados sem conversão cambial. Valores em R exigem risco válido informado.</p></section>';
}

function reportCalendar(items,start,end,mode='trading'){
 if(!start||!end||start>end)return '';
 const byDay=new Map();
 for(const t of items){if(!t.date||t.date<start||t.date>end)continue;const a=byDay.get(t.date)||[];a.push(t);byDay.set(t.date,a)}
 const fmt=n=>(n<0?'−':'')+Math.abs(n).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 let html='<section class="print-calendar"><h2>Calendário de resultados'+(mode==='signals'?' · Grupo de Sinais':'')+'</h2>';
 let year=Number(start.slice(0,4)),month=Number(start.slice(5,7))-1,count=0;
 const finalY=Number(end.slice(0,4)),finalM=Number(end.slice(5,7))-1;
 while((year<finalY||(year===finalY&&month<=finalM))&&count<120){
  const label=new Date(year,month,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
  const days=new Date(year,month+1,0).getDate(),offset=(new Date(year,month,1).getDay()+6)%7;
  html+='<div class="print-calendar-month"><h3>'+esc(label.charAt(0).toUpperCase()+label.slice(1))+'</h3><div class="print-calendar-grid">';
  for(const name of ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'])html+='<div class="print-calendar-weekday">'+name+'</div>';
  for(let i=0;i<offset;i++)html+='<div class="print-calendar-empty"></div>';
  for(let day=1;day<=days;day++){
   const date=year+'-'+String(month+1).padStart(2,'0')+'-'+String(day).padStart(2,'0'),arr=byDay.get(date)||[],inRange=date>=start&&date<=end;
   let cls='print-calendar-cell'+(inRange?'':' outside'),body='<b>'+day+'</b>';
   if(arr.length&&inRange){
    if(mode==='signals'){
     const w=arr.filter(t=>groupOutcome(t)>0).length,l=arr.filter(t=>groupOutcome(t)<0).length,be=arr.length-w-l;
     cls+=' '+(w>l?'positive':l>w?'negative':'neutral');
     body+='<span>'+w+'W / '+l+'L'+(be?' / '+be+'BE':'')+'</span><small>'+arr.length+' sinal(is)</small>';
    }else{
     const moneyTotal=arr.reduce((v,t)=>v+tnet(t),0);
     const valid=arr.filter(t=>t.pnl!==null&&t.pnl!==undefined&&String(t.pnl).trim()!==''&&String(t.risk??'').trim()!==''&&Number.isFinite(Number(t.risk))&&Number(t.risk)>0);
     const totalR=valid.reduce((v,t)=>v+tnet(t)/Number(t.risk),0);
     cls+=' '+(moneyTotal>0?'positive':moneyTotal<0?'negative':'neutral');
     body+='<span>'+(moneyTotal>0?'+':'')+'$ '+fmt(moneyTotal)+'</span><small>'+arr.length+' op. · '+(valid.length===arr.length?(totalR>0?'+':'')+fmt(totalR)+'R':'R: — ⚠')+'</small>';
    }
   }
   html+='<div class="'+cls+'">'+body+'</div>';
  }
  html+='</div></div>';month++;if(month===12){month=0;year++}count++;
 }
 if(count>=120)html+='<p>Exibidos os primeiros 120 meses do período.</p>';
 return html+'</section>';
}
function reportWinLossChart(trades){
 if(!trades.length)return '';
 const wins=trades.filter(t=>tradeOutcome(t)>0).length,losses=trades.filter(t=>tradeOutcome(t)<0).length,breakevens=trades.length-wins-losses;
 return '<h2>Distribuição de Win / Loss / Breakeven</h2><div class="dist-bar"><span style="width:'+(wins/trades.length*100)+'%;background:#159b70"></span><span style="width:'+(losses/trades.length*100)+'%;background:#e14351"></span><span style="width:'+(breakevens/trades.length*100)+'%;background:#8b96a8"></span></div><p class="note">Wins: '+wins+' · Losses: '+losses+' · Breakeven: '+breakevens+'</p>';
}
const reportSections=[['calendar','Calendário de resultados'],['summary','Resumo das métricas'],['equity','Curva de capital'],['payoff','Curva de payoff em R'],['asset','Performance por ativo'],['strategy','Performance por estratégia'],['hours','Análise por horário'],['direction','Compra x venda'],['cross','Estratégia x horário'],['stops','Movimento após a saída (até 5R)'],['favorites','Trades favoritos e prints'],['insights','Comentários dos resultados']];
function modalReport(){
 const today=localDate(),m=today.slice(0,7);
 const modeHtml='<div class="field field-full"><label>Tipo de relatório</label><select id="repMode"><option value="trading">Trading (financeiro)</option><option value="signals">Grupo de Sinais (WIN/LOSS)</option></select></div>';
 const accountsHtml=S.accounts.map(a=>'<label class="report-choice"><input type="checkbox" data-report-account="'+a.id+'" checked> '+esc(a.name)+' ('+esc(a.currency)+')</label>').join('');
 const sectionsHtml=reportSections.map(([id,label])=>'<label class="report-choice"><input type="checkbox" data-report-section="'+id+'" checked> '+esc(label)+'</label>').join('');
 const body='<p class="muted">Selecione o período, as contas e quais análises entram no PDF. A lista extensa de operações foi removida.</p><div class="form-grid">'+modeHtml+'<div class="field"><label>Data inicial</label><input id="repStart" type="date" value="'+(lastReportDates.start||m+'-01')+'"></div><div class="field"><label>Data final</label><input id="repEnd" type="date" value="'+(lastReportDates.end||today)+'"></div><div class="field field-full"><label>Contas a incluir</label><div class="report-choices">'+accountsHtml+'</div></div><div class="field field-full"><label>Quais análises incluir?</label><div class="report-choices report-section-choices">'+sectionsHtml+'</div></div></div>';
 openModal('Personalizar Relatório de Performance',body,btn('Cancelar','closeModal')+btn('Imprimir / Salvar em PDF','printReport','primary'));
}
function reportPrint(){const start=$('#repStart').value,end=$('#repEnd').value;if($('#repMode')?.value==='signals')return groupPrint(start,end);if(!start||!end||start>end)throw Error('Selecione um período válido');lastReportDates={start,end};const selectedAccounts=$$('[data-report-account]').filter(x=>x.checked).map(x=>String(x.dataset.reportAccount));if(!selectedAccounts.length)throw Error('Marque pelo menos uma conta');const selectedSections=new Set($$('[data-report-section]').filter(x=>x.checked).map(x=>x.dataset.reportSection));if(!selectedSections.size)throw Error('Escolha pelo menos uma análise');const show=k=>selectedSections.has(k);const trades=onlyFinancialTrades(activeTrades()).filter(t=>t.date>=start&&t.date<=end&&selectedAccounts.includes(String(t.accountId))),m=metrics(trades);
 const financialTrades=trades.filter(financialEnabled);const group=grouped(financialTrades,x=>x.asset),strat=grouped(financialTrades,x=>x.strategy||'Sem estratégia');const rows=trades.map(t=>`<tr><td>${datePt(t.date)}</td><td>${esc(t.asset)}</td><td>${esc(t.direction)}</td><td>${esc(t.strategy||'—')}</td><td>${esc(accountName(t))}</td><td class="${tnet(t)>=0?'pos':'neg'}">${money(tnet(t))}</td></tr>`).join('');const figures=[['Resultado líquido',money(m.net)],['Trades',m.count],['WINs / LOSSes',m.wins+' / '+m.losses],['Somente sinais',m.signalOnlyCount],['Win Rate',pct(m.winrate)],['Win Rate mínimo (empate)',m.winrateMin===null?'—':pct(m.winrateMin)],['Profit Factor',m.pf===Infinity?'∞':fnum(m.pf)],['Payoff acumulado (R)',m.payoffAcumuladoR===null?'—':fnum(m.payoffAcumuladoR)+'R'],['Expectativa',amount(m.expectancy)],['Drawdown máximo',amount(m.drawdown)],['Melhor operação',amount(m.best)],['Pior operação',amount(m.worst)],['Média Gain',amount(m.avgGain)],['Média Loss',amount(m.avgLoss)],['Payoff Win',m.payoffWin===null?'—':amount(m.payoffWin)],['Payoff Loss',m.payoffLoss===null?'—':amount(m.payoffLoss)],['Payoff Win / Loss',m.payoffRatio===null?'—':fnum(m.payoffRatio)],['Consistência',pct(m.consistency)],['RR médio',fnum(m.avgRR)]];
 const byHour=reportGroupStats(trades,t=>/^([01]\d|2[0-3]):[0-5]\d/.test(t.start||'')?(t.start||'').slice(0,2)+'h':'Sem horário');
 const byDir=reportGroupStats(trades,t=>t.direction||'Não informado');
 const byAsset=reportGroupStats(trades,t=>t.asset||'Não informado');
 const byStrategy=reportGroupStats(trades,t=>t.strategy||'Sem estratégia');
 const cross=reportGroupStats(trades,t=>(t.strategy||'Sem estratégia')+' · '+(/^([01]\d|2[0-3]):[0-5]\d/.test(t.start||'')?(t.start||'').slice(0,2)+'h':'Sem horário'));
 const strongest=cross.filter(g=>g.n>=3&&g.net>0)[0];
 const commentary=strongest?'Na amostra, '+strongest.key+' teve o maior resultado positivo entre as combinações com pelo menos 3 trades ('+strongest.n+' operações e '+money(strongest.net)+').':'Não há amostra de pelo menos 3 trades com resultado positivo por combinação estratégia e horário.';
 const favs=trades.filter(t=>t.favorite===true);
 const favoriteHtml=favs.length?'<h2>Operações favoritas e prints</h2>'+favs.map(t=>{const im=(t.images||[]).map(src=>'<img src="'+esc(src)+'" alt="Print do trade favorito">').join('');return '<div class="favorite"><h3>'+esc(t.asset||'Trade')+' · '+datePt(t.date)+' · '+esc(accountName(t))+'</h3><p>Estratégia: '+esc(t.strategy||'—')+' · Resultado: '+money(tnet(t))+'</p>'+(im||'<p class="note">Favorito sem print vinculado.</p>')+'</div>';}).join(''):'';
 const capitalCurve=[0],rCurve=[0];let accUsd=0,accR=0;
 for(const trade of trades){
  const result=tnet(trade);accUsd+=result;capitalCurve.push(accUsd);
  const raw=String(trade.risk??'').trim().replace(',','.'),risk=raw===''?NaN:Number(raw);
  if(Number.isFinite(risk)&&risk!==0)accR+=result/Math.abs(risk);
  rCurve.push(accR);
 }
 const chosenHtml=[
 show('calendar')?reportCalendar(trades,start,end,'trading'):'',
 show('summary')?'<h2>Resumo executivo</h2><div class="cards">'+figures.map(([k,v])=>'<div class="card"><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div>'+reportWinLossChart(trades):'',
 show('equity')?reportSvgCurve(capitalCurve,'Curva de capital','$'):'',
 show('payoff')?reportSvgCurve(rCurve,'Curva de payoff acumulado','R'):'',
 show('asset')?reportBarSection('Performance por ativo',byAsset):'',
 show('strategy')?reportBarSection('Performance por estratégia',byStrategy):'',
 show('hours')?reportBarSection('Performance por horário',byHour):'',
 show('direction')?reportBarSection('Tipo de operação (compra/venda)',byDir):'',
 show('cross')?reportBarSection('Estratégia × horário',cross):'',
 show('insights')?'<h2>Comentários dos dados</h2><p>'+esc(commentary)+' Os resultados são históricos e não garantem resultados futuros.</p>':'',
 show('stops')?afterExitReport(trades):'',
 show('favorites')?favoriteHtml:''
 ].filter(Boolean).join('');
 const logo=(S.settings.profile||{}).name||'D_Trading';const popup=window.open('','_blank');if(!popup)throw Error('Seu navegador bloqueou a janela do relatório');const printable=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório D_Trading ${start} - ${end}</title><style>body{font:12px 'Segoe UI',Arial,sans-serif;color:#202637;margin:35px}h1{font-size:25px;margin:0}h2{font-size:16px;margin-top:25px;border-bottom:1px solid #ddd;padding-bottom:9px}.note{color:#697589}.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.card{border:1px solid #e0e4e9;border-radius:9px;padding:14px}.card small{display:block;color:#768195;font-size:10px;text-transform:uppercase;margin-bottom:8px}.card strong{font-size:18px}.pos{color:#0a9b70}.neg{color:#e14351}table{width:100%;border-collapse:collapse;font-size:11px}th,td{padding:9px 7px;border-bottom:1px solid #e8ecf2;text-align:left}th{background:#f4f6fa}.footer{margin-top:24px;font-size:10px;color:#8c96a5}.report-curve-section{break-inside:avoid;page-break-inside:avoid;margin:18px 0 23px}.report-curve-frame{width:100%;max-width:720px;margin:0 auto;padding:10px 12px;border:1px solid #e4e7ed;border-radius:8px;background:#fff}.report-curve-frame svg{width:100%!important;height:auto!important;max-height:none!important;overflow:visible!important}.report-glossary{margin-top:24px;padding-top:12px;border-top:1px solid #dce0e6;break-before:auto}.report-glossary h2{font-size:13px;margin-top:9px}.report-glossary-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 16px;font-size:9px;color:#4b5563;line-height:1.4}.report-glossary-grid>div{break-inside:avoid}.report-glossary strong{color:#1f2937}.report-glossary p{font-size:9px;color:#64748b}.print-calendar-month{break-inside:avoid;page-break-inside:avoid;margin:14px 0 23px}.print-calendar-month h3{font-size:13px;text-align:center;text-transform:capitalize;margin:9px}.print-calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.print-calendar-weekday{text-align:center;color:#64748b;font-size:9px;font-weight:700;padding:4px 0}.print-calendar-cell,.print-calendar-empty{min-height:52px;border:1px solid #e3e7ec;border-radius:5px;padding:5px 3px;text-align:center;display:flex;flex-direction:column;justify-content:center;gap:3px;overflow:hidden}.print-calendar-cell b{font-size:11px}.print-calendar-cell span{font-size:10px;font-weight:700;overflow-wrap:anywhere}.print-calendar-cell small{font-size:8px;overflow-wrap:anywhere}.print-calendar-cell.positive{background:#e6f7ee;border-color:#a6dec2;color:#087d53}.print-calendar-cell.negative{background:#fff0f2;border-color:#edb3bc;color:#b72c40}.print-calendar-cell.neutral{background:#f5f6f8}.print-calendar-cell.outside{opacity:.4}.after-exit-bars{display:grid;gap:7px;margin:12px 0 16px}.after-exit-bars>div{display:flex;align-items:center;gap:9px}.after-exit-bars span{width:34px}.after-exit-bars b{width:23px;text-align:right}.dist-bar{display:flex;height:22px;border-radius:6px;overflow:hidden;background:#eee;margin:10px 0}.dist-bar span{height:100%}svg{break-inside:avoid;page-break-inside:avoid}.bar-bg{height:6px;background:#e5e6ee;border-radius:5px;margin-top:5px;overflow:hidden}.bar-run{height:100%;background:#159e76}.bar-run.down{background:#e0445a}.favorite{border:1px solid #ddd;padding:10px;margin:12px 0;break-inside:avoid}.favorite img{display:block;max-width:100%;max-height:650px;object-fit:contain;margin:9px 0}@media print{@page{margin:15mm}.no-print{display:none}body{margin:0}tr,.card{break-inside:avoid}}</style></head><body><button class="no-print" onclick="window.print()" style="padding:11px 18px;background:#615cf6;color:white;border:0;border-radius:8px;cursor:pointer;float:right">Imprimir / Salvar PDF</button><h1>D_Trading • Relatório</h1><p class="note">${esc(logo)} · ${datePt(start)} a ${datePt(end)} · Contas: ${esc(selectedAccounts.map(id=>S.accounts.find(a=>String(a.id)===id)?.name||id).join(", "))} · Gerado em ${datePt(localDate())}</p>${chosenHtml}${reportMetricGlossary()}<p class="footer">Dados extraídos do diário local. Valores agregados sem conversão entre moedas diferentes. Relatório de uso pessoal.</p></body></html>`;
 popup.document.open();popup.document.write(printable);popup.document.close();closeModal();toast('Relatório pronto para imprimir ou salvar em PDF.')}
function saveBookDialog(){openModal('Adicionar livro em PDF',`<div class="form-grid"><div class="field field-full"><label>Título do livro</label><input id="bookTitle" placeholder="Ex.: Análise Técnica Baseada em Evidências"></div><div class="field field-full"><label>PDF</label><input id="bookFile" type="file" accept="application/pdf,.pdf"></div></div><p class="helper">O livro será armazenado no computador. PDF até 50 MB.</p>`,btn('Cancelar','closeModal')+btn('Salvar Livro','saveBook','primary'))}
async function saveBook(){const f=$('#bookFile')?.files?.[0];if(!f)throw Error('Selecione um PDF');const title=$('#bookTitle').value.trim()||f.name.replace(/\.pdf$/i,'');await api('/api/books',{title,data:await readData(f)});closeModal();await reload();render();toast('Livro adicionado à biblioteca')}
async function saveAccount(){const name=$('#newAccountName').value.trim(),kind=$('#newAccountKind').value,initial_capital=$('#newAccountCapital').value,currency=$('#newAccountCurrency').value;if(!name)throw Error('Informe o nome da conta');if(initial_capital==='')throw Error('Informe o capital inicial (pode ser zero)');const a=await api('/api/accounts',{name,kind,initial_capital,currency});if(page==='operation')draft.accountId=a.id;closeModal();await reload();render();toast('Conta cadastrada com capital inicial')}
async function saveStrategy(){const name=$('#newStrategyName').value.trim();if(!name)throw Error('Informe o nome da estratégia');await api('/api/strategies',{name});if(page==='operation')draft.strategy=name;closeModal();await reload();render();toast('Estratégia cadastrada')}
async function saveProfile(){const p={...S.settings.profile,name:$('#proName').value.trim(),email:$('#proEmail').value.trim(),bio:$('#proBio').value.trim()};const img=$('#profileImage').files[0];if(img){const f=await api('/api/upload',{data:await readData(img)});p.avatar=f.path}await saveSettings('profile',p);applyPrefs();closeModal();render();toast('Perfil atualizado')}

function tickTimer(){const t=S.timer||{};const display=num(t.elapsed)+(t.running&&t.started_at?Math.max(0,Date.now()/1000-num(t.started_at)):0);$('#timerClock').textContent=timefmt(display);$('#timerPlay').textContent=t.running?'Ⅱ':'▶';$('#timerPlay').title=t.running?'Pausar estudo':'Iniciar estudo'}
function updateTimer(){tickTimer()}
async function timerAction(action){S.timer=await api('/api/timer',{action});await reload();if(page==='dashboard'||page==='profile')render();tickTimer()}
async function doDeleteTrade(id){if(!confirm('Excluir esta operação e seus prints vinculados? Esta ação não pode ser desfeita.'))return;await api('/api/trades/delete',{id});await reload();nav('feed');toast('Operação excluída')}
async function doDeleteBook(id){if(!confirm('Excluir este livro da sua biblioteca?'))return;await api('/api/books/delete',{id});await reload();render();toast('Livro excluído')}

function openStudy(tradeId,index){const t=S.trades.find(x=>x.id===+tradeId),src=t?.images?.[index];if(!src)return toast('O print não foi encontrado');study={tradeId:+tradeId,index:+index,tool:'pen',color:'#f54747',width:4,undo:[]};$('#modalRoot').innerHTML=`<div class="study-bg" id="studyApp"><div class="study-toolbar"><button data-action="closeStudy">✕ Sair</button><b style="margin-right:12px">MODO DE ESTUDO · ${esc(t.asset)}</b><button data-action="studyTool" data-tool="pen" class="selected">✎ Caneta</button><button data-action="studyTool" data-tool="line">／ Linha</button><button data-action="studyTool" data-tool="rect">▢ Caixa</button><button data-action="studyTool" data-tool="arrow">→ Seta</button><button data-action="studyTool" data-tool="text">T Texto</button><button data-action="studyTool" data-tool="erase">◌ Borracha</button><input type="color" id="studyColor" value="#f54747" title="Cor"><select id="studyWidth"><option value="2">Fino</option><option value="4" selected>Médio</option><option value="8">Grosso</option></select><button data-action="undoStudy">↶ Desfazer</button><button data-action="clearStudy">♜ Limpar</button><button data-action="saveStudy" style="background:var(--primary)">▣ Salvar no trade</button></div><div class="study-stage"><div class="study-canvas-wrap"><img id="studyOriginal" src="${esc(src)}" alt="Print para estudo"><canvas id="studyCanvas"></canvas></div></div></div>`;
 const img=$('#studyOriginal');img.onload=()=>initStudyCanvas(img);if(img.complete&&img.naturalWidth)initStudyCanvas(img)}
function initStudyCanvas(img){const cv=$('#studyCanvas');if(!cv)return;cv.width=img.naturalWidth;cv.height=img.naturalHeight;const ctx=cv.getContext('2d');let drawing=false,start=null,snapshot=null;
 const point=(ev)=>{const r=cv.getBoundingClientRect();return {x:(ev.clientX-r.left)*cv.width/r.width,y:(ev.clientY-r.top)*cv.height/r.height}};
 const prepare=()=>{ctx.lineWidth=study.width*cv.width/1000;ctx.strokeStyle=study.color;ctx.fillStyle=study.color;ctx.lineJoin='round';ctx.lineCap='round';ctx.globalCompositeOperation=study.tool==='erase'?'destination-out':'source-over'};
 function arrow(a,b){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();const angle=Math.atan2(b.y-a.y,b.x-a.x),len=18*cv.width/1000;ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-len*Math.cos(angle-.55),b.y-len*Math.sin(angle-.55));ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-len*Math.cos(angle+.55),b.y-len*Math.sin(angle+.55));ctx.stroke()}
 function shape(a,b){prepare();if(study.tool==='line'){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}else if(study.tool==='rect'){ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y)}else if(study.tool==='arrow')arrow(a,b)}
 cv.onpointerdown=(ev)=>{ev.preventDefault();const p=point(ev);study.undo.push(ctx.getImageData(0,0,cv.width,cv.height));if(study.undo.length>10)study.undo.shift();if(study.tool==='text'){prepare();const text=prompt('Digite o texto da anotação:');if(text){ctx.font=`bold ${Math.max(22,cv.width*.026)}px Arial`;ctx.fillText(text.slice(0,150),p.x,p.y)}else study.undo.pop();return}drawing=true;start=p;snapshot=ctx.getImageData(0,0,cv.width,cv.height);prepare();if(study.tool==='pen'||study.tool==='erase'){ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+.1,p.y+.1);ctx.stroke()}cv.setPointerCapture(ev.pointerId)};
 cv.onpointermove=(ev)=>{if(!drawing)return;let p=point(ev);if(['pen','erase'].includes(study.tool)){prepare();ctx.lineTo(p.x,p.y);ctx.stroke()}else{ctx.putImageData(snapshot,0,0);shape(start,p)}};
 cv.onpointerup=(ev)=>{if(!drawing)return;drawing=false;if(!['pen','erase'].includes(study.tool)){ctx.putImageData(snapshot,0,0);shape(start,point(ev))}ctx.globalCompositeOperation='source-over'};
}
async function saveStudy(){const t=S.trades.find(x=>x.id===study.tradeId);if(!t)return;const img=$('#studyOriginal'),canvas=$('#studyCanvas');const merged=document.createElement('canvas');merged.width=canvas.width;merged.height=canvas.height;const ctx=merged.getContext('2d');ctx.drawImage(img,0,0,merged.width,merged.height);ctx.drawImage(canvas,0,0);const data=merged.toDataURL('image/png');const out=await api('/api/upload',{data});const copy=structuredClone(t);delete copy.id;copy.images[study.index]=out.path;await api('/api/trades',{id:t.id,trade:copy});closeModal();await reload();render();toast('Anotações salvas no print da operação')}

function render(){const el=$('#content');if(!el)return;switch(page){case 'dashboard':el.innerHTML=dashboard();break;case 'feed':el.innerHTML=feed();break;case 'operation':el.innerHTML=operation();computed();break;case 'calendar':el.innerHTML=calendar();break;case 'details':el.innerHTML=details(window.currentTradeId);break;case 'plan':el.innerHTML=plan();break;case 'books':el.innerHTML=activeBook?bookReader():books();break;case 'settings':el.innerHTML=settings();break;case 'profile':el.innerHTML=profile();break;default:el.innerHTML=dashboard()}}
const PUBLIC_CLOUD_STORAGE='dtrading_public_cloud_connection_v1';
function savedCloudPublic(){
 try{const v=JSON.parse(localStorage.getItem(PUBLIC_CLOUD_STORAGE)||'null');return v&&typeof v==='object'?v:{}}catch{return {}}
}
function saveCloudPublic(url,key,email){
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))return;
 try{localStorage.setItem(PUBLIC_CLOUD_STORAGE,JSON.stringify({url,key,email}))}catch{}
}
async function cloudLogin(){
 const data={url:$('#cloudUrl').value.trim(),key:$('#cloudKey').value.trim(),email:$('#cloudEmail').value.trim(),password:$('#cloudPassword').value};
 if(!data.email||!data.password||!data.url||!data.key)throw Error('Preencha a URL, a chave publishable, o e-mail e a senha');
 await api('/api/cloud/login',data);saveCloudPublic(data.url,data.key,data.email);await reload();render();toast('Conectado! A sincronização inicial começou.');
}
async function cloudSignup(){
 const data={url:$('#cloudUrl').value.trim(),key:$('#cloudKey').value.trim(),email:$('#cloudEmail').value.trim(),password:$('#cloudPassword').value};
 if(!data.email||!data.password||!data.url||!data.key)throw Error('Preencha os quatro campos');
 await api('/api/cloud/signup',data);toast('Cadastro enviado. Confira o e-mail de confirmação e depois clique em Conectar.');
}
async function cloudConflicts(){
 const r=await api('/api/cloud/conflicts');const box=$('#cloudConflictItems');if(!box)return;
 const kindNames={account:'Conta',strategy:'Estratégia',trade:'Operação',book:'Livro',session:'Tempo de tela',settings:'Configuração'};
 box.innerHTML=(r.items||[]).map((x,i)=>{
 const n=x.local?.name||x.local?.title||x.local?.key||x.local?.payload?.asset||x.remote?.data?.name||x.remote?.data?.title||x.remote?.data?.payload?.asset||'';
 const id=esc(x.sync_id),type=esc(x.kind);
 return `<div class="cloud-conflict"><b>${esc(kindNames[x.kind]||x.kind)} ${esc(n)}</b><p class="muted">O registro foi alterado neste computador e na nuvem. Você pode manter o local ou usar o da nuvem.</p><div class="actions">
 <button class="btn small" data-action="cloudResolve" data-kind="${type}" data-sid="${id}" data-val="cloud">Usar versão da nuvem</button>
 <button class="btn small primary" data-action="cloudResolve" data-kind="${type}" data-sid="${id}" data-val="local">Manter minha versão local</button></div></div>`;
 }).join('')||'<p>Sem conflitos pendentes.</p>';
}
async function cloudRefresh(){
 try{
   const status=await api('/api/cloud/status');
   if(!S.cloud || status.data_version!==S.cloud.data_version){
     if(page!=='operation' && !(page==='books' && activeBook)){await reload();render()}
     else S.cloud={...status,data_version:S.cloud?.data_version??-1};
   } else {S.cloud=status;}
   const dot=$('#syncBadge');if(dot){dot.textContent=status.signed_in?(status.last_error?'☁ Atenção':status.conflicts?'☁ Conflitos':status.pending?'☁ Pendente':'☁ Sincronizado'):'◯ Local';
     dot.title=status.last_error||`${status.pending} pendências; ${status.conflicts} conflitos`;}
 }catch(e){console.warn('Status de sincronização indisponível',e)}
}
async function command(node){const act=node.dataset.action,id=+node.dataset.id,idx=+node.dataset.index,val=node.dataset.val;
 switch(act){
 case 'cloudLogin':await cloudLogin();break;
 case 'cloudSignup':await cloudSignup();break;
 case 'cloudSync':await api('/api/cloud/sync',{});toast('Sincronização solicitada.');setTimeout(cloudRefresh,1600);break;
 case 'cloudLogout':if(confirm('Sair da nuvem neste computador? Os dados locais serão preservados.')){await api('/api/cloud/logout',{});await reload();render()}break;
 case 'cloudConflicts':await cloudConflicts();break;
 case 'cloudResolve':if(confirm(val==='local'?'Substituir a versão da nuvem pela versão deste computador?':'Substituir a versão local pela versão da nuvem?')){await api('/api/cloud/resolve',{kind:node.dataset.kind,id:node.dataset.sid,choice:val});await reload();render();toast('Conflito resolvido')}break;
 case 'newTrade':newTrade();break;
 case 'goFeed':nav('feed');break;
 case 'goCalendar':nav('calendar');break;
 case 'closeModal':closeModal();break;
 case 'addAccount':modalAccount();break;
 case 'addStrategy':modalStrategy();break;
 case 'saveAccount':await saveAccount();break;
 case 'saveStrategy':await saveStrategy();break;
 case 'tab':formTab=node.dataset.tab;render();break;
 case 'rate':draft.rating=+val;render();break;
 case 'saveTrade':await saveTrade();break;
 case 'details':window.currentTradeId=id;nav('details');break;
 case 'editTrade':editTrade(id);break;
 case 'deleteTrade':await doDeleteTrade(id);break;
 case 'prevMonth':calendarAt.setMonth(calendarAt.getMonth()-1);selectedDay='';render();break;
 case 'nextMonth':calendarAt.setMonth(calendarAt.getMonth()+1);selectedDay='';render();break;
 case 'calendarDay':selectedDay=node.dataset.date;render();break;
 case 'closeDay':selectedDay='';render();break;
 case 'uploadImage':$('#hiddenImage').click();break;
 case 'removeDraftImage':if(confirm('Excluir este print da operação?')){draft.images.splice(idx,1);render()}break;
 case 'previewDraft':if(editingId){openStudy(editingId,idx)}else{openModal('Visualizar print',`<img src="${esc(draft.images[idx])}" style="max-width:100%">`,btn('Fechar','closeModal'))}break;
 case 'study':openStudy(id,idx);break;
 case 'closeStudy':closeModal();break;
 case 'studyTool':study.tool=node.dataset.tool;$$('[data-action="studyTool"]').forEach(b=>b.classList.toggle('selected',b===node));break;
 case 'undoStudy':{const cv=$('#studyCanvas');if(cv&&study.undo.length){cv.getContext('2d').putImageData(study.undo.pop(),0,0)}}break;
 case 'clearStudy':{const cv=$('#studyCanvas');if(cv&&confirm('Limpar as marcações não salvas?')){study.undo.push(cv.getContext('2d').getImageData(0,0,cv.width,cv.height));cv.getContext('2d').clearRect(0,0,cv.width,cv.height)}}break;
 case 'saveStudy':await saveStudy();break;
 case 'report':modalReport();break;
 case 'printReport':reportPrint();break;
 case 'addBook':saveBookDialog();break;
 case 'saveBook':await saveBook();break;
 case 'readBook':activeBook=id;render();break;
 case 'backBooks':activeBook=null;render();break;
 case 'deleteBook':await doDeleteBook(id);break;
 case 'savePage':{const v=+$('#bookPage').value||1;await api('/api/books/page',{id:activeBook,page:v});await reload();render();toast('Página de leitura salva')}break;
 case 'fullReader':{const v=$('#readerFrame');if(!document.fullscreenElement && v?.requestFullscreen)await v.requestFullscreen();else if(document.exitFullscreen)await document.exitFullscreen()}break;
 case 'editProfile':modalProfile();break;
 case 'saveProfile':await saveProfile();break;
 case 'preset':P.preset=val;await saveSettings('preferences',P);render();break;
 case 'columns':P.columns=+val;await saveSettings('preferences',P);render();break;
 case 'theme':P.theme=val;await saveSettings('preferences',P);render();break;
 case 'primary':P.primary=val;await saveSettings('preferences',P);render();break;
 case 'resetPrefs':if(confirm('Restaurar as configurações visuais padrão?')){await saveSettings('preferences',basePrefs);render()}break;
 case 'backup':window.location.href='/api/backup';toast('O download do backup foi solicitado');break;
 case 'restoreBackup':if(confirm('Restaurar backup substituirá os registros atuais. Faça um backup antes de continuar. Deseja escolher um arquivo?'))$('#hiddenBackup').click();break;
 case 'deleteAccount':if(confirm('Excluir esta conta cadastrada?')){await api('/api/accounts/delete',{id});await reload();render()}break;
 case 'deleteStrategy':if(confirm('Excluir esta estratégia da lista? As operações antigas manterão o nome usado.')){await api('/api/strategies/delete',{id});await reload();render()}break;
 case 'checkPlan':{const p={...planBase,...(S.settings.plan||{})};let arr=new Set(p.checked||[]);if(node.checked)arr.add(idx);else arr.delete(idx);p.checked=[...arr];await saveSettings('plan',p);render()}break;
 case 'removeChecklist':if(confirm('Excluir item do checklist?')){const p={...planBase,...(S.settings.plan||{})};p.checklist.splice(idx,1);p.checked=[];await saveSettings('plan',p);render()}break;
 case 'addChecklist':{const name=$('#newChecklist').value.trim();if(!name)throw Error('Digite um item');const p={...planBase,...(S.settings.plan||{})};p.checklist.push(name);await saveSettings('plan',p);render()}break;
 }
}
document.addEventListener('click',e=>{const navBtn=e.target.closest('[data-page]');if(navBtn){if(navBtn.dataset.page==='operation')newTrade();else nav(navBtn.dataset.page);return}const action=e.target.closest('[data-action]');if(action){e.preventDefault();e.stopPropagation();run(()=>command(action))}});
document.addEventListener('input',e=>{const n=e.target;if(n.dataset.extraValue){draft.multiOverrides||={};const id=n.dataset.extraId;draft.multiOverrides[id]||={};draft.multiOverrides[id][n.dataset.extraValue]=n.value;return;}if(n.dataset.field){draft[n.dataset.field]=n.type==='checkbox'?n.checked:n.value;if(['entry','exit','stop','direction','risk','pnl','fees','accountId'].includes(n.dataset.field))computed()}if(n.id==='studyColor')study.color=n.value;if(n.id==='studyWidth')study.width=+n.value});
document.addEventListener('change',e=>{const n=e.target;if(n.dataset.extraFinancial){draft.multiOverrides||={};const id=n.dataset.extraFinancial;draft.multiOverrides[id]||={};draft.multiOverrides[id].financialEnabled=n.checked;render();return;}if(n.dataset.extraOutcome){draft.multiOverrides||={};const id=n.dataset.extraOutcome;draft.multiOverrides[id]||={};draft.multiOverrides[id].signalOutcome=n.value;return;}if(n.id==='dashboardAccountSelect'){dashboardAccount=n.value;calendarAccount=n.value;selectedDay='';render();return;}if(n.id==='calendarAccountSelect'){calendarAccount=n.value;dashboardAccount=n.value;selectedDay='';render();return;}if(n.dataset.extraAccount){draft.extraAccounts||=[];const id=String(n.dataset.extraAccount);const chosen=new Set(draft.extraAccounts.map(String));if(n.checked)chosen.add(id);else chosen.delete(id);draft.extraAccounts=[...chosen];render();return;}if(n.dataset.field){draft[n.dataset.field]=n.type==='checkbox'?n.checked:n.value;if(n.dataset.field==='noTrade'||n.dataset.field==='financialEnabled'||n.dataset.field==='sentToGroup'){render();return}if(n.dataset.field==='accountId'||n.dataset.field==='start'||n.dataset.field==='end'){render();return}}
 if(n.dataset.plan){const p={...planBase,...(S.settings.plan||{})};p[n.dataset.plan]=n.value;run(async()=>{await saveSettings('plan',p);toast('Plano atualizado')})}
 if(n.dataset.block){let set=new Set(P.blocks||[]);if(n.checked)set.add(n.dataset.block);else set.delete(n.dataset.block);P.blocks=[...new Set([...(P.blocks||[]),...['equity','distribution','assets','strategies','weekdays','hours','metrics','performance']])].filter(k=>set.has(k));run(()=>saveSettings('preferences',P))}
 if(n.id==='compactToggle'){P.compact=n.checked;run(async()=>{await saveSettings('preferences',P);render()})}
 if(n.id==='customColor'){P.primary=n.value;run(async()=>{await saveSettings('preferences',P);render()})}
});
$('#hiddenImage').addEventListener('change',e=>run(async()=>{if(e.target.files.length)await uploadImages([...e.target.files]);e.target.value=''}));
$('#hiddenBackup').addEventListener('change',e=>run(async()=>{const f=e.target.files[0];if(!f)return;const data=await readData(f);await api('/api/backup/restore',{data});toast('Backup restaurado. Atualizando...');await reload();nav('dashboard');e.target.value=''}));
let draggingKey='';
document.addEventListener('dragstart',e=>{const t=e.target.closest?.('[data-reorder]');if(t){draggingKey=t.dataset.reorder;e.dataTransfer?.setData('text/plain',draggingKey)}});
document.addEventListener('dragover',e=>{if(e.target.closest?.('[data-reorder]'))e.preventDefault()});
document.addEventListener('drop',e=>{const t=e.target.closest?.('[data-reorder]');if(!t||!draggingKey)return;e.preventDefault();const target=t.dataset.reorder;if(target===draggingKey)return;let order=$$('[data-reorder]').map(x=>x.dataset.reorder);order=order.filter(k=>k!==draggingKey);order.splice(order.indexOf(target),0,draggingKey);P.blocks=order.filter(k=>(P.blocks||[]).includes(k));draggingKey='';run(async()=>{await saveSettings('preferences',P);render()})});
document.addEventListener('paste',e=>{if(page!=='operation'||$('#studyApp'))return;const files=[...e.clipboardData.items].filter(it=>it.kind==='file'&&it.type.startsWith('image/')).map(it=>it.getAsFile()).filter(Boolean);if(files.length){e.preventDefault();run(()=>uploadImages(files))}});
$('#mobileMenu').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));
$('#timerPlay').addEventListener('click',()=>run(()=>timerAction(S.timer.running?'pause':'start')));
$('#timerReset').addEventListener('click',()=>run(async()=>{if(confirm('Zerar o cronômetro atual? O tempo já registrado continuará nas métricas.'))await timerAction('reset')}));
$('#fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(e){toast('Tela cheia não está disponível neste navegador')}});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#modalRoot').innerHTML)closeModal()});
async function boot(){try{await reload();newTrade();nav('feed');setInterval(tickTimer,1000);setInterval(cloudRefresh,10000);cloudRefresh()}catch(e){$('#content').innerHTML=`<div class="card pad">${blank('Não foi possível iniciar o diário','Feche e reabra o arquivo INICIAR_DIARIO.bat. Detalhe: '+e.message)}</div>`}}
boot();