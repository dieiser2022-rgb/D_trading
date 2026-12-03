(function mobileForm() {
'use strict';
const tabs=['Análise','Básico','Resultado','Psicologia','Planejamento','Contexto','Revisão'];
let draft=null, tab='Análise', section='', attachments=[], saving=false;
let editRecordId=null, editRevision=0, editCreated='';
const A=(s)=>esc(s??'');
const text=(k)=>String(draft?.[k]??'');
const dt=()=>({date:isoDate(),start:localTime(),end:'',asset:'',market:'Futuros',direction:'Compra',strategy:'',accountSyncId:'',extraAccountSyncIds:[],extraAccountValues:{},financialEnabled:true,signalOutcome:'auto',sentToGroup:false,groupOutcome:'auto',entry:'',exit:'',stop:'',mfePoints:'',stoppedOut:false,afterExitPoints:'',risk:'',pnl:'',fees:'0',analysis:'',psychology:'',planning:'',notes:'',review:'',good:'',improve:'',mistakes:'',lessons:'',timeframe:'',trend:'',followed:'',impulsive:'',revenge:'',confidence:'',discipline:'',target1:'',target2:'',target3:'',tag:'',favorite:false,noTrade:false,rating:3,images:[]});
function isFreeGroupMobile(){
 const acc=accounts().find(ac=>String(ac.id)===String(draft?.accountSyncId));
 return String(acc?.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()==='grupo gratis';
}
function freeGroupMobileOutcome(targets,points){
 return Number(targets)>0||Number(points)>0?'win':Number(points)<0?'loss':'be';
}
function freeGroupMobileForm(){
 return '<div class="panel mob-form-panel"><h2>Grupo Grátis · Registro de sinais</h2><p class="hint">Informe somente os alvos atingidos e a pontuação. Não soma dinheiro nem payoff em R.</p>'+
 field('Data','date','date')+
 '<div class="field"><label>Quantos alvos bateu?</label><select data-mobile-field="freeGroupTargets"><option value="">Selecione</option>'+[0,1,2,3].map(n=>'<option value="'+n+'" '+(String(draft.freeGroupTargets??'')===String(n)?'selected':'')+'>'+n+(n===1?' alvo':' alvos')+'</option>').join('')+'</select></div>'+
 field('Pontuação','freeGroupPoints','text','inputmode="decimal" placeholder="Ex.: 800 ou -100"')+'</div>';
}
function ensure(){if(!draft)draft=dt();return draft}
function field(label,key,type='text',extra=''){
 const v=text(key);
 return `<div class="field"><label for="mob_${key}">${A(label)}</label><input id="mob_${key}" data-mobile-field="${key}" type="${type}" value="${A(v)}" ${extra}></div>`;
}
function area(label,key,placeholder='',rows=4){
 return `<div class="field"><label for="mob_${key}">${A(label)}</label><textarea id="mob_${key}" data-mobile-field="${key}" rows="${rows}" placeholder="${A(placeholder)}">${A(text(key))}</textarea></div>`;
}
function select(label,key,opts,empty='Selecione'){
 return `<div class="field"><label for="mob_${key}">${A(label)}</label><select id="mob_${key}" data-mobile-field="${key}"><option value="">${A(empty)}</option>${opts.map(opt=>{const val=Array.isArray(opt)?opt[0]:opt;const title=Array.isArray(opt)?opt[1]:opt;return `<option value="${A(val)}" ${text(key)===String(val)?'selected':''}>${A(title)}</option>`}).join('')}</select></div>`;
}
function checkbox(key,label,desc=''){
 return `<label class="mob-switch-row"><input data-mobile-field="${key}" type="checkbox" ${draft[key]?'checked':''}><span><b>${A(label)}</b>${desc?`<small>${A(desc)}</small>`:''}</span></label>`;
}
function imageField(){
 return `<div class="field"><label for="mob_image">Prints do gráfico</label><input id="mob_image" data-mobile-upload type="file" multiple accept="image/*,.heic,.heif"><small class="muted tiny">Adicione um ou vários prints. As imagens são enviadas quando você salvar com internet. No computador, também é possível usar Ctrl+V.</small><div class="mob-files">${(draft.images||[]).map((ref,i)=>`<div class="mob-file"><span>▣ Print existente ${i+1}</span><button type="button" data-mobile-action="removeExistingFile" data-index="${i}" aria-label="Remover print existente">✕</button></div>`).join('')}${attachments.map((file,i)=>`<div class="mob-file"><span>▣ ${A(file.name||'Imagem '+(i+1))}</span><button type="button" data-mobile-action="removeFile" data-index="${i}" aria-label="Remover print">✕</button></div>`).join('')}</div></div>`;
}
function afterExitRiskPointsMobile(t){
 const e=Number(String(t.entry??'').trim().replace(',','.')),stop=Number(String(t.stop??'').trim().replace(',','.'));
 return String(t.entry??'').trim()!==''&&String(t.stop??'').trim()!==''&&Number.isFinite(e)&&Number.isFinite(stop)&&e!==stop?Math.abs(e-stop):null;
}
function computed(){
 const f=(v)=>Number(String(v??'').trim().replace(',','.'));
 const e=f(draft.entry),exit=f(draft.exit),pnl=f(draft.pnl)||0,fees=f(draft.fees)||0,risk=Math.abs(f(draft.risk)),net=pnl-fees;
 const pts=draft.entry!==''&&draft.exit!==''&&Number.isFinite(e)&&Number.isFinite(exit)?(exit-e)*(draft.direction==='Venda'?-1:1):null;
 const account=accounts().find(x=>x.id===draft.accountSyncId);
 const capital=Number(account?.initial_capital);
 const val=(x)=>Number.isFinite(x)?x.toLocaleString('pt-BR',{maximumFractionDigits:3}):'—';
 return {pts:pts===null?'—':val(pts),net:money(net),pct:capital>0?val(net/capital*100)+'%':'—',rr:risk>0?val(net/risk)+' R':'—'};
}
function readOnly(label,value){
 return `<div class="field"><label>${A(label)}</label><div class="mob-computed">${A(value)}</div></div>`;
}
function extraAccountField(){
 if(editRecordId||!draft?.accountSyncId||accounts().length<2)return '';
 const selected=new Set((draft.extraAccountSyncIds||[]).map(String));
 return `<div class="field" style="margin-top:12px"><label>Replicar em outras contas</label><p class="mob-helper">Cada conta pode agregar valores ao capital ou apenas contar WIN/LOSS, como um grupo de sinais.</p>${accounts().filter(ac=>ac.id!==draft.accountSyncId).map(ac=>{
  const id=String(ac.id),checked=selected.has(id),v=draft.extraAccountValues?.[id]||{};
  return `<div class="panel" style="padding:11px;margin:9px 0"><label style="display:flex;align-items:center;gap:9px"><input type="checkbox" data-extra-mobile-account="${A(id)}" ${checked?'checked':''}><strong>${A(ac.name)}</strong></label>${checked?`<label style="display:flex;align-items:center;gap:8px;margin:10px 0"><input type="checkbox" data-extra-mobile-financial="${A(id)}" ${v.financialEnabled!==false?'checked':''}>Agregar valores financeiros</label>${v.financialEnabled===false?`<div class="field"><label>Resultado do sinal</label><select data-extra-mobile-outcome="${A(id)}"><option value="auto" ${(!v.signalOutcome||v.signalOutcome==='auto')?'selected':''}>Resultado da conta principal</option><option value="win" ${v.signalOutcome==='win'?'selected':''}>WIN</option><option value="loss" ${v.signalOutcome==='loss'?'selected':''}>LOSS</option><option value="be" ${v.signalOutcome==='be'?'selected':''}>BE / 0x0</option></select></div>`:`<div class="mob-two" style="margin-top:12px"><div class="field"><label>Risco</label><input inputmode="decimal" data-extra-mobile-value="risk" data-extra-mobile-id="${A(id)}" placeholder="Igual à principal" value="${A(v.risk??'')}"></div><div class="field"><label>Resultado bruto</label><input inputmode="decimal" data-extra-mobile-value="pnl" data-extra-mobile-id="${A(id)}" placeholder="Igual à principal" value="${A(v.pnl??'')}"></div><div class="field"><label>Taxas</label><input inputmode="decimal" data-extra-mobile-value="fees" data-extra-mobile-id="${A(id)}" placeholder="Igual à principal" value="${A(v.fees??'')}"></div></div>`}`:''}</div>`;
 }).join('')}</div>`;
}
function content(){
 switch(tab){
 case 'Análise':return `${imageField()}${area('Texto da Análise','analysis','Leitura do mercado, contexto, motivos da entrada, níveis e gerenciamento...',7)}`;
 case 'Básico':return `<div class="mob-two">${field('Data','date','date')}${field('Horário de entrada','start','time')}${field('Horário de saída','end','time')}${`<div class="field"><label>Duração</label><div id="mobileDurationComputed" class="mob-computed">${A(duration())}</div></div>`}</div>${field('Ativo','asset','text','list="mobileAssets" placeholder="NASDAQ, XAUUSD, US30..."')}<datalist id="mobileAssets">${['NASDAQ','USTEC','XAUUSD','US30','ES','NQ','SPX','DXY'].map(x=>`<option value="${x}">`).join('')}</datalist><div class="mob-two">${select('Mercado','market',['Futuros','Forex','CFD','Ações','Opções','Criptomoedas','Outros'])}${select('Tipo de operação','direction',['Compra','Venda'])}</div><div class="mob-create-inline">${select('Estratégia','strategy',strategies().map(x=>x.name))}<button type="button" class="button secondary" data-mobile-action="strategy">+ Nova estratégia</button></div><div class="mob-create-inline"><div class="field"><label for="mob_account">Nome da Conta *</label><select id="mob_account" data-mobile-field="accountSyncId"><option value="">Selecione uma conta</option>${accounts().map(ac=>`<option value="${A(ac.id)}" ${draft.accountSyncId===ac.id?'selected':''}>${A(ac.name)} · ${A(ac.kind||'Pessoal')} · ${A(ac.currency||'USD')}</option>`).join('')}</select></div><button type="button" class="button secondary" data-mobile-action="account">+ Nova conta</button></div>${readOnly('Tipo de Conta',accounts().find(ac=>ac.id===draft.accountSyncId)?.kind||'Definido pela conta')}<p class="mob-helper">Toda nova conta exige um capital inicial. Contas e estratégias ficam disponíveis no iPhone e no computador após sincronizar.</p>${extraAccountField()}<label class="mob-switch-row"><input type="checkbox" data-mobile-field="sentToGroup" ${draft.sentToGroup?'checked':''}><span><b>Enviei este trade ao grupo de sinais</b><small>Será contabilizado uma vez no relatório do grupo, sem alterar dinheiro ou payoff em R.</small></span></label>${draft.sentToGroup?`<div class="field"><label>Resultado enviado ao grupo</label><select data-mobile-field="groupOutcome"><option value="auto" ${(!draft.groupOutcome||draft.groupOutcome==='auto')?'selected':''}>Mesmo resultado da operação</option><option value="win" ${draft.groupOutcome==='win'?'selected':''}>WIN</option><option value="loss" ${draft.groupOutcome==='loss'?'selected':''}>LOSS</option><option value="be" ${draft.groupOutcome==='be'?'selected':''}>BE / 0x0</option></select></div>`:''}`;
 case 'Resultado':{const v=computed();return `<div class="mob-two">${field('Preço de Entrada','entry','text','inputmode="decimal"')}${field('Preço de Saída','exit','text','inputmode="decimal"')}${field('Preço do Stop','stop','text','inputmode="decimal"')}${field('Pontos favoráveis após minha saída','afterExitPoints','text','inputmode="decimal" placeholder="Ex.: 80"')}<p class="mob-helper">Movimento adicional a favor após a saída, limitado a 5R. 1R = distância entre entrada e stop em pontos. ${afterExitRiskPointsMobile(draft)?'1R = '+afterExitRiskPointsMobile(draft).toFixed(2)+' pts · limite 5R = '+(afterExitRiskPointsMobile(draft)*5).toFixed(2)+' pts':'Preencha entrada e stop para calcular 5R.'}</p>${checkbox('financialEnabled','Agregar valores financeiros nesta conta','Desmarque para registrar WIN/LOSS sem somar dinheiro ou R.')}${draft.financialEnabled===false?`<div class="field"><label>Resultado do sinal</label><select data-mobile-field="signalOutcome"><option value="auto" ${(!draft.signalOutcome||draft.signalOutcome==='auto')?'selected':''}>Definir pelo P&L informado</option><option value="win" ${draft.signalOutcome==='win'?'selected':''}>WIN</option><option value="loss" ${draft.signalOutcome==='loss'?'selected':''}>LOSS</option><option value="be" ${draft.signalOutcome==='be'?'selected':''}>BE / 0x0</option></select></div>`:''}${field('Risco Financeiro ($)','risk','text','inputmode="decimal" placeholder="Ex.: 30"')}${field('Resultado Financeiro Bruto ($)','pnl','text','inputmode="decimal" placeholder="Ex.: 50 ou -20"')}${field('Custos / Taxas ($)','fees','text','inputmode="decimal"')}</div><div id="mobileComputed" class="mob-computed-grid">${readOnly('Resultado em Pontos',v.pts)}${readOnly('Resultado Líquido',v.net)}${readOnly('% sobre capital inicial',v.pct)}${readOnly('Resultado R:R',v.rr)}</div><p class="mob-helper">Informe o P&L bruto. O líquido desconta taxas; os pontos respeitam Compra/Venda. Para calcular R:R, informe o risco financeiro.</p>`;}
 case 'Psicologia':return `<div class="mob-two">${select('Seguiu seu plano?','followed',['Sim','Não','Parcialmente'])}${select('Operou por impulso?','impulsive',['Não','Sim'])}${select('Fez revenge trade?','revenge',['Não','Sim'])}${field('Confiança (0 a 10)','confidence','number','min="0" max="10"')}${field('Disciplina (0 a 10)','discipline','number','min="0" max="10"')}</div>${area('Emoções e comportamento','psychology','Como você se sentiu durante a operação?')}`;
 case 'Planejamento':return `<div class="mob-two">${field('Alvo 1','target1','text','inputmode="decimal"')}${field('Alvo 2','target2','text','inputmode="decimal"')}${field('Alvo 3','target3','text','inputmode="decimal"')}</div>${area('Gerenciamento e plano de execução','planning','Parciais, invalidação, hipótese e limites...',5)}`;
 case 'Contexto':return `<div class="mob-two">${select('Timeframe','timeframe',['15 Segundos','30 Segundos','1 Minuto','2 Minutos','3 Minutos','5 Minutos','15 Minutos','30 Minutos','1 Hora','4 Horas','Diário','Semanal'])}${select('Tendência de Mercado','trend',['Alta','Baixa','Lateral'])}</div>${area('Contexto de mercado','notes','Notícias, suportes, resistências, VWAP, GEX...',5)}`;
 case 'Revisão':return `${area('Análise pós-operação','review','O trade se desenvolveu como esperado?')}${area('O que fez bem','good')}${area('O que precisa melhorar','improve')}${area('Erros cometidos','mistakes')}${area('Aprendizados','lessons')}<div class="field"><label>Nota Geral</label><div class="mob-stars" aria-label="Avaliação do trade">${[1,2,3,4,5].map(i=>`<button type="button" data-mobile-action="rate" data-rating="${i}" class="${Number(draft.rating)>=i?'on':''}" aria-label="Dar nota ${i}">${Number(draft.rating)>=i?'★':'☆'}</button>`).join('')}</div></div>${field('Tags (separadas por vírgula)','tag','text','placeholder="Ex.: pullback, manhã, tendência"')}${checkbox('favorite','Favoritar este trade','Destacar a operação no diário')}${imageField()}`;
 default:return '';
 }
}
function duration(){if(!draft.start||!draft.end)return 'Calculada automaticamente';const s=draft.start.split(':').map(Number),e=draft.end.split(':').map(Number);let v=e[0]*60+e[1]-s[0]*60-s[1];if(v<0)v+=1440;return `${v>=60?Math.floor(v/60)+'h ':''}${v%60}min`;}
function newView(){
 ensure();
 if(section==='account')return accountForm();
 if(section==='strategy')return strategyForm();
 const free=isFreeGroupMobile()&&!draft.noTrade;
 const accountPick='<div class="panel"><div class="field"><label>Conta da operação</label><select data-mobile-field="accountSyncId"><option value="">Selecione a conta</option>'+accounts().map(ac=>'<option value="'+A(ac.id)+'" '+(String(draft.accountSyncId)===String(ac.id)?'selected':'')+'>'+A(ac.name)+'</option>').join('')+'</select></div></div>';
 return `<section class="mob-operation"><h1>${editRecordId?'Editar Operação':'Análise / Operação'}</h1><p class="hint">${editRecordId?'Altere os campos e salve para sincronizar no computador.':'Cadastre sua operação com os mesmos campos do D_Trading Windows.'}</p><form id="trade-form" novalidate>${accountPick}${free?freeGroupMobileForm():`${checkbox('noTrade','Hoje não operei','Registre a decisão do dia sem alterar suas estatísticas financeiras.')}${draft.noTrade?`<div class="panel">${field('Data','date','date')}${area('Por que não operei?','notes','Decisões, motivos e aprendizados do dia...')}</div>`:`<div class="mob-tabs" role="tablist" aria-label="Etapas do cadastro">${tabs.map(t=>`<button type="button" role="tab" aria-selected="${tab===t}" data-mobile-action="tab" data-tab="${A(t)}" class="${tab===t?'active':''}">${A(t)}</button>`).join('')}</div><div class="panel mob-form-panel">${content()}</div>`}`}<div id="mobile-trade-feedback" role="alert" aria-live="polite"></div><div class="mob-submitbar"><button type="button" class="button secondary" data-mobile-action="discard">Cancelar</button><button class="button" type="submit" ${saving?'disabled':''}>${saving?'Salvando...':editRecordId?'Salvar alterações':draft.noTrade?'Registrar dia sem operação':'Registrar Operação'}</button></div></form><p class="mob-helper">Os dados são salvos neste iPhone e enviados ao Supabase. Sem internet, a operação sem print fica pendente; não apague o aplicativo antes da sincronização.</p></section>`;
}
function accountForm(){
 return `<section class="mob-operation"><button class="button secondary" type="button" data-mobile-action="back">← Voltar à operação</button><h1 style="margin-top:15px">Nova Conta</h1><p class="hint">A conta ficará disponível no iPhone e no computador após sincronizar.</p><form id="mobile-account-form" class="panel"><div class="field"><label>Nome da conta</label><input name="name" required maxlength="90" placeholder="Ex.: Pessoal — Escritório"></div><div class="mob-two"><div class="field"><label>Tipo de conta</label><select name="kind"><option>Pessoal</option><option>Mesa Proprietária</option><option>Real</option><option>Demo</option><option>Outros</option></select></div><div class="field"><label>Moeda</label><select name="currency"><option>USD</option><option>BRL</option><option>EUR</option></select></div></div><div class="field"><label>Capital inicial *</label><input required name="initial_capital" type="text" inputmode="decimal" placeholder="Ex.: 1000.00"></div><button class="button" type="submit" style="width:100%">Salvar conta</button></form></section>`;
}
function strategyForm(){
 return `<section class="mob-operation"><button class="button secondary" type="button" data-mobile-action="back">← Voltar à operação</button><h1 style="margin-top:15px">Nova Estratégia</h1><form id="mobile-strategy-form" class="panel"><div class="field"><label>Nome da estratégia</label><input name="name" required maxlength="120" placeholder="Ex.: Variação do Ajuste"></div><button class="button" type="submit" style="width:100%">Salvar estratégia</button></form></section>`;
}
function currentField(e){const el=e.target.closest('[data-mobile-field]');if(!el||!draft)return;const key=el.dataset.mobileField;draft[key]=el.type==='checkbox'?el.checked:el.value;if((key==='start'||key==='end')&&$('mobileDurationComputed'))$('mobileDurationComputed').textContent=duration();if(key==='noTrade'||key==='sentToGroup')render();if(key==='accountSyncId'){render();}if(['entry','exit','risk','pnl','fees','direction'].includes(key)&&tab==='Resultado'){const box=$('mobileComputed');if(box){const v=computed();box.innerHTML=readOnly('Resultado em Pontos',v.pts)+readOnly('Resultado Líquido',v.net)+readOnly('% sobre capital inicial',v.pct)+readOnly('Resultado R:R',v.rr);}}}
function alertForm(text){const box=$('mobile-trade-feedback');if(box)box.innerHTML=`<div class="notice badnotice">${A(text)}</div>`;toast(text);}
function normalizeNum(v,name,required=false){
 const t=String(v??'').trim().replace(',','.');
 if(!t){if(required)throw Error('Informe '+name);return '';}
 const n=Number(t);
 if(!Number.isFinite(n))throw Error('Valor inválido em '+name);
 return String(n);
}
function addFiles(fileList){const arr=Array.from(fileList||[]).filter(f=>f&&f.size);for(const f of arr){if(!f.type.startsWith('image/')&&!/\.(heic|heif)$/i.test(f.name||'')){toast('Selecione somente imagens');continue;}if(attachments.length>=12){toast('Limite de 12 prints por operação');break;}attachments.push(f);}render();}
async function queue(kind,data,id=crypto.randomUUID()){
 S.queue.push({kind,record_id:id,data,deleted:false});
 await saveCache();
 return id;
}
function resetForm(){draft=null;tab='Análise';section='';attachments=[];saving=false;editRecordId=null;editRevision=0;editCreated='';}
function beginEdit(id){
 if(S.busy){toast('Sincronização em andamento. Tente novamente.');return;}
 const record=recordsAll().find(r=>r.kind==='trade'&&r.record_id===id);
 if(!record||!record.data?.payload){toast('Operação não encontrada para edição.');return;}
 draft={...dt(),...JSON.parse(JSON.stringify(record.data.payload))};
 draft.accountSyncId=draft.accountSyncId||'';
 draft.images=Array.isArray(draft.images)?[...draft.images]:[];
 editRecordId=id;
 editRevision=Number(record.revision||0);
 editCreated=record.data.created||new Date().toISOString();
 tab='Análise';section='';attachments=[];saving=false;
 S.view='new';S.selected=id;render();window.scrollTo(0,0);
}
window.DTradingMobileForm={beginEdit,reset:resetForm};
async function saveAccount(e){
 e.preventDefault();if(saving)return;
 const f=new FormData(e.target),name=String(f.get('name')||'').trim(),capital=normalizeNum(f.get('initial_capital'),'o capital inicial',true);
 if(!name||name.length>90)throw Error('Informe um nome de conta válido');
 if(Number(capital)<0)throw Error('Capital inicial não pode ser negativo');
 if(accounts().some(x=>x.name.trim().toLowerCase()===name.toLowerCase()))throw Error('Essa conta já existe');
 saving=true;try{const id=await queue('account',{name,kind:String(f.get('kind')||'Pessoal'),initial_capital:Number(capital),currency:String(f.get('currency')||'USD'),created:new Date().toISOString()});draft.accountSyncId=id;section='';render();toast('Conta salva no iPhone. Sincronizando...');if(navigator.onLine)await sync();}finally{saving=false;}
}
async function saveStrategy(e){
 e.preventDefault();if(saving)return;
 const name=String(new FormData(e.target).get('name')||'').trim();
 if(!name||name.length>120)throw Error('Informe o nome da estratégia');
 if(strategies().some(x=>x.name.trim().toLowerCase()===name.toLowerCase()))throw Error('Essa estratégia já existe');
 saving=true;try{await queue('strategy',{name});draft.strategy=name;section='';render();toast('Estratégia salva no iPhone. Sincronizando...');if(navigator.onLine)await sync();}finally{saving=false;}
}
async function saveOperation(e){
 e.preventDefault();if(saving||S.busy){alertForm('Sincronização em andamento. Tente novamente.');return;}
 ensure();
 try{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(draft.date||''))throw Error('Informe a data na aba Básico');
 if(!draft.noTrade){
  if(!isFreeGroupMobile()&&!String(draft.asset||'').trim()){tab='Básico';render();throw Error('Informe o ativo na aba Básico');}
  if(!accounts().some(ac=>ac.id===draft.accountSyncId)){tab='Básico';render();throw Error('Selecione uma conta ou crie uma nova');}
 }
 const payload={...draft,images:[...(draft.images||[])]};
 payload.financialEnabled=payload.financialEnabled!==false;
 delete payload.extraAccountSyncIds;delete payload.extraAccountValues;
 const free=isFreeGroupMobile()&&!draft.noTrade;
 if(free){
  const rawCount=String(draft.freeGroupTargets??'').trim(),rawScore=String(draft.freeGroupPoints??'').trim().replace(',','.');
  if(!/^[0-3]$/.test(rawCount))throw Error('Selecione de 0 a 3 alvos atingidos');
  if(!rawScore||!Number.isFinite(Number(rawScore)))throw Error('Informe a pontuação do sinal');
  const targets=Number(rawCount),points=Number(rawScore);
  Object.assign(payload,{freeGroupRecord:true,freeGroupTargets:targets,freeGroupPoints:points,financialEnabled:false,sentToGroup:true,groupOutcome:freeGroupMobileOutcome(targets,points),signalOutcome:freeGroupMobileOutcome(targets,points),asset:'Grupo Grátis',risk:'',pnl:'',fees:'',rr:'',images:[],extraAccountSyncIds:[]});
  for(const key of ['entry','exit','stop','afterExitPoints','mfePoints','target1','target2','target3'])payload[key]='';
 }

 if(draft.noTrade){payload.accountSyncId=null;payload.asset='';payload.pnl='0';payload.fees='0';payload.images=[];}
 else if(!free){
  for(const [key,label] of [['entry','Preço de Entrada'],['exit','Preço de Saída'],['stop','Preço do Stop'],['mfePoints','Pontos a favor antes do stop'],['afterExitPoints','Pontos após a saída'],['risk','Risco'],['pnl','Resultado Bruto'],['fees','Taxas'],['target1','Alvo 1'],['target2','Alvo 2'],['target3','Alvo 3']]){
   payload[key]=normalizeNum(payload[key],label,false);
  }
  if(payload.risk!==''&&Number(payload.risk)<0)throw Error('Risco não pode ser negativo');
  if(String(payload.afterExitPoints??'').trim()!==''){
   const v=Number(String(payload.afterExitPoints).replace(',','.')),riskPts=afterExitRiskPointsMobile(payload);
   if(!Number.isFinite(v)||v<0)throw Error('Informe pontos após saída válidos (zero ou positivo)');
   if(!riskPts)throw Error('Informe entrada e stop diferentes para analisar até 5R após a saída');
   if(v>riskPts*5+1e-7)throw Error('Pontos após saída excedem 5R: máximo '+(riskPts*5).toFixed(2)+' pontos');
  }
  for(const key of ['confidence','discipline']){if(payload[key]!==''&&(!Number.isInteger(Number(payload[key]))||Number(payload[key])<0||Number(payload[key])>10))throw Error('Informe '+key+' entre 0 e 10');}
  payload.rr=payload.financialEnabled&&Number(payload.risk)>0?String((Number(payload.pnl||0)-Number(payload.fees||0))/Math.abs(Number(payload.risk))):'';
 }
 saving=true;
 const btn=e.target.querySelector('button[type=submit]');if(btn){btn.disabled=true;btn.textContent='Salvando...';}
 if(!free&&attachments.length&&!navigator.onLine)throw Error('Para salvar com prints, conecte à internet ou remova os prints. Seus dados continuam preenchidos.');
 if(!free)for(const f of attachments)payload.images.push(await uploadImage(f));
 const now=new Date().toISOString();
 if(editRecordId)await queueRecordChange('trade',editRecordId,{payload,created:editCreated,updated:now},false,editRevision);
 else {
  const chosen=free?[]:[...new Set((draft.extraAccountSyncIds||[]).map(String))].filter(id=>id!==String(payload.accountSyncId));
  if(chosen.length){
   const group=crypto.randomUUID();
   const records=[{...payload,multiTradeGroup:group},...chosen.map(id=>{
    const ac=accounts().find(a=>String(a.id)===id);
    if(!ac)throw Error('Uma das contas selecionadas não existe');
    const extra={...payload,accountSyncId:id,multiTradeGroup:group,sentToGroup:false,groupOutcome:'auto'};
    const vals=draft.extraAccountValues?.[id]||{};
    extra.financialEnabled=vals.financialEnabled!==false;
    extra.signalOutcome=extra.financialEnabled?'auto':(vals.signalOutcome||'auto');
    if(extra.financialEnabled){for(const field of ['risk','pnl','fees'])if(String(vals[field]??'').trim()!=='')extra[field]=normalizeNum(vals[field],field,false);}else{extra.risk='';extra.fees='';}
    extra.rr=extra.financialEnabled&&Number(extra.risk)>0?String((Number(extra.pnl||0)-Number(extra.fees||0))/Math.abs(Number(extra.risk))):'';
    return extra;
   })];
   // Persist each record locally before attempting cloud sync.
   for(const value of records)await queue('trade',{payload:value,created:now,updated:now});
  }else await queue('trade',{payload,created:now,updated:now});
 }
 const wasEditing=!!editRecordId;
 resetForm();S.view='feed';render();toast(wasEditing?'Alterações salvas no iPhone; sincronize com a nuvem.':navigator.onLine?'Operação salva. Enviando à nuvem...':'Operação salva offline, pendente de sincronização.');
 if(navigator.onLine)await sync();
 }catch(err){alertForm(err.message||'Erro ao salvar');}finally{saving=false;const b=document.querySelector('#trade-form button[type=submit]');if(b){b.disabled=false;b.textContent=draft?.noTrade?'Registrar dia sem operação':'Registrar Operação';}}
}
newTrade=function enhancedNewTrade(){return newView();};
saveTrade=function enhancedSaveTrade(e){return saveOperation(e);};
document.addEventListener('click',e=>{
 const nav=e.target.closest('[data-view]');
 if(nav?.dataset.view!=='new')return;
 if(editRecordId&&(!confirm('Sair da edição e abrir um cadastro novo? As alterações não salvas serão descartadas.'))){e.preventDefault();e.stopImmediatePropagation();return;}
 resetForm();
},true);
document.addEventListener('input',e=>{
 const el=e.target.closest('[data-extra-mobile-value]');if(!el||!draft)return;
 draft.extraAccountValues||={};const id=String(el.dataset.extraMobileId);
 draft.extraAccountValues[id]||={};draft.extraAccountValues[id][el.dataset.extraMobileValue]=el.value;
});
document.addEventListener('input',currentField);
document.addEventListener('change',e=>{
 if(e.target.matches('[data-extra-mobile-financial]')){draft.extraAccountValues||={};const id=String(e.target.dataset.extraMobileFinancial);draft.extraAccountValues[id]||={};draft.extraAccountValues[id].financialEnabled=e.target.checked;render();return;}
 if(e.target.matches('[data-extra-mobile-outcome]')){draft.extraAccountValues||={};const id=String(e.target.dataset.extraMobileOutcome);draft.extraAccountValues[id]||={};draft.extraAccountValues[id].signalOutcome=e.target.value;return;}
 if(e.target.matches('[data-extra-mobile-account]')){
  const id=String(e.target.dataset.extraMobileAccount),selected=new Set((draft.extraAccountSyncIds||[]).map(String));
  if(e.target.checked)selected.add(id);else selected.delete(id);
  draft.extraAccountSyncIds=[...selected];render();return;
 }
 if(e.target.matches('[data-mobile-upload]')){addFiles(e.target.files);return;}
 if(e.target.matches('[data-mobile-field]')){currentField(e);if(e.target.dataset.mobileField==='financialEnabled')render();}
});
document.addEventListener('paste',e=>{
 if(S.view!=='new'||!draft||section)return;
 const files=Array.from(e.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'));
 if(files.length){e.preventDefault();addFiles(files);}
});
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-mobile-action]');if(!el)return;
 const act=el.dataset.mobileAction;
 if(act==='tab'){tab=el.dataset.tab;render();window.scrollTo(0,0);}
 else if(act==='account'||act==='strategy'){section=act;render();window.scrollTo(0,0);}
 else if(act==='back'){section='';render();}
 else if(act==='rate'){draft.rating=Number(el.dataset.rating);render();}
 else if(act==='removeFile'){attachments.splice(Number(el.dataset.index),1);render();}
 else if(act==='removeExistingFile'){draft.images.splice(Number(el.dataset.index),1);render();}
 else if(act==='discard'){if((Object.keys(draft||{}).some(k=>draft[k]!==dt()[k]&&k!=='start')||attachments.length)&&!confirm('Descartar os dados desta operação?'))return;resetForm();S.view='feed';render();}
});
document.addEventListener('submit',e=>{
 if(e.target.id==='mobile-account-form'){e.preventDefault();saveAccount(e).catch(err=>alertForm(err.message));}
 else if(e.target.id==='mobile-strategy-form'){e.preventDefault();saveStrategy(e).catch(err=>alertForm(err.message));}
});
})();