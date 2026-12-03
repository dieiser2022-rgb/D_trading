(function mobileTools(){
'use strict';
const oldDetail=detail,oldFeedCard=feedCard,oldDashboard=dashboard,oldSettings=settings,oldRender=render;
let shareId=null,shareFiles=[],shareLinks=[],shareBusy=false,shareError='',shareText='';
let reportFrom=isoDate().slice(0,8)+'01',reportTo=isoDate(),reportAccounts=null;
let reportMode='trading';
const reportSectionOptions=[['calendar','Calendário de resultados'],['summary','Resumo de indicadores'],['equity','Curva de capital'],['payoff','Curva de payoff em R'],['strategy','Performance por estratégia'],['asset','Performance por ativo'],['hours','Análise por horário'],['direction','Compra x venda'],['cross','Estratégia x horário'],['stops','Movimento após a saída (até 5R)'],['favorites','Favoritos com prints'],['insights','Comentários automáticos']];
let reportSelectedSections=new Set(reportSectionOptions.map(x=>x[0]));
const $tool=selector=>document.querySelector(selector);
const lookup=id=>recordsAll().find(r=>r.kind==='trade'&&r.record_id===id);
const attachedTrade=r=>({id:r.record_id,...r.data?.payload,rev:r.revision,pending:!!r.pending});
const accountName=t=>accounts().find(a=>a.id===t.accountSyncId)?.name||'—';
const pt=v=>String(v??'—');
const labelLine=(l,v)=>`${l}: ${v===undefined||v===null||String(v).trim()===''?'—':String(v)}`;
const duration=t=>{if(!t.start||!t.end)return '—';const a=t.start.split(':').map(Number),b=t.end.split(':').map(Number);let n=b[0]*60+b[1]-a[0]*60-a[1];if(n<0)n+=1440;return n>=60?`${Math.floor(n/60)}h ${n%60}min`:`${n} min`};
const hasRecorded=(v)=>v!==null&&v!==undefined&&(typeof v!=='string'||(v.trim()!==''&&v.trim()!=='—'&&v.trim()!=='-'&&v.trim().toLowerCase()!=='null'))&&!(typeof v==='number'&&!Number.isFinite(v));
function tradeText(t){
 const groups=cardSections(t);
 return ['D_TRADING | RELATÓRIO DA OPERAÇÃO',...groups.map(group=>group.section+'\n'+group.entries.map(([label,value])=>`${label}: ${value}`).join('\n'))].join('\n\n');
}
function actionBar(t){
 const id=esc(t.id);
 return `<div class="mobile-tools-actions"><button class="button secondary" type="button" data-tool-action="edit" data-id="${id}">✎ Editar</button><button class="button secondary" type="button" data-tool-action="share" data-id="${id}">↗ Compartilhar</button><button class="button danger" type="button" data-tool-action="delete" data-id="${id}">▤ Excluir</button></div>`;
}
detail=function enhancedDetail(){
 const old=oldDetail();
 const rec=lookup(S.selected);
 if(!rec||!rec.data?.payload)return old;
 const t=attachedTrade(rec);
 return actionBar(t)+old.replace('<div class="notice">Edição, exclusão e modo de estudo com desenhos continuam disponíveis na versão Windows.</div>','<div class="notice">O modo de estudo com desenhos continua disponível no Windows. As edições e exclusões feitas aqui são enviadas ao computador pela nuvem.</div>');
};
feedCard=function enhancedFeedCard(t){
 const original=oldFeedCard(t);
 if(t.noTrade)return original;
 const action=`<div class="mobile-feed-share"><button type="button" data-tool-action="share" data-id="${esc(t.id)}">↗ Compartilhar operação</button></div>`;
 return original.replace(/<\/article>$/,action+'</article>');
};
dashboard=function enhancedDashboard(){
 return `<div class="mobile-report-entry"><button type="button" class="button secondary" data-tool-action="report">▤ Gerar relatório do período</button></div>`+oldDashboard();
};
settings=function enhancedSettings(){
 return oldSettings()+`<div class="panel"><h2>▤ Relatórios</h2><p class="tagline">Consulte os resultados de um período e salve um relatório em PDF pelo iPhone.</p><button class="button secondary" style="width:100%" data-tool-action="report">Gerar relatório</button></div>`;
};
function dateMinus(days){const d=new Date();d.setDate(d.getDate()-days);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function reportTrades(){return financialTrades(trades()).filter(t=>(!reportFrom||t.date>=reportFrom)&&(!reportTo||t.date<=reportTo)&&(reportAccounts===null||reportAccounts.includes(String(t.accountSyncId)))).sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.start||'').localeCompare(b.start||''))}
function aggregate(t){const m=metrics(t),financial=t.filter(financialEnabled),w=financial.filter(x=>net(x)>0),l=financial.filter(x=>net(x)<0);
 let curve=0,peak=0,dd=0;for(const trade of t){curve+=net(trade);peak=Math.max(peak,curve);dd=Math.max(dd,peak-curve);}
 const rr=financial.map(x=>{const risk=Number(x.risk);return Number.isFinite(risk)&&risk>0?net(x)/risk:NaN}).filter(Number.isFinite);
 return {...m,dd,grossWins:w.reduce((s,x)=>s+net(x),0),grossLoss:Math.abs(l.reduce((s,x)=>s+net(x),0)),averageRR:rr.length?rr.reduce((s,x)=>s+x,0)/rr.length:null,expectancy:financial.length?m.net/financial.length:0};
}
function reportGroups(items,keyFn){const map=new Map();for(const t of items){const key=String(keyFn(t)||'Sem informação');if(!map.has(key))map.set(key,{key,count:0,wins:0,amount:0,r:0,rcount:0});const g=map.get(key),v=net(t);g.count++;g.amount+=v;if(tradeOutcome(t)>0)g.wins++;const raw=String(t.risk??'').trim().replace(',','.');const risk=raw===''?NaN:Number(raw);if(financialEnabled(t)&&Number.isFinite(risk)&&risk>0){g.r+=v/Math.abs(risk);g.rcount++;}}return [...map.values()].sort((a,b)=>b.amount-a.amount);}
function reportChart(title,groups){if(!groups.length)return '';const mx=Math.max(1,...groups.map(x=>Math.abs(x.amount)));return '<h2>'+esc(title)+'</h2><div class="report-bars">'+groups.map(g=>'<div class="report-bar-item"><div class="report-bar-row"><b>'+esc(g.key)+'</b><span>'+g.count+' trades · '+pct(g.wins/g.count*100)+' · '+money(g.amount)+(g.rcount?' · '+g.r.toFixed(2)+'R':'')+'</span></div><div class="report-bar-track"><div class="report-bar-fill '+(g.amount<0?'loss':'')+'" style="width:'+Math.max(1,Math.abs(g.amount)/mx*100)+'%"></div></div></div>').join('')+'</div>';}
function reportAfterExit(items){
 const valid=[];
 for(const trade of items){
  const raw=String(trade.afterExitPoints??'').trim().replace(',','.');
  const eraw=String(trade.entry??'').trim().replace(',','.'),sraw=String(trade.stop??'').trim().replace(',','.');
  if(!raw||!eraw||!sraw)continue;
  const pts=Number(raw),entry=Number(eraw),stop=Number(sraw),riskPts=Math.abs(entry-stop);
  if(!Number.isFinite(pts)||pts<0||!Number.isFinite(riskPts)||riskPts<=0)continue;
  valid.push({points:pts,multiple:Math.min(5,pts/riskPts),reached5:pts>=5*riskPts});
 }
 const avg=valid.length?valid.reduce((sum,v)=>sum+v.multiple,0)/valid.length:0;
 const stats=[['Trades com dados',valid.length],['Média após saída',valid.length?avg.toFixed(2)+'R':'—'],['Atingiram 5R',valid.filter(x=>x.reached5).length],['Dados ausentes',items.length-valid.length]];
 const summary='<div class="report-stop-grid">'+stats.map(([name,value])=>'<div><small>'+esc(name)+'</small><b>'+esc(value)+'</b></div>').join('')+'</div>';
 const progress=valid.length?'<div class="report-bars">'+[1,2,3,4,5].map(r=>{const count=valid.filter(x=>x.multiple>=r).length;return '<div class="report-bar-item"><div class="report-bar-row"><b>≥'+r+'R após saída</b><span>'+count+' de '+valid.length+'</span></div><div class="report-bar-track"><div class="report-bar-fill" style="width:'+(count/valid.length*100)+'%"></div></div></div>'}).join('')+'</div>':'';
 return '<h2>Quanto o preço continuou após a saída (até 5R)</h2>'+summary+progress+'<p class="report-note">Movimento adicional favorável após a saída; 1R é a distância entre entrada e stop, em pontos. O cálculo é limitado a 5R e não altera o lucro, o payoff realizado nem a curva de capital. Trades antigos sem dados ficam fora da média.</p>';
}
function mobileReportCurve(values,title,unit=''){
 if(!values||values.length<2)return '<h2>'+esc(title)+'</h2><p>Sem operações suficientes.</p>';
 const width=720,height=210,left=77,right=76,top=23,bottom=36;
 const lo=Math.min(0,...values),hi=Math.max(0,...values),spread=Math.max(1,hi-lo);
 const xx=i=>left+(width-left-right)*i/(values.length-1);
 const yy=v=>top+(hi-v)/spread*(height-top-bottom);
 const pts=values.map((v,i)=>xx(i).toFixed(1)+','+yy(v).toFixed(1)).join(' ');
 const last=values[values.length-1],color=last>0?'#059669':last<0?'#dc2626':'#64748b';
 const fmt=v=>(v<0?'−':'')+(unit==='$'?'$ ':'')+Math.abs(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+(unit==='$'?'':unit);
 const grid=[0,.25,.5,.75,1].map(f=>{const value=lo+(hi-lo)*f,y=yy(value).toFixed(1);return '<line x1="'+left+'" x2="'+(width-right)+'" y1="'+y+'" y2="'+y+'" stroke="#e3e7ee" stroke-dasharray="4 5"/><text x="'+(left-8)+'" y="'+(Number(y)+3)+'" text-anchor="end" font-size="11" fill="#64748b">'+esc(fmt(value))+'</text>';}).join('');
 return '<section class="report-curve-section"><h2>'+esc(title)+'</h2><div class="report-curve-frame"><svg viewBox="0 0 '+width+' '+height+'" class="report-curve" role="img" aria-label="'+esc(title)+'">'+grid+'<polyline points="'+pts+'" fill="none" stroke="'+color+'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="'+xx(values.length-1).toFixed(1)+'" cy="'+yy(last).toFixed(1)+'" r="4" fill="'+color+'"/><text x="'+(width-right+8)+'" y="'+Math.max(top+10,Math.min(height-bottom-2,yy(last)+4))+'" font-size="12" fill="'+color+'" font-weight="700">'+esc(fmt(last))+'</text><text x="'+left+'" y="'+(height-8)+'" font-size="11" fill="#64748b">Início</text><text x="'+(width-right)+'" y="'+(height-8)+'" font-size="11" text-anchor="end" fill="#64748b">Fim · '+(values.length-1)+' trades</text></svg></div><p class="report-note">Saldo acumulado final: <strong style="color:'+color+'">'+esc(fmt(last))+'</strong>. Cada ponto representa uma operação encerrada.</p></section>';
}
function mobileReportGlossary(){
 const entries=[
 ['Resultado líquido','Soma dos lucros e prejuízos, com desconto das taxas.'],
 ['Trades','Quantidade de operações incluídas no relatório.'],
 ['Win Rate','Percentual das operações que terminaram positivas.'],
 ['Win Rate mínimo','Taxa de acerto necessária para empatar com ganhos e perdas médios.'],
 ['Profit Factor','Ganhos brutos divididos pelas perdas absolutas. Acima de 1 é positivo.'],
 ['Payoff acumulado (R)','Soma do resultado líquido de cada trade dividido pelo risco informado.'],
 ['Expectativa','Resultado financeiro líquido médio por operação.'],
 ['Drawdown máximo','Maior recuo do resultado acumulado em relação a seu pico.'],
 ['Melhor / pior trade','Maior lucro e maior prejuízo em uma operação.'],
 ['Média Gain / Loss','Média dos ganhos e média das perdas nos trades.'],
 ['Payoff Win / Loss','Ganho médio dividido pelo tamanho da perda média.'],
 ['Consistência','Percentual de dias com saldo positivo entre os dias operados.'],
 ['RR médio','Média dos múltiplos de risco-retorno registrados.'],
 ['Curva de capital','Evolução do resultado financeiro líquido acumulado desde zero.'],
 ['Movimento após a saída','Pontos adicionais favoráveis após a saída, convertidos em R pela distância entre entrada e stop, com máximo de 5R.']
 ];
 return '<section class="report-glossary"><h2>Entenda as métricas</h2><div class="report-glossary-grid">'+entries.map(([name,meaning])=>'<div><b>'+esc(name)+':</b> '+esc(meaning)+'</div>').join('')+'</div><p class="report-note">Valores em R exigem risco informado. Moedas diferentes não são convertidas automaticamente.</p></section>';
}

function mobileReportDistribution(items){
 if(!items.length)return '';
 const w=items.filter(t=>tradeOutcome(t)>0).length,l=items.filter(t=>tradeOutcome(t)<0).length,b=items.length-w-l;
 return '<h2>Distribuição Win / Loss</h2><div class="report-dist"><span style="width:'+(w/items.length*100)+'%;background:#159d71"></span><span style="width:'+(l/items.length*100)+'%;background:#db304d"></span><span style="width:'+(b/items.length*100)+'%;background:#999"></span></div><p>Wins: '+w+' · Losses: '+l+' · Breakeven: '+b+'</p>';
}
function signalReportRows(items,getKey){
 const m=new Map();for(const t of items){const k=String(getKey(t)||'Não informado');if(!m.has(k))m.set(k,{key:k,n:0,w:0,l:0,b:0});const v=m.get(k),o=groupSignalOutcome(t);v.n++;if(o>0)v.w++;else if(o<0)v.l++;else v.b++;}return [...m.values()].sort((a,b)=>b.n-a.n);
}
function signalReportTable(title,rows){
 if(!rows.length)return '';
 return '<h2>'+esc(title)+'</h2><table><thead><tr><th>Grupo</th><th>Sinais</th><th>WIN</th><th>LOSS</th><th>BE</th><th>Acerto</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.key)+'</td><td>'+r.n+'</td><td>'+r.w+'</td><td>'+r.l+'</td><td>'+r.b+'</td><td>'+pct(r.n?r.w/r.n*100:0)+'</td></tr>').join('')+'</tbody></table>';
}
function mobileReportCalendar(items,start,end,mode='trading'){
 if(!end)end=isoDate();
 if(!start){start=items.length?items.map(t=>t.date).filter(Boolean).sort()[0]:end;}
 if(!start||!end||start>end)return '';
 const byDay=new Map();
 for(const t of items){if(!t.date||t.date<start||t.date>end)continue;const list=byDay.get(t.date)||[];list.push(t);byDay.set(t.date,list);}
 const fmt=n=>(n<0?'−':'')+Math.abs(n).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 let html='<section class="report-calendar"><h2>Calendário de resultados'+(mode==='signals'?' · Grupo de Sinais':'')+'</h2>';
 let y=Number(start.slice(0,4)),m=Number(start.slice(5,7))-1,months=0;const fy=Number(end.slice(0,4)),fm=Number(end.slice(5,7))-1;
 while((y<fy||(y===fy&&m<=fm))&&months<120){
  const label=new Date(y,m,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'}),days=new Date(y,m+1,0).getDate(),offset=(new Date(y,m,1).getDay()+6)%7;
  html+='<div class="report-calendar-month"><h3>'+esc(label.charAt(0).toUpperCase()+label.slice(1))+'</h3><div class="report-calendar-grid">';
  for(const name of ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'])html+='<div class="report-calendar-weekday">'+name+'</div>';
  for(let i=0;i<offset;i++)html+='<div class="report-calendar-empty"></div>';
  for(let d=1;d<=days;d++){
   const date=y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0'),list=byDay.get(date)||[],inPeriod=date>=start&&date<=end;
   let cls='report-calendar-cell'+(inPeriod?'':' outside'),body='<b>'+d+'</b>';
   if(inPeriod&&list.length){
    if(mode==='signals'){
     const win=list.filter(t=>groupSignalOutcome(t)>0).length,loss=list.filter(t=>groupSignalOutcome(t)<0).length,be=list.length-win-loss;
     cls+=' '+(win>loss?'positive':loss>win?'negative':'neutral');
     body+='<span>'+win+'W / '+loss+'L'+(be?' / '+be+'BE':'')+'</span><small>'+list.length+' sinal(is)</small>';
    }else{
     const amount=list.reduce((sum,t)=>sum+net(t),0);
     const valid=list.filter(t=>hasRecorded(t.pnl)&&hasRecorded(t.risk)&&Number.isFinite(Number(t.risk))&&Number(t.risk)>0);
     const totalR=valid.reduce((sum,t)=>sum+net(t)/Number(t.risk),0);
     cls+=' '+(amount>0?'positive':amount<0?'negative':'neutral');
     body+='<span>'+(amount>0?'+':'')+'$ '+fmt(amount)+'</span><small>'+list.length+' op. · '+(valid.length===list.length?(totalR>0?'+':'')+fmt(totalR)+'R':'R: — ⚠')+'</small>';
    }
   }
   html+='<div class="'+cls+'">'+body+'</div>';
  }
  html+='</div></div>';m++;if(m===12){m=0;y++}months++;
 }
 if(months===120)html+='<p>Exibidos os primeiros 120 meses.</p>';
 return html+'</section>';
}
function groupReportView(){
 const items=groupSignalTrades(trades().filter(t=>(!reportFrom||t.date>=reportFrom)&&(!reportTo||t.date<=reportTo))),win=items.filter(t=>groupSignalOutcome(t)>0).length,loss=items.filter(t=>groupSignalOutcome(t)<0).length,be=items.length-win-loss;
 const scored=items.filter(t=>t.freeGroupRecord===true),totalTargets=scored.reduce((sum,t)=>sum+Number(t.freeGroupTargets||0),0),totalPoints=scored.reduce((sum,t)=>sum+Number(t.freeGroupPoints||0),0);
 const rows=[['Pontuação (Grupo Grátis)',totalPoints],['Alvos atingidos (Grupo Grátis)',totalTargets],['Sinais enviados',items.length],['WIN',win],['LOSS',loss],['BE',be],['Win Rate',pct(items.length?win/items.length*100:0)]];
 const summary='<section class="report-kpis">'+rows.map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join('')+'</section>';
 const body=summary+mobileReportCalendar(items,reportFrom,reportTo,'signals')+signalReportTable('Por ativo',signalReportRows(items,t=>t.asset))+signalReportTable('Por estratégia',signalReportRows(items,t=>t.strategy))+signalReportTable('Por horário',signalReportRows(items,t=>t.start?t.start.slice(0,2)+'h':'Sem horário'));
 return `<div class="mobile-report-controls"><button class="button secondary" data-tool-action="reportBack">← Voltar</button><h1>Relatório de Grupo de Sinais</h1><div class="field"><label>Tipo de relatório</label><select data-tool-input="mode"><option value="trading">Trading — financeiro</option><option value="signals" selected>Grupo de Sinais — WIN/LOSS</option></select></div><div class="mob-two"><div class="field"><label>Data inicial</label><input type="date" data-tool-input="from" value="${esc(reportFrom)}"></div><div class="field"><label>Data final</label><input type="date" data-tool-input="to" value="${esc(reportTo)}"></div></div><div class="mobile-report-presets"><button data-tool-action="preset" data-period="7">7 dias</button><button data-tool-action="preset" data-period="30">30 dias</button><button data-tool-action="preset" data-period="month">Este mês</button><button data-tool-action="preset" data-period="all">Todo histórico</button></div><div class="mobile-report-buttons"><button class="button" data-tool-action="printReport">▤ Salvar PDF / Imprimir</button><button class="button secondary" data-tool-action="csvReport">Exportar CSV</button></div><p class="hint">Cada sinal é contado uma única vez. Este relatório não usa P&L, R, capital ou payoff.</p></div><article class="report-paper" id="report-paper"><header class="report-head"><h1>D_TRADING</h1><p>GRUPO DE SINAIS · RELATÓRIO WIN/LOSS</p><p>${esc(reportFrom||'Início')} até ${esc(reportTo||'Hoje')}</p></header>${body}<footer>Resultados dos sinais registrados, sem estatísticas monetárias.</footer></article>`;
}
function reportView(){
 if(reportMode==='signals')return groupReportView();
 const records=reportTrades(),fin=records.filter(x=>financialEnabled(x)&&hasRecorded(x.pnl)),m=aggregate(records);
 const assetTotals=new Map(),strategyTotals=new Map(),dayTotals=new Map(),hourTotals=new Map();
 for(const trade of fin){
  const add=(map,key)=>{
   if(!hasRecorded(key))return;
   const cur=map.get(key)||{amount:0,count:0};
   cur.amount+=net(trade);cur.count++;
   map.set(key,cur);
  };
  add(assetTotals,trade.asset);add(strategyTotals,trade.strategy);add(dayTotals,trade.date);
  const hour=String(trade.start||'').match(/^([01]\d|2[0-3]):[0-5]\d/);
  if(hour)add(hourTotals,hour[1]+':00–'+hour[1]+':59');
 }
 const hourly=reportGroups(records,t=>/^([01]\d|2[0-3]):[0-5]\d/.test(t.start||'')?(t.start||'').slice(0,2)+'h':'Sem horário');
 const directions=reportGroups(records,t=>t.direction||'Não informado');
 const assetStats=reportGroups(records,t=>t.asset||'Não informado');
 const strategies=reportGroups(records,t=>t.strategy||'Sem estratégia');
 const cross=reportGroups(records,t=>(t.strategy||'Sem estratégia')+' · '+(/^([01]\d|2[0-3]):[0-5]\d/.test(t.start||'')?(t.start||'').slice(0,2)+'h':'Sem horário'));
 const strongest=cross.filter(g=>g.count>=3&&g.amount>0)[0];
 const observation=strongest?'Na amostra selecionada, '+strongest.key+' teve o maior resultado positivo entre grupos com ao menos 3 operações: '+strongest.count+' trades, '+money(strongest.amount)+', acerto de '+pct(strongest.wins/strongest.count*100)+'.':'Não há pelo menos 3 operações com resultado positivo em uma mesma combinação de estratégia e horário para destacar.';
 const favorites=records.filter(t=>t.favorite===true);
 const favoritesHtml=favorites.length?'<h2>Operações favoritas e seus prints</h2>'+favorites.map(t=>'<section class="report-favorite"><h3>'+esc(t.asset||'Trade')+' · '+esc(t.date||'')+' · '+esc(accountName(t))+'</h3><p>Resultado: '+esc(money(net(t)))+' · Estratégia: '+esc(t.strategy||'—')+'</p>'+((t.images||[]).length?t.images.map((im,i)=>'<div class="report-print" data-report-image="'+esc(im)+'"><span>Print '+(i+1)+' será carregado para o PDF</span></div>').join(''):'<p>Trade favoritado sem print anexado.</p>')+'</section>').join(''):'<p class="report-note">Nenhuma operação favorita neste período e seleção de contas.</p>';
 const equity=[0],riskCurve=[0];let totalEquity=0,totalR=0;
 for(const trade of fin){const value=net(trade);totalEquity+=value;equity.push(totalEquity);const raw=String(trade.risk??'').trim().replace(',','.'),risk=raw===''?NaN:Number(raw);if(Number.isFinite(risk)&&risk!==0)totalR+=value/Math.abs(risk);riskCurve.push(totalR);}
 const selected=key=>reportSelectedSections.has(key);
 const sectionsMarkup=reportSectionOptions.map(([key,label])=>'<label class="report-check"><input type="checkbox" data-report-section="'+key+'" '+(selected(key)?'checked':'')+'><span>'+esc(label)+'</span></label>').join('');
 const fmt=v=>esc(money(v));
 const accountOptions=accounts().map(a=>`<label style="display:flex;align-items:center;gap:9px;padding:6px 0"><input type="checkbox" data-report-account="${esc(a.id)}" ${reportAccounts===null||reportAccounts.includes(String(a.id))?'checked':''}><span>${esc(a.name)} · ${esc(a.currency||'')}</span></label>`).join('');
 const kpis=[];
 const kpi=(label,value)=>{if(hasRecorded(value))kpis.push(`<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`)};
 kpi('Operações registradas',records.length);
  kpi('WINs / LOSSes',m.wins+' / '+m.losses);
  kpi('Win Rate',pct(m.rate));
  if(m.signalOnlyCount)kpi('Trades somente de sinais',m.signalOnlyCount);
 if(fin.length){
  kpi('Operações com resultado',fin.length);
  kpi('Resultado líquido',money(m.net));
  if(m.grossLoss>0)kpi('Profit Factor',m.pf.toFixed(2));
  const minimum=minWinRate(fin);
  if(minimum!==null)kpi('Win Rate mínimo (empate)',pct(minimum));
  kpi('Vitórias / Derrotas',`${m.wins} / ${m.losses}`);
  kpi('Expectativa / Trade',money(m.expectancy));
  kpi('Drawdown Máximo',money(m.dd));
  if(m.averageRR!==null)kpi('R/R Médio',m.averageRR.toFixed(2)+' R');
  const payoff=payoffMetrics(fin);
  if(payoff.payoffAcumuladoR!==null)kpi('Payoff acumulado (R)',payoff.payoffAcumuladoR.toFixed(2)+'R');
  if(payoff.avgWin!==null)kpi('Payoff Win',money(payoff.avgWin));
  if(payoff.avgLoss!==null)kpi('Payoff Loss',money(-payoff.avgLoss));
  if(payoff.ratio!==null)kpi('Payoff Win / Loss',payoff.ratio.toFixed(2)+'x');
  if(payoff.win>0)kpi('Ganhos acumulados',money(payoff.win));
  if(payoff.loss>0)kpi('Perdas acumuladas',money(-payoff.loss));
  if(m.wins>0)kpi('Lucro Bruto',money(m.grossWins));
  if(m.losses>0)kpi('Perdas Brutas',money(-m.grossLoss));
 }
 const summaryTable=(label,map,firstHeading)=>{
  if(!map.size)return '';
  const rows=[...map.entries()].sort((a,b)=>b[1].amount-a[1].amount).map(([key,v])=>`<tr><td>${esc(key)}</td><td>${v.count}</td><td class="${sign(v.amount)}">${fmt(v.amount)}</td></tr>`).join('');
  return `<h2>${esc(label)}</h2><table><thead><tr><th>${esc(firstHeading)}</th><th>Trades</th><th>Resultado</th></tr></thead><tbody>${rows}</tbody></table>`;
 };

 return `<div class="mobile-report-controls"><button class="button secondary" data-tool-action="reportBack">← Voltar</button><h1>Relatório de Performance</h1><div class="field"><label>Tipo de relatório</label><select data-tool-input="mode"><option value="trading" selected>Trading — financeiro</option><option value="signals">Grupo de Sinais — WIN/LOSS</option></select></div><p class="hint">Escolha o período e a conta que deseja analisar.</p><div class="mob-two"><div class="field"><label for="rFrom">Data inicial</label><input id="rFrom" data-tool-input="from" type="date" value="${esc(reportFrom)}"></div><div class="field"><label for="rTo">Data final</label><input id="rTo" data-tool-input="to" type="date" value="${esc(reportTo)}"></div></div><div class="field"><label>Contas incluídas</label><div class="report-account-choices">${accountOptions}</div><small class="hint">Marque uma, duas ou todas as contas para este relatório.</small></div><div class="field"><label>Selecionar análises do relatório</label><div class="report-section-choices">${sectionsMarkup}</div><small class="hint">A lista completa das operações foi retirada. Marque apenas os gráficos e resumos desejados.</small></div><div class="mobile-report-presets"><button data-tool-action="preset" data-period="7">7 dias</button><button data-tool-action="preset" data-period="30">30 dias</button><button data-tool-action="preset" data-period="month">Este mês</button><button data-tool-action="preset" data-period="all">Todo histórico</button></div><div class="mobile-report-buttons"><button class="button" data-tool-action="printReport">▤ Salvar PDF / Imprimir</button><button class="button secondary" data-tool-action="csvReport">Exportar CSV</button></div><p class="mob-helper">O relatório inclui somente dados preenchidos. No iPhone, use a prévia de impressão para salvar como PDF. Valores de moedas diferentes não são convertidos.</p></div><article class="report-paper" id="report-paper"><header class="report-head"><h1>D_TRADING</h1><p>RELATÓRIO DE PERFORMANCE • GERADO EM ${esc(new Date().toLocaleString('pt-BR'))}</p><p>Período: ${esc(reportFrom||'Início')} a ${esc(reportTo||'Hoje')} • ${esc(reportAccounts===null?'Todas as contas':accounts().filter(a=>reportAccounts.includes(String(a.id))).map(a=>a.name).join(', ')||'Nenhuma conta')}</p>${S.lastSync?`<p>Última sincronização: ${esc(new Date(S.lastSync).toLocaleString('pt-BR'))}</p>`:''}</header>${records.length?`${selected('calendar')?mobileReportCalendar(records,reportFrom,reportTo,'trading'):''}${selected('summary')?`<section class="report-kpis">${kpis.join('')}</section>${mobileReportDistribution(records)}`:''}${fin.length<records.length?`<p class="report-note">Indicadores financeiros calculados apenas sobre ${fin.length} operação(ões) monetárias com resultado preenchido. Contas de sinais participam do Win Rate, não dos valores monetários.</p>`:''}${selected('equity')?mobileReportCurve(equity,'Curva de capital','$'):''}${selected('payoff')?mobileReportCurve(riskCurve,'Curva de payoff acumulado','R'):''}${selected('asset')?reportChart('Performance por ativo',assetStats):''}${selected('strategy')?reportChart('Performance por estratégia',strategies):''}${selected('hours')?reportChart('Performance por horário',hourly):''}${selected('direction')?reportChart('Compra / Venda',directions):''}${selected('cross')?reportChart('Estratégia × horário',cross):''}${selected('insights')?`<h2>Comentários dos resultados</h2><p>${esc(observation)} Os dados são históricos e não garantem resultados futuros.</p>`:''}${selected('stops')?reportAfterExit(fin):''}${selected('favorites')?`<h2>Favoritos com prints</h2>${favoritesHtml}`:''}`:'<p>Nenhuma operação registrada no período selecionado.</p>'}${mobileReportGlossary()}<footer>Relatório gerado no D_Trading Mobile com os dados informados. Não substitui o extrato oficial da corretora.</footer></article>`;
}
function clearShare(){
 for(const url of shareLinks)URL.revokeObjectURL(url);
 shareFiles=[];shareLinks=[];shareError='';shareBusy=false;shareText='';shareId=null;
}
async function loadPrivateImage(path){
 if(!/^\/uploads\/[a-f0-9]{32}\.(?:png|jpg|jpeg|webp|gif)$/i.test(path||''))throw Error('O print vinculado não tem um caminho válido.');
 if(!navigator.onLine)throw Error('Conecte o iPhone à internet para incluir o print da operação.');
 if(Date.now()+60000>S.session.expires)await refreshAuth();
 const filename=path.split('/').pop();
 const uri=`${S.cfg.url}/storage/v1/object/authenticated/dtrading-private/${encodeURIComponent(S.session.userId)}/${encodeURIComponent(filename)}`;
 const res=await fetch(uri,{headers:{apikey:S.cfg.key,Authorization:`Bearer ${S.session.access}`}});
 if(!res.ok)throw Error('Não foi possível carregar o print do Supabase (erro '+res.status+').');
 return await res.blob();
}
async function blobImage(blob){
 const url=URL.createObjectURL(blob);
 try{
  const img=new Image();
  img.src=url;
  await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(new Error('Não foi possível ler a imagem do gráfico'))});
  return img;
 }finally{ /* URL revogada depois de desenhar no canvas */ }
}
const wrap=(ctx,text,width)=>{
 const parts=String(text??'').replace(/\r/g,'').split('\n'),all=[];
 for(const part of parts){
  if(!part.trim()){all.push('');continue;}
  let line='';
  for(const word of part.split(/\s+/)){
   const candidate=line?line+' '+word:word;
   if(ctx.measureText(candidate).width>width&&line){all.push(line);line=word;}
   else line=candidate;
  }
  if(line)all.push(line);
 }
 return all.length?all:[''];
};
function cardSections(t){
 const acc=accounts().find(a=>a.id===t.accountSyncId);
 const netValid=hasRecorded(t.pnl);
 const feeValid=hasRecorded(t.fees);
 const risk=Number(t.risk);
 const riskValid=hasRecorded(t.risk)&&Number.isFinite(risk)&&risk>0;
 const rr=riskValid&&netValid?(net(t)/risk).toFixed(2)+' R':hasRecorded(t.rr)?String(t.rr)+' R':null;
 const pricesValid=hasRecorded(t.entry)&&hasRecorded(t.exit)&&Number.isFinite(Number(t.entry))&&Number.isFinite(Number(t.exit));
 const points=pricesValid?(Number(t.exit)-Number(t.entry))*(t.direction==='Venda'?-1:1):null;
 const capital=Number(acc?.initial_capital);
 const pct=netValid&&Number.isFinite(capital)&&capital>0?(net(t)/capital*100).toFixed(2)+'%':null;
 const shown=(name,v)=>[name,v];
 const groups=[
 ['DATA E IDENTIFICAÇÃO',[
 shown('Ativo',t.asset),shown('Data',hasRecorded(t.date)?formatDate(t.date):null),shown('Entrada',t.start),shown('Saída',t.end),
 shown('Duração',hasRecorded(t.start)&&hasRecorded(t.end)?duration(t):null),
 shown('Conta',acc?.name),shown('Tipo de Conta',acc?.kind),shown('Mercado',t.market),shown('Direção',t.direction),
 shown('Estratégia',t.strategy),shown('Timeframe',t.timeframe),shown('Tendência',t.trend)]],
 ['GESTÃO E RESULTADOS',[
 shown('Preço de Entrada',t.entry),shown('Preço de Saída',t.exit),shown('Preço do Stop',t.stop),
 shown('Movimento favorável após saída (pts)',t.afterExitPoints),
 shown('Alvo 1',t.target1),shown('Alvo 2',t.target2),shown('Alvo 3',t.target3),
 shown('Resultado Bruto',netValid?money(asNum(t.pnl)):null),shown('Taxas',feeValid?money(asNum(t.fees)):null),
 shown('Resultado Líquido',netValid?money(net(t)):null),shown('Resultado em Pontos',points),
 shown('Capital Inicial',hasRecorded(acc?.initial_capital)?acc.initial_capital:null),
 shown('% sobre Capital Inicial',pct),shown('Risco Financeiro',t.risk),shown('R/R Realizado',rr)]],
 ['PSICOLOGIA',[
 shown('Seguiu Plano',t.followed),shown('Impulso',t.impulsive),shown('Revenge Trade',t.revenge),
 shown('Confiança',t.confidence),shown('Disciplina',t.discipline),shown('Emoções e Comportamento',t.psychology)]],
 ['ANÁLISE E REVISÃO',[
 shown('Análise',t.analysis),shown('Planejamento',t.planning),shown('Contexto',t.notes),shown('Revisão',t.review),
 shown('O Que Fez Bem',t.good),shown('O Que Precisa Melhorar',t.improve),shown('Erros',t.mistakes),
 shown('Aprendizados',t.lessons),shown('Nota Geral',hasRecorded(t.rating)?String(t.rating)+'/5':null),
 shown('Tags',t.tag),shown('Favorito',t.favorite===true?'Sim':null)]]
 ];
 return groups.map(([section,entries])=>({section,entries:entries.filter(([,v])=>hasRecorded(v))})).filter(group=>group.entries.length>0);
}
async function makeShareCards(t,img){
 const width=1080,margin=55,lineH=35,maxPage=6500;
 const s=document.createElement('canvas');s.width=width;s.height=32;
 const ctx=s.getContext('2d');
 if(!ctx)throw Error('O navegador não conseguiu gerar a imagem para compartilhar.');
 ctx.font='25px system-ui';
 let parts=[];
 const add=(height,draw)=>parts.push({height,draw});
 add(125,(c,y)=>{c.fillStyle='#fb304d';c.font='bold 54px system-ui';c.fillText('D_TRADING',margin,y+52);c.fillStyle='#d9d6df';c.font='23px system-ui';c.fillText('RELATÓRIO DE OPERAÇÃO • '+(t.asset||'TRADE'),margin,y+90);});
 if(hasRecorded(t.pnl))add(70,(c,y)=>{c.fillStyle='#fff';c.font='bold 43px system-ui';c.fillText(money(net(t)),margin,y+48);});
 if(img){
  const maxWidth=width-margin*2, maxH=680;
  const ratio=img.naturalWidth/img.naturalHeight;
  const h=Math.min(maxH,maxWidth/ratio),w=h*ratio;
  add(h+62,(c,y)=>{c.fillStyle='#28232a';c.fillRect(margin,y+9,maxWidth,h+20);c.drawImage(img,margin+(maxWidth-w)/2,y+19,w,h);c.fillStyle='#bbb';c.font='20px system-ui';c.fillText('PRINT DA OPERAÇÃO',margin,y+48+h);});
 }
 const sectionData=cardSections(t);
 for(const section of sectionData){
  add(65,(c,y)=>{c.fillStyle='#f33b55';c.font='bold 30px system-ui';c.fillText(section.section,margin,y+45)});
  for(const [key,value] of section.entries){
   ctx.font='24px system-ui';
   const lines=wrap(ctx,key+': '+value,width-2*margin);
   const height=Math.max(43,lines.length*lineH+10);
   add(height,(c,y)=>{c.font='24px system-ui';c.fillStyle='#eae8ed';lines.forEach((line,i)=>c.fillText(line,margin,y+31+i*lineH));});
  }
 }
 add(62,(c,y)=>{c.fillStyle='#adabb3';c.font='20px system-ui';c.fillText('Registro fornecido pelo usuário • D_Trading Mobile',margin,y+30)});
 const pages=[];let current=[],height=50;
 for(const part of parts){if(current.length&&height+part.height+60>maxPage){pages.push({parts:current,height:height+60});current=[];height=50;}current.push({...part,y:height});height+=part.height;}
 if(current.length)pages.push({parts:current,height:height+60});
 const files=[];
 for(let i=0;i<pages.length;i++){
  const page=pages[i],canvas=document.createElement('canvas');canvas.width=width;canvas.height=Math.ceil(page.height);
  const c=canvas.getContext('2d');if(!c)throw Error('O Safari não conseguiu criar a imagem');
  c.fillStyle='#101016';c.fillRect(0,0,width,canvas.height);
  c.strokeStyle='#b71932';c.lineWidth=9;c.strokeRect(5,5,width-10,canvas.height-10);
  for(const p of page.parts)p.draw(c,p.y);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88));
  if(!blob)throw Error('Não foi possível gerar a imagem de compartilhamento.');
  const filename=`DTrading_${String(t.asset||'Trade').replace(/[^a-zA-Z0-9_-]/g,'_')}_${String(t.date||'')}_${i+1}.jpg`;
  files.push(new File([blob],filename,{type:'image/jpeg'}));
 }
 return files;
}
function shareView(){
 const r=lookup(shareId);
 if(!r||!r.data?.payload)return `<div class="notice badnotice">Esta operação não está mais disponível.</div><button class="button secondary" data-tool-action="shareBack">← Voltar</button>`;
 const t=attachedTrade(r);
 return `<section class="mobile-share"><button class="button secondary" data-tool-action="shareBack">← Voltar</button><h1 style="margin-top:15px">Compartilhar Operação</h1><p class="hint">Envie o print e os detalhes completos pelo WhatsApp, Mail ou outro app instalado no iPhone.</p><div class="panel"><h2>${esc(t.asset||'Operação')} • ${esc(formatDate(t.date))}</h2><p class="tagline">${[hasRecorded(t.pnl)?'Resultado: '+money(net(t)):null,hasRecorded(t.direction)?t.direction:null,hasRecorded(t.strategy)?t.strategy:null].filter(Boolean).map(esc).join(' · ')}</p><p class="tagline">${t.images?.length?'Incluindo o primeiro print da operação na imagem compartilhada.':'Sem print vinculado. O cartão terá todas as especificações do registro.'}</p></div>${shareBusy?'<div class="panel"><div class="spinner"></div><p class="tagline">Preparando imagens com o print e todos os dados...</p></div>':shareError?`<div class="notice badnotice">${esc(shareError)}</div><button class="button secondary" data-tool-action="retryShare">↻ Tentar preparar novamente</button>`:shareFiles.length?`<div class="panel"><h2>Arquivo preparado</h2><p class="tagline">${shareFiles.length} imagem(ns) com dados da operação, prontas para envio.</p>${shareLinks[0]?`<img class="file-preview" src="${shareLinks[0]}" alt="Prévia da operação para compartilhar">`:''}</div><button class="button" style="width:100%;margin-bottom:10px" data-tool-action="nativeShare">↗ Compartilhar via WhatsApp / E-mail</button><button class="button secondary" style="width:100%;margin-bottom:10px" data-tool-action="downloadShare">Salvar imagem no iPhone</button><p class="mob-helper">Use o botão Compartilhar para abrir a lista de aplicativos do iPhone. Se o navegador não permitir anexos, salve a imagem e anexe manualmente na conversa ou no e-mail.</p>`:'<p class="hint">Iniciando preparo...</p>'}</section>`;
}
async function prepareShare(){
 const record=lookup(shareId);if(!record?.data?.payload)throw Error('Operação não encontrada');
 shareBusy=true;shareError='';render();
 let img=null,objectUrl=null;
 try{
  const t=attachedTrade(record);
  const ref=(Array.isArray(t.images)?t.images:[])[0];
  if(ref){
   const blob=await loadPrivateImage(ref);
   objectUrl=URL.createObjectURL(blob);
   img=new Image();
   img.src=objectUrl;
   await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(new Error('Não foi possível abrir o print da operação'))});
  }
  const files=await makeShareCards(t,img);
  if(shareId!==record.record_id)return;
  shareFiles=files;shareText=tradeText(t);
  shareLinks=files.map(f=>URL.createObjectURL(f));
 }catch(err){shareError=err.message||'Falha ao preparar o compartilhamento';}
 finally{if(objectUrl)URL.revokeObjectURL(objectUrl);shareBusy=false;if(S.view==='share')render();}
}
async function deleteTrade(id){
 const r=lookup(id);if(!r||!r.data?.payload){toast('Operação não encontrada');return;}
 if(S.busy){toast('Sincronização em andamento. Tente novamente.');return;}
 const label=r.data.payload.noTrade?'o registro do dia sem operar':`a operação ${r.data.payload.asset||''} de ${formatDate(r.data.payload.date)}`;
 if(!confirm(`Deseja realmente excluir ${label}?\nA exclusão também será sincronizada com o computador. Confira seu backup antes de continuar.`))return;
 await queueRecordChange('trade',id,{},true,Number(r.revision||0));
 clearShare();S.selected=null;S.view='feed';render();toast('Exclusão registrada. Sincronizando com o computador...');
 if(navigator.onLine)await sync();
}
function startShare(id){
 if(!lookup(id)?.data?.payload){toast('Operação não encontrada');return;}
 clearShare();shareId=id;S.selected=id;S.view='share';render();void prepareShare();
}
function shareNative(){
 if(!shareFiles.length)return toast('Prepare o compartilhamento primeiro.');
 const data={title:'Operação D_Trading',text:'Operação registrada no D_Trading',files:shareFiles};
 let supportsFiles=typeof navigator.share==='function';try{if(supportsFiles&&typeof navigator.canShare==='function')supportsFiles=navigator.canShare({files:shareFiles})}catch{supportsFiles=false}
 if(!supportsFiles){
  toast('Este navegador não permite anexar arquivos por Compartilhar. Salve a imagem e anexe manualmente no WhatsApp ou e-mail.');
  return;
 }
 navigator.share(data).catch(err=>{if(err?.name!=='AbortError')toast('Não foi possível compartilhar: '+err.message)});
}
function downloadShares(){
 if(!shareLinks.length)return;
 shareLinks.forEach((src,i)=>{
  const a=document.createElement('a');
  a.href=src;a.download=shareFiles[i].name;
  document.body.appendChild(a);a.click();a.remove();
 });
 toast('Imagem preparada. Se o Safari abrir a imagem, use Compartilhar → Salvar em Arquivos/Fotos.');
}
let reportPhotoUrls=[];
async function printReportWithFavorites(){
 if(reportFrom&&reportTo&&reportFrom>reportTo)throw Error('A data inicial deve ser anterior à final');
 const fields=[...document.querySelectorAll('[data-report-image]')];
 const needed=new Map();
 for(const node of fields){if(node.querySelector('img')?.complete&&node.querySelector('img')?.naturalWidth)continue;const ref=node.dataset.reportImage;if(ref&&!needed.has(ref))needed.set(ref,[]);if(ref)needed.get(ref).push(node);}
 if(needed.size){
  if(!navigator.onLine)throw Error('Conecte à internet para incluir os prints favoritos no PDF.');
  const previous=document.querySelector('[data-tool-action="printReport"]');
  if(previous){previous.disabled=true;previous.textContent='Carregando prints favoritos...';}
  try{
   for(const [ref,nodes] of needed){
    let blob;try{blob=await loadPrivateImage(ref);}catch(e){throw Error('Não consegui carregar o print favorito '+ref+': '+e.message);}
    const url=URL.createObjectURL(blob);reportPhotoUrls.push(url);
    for(const node of nodes){node.innerHTML='';const img=document.createElement('img');img.src=url;img.alt='Print de operação favoritada';node.appendChild(img);await new Promise((ok,fail)=>{if(img.complete&&img.naturalWidth){ok();return;}img.onload=ok;img.onerror=()=>fail(new Error('Não foi possível abrir o print favorito'));});}
   }
  }finally{if(previous){previous.disabled=false;previous.textContent='▤ Salvar PDF / Imprimir';}}
 }
 window.print();
}
function csvReport(){
 if(reportMode==='signals'){
  const list=groupSignalTrades(trades().filter(t=>(!reportFrom||t.date>=reportFrom)&&(!reportTo||t.date<=reportTo)));
  const rows=[['Data','Ativo','Estratégia','Hora','Resultado'],...list.map(t=>[t.date,t.asset||'',t.strategy||'',t.start||'',groupSignalOutcome(t)>0?'WIN':groupSignalOutcome(t)<0?'LOSS':'BE'])];
  const csv='\ufeff'+rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='D_Trading_Grupo_de_Sinais.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return;
 }
 const list=reportTrades();
 const header=['Operação','Seção','Campo','Valor'];
 const rows=[];
 for(let i=0;i<list.length;i++){
  for(const group of cardSections(list[i])){
   for(const [label,value] of group.entries)rows.push([i+1,group.section,label,value]);
  }
 }
 const csv='\ufeff'+[header,...rows].map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=`D_Trading_Relatorio_${reportFrom||'todos'}_${reportTo||'atual'}.csv`;
 document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
render=function enhancedMobileRender(){
 if(S.view==='report'||S.view==='share'){
  updateNet();
  $('bottomnav').hidden=!S.session?.access;
  $('sync-button').hidden=!S.session?.access;
  $('screen').innerHTML=S.view==='report'?reportView():shareView();
  document.querySelectorAll('#bottomnav button').forEach(b=>b.classList.toggle('active',b.dataset.view===S.view));
  return;
 }
 oldRender();
};
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-tool-action]');if(!el)return;
 const action=el.dataset.toolAction,id=el.dataset.id;
 if(action==='edit'){
  window.DTradingMobileForm?.beginEdit(id);
 }else if(action==='delete'){void deleteTrade(id).catch(err=>toast(err.message))}
 else if(action==='share')startShare(id);
 else if(action==='shareBack'){clearShare();S.view='feed';render()}
 else if(action==='retryShare'){void prepareShare()}
 else if(action==='nativeShare')shareNative();
 else if(action==='downloadShare')downloadShares();
 else if(action==='report'){S.view='report';render();window.scrollTo(0,0)}
 else if(action==='reportBack'){S.view='dashboard';render()}
 else if(action==='printReport'){void printReportWithFavorites().catch(err=>toast(err.message));}
 else if(action==='csvReport')csvReport();
 else if(action==='preset'){
  if(el.dataset.period==='7')reportFrom=dateMinus(6);
  else if(el.dataset.period==='30')reportFrom=dateMinus(29);
  else if(el.dataset.period==='month')reportFrom=isoDate().slice(0,8)+'01';
  else if(el.dataset.period==='all')reportFrom='';
  reportTo=isoDate();render();
 }
});
document.addEventListener('change',e=>{
 if(e.target.matches('[data-report-section]')){const key=e.target.dataset.reportSection;if(e.target.checked)reportSelectedSections.add(key);else if(reportSelectedSections.size>1)reportSelectedSections.delete(key);else{e.target.checked=true;toast('Escolha ao menos uma análise');return;}render();return;}
 if(e.target.matches('[data-report-account]')){const check=[...document.querySelectorAll('[data-report-account]')].filter(x=>x.checked).map(x=>String(x.dataset.reportAccount));if(!check.length){e.target.checked=true;toast('Selecione ao menos uma conta');return;}reportAccounts=check.length===accounts().length?null:check;render();return;}
 const field=e.target.closest('[data-tool-input]');if(!field)return;
 if(field.dataset.toolInput==='mode'){reportMode=field.value;render();return;}
 if(field.dataset.toolInput==='from')reportFrom=field.value;
 if(field.dataset.toolInput==='to')reportTo=field.value;
 
 if(reportFrom&&reportTo&&reportFrom>reportTo){toast('A data inicial deve ser anterior à final.');return;}
 render();
});
})();