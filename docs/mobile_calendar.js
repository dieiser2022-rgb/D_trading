(function mobileCalendar(){
'use strict';
const originalRender=render;
const today=new Date();
let month=new Date(today.getFullYear(),today.getMonth(),1);
let selected=null;
let calendarAccount=S.calendarAccount||S.dashboardAccount||'all';
const z=n=>String(n).padStart(2,'0');
const dayKey=(y,m,d)=>`${y}-${z(m+1)}-${z(d)}`;
function dateLabel(date){return date.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}).replace(/^./,c=>c.toUpperCase());}
function calTrades(){return financialTrades(trades()).filter(t=>/^\d{4}-\d{2}-\d{2}$/.test(t.date||''));}
function calNoTrade(){return noTradeDays().filter(t=>/^\d{4}-\d{2}-\d{2}$/.test(t.date||''));}
function valueKnown(t){return t.pnl!==null&&t.pnl!==undefined&&String(t.pnl).trim()!=='';}
function dayPayoff(tradeList){
 let total=0,count=0;
 for(const t of tradeList.filter(financialEnabled)){
  if(!valueKnown(t))continue;
  const raw=String(t.risk??'').trim().replace(',','.');
  const risk=raw===''?NaN:Number(raw);
  if(!Number.isFinite(risk)||risk<=0)continue;
  const multiple=net(t)/risk;
  if(Number.isFinite(multiple)){total+=multiple;count++;}
 }
 return {total,count,missing:tradeList.filter(financialEnabled).length-count,complete:count>0&&count===tradeList.filter(financialEnabled).length};
}
function payoffLabel(p){
 return p.complete?(p.total>0?'+':'')+p.total.toFixed(2)+'R':'—';
}
function payoffWarning(p){
 return p.missing?'<p class="hint">Payoff incompleto: '+p.count+'/'+(p.count+p.missing)+' operações têm risco e resultado válidos. Informe os dados ausentes para calcular o total em R.</p>':'';
}

function calendarAccountPicker(){
 return '<div class="panel"><label for="calendar-account-filter">Visualizar calendário da conta</label><select id="calendar-account-filter" style="width:100%;margin-top:9px;padding:12px"><option value="all">Todas as contas (financeiro)</option>'+accounts().map(a=>'<option value="'+esc(a.id)+'" '+(String(calendarAccount)===String(a.id)?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></div>';
}
function freeGroupCalendarView(){
 const account=accounts().find(a=>String(a.id)===String(calendarAccount)),y=month.getFullYear(),m=month.getMonth(),prefix=y+'-'+z(m+1),all=freeGroupRecords(calendarAccount),current=all.filter(t=>t.date?.startsWith(prefix)),summary=freeGroupStats(current);
 const firstDay=new Date(y,m,1).getDay(),numDays=new Date(y,m+1,0).getDate(),grid=[];
 for(let i=0;i<firstDay;i++)grid.push('<div class="cal-outside"></div>');
 for(let d=1;d<=numDays;d++){
  const date=dayKey(y,m,d),items=current.filter(t=>t.date===date),pts=items.reduce((sum,t)=>sum+Number(t.freeGroupPoints||0),0),targets=items.reduce((sum,t)=>sum+Number(t.freeGroupTargets||0),0),status=items.length?(pts>0?'win':pts<0?'loss':'flat'):'none';
  grid.push('<button type="button" class="cal-day '+status+(selected===date?' selected':'')+'" data-cal-action="day" data-date="'+date+'"><span class="cal-num">'+d+'</span>'+(items.length?'<span class="cal-amount">'+(pts>0?'+':'')+pts.toLocaleString('pt-BR')+' pts</span><span class="cal-count">'+targets+' alvos · '+items.length+' sinais</span>':'')+'</button>');
 }
 while(grid.length%7)grid.push('<div class="cal-outside"></div>');
 const day=selected?current.filter(t=>t.date===selected):[],info=freeGroupStats(day);
 const detail=selected?'<div class="panel cal-details" id="cal-day-detail"><div class="cal-details-head"><h2>'+esc(selected)+'</h2><button type="button" data-cal-action="close">✕</button></div><div class="cal-day-total">Pontuação: '+info.points.toLocaleString('pt-BR')+' pts · '+info.targets+' alvos</div><div class="cal-day-total">WIN '+info.wins+' · LOSS '+info.losses+' · BE '+info.be+'</div>'+day.map(t=>'<button class="cal-trade" type="button" data-action="detail" data-id="'+esc(t.id)+'"><strong>'+Number(t.freeGroupTargets||0)+' alvo(s)</strong><span>'+Number(t.freeGroupPoints||0).toLocaleString('pt-BR')+' pts</span><span class="cal-chevron">›</span></button>').join('')+'</div>':'';
 return '<section class="mobile-calendar"><div class="cal-heading"><h1>Calendário · '+esc(account?.name||'Grupo Grátis')+'</h1><p class="hint">Pontuação e alvos por dia, sem valores financeiros. · Atualização 04/12</p></div>'+calendarAccountPicker()+'<div class="cal-stats"><div><small>Sinais do mês</small><strong>'+summary.count+'</strong></div><div><small>Pontos do mês</small><strong class="'+sign(summary.points)+'">'+summary.points.toLocaleString('pt-BR')+' pts</strong></div><div><small>Alvos atingidos</small><strong>'+summary.targets+'</strong></div><div><small>Win Rate</small><strong>'+pct(summary.rate)+'</strong></div></div><div class="panel cal-container"><div class="cal-header"><button type="button" data-cal-action="prev">‹</button><h2>'+esc(dateLabel(month))+'</h2><button type="button" data-cal-action="next">›</button></div><div class="cal-grid cal-week">'+['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="cal-grid cal-days">'+grid.join('')+'</div></div>'+detail+'</section>';
}
function calendarView(){calendarAccount=S.calendarAccount||S.dashboardAccount||calendarAccount;if(isFreeGroupAccount(accounts().find(a=>String(a.id)===String(calendarAccount))))return freeGroupCalendarView();
 const y=month.getFullYear(),m=month.getMonth(),all=calTrades().filter(t=>calendarAccount==='all'||String(t.accountSyncId)===String(calendarAccount)),allNo=calNoTrade();
 const current=all.filter(t=>t.date?.startsWith(`${y}-${z(m+1)}-`));
 const totals=new Map();
 for(const t of current){
  const prev=totals.get(t.date)||{amount:0,count:0,withResult:0,r:0,rCount:0};
  prev.count++;
  if(financialEnabled(t)&&valueKnown(t)){prev.amount+=net(t);prev.withResult++;}
  const r=dayPayoff([t]);if(r.count){prev.r+=r.total;prev.rCount++;}
  totals.set(t.date,prev);
 }
 const noDays=new Set(allNo.map(t=>t.date));
 const currentWithResult=current.filter(valueKnown),currentNet=currentWithResult.reduce((s,t)=>s+net(t),0);
 const monthlyPayoff=dayPayoff(current);
 const wins=current.filter(t=>tradeOutcome(t)>0).length;
 const rate=current.length?wins/current.length*100:0;
 const firstDay=new Date(y,m,1).getDay();
 const numDays=new Date(y,m+1,0).getDate();
 const grid=[];
 for(let i=0;i<firstDay;i++)grid.push('<div class="cal-outside" aria-hidden="true"></div>');
 for(let d=1;d<=numDays;d++){
  const date=dayKey(y,m,d),v=totals.get(date),hasNoTrade=noDays.has(date);
  const status=v?.withResult?(v.amount>0?'win':v.amount<0?'loss':'flat'):v?(current.filter(t=>t.date===date&&tradeOutcome(t)>0).length>current.filter(t=>t.date===date&&tradeOutcome(t)<0).length?'win':current.some(t=>t.date===date&&tradeOutcome(t)<0)?'loss':'flat'):hasNoTrade?'rest':'none';
  const result=v?.withResult?`<span class="cal-amount">${esc(money(v.amount))}</span>`:v?`<span class="cal-amount">${current.filter(t=>t.date===date&&tradeOutcome(t)>0).length} WIN / ${current.filter(t=>t.date===date&&tradeOutcome(t)<0).length} LOSS</span>`:'';
  const extra=v?`<span class="cal-count">${v.count} op.</span><span class="cal-payoff ${v.rCount===v.count?sign(v.r):''}" title="${v.rCount===v.count?'Payoff completo':'Payoff incompleto: '+v.rCount+'/'+v.count+' trades'}">R: ${payoffLabel({total:v.r,count:v.rCount,complete:v.rCount===v.count})}${v.rCount<v.count?' ⚠':''}</span>`:hasNoTrade?'<span class="cal-count">Não operei</span>':'';
  const isToday=date===isoDate();
  grid.push(`<button type="button" class="cal-day ${status} ${selected===date?'selected':''} ${isToday?'today':''}" data-cal-action="day" data-date="${date}" aria-label="${d} de ${dateLabel(month)}${v?.withResult?' resultado '+money(v.amount):''}${v?' '+v.count+' operações':''}" aria-pressed="${selected===date}"><span class="cal-num">${d}</span>${result}${extra}</button>`);
 }
 while(grid.length%7)grid.push('<div class="cal-outside" aria-hidden="true"></div>');
 const selectedHTML=selected?daySummary(selected,all,allNo):'';
 return `<section class="mobile-calendar"><div class="cal-heading"><h1>Calendário</h1><p class="hint">Seus resultados diários, sincronizados com o computador.</p></div>${calendarAccountPicker()}<div class="cal-stats"><div><small>Trades do mês</small><strong>${current.length}</strong></div><div><small>P&L do mês</small><strong class="${sign(currentNet)}">${currentWithResult.length?esc(money(currentNet)):'—'}</strong></div><div><small>Win Rate</small><strong>${currentWithResult.length?pct(rate):'—'}</strong></div><div><small>Payoff acum. (mês)</small><strong class="${monthlyPayoff.complete?sign(monthlyPayoff.total):''}" title="${monthlyPayoff.missing?'Payoff incompleto: '+monthlyPayoff.count+'/'+current.length+' operações válidas':'Payoff mensal completo'}">${payoffLabel(monthlyPayoff)}${monthlyPayoff.missing?' ⚠':''}</strong></div></div><div class="panel cal-container"><div class="cal-header"><button type="button" data-cal-action="prev" aria-label="Mês anterior">‹</button><h2>${esc(dateLabel(month))}</h2><button type="button" data-cal-action="next" aria-label="Próximo mês">›</button></div><div class="cal-grid cal-week">${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(d=>`<span>${d}</span>`).join('')}</div><div class="cal-grid cal-days">${grid.join('')}</div></div>${selectedHTML}</section>`;
}
function daySummary(date,all,allNo){
 const list=all.filter(t=>t.date===date).sort((a,b)=>(a.start||'').localeCompare(b.start||''));
 const rest=allNo.filter(t=>t.date===date);
 const recorded=list.filter(t=>financialEnabled(t)&&valueKnown(t)),total=recorded.reduce((s,t)=>s+net(t),0);
 const payoff=dayPayoff(list);const wins=list.filter(t=>tradeOutcome(t)>0).length,losses=list.filter(t=>tradeOutcome(t)<0).length;
 const formatted=new Date(date+'T12:00:00').toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric'});
 const cards=list.map(t=>{const r=dayPayoff([t]);return `<button type="button" class="cal-trade" data-action="detail" data-id="${esc(t.id)}"><div><strong>${esc(t.asset||'Ativo não informado')}</strong><small>${esc(t.direction||'')}${t.start?' · '+esc(t.start):''}${t.strategy?' · '+esc(t.strategy):''}</small><small>${financialEnabled(t)?'Risco: '+(r.complete?esc(money(Number(t.risk))):'não informado')+' · R: '+payoffLabel(r):'Sinal: '+(tradeOutcome(t)>0?'WIN':tradeOutcome(t)<0?'LOSS':'BE')+' · sem agregação financeira'}</small></div><span class="${valueKnown(t)?sign(net(t)):'muted'}" >${financialEnabled(t)?valueKnown(t)?esc(money(net(t))):'Sem resultado':tradeOutcome(t)>0?'WIN':tradeOutcome(t)<0?'LOSS':'BE'}</span><span class="cal-chevron">›</span></button>`}).join('');
 const restCards=rest.map(t=>`<button type="button" class="cal-trade cal-rest" data-action="detail" data-id="${esc(t.id)}"><div><strong>Hoje não operei</strong><small>${esc(t.notes||'Registro do dia sem operações')}</small></div><span class="cal-chevron">›</span></button>`).join('');
 return `<div class="panel cal-details" id="cal-day-detail"><div class="cal-details-head"><div><h2>${esc(formatted)}</h2><p>${list.length} operação(ões)${rest.length?' · '+rest.length+' dia(s) sem operar':''}</p></div><button type="button" data-cal-action="close" aria-label="Fechar resumo do dia">✕</button></div><div class="cal-day-total">Trading: ${wins} WIN / ${losses} LOSS</div>${recorded.length?`<div class="cal-day-total ${sign(total)}">Total do dia: ${esc(money(total))}</div>`:''}${list.length?`<div class="cal-day-total ${payoff.complete?sign(payoff.total):''}">Payoff do dia: ${payoffLabel(payoff)}${payoff.missing?' ⚠':''}</div>${payoffWarning(payoff)} `:''}${cards}${restCards}${!list.length&&!rest.length?'<p class="cal-no-trades">Nenhuma operação registrada neste dia.</p>':''}</div>`;
}
render=function calendarEnabledRender(){
 if(S.view!=='calendar')return originalRender();
 updateNet();
 const logged=!!S.session?.access;
 $('bottomnav').hidden=!logged;
 $('sync-button').hidden=!logged;
 if(!logged){return originalRender();}
 $('screen').innerHTML=calendarView();
 document.querySelectorAll('#bottomnav button').forEach(b=>b.classList.toggle('active',b.dataset.view===S.view));
};
document.addEventListener('change',e=>{if(e.target.id==='calendar-account-filter'){calendarAccount=e.target.value;S.dashboardAccount=calendarAccount;S.calendarAccount=calendarAccount;selected=null;render();}});
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-cal-action]');if(!btn)return;
 const a=btn.dataset.calAction;
 if(a==='prev'||a==='next'){month=new Date(month.getFullYear(),month.getMonth()+(a==='next'?1:-1),1);selected=null;render();}
 else if(a==='day'){selected=selected===btn.dataset.date?null:btn.dataset.date;render();if(selected){const panel=document.getElementById('cal-day-detail');if(panel)panel.scrollIntoView({behavior:'smooth',block:'nearest'});}}
 else if(a==='close'){selected=null;render();}
});
})();