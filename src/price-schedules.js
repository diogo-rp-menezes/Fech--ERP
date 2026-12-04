/* Preços por horário: rascunho isolado, vigência diária e aplicação local revisada. */
(()=>{
const copy=v=>JSON.parse(JSON.stringify(v)),h=safeHTML;
let draft=null,pending=null,warning='';
const manager=()=>{if(S.role!=='Gerente')throw Error('Somente Gerente pode aplicar regras de preço.');};
const dateOK=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(+new Date(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
function hourNow(){return Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',hourCycle:'h23'}).format(new Date()))}
function clock(){const c=S.HHclock;return c?.mode==='simulation'&&Number.isInteger(c.hour)&&c.hour>=0&&c.hour<24?copy(c):{mode:'real'}}
function manual(p){return p._o!==undefined&&(p.o??null)===(p._h??null)?p._o:p.o??null}
function validate(rules){
 if(!Array.isArray(rules)||rules.length>40)throw Error('Informe até 40 regras de horário.');const ids=new Set();
 return rules.map(r=>{if(!r||!Number.isSafeInteger(r.id)||r.id<1||ids.has(r.id))throw Error('Identificação de regra inválida ou repetida.');ids.add(r.id);
  if(!['Todos','Bar','Cozinha'].includes(r.cat))throw Error('Praça inválida.');
  if(!Number.isInteger(r.ini)||!Number.isInteger(r.fim)||r.ini<0||r.ini>23||r.fim>24||r.fim<=r.ini)throw Error('Horário: início inteiro de 0 a 23 e fim maior, até 24. Para atravessar meia-noite, use duas regras.');
  if(typeof r.off!=='number'||!Number.isFinite(r.off)||r.off<0||r.off>60||Math.abs(r.off*100-Math.round(r.off*100))>1e-6)throw Error('Desconto deve estar entre 0 e 60%, com até duas casas.');
  if(![0,1,false,true].includes(r.on))throw Error('Estado da regra inválido.');
  for(const k of ['from','until'])if(r[k]&&!dateOK(r[k]))throw Error('Data de vigência inválida.');if(r.from&&r.until&&r.from>r.until)throw Error('Fim de vigência anterior ao início.');
  return{id:r.id,cat:r.cat,ini:r.ini,fim:r.fim,off:r.off,on:r.on?1:0,from:r.from||'',until:r.until||''};
 });
}
function preview(rules,hour,date=Sales.today()){
 rules=validate(rules);if(!Number.isInteger(hour)||hour<0||hour>23||!dateOK(date))throw Error('Horário ou data da prévia inválido.');
 return S.P.filter(p=>!p.off).map(p=>{let value=p.p;const promo=manual(p);if(promo!=null&&promo>0)value=Math.min(value,promo);let applied=[];
  if(p.cat!=='Serviços'&&p.bom!=='Serviço')for(const r of rules)if(r.on&&(r.cat==='Todos'||r.cat===p.c)&&hour>=r.ini&&hour<r.fim&&(!r.from||date>=r.from)&&(!r.until||date<=r.until)){value=Math.min(value,Money.round(p.p*(1-r.off/100)));applied.push(r.id)}
  if(!Number.isFinite(value)||value<=0)throw Error('Preço efetivo inválido em '+p.n+'. Revise o cadastro.');
  return{id:p.id,name:p.n,base:p.p,manual:promo,current:pr(p),scenario:value,cost:p.k||0,rules:applied};
 });
}
function capture(){S.SL.forEach(s=>{s.snapshot=Sales.freeze(copy(s));s.snapshotOrigin=s.snapshotOrigin||'Valores capturáveis antes da regra de preço; data histórica não reconstruída'});Sales.all([],S.HD||[])}
function atomic(fn){const keys=['P','SL','HD','AUD','HH','HHh','HHclock'],saved=Object.fromEntries(keys.map(k=>[k,S[k]===undefined?undefined:copy(S[k])]));try{return fn()}catch(e){keys.forEach(k=>saved[k]===undefined?delete S[k]:S[k]=saved[k]);throw e}}
function applyEffective(){
 const c=clock(),rows=preview(S.HH||[],c.mode==='simulation'?c.hour:hourNow());
 if(rows.some(r=>r.current!==r.scenario))capture();
 for(const r of rows){const p=P(r.id),promo=manual(p);p._o=promo;p.o=r.scenario<p.p?r.scenario:undefined;p._h=p.o??null}
 return rows;
}
hhApply=function(){try{const result=atomic(applyEffective);warning='';return result}catch(e){warning=e.message;return false}};
const signature=()=>JSON.stringify([draft,S.P,S.FX,S.HH,S.HHclock,S.SL,S.HD,Sales.today(),hourNow()]);
function run(fn){try{return fn()??true}catch(e){const node=$('#hh-error')||$('#hh-page-error');if(node){node.textContent=e.message;node.hidden=false}toast(e.message,1);return false}}
function comparison(rows){return rows.map(r=>`<div class="card"><b>${h(r.name)}</b><p>Base ${R(r.base)} · Em uso ${R(r.current)} · Prévia <b>${R(r.scenario)}</b></p><small>Custo ${R(r.cost)} · Margem antes de taxas/tributos ${pp((r.scenario-r.cost)/r.scenario)}${r.scenario<r.cost?' · PREÇO ABAIXO DO CUSTO':''}</small></div>`).join('')}
function refreshComparison(){const n=$('#hh-preview-results'),error=$('#hh-page-error');if(!n)return;try{const rows=preview(draft.rules,draft.hour,draft.date);n.innerHTML=comparison(rows);if(error){error.hidden=true;error.textContent=''}}catch(e){n.innerHTML='';if(error){error.hidden=false;error.textContent=e.message}}}
function edit(){draft={rules:copy(S.HH||[]),clock:clock(),hour:18,date:Sales.today()};pending=null;return copy(draft)}
function setClock(mode,hour){manager();if(!draft)edit();if(!['real','simulation'].includes(mode)||mode==='simulation'&&(!Number.isInteger(hour)||hour<0||hour>23))throw Error('Relógio inválido.');draft.clock=mode==='real'?{mode}:{mode,hour};pending=null;return copy(draft.clock)}
function review(){return run(()=>{
 manager();if(!draft)edit();validate(draft.rules);const c=draft.clock,rows=preview(draft.rules,c.mode==='real'?hourNow():c.hour),changed=rows.filter(r=>r.current!==r.scenario);
 modal(`<h2>Conferir preços por horário</h2><p>Vigência das regras: diária, nas datas informadas e no fuso America/Sao_Paulo. Fora do intervalo, permanece a promoção manual. Descontos não se acumulam: vale o menor preço.</p><p><b>${c.mode==='real'?'Relógio real de São Paulo':`Relógio simulado fixo em ${c.hour}h — afetará o PDV e o App locais`}</b></p><p>${changed.length} produto(s) mudam agora. Comandas abertas consultam o novo preço; vendas já registradas preservam os valores capturados. Não há publicação ou integração externa.</p>${changed.map(r=>`<div class="row"><span>${h(r.name)}</span><span>${R(r.current)} → ${R(r.scenario)}</span></div>`).join('')||'<p>Sem alteração de preço neste horário. As regras serão usadas nos intervalos configurados.</p>'}<p id="hh-error" role="alert" hidden></p><button id="hh-confirm" class="btn" onclick="PriceSchedule.confirm()">Confirmar regras e relógio</button> <button class="btn s" onclick="closeM()">Cancelar sem aplicar</button>`);
 pending=signature();return true;
 })}
function confirm(){return run(()=>{
 manager();if(!pending)throw Error('Prévia encerrada. Confira novamente.');if(pending!==signature())throw Error('O cenário mudou. Refaça a conferência.');
 atomic(()=>{capture();S.HH=validate(draft.rules);S.HHclock=copy(draft.clock);S.HHh=draft.clock.mode==='simulation'?String(draft.clock.hour):'real';applyEffective();log('Regras de preço por horário aplicadas · '+JSON.stringify({rules:S.HH,clock:S.HHclock}) )});
 pending=null;draft=null;closeM();render();return true;
 })}
function change(index,key,value){return run(()=>{manager();if(!draft)edit();if(!['cat','ini','fim','off','on','from','until'].includes(key)||!draft.rules[index])throw Error('Regra indisponível.');draft.rules[index][key]=['ini','fim','off'].includes(key)?value===''?null:Number(value):key==='on'?value?1:0:value;pending=null;refreshComparison();return true})}
function scenario(key,value){return run(()=>{if(!draft)edit();if(key==='hour')draft.hour=Number(value);else if(key==='date')draft.date=value;else throw Error('Prévia inválida.');pending=null;refreshComparison();return true})}
function view(){
 if(!draft)edit();let rows=[],error='';try{rows=preview(draft.rules,draft.hour,draft.date)}catch(e){error=e.message}
 const num=(i,r,k,label)=>`<label for="hh-${k}-${r.id}">${label}<input id="hh-${k}-${r.id}" type="number" value="${h(r[k]??'')}" onchange="PriceSchedule.change(${i},'${k}',this.value)"></label>`;
 return`<h2>Preços por Horário</h2><p>${clock().mode==='real'?'Em uso: relógio real de São Paulo.':`Em uso: simulação fixa em ${clock().hour}h.`} O rascunho abaixo ainda não foi aplicado.</p><div class="card"><h3>1. Regras em rascunho</h3>${draft.rules.map((r,i)=>`<fieldset style="margin:12px 0;min-width:0"><legend>Regra ${i+1}</legend><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:12px"><label for="hh-cat-${r.id}">Praça<select id="hh-cat-${r.id}" onchange="PriceSchedule.change(${i},'cat',this.value)">${['Todos','Bar','Cozinha'].map(c=>`<option ${r.cat===c?'selected':''}>${c}</option>`).join('')}</select></label>${num(i,r,'ini','Início (h)')}${num(i,r,'fim','Fim exclusivo (h)')}${num(i,r,'off','Desconto (%)')}<label for="hh-from-${r.id}">Vigente desde<input id="hh-from-${r.id}" type="date" value="${h(r.from||'')}" onchange="PriceSchedule.change(${i},'from',this.value)"></label><label for="hh-until-${r.id}">Até (inclusive)<input id="hh-until-${r.id}" type="date" value="${h(r.until||'')}" onchange="PriceSchedule.change(${i},'until',this.value)"></label></div><label for="hh-on-${r.id}"><input id="hh-on-${r.id}" type="checkbox" ${r.on?'checked':''} onchange="PriceSchedule.change(${i},'on',this.checked)"> Regra ativa</label><button class="btn s" onclick="PriceSchedule.remove(${i})">Retirar regra do rascunho</button></fieldset>`).join('')||'<p>Nenhuma regra: apenas os preços e promoções manuais do cadastro.</p>'}<button class="btn s" onclick="PriceSchedule.add()">+ Nova regra</button></div><div class="card"><h3>2. Comparar sem alterar a operação</h3><label for="hh-preview-date">Data da prévia<input id="hh-preview-date" type="date" value="${h(draft.date)}" onchange="PriceSchedule.scenario('date',this.value)"></label><label for="hh-preview-hour">Horário da prévia<select id="hh-preview-hour" onchange="PriceSchedule.scenario('hour',this.value)">${Array.from({length:24},(_,i)=>`<option value="${i}" ${i===draft.hour?'selected':''}>${i}h</option>`).join('')}</select></label><p id="hh-page-error" role="alert" ${error?'':'hidden'}>${h(error||warning)}</p><div id="hh-preview-results" aria-live="polite">${comparison(rows)}</div></div><div class="card"><h3>3. Escolher relógio e conferir aplicação</h3><label for="hh-clock">Relógio após confirmar<select id="hh-clock" onchange="PriceSchedule.clockUI(this.value)"><option value="real" ${draft.clock.mode==='real'?'selected':''}>Real · America/Sao_Paulo</option>${Array.from({length:24},(_,i)=>`<option value="${i}" ${draft.clock.mode==='simulation'&&draft.clock.hour===i?'selected':''}>Simulação fixa · ${i}h</option>`).join('')}</select></label><p>Simulação fixa só afeta a operação depois de confirmar e permanece sinalizada em todas as telas. Cancelar rascunho não muda os preços em uso.</p><button class="btn" onclick="PriceSchedule.review()">Conferir regras e efeitos</button> <button class="btn s" onclick="PriceSchedule.discard()">Descartar rascunho</button></div>`;
}
window.PriceSchedule={preview,edit,setClock,review,confirm,change,scenario,view,clockUI:value=>run(()=>{setClock(value==='real'?'real':'simulation',Number(value));refreshComparison()}),add:()=>run(()=>{manager();if(!draft)edit();draft.rules.push({id:Math.max(0,...draft.rules.map(r=>r.id))+1,cat:'Bar',ini:17,fim:20,off:20,on:1});pending=null;render()}),remove:index=>run(()=>{manager();if(!draft?.rules[index])throw Error('Regra indisponível.');draft.rules.splice(index,1);pending=null;render()}),discard:()=>{draft=null;pending=null;render()},restoreClock:()=>run(()=>{manager();edit();setClock('real');return review()})};
V.hh=view;
const close=window.closeM;window.closeM=function(...args){pending=null;return close.apply(this,args)};
const draw=window.render;window.render=function(...args){const result=draw.apply(this,args),c=clock();$('#price-clock-banner')?.remove();if(c.mode==='simulation'||warning)$('#main').insertAdjacentHTML('afterbegin',`<div id="price-clock-banner" class="card wn" role="status">${warning?h(warning):`Preços em relógio simulado: ${c.hour}h. PDV e App usam este horário fixo, não o relógio real.`} ${S.role==='Gerente'?'<button class="btn s" onclick="PriceSchedule.restoreClock()">Conferir retorno ao relógio real</button>':''}</div>`);return result};
for(const key of ['demoReset','demoLoad']){const prev=window[key];window[key]=function(...args){
 if(key==='demoLoad'){
  let data;try{data=JSON.parse(args[0])}catch(_){return prev.apply(this,args)}
  if(data&&Array.isArray(data.SL)&&Array.isArray(data.PC)&&data.X){
   try{if(data.HH!==undefined)validate(data.HH);const c=data.HHclock;if(c&&!(c.mode==='real'||c.mode==='simulation'&&Number.isInteger(c.hour)&&c.hour>=0&&c.hour<24))throw Error('Relógio de preços inválido no cenário.');data.HHclock=c||{mode:'real'};data.HHh=c?.mode==='simulation'?String(c.hour):'real';args[0]=JSON.stringify(data)}catch(e){toast('Cenário recusado: '+e.message,1);return false}
  }
 }else delete S.HHclock;
 draft=null;pending=null;warning='';return prev.apply(this,args);
}}
})();
