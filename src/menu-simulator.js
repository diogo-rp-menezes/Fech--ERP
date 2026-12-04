/* B7 · matriz histórica e simulação prospectiva, sem gravar cenário em S. */
(()=>{
const clone=value=>JSON.parse(JSON.stringify(value)),KEYS=['price','cost','volume','feeRate','taxRate','targetMargin'];
let state={id:null,values:null},pending=null;
const signature=()=>JSON.stringify([state,S.P,S.FX,S.SL,S.HD,S.HH]);
function finite(value,label){if(typeof value!='number'||!Number.isFinite(value))throw Error(label+': informe um número finito');return value}
function nonnegative(value,label){finite(value,label);if(value<0)throw Error(label+': não pode ser negativo');return Money.round(value)}
function percent(value,label,max=100){finite(value,label);if(value<0||value>max)throw Error(label+': percentual fora do intervalo 0 a '+max);return value}
function calculate(input){
 const price=nonnegative(input.price,'Preço'),cost=nonnegative(input.cost,'Custo'),volume=finite(input.volume,'Volume');if(volume<0)throw Error('Volume não pode ser negativo');
 const feeRate=percent(input.feeRate,'Taxa de adquirência'),targetMargin=percent(input.targetMargin,'Margem alvo',99.99),service=!!input.service;
 if(service&&input.taxRate!==null)throw Error('Serviço: o tributo não é calculado pelo Anexo I neste simulador');
 const taxRate=service?null:percent(input.taxRate,'Tributo efetivo'),unitFee=Money.round(price*feeRate/100),unitTax=service?null:Money.round(price*taxRate/100),unitBeforeTax=Money.sum([price,-cost,-unitFee]),unitContribution=service?null:Money.sum([unitBeforeTax,-unitTax]);
 const revenue=Money.round(price*volume),totalCost=Money.round(cost*volume),fee=Money.round(revenue*feeRate/100),tax=service?null:Money.round(revenue*taxRate/100),beforeTax=Money.sum([revenue,-totalCost,-fee]),contribution=service?null:Money.sum([beforeTax,-tax]);
 const denominator=service?0:1-(feeRate+taxRate+targetMargin)/100;
 let targetPrice=null;
 if(!service&&denominator>0){const analytical=cost/denominator;if(Number.isFinite(analytical)){const rounded=Number(analytical.toPrecision(15));targetPrice=Money.round(Math.ceil(rounded*100)/100)}}
 return{price,cost,volume,feeRate,taxRate,targetMargin,service,unitFee,unitTax,unitBeforeTax,unitContribution,revenue,totalCost,fee,tax,beforeTax,contribution,cmvPercent:price?cost/price*100:null,marginPercent:price&&!service?unitContribution/price*100:null,targetPrice};
}
function rows(){
 const aggregate={};
 for(const sale of S.SL){const snapshot=sale.snapshot||Sales.freeze(clone(sale));for(const item of snapshot.items){const row=aggregate[item.id]||(aggregate[item.id]={id:item.id,volume:0,revenue:0,cost:0});row.volume+=item.q;row.revenue=Money.sum([row.revenue,item.net]);row.cost=Money.sum([row.cost,Money.round(item.cost*item.q)])}}
 return Object.values(aggregate);
}
function isService(product){return /servi[cç]o/i.test(product.cat||'')||product.bom=='Serviço'}
function taxWithoutMutation(){
 // xTax usa o motor compartilhado e pode preencher snapshots legados; só lê cópias.
 const sales=S.SL,history=S.HD;try{S.SL=clone(sales);S.HD=clone(history||[]);return xTax()}finally{S.SL=sales;S.HD=history}
}
function defaults(id){
 const product=S.P.find(p=>String(p.id)==String(id)&&!p.off);if(!product)throw Error('Selecione um produto ativo');
 const service=isService(product),tax=service?null:taxWithoutMutation(),fiscal=S.FX[product.id]||{},ncm=String(fiscal.ncm||'').replace(/\D/g,''),st=S.X.stCs.includes(String(fiscal.csosn)),mono=S.X.mono.some(prefix=>ncm.startsWith(prefix));
 const paid=Money.sum(S.SL.flatMap(s=>Object.values(s.pay||{}))),fees=Money.sum(S.SL.flatMap(s=>Object.entries(s.pay||{}).map(([method,value])=>Money.round(value*txr(method))))),feeRate=paid>0?fees/paid*100:0;
 const values={price:pr(product),cost:Money.round(product.k||0),volume:rows().find(r=>String(r.id)==String(id))?.volume||0,feeRate,taxRate:service?null:tax.ef*(1-(st?tax.ic:0)-(mono?tax.pf:0))*100,targetMargin:30,service};
 calculate(values);return{product,values,source:paid>0?'Taxa média estimada pelo mix dos pagamentos das vendas detalhadas':'Sem pagamentos detalhados: taxa inicial 0%; ajuste a hipótese no cenário'};
}
function simulate(id,overrides={}){
 if(Object.keys(overrides).some(key=>!KEYS.includes(key)))throw Error('Parâmetro de simulação inválido');
 const base=defaults(id),current=calculate(base.values),scenario=calculate({...base.values,...overrides});
 return{product:{id:base.product.id,n:base.product.n},current,scenario,source:base.source,delta:{price:Money.sum([scenario.price,-current.price]),volume:scenario.volume-current.volume,revenue:Money.sum([scenario.revenue,-current.revenue]),contribution:scenario.contribution==null?null:Money.sum([scenario.contribution,-current.contribution])}};
}
function select(id){const base=defaults(id);state={id:base.product.id,values:Object.fromEntries(KEYS.map(key=>[key,base.values[key]]))};return get()}
function update(patch){
 if(state.id==null)throw Error('Selecione um produto');
 const values={...state.values,...patch};if(Object.keys(patch).some(key=>!KEYS.includes(key)))throw Error('Parâmetro de simulação inválido');
 const result=simulate(state.id,values);state.values=Object.fromEntries(KEYS.map(key=>[key,result.scenario[key]]));return result;
}
function get(){return clone(state)}
function reset(){state={id:null,values:null};pending=null}
function setVariation(value){finite(value,'Variação');if(value< -100)throw Error('Variação não pode ser menor que -100%');return update({volume:defaults(state.id).values.volume*(1+value/100)})}
function apply(mode,confirmed=false){
 if(S.role!='Gerente')throw Error('Somente Gerente pode aplicar preço');if(confirmed!==true)throw Error('Confirme explicitamente como o preço será aplicado');
 if(!['base','promotion'].includes(mode))throw Error('Escolha preço base ou promocional');
 const result=simulate(state.id,state.values||{}),product=S.P.find(p=>p.id==result.product.id),price=result.scenario.price;
 if(price<=0)throw Error('Preço de venda deve ser maior que zero');
 if(mode=='promotion'&&price>product.p)throw Error('Preço promocional não pode exceder o preço base atual');
 // Captura somente valores: ausência de data legada não vira venda de hoje.
 const saved={P:clone(S.P),SL:clone(S.SL),HD:clone(S.HD||[]),AUD:clone(S.AUD)};
 const before={base:product.p,promotion:product.o??null};
 try{
  S.SL.forEach(s=>{s.snapshot=Sales.freeze(clone(s));s.snapshotOrigin=s.snapshotOrigin||'Valores capturáveis antes da mudança de preço; data histórica não reconstruída'});
  Sales.all([],S.HD||[]);
  if(mode=='base'){product.p=price;delete product.o}else product.o=price;
  // Promoção manual e desconto por horário têm bases distintas.
  product._o=product.o??null;product._h=product.o??null;
  log('Preço aplicado · '+product.n+' · '+mode+' · base anterior '+before.base+' · promoção anterior '+before.promotion+' · novo '+price);
 }catch(e){Object.assign(S,saved);throw e}
 return{productId:product.id,mode,price,before};
}
function refreshScenario(key){
 const target=$('#menu-scenario-results');if(S.view!=='menu'||!target){render();return}
 const template=document.createElement('template');template.innerHTML=view();
 const result=template.content.querySelector('#menu-scenario-results');
 if(!result){render();return}
 // Na seleção, só o controle tributário muda de estrutura entre mercadoria e serviço.
 if(key==='product'&&!!$('#ms_taxRate')!==!!template.content.querySelector('#ms_taxRate'))$('#menu-tax-slot').innerHTML=template.content.querySelector('#menu-tax-slot').innerHTML;
 // Edição numérica mantém outros rascunhos; selecionar produto carrega todas as suas hipóteses.
 const names=key==='product'?['product',...KEYS,'variation']:key==='volume'||key==='variation'?['volume','variation']:[key];
 for(const name of names){
  const current=$('#ms_'+name),next=template.content.querySelector('#ms_'+name);
  if(current&&next)current.value=next.value;
 }
 target.innerHTML=result.innerHTML;
}
function ui(action,key){try{const result=action();if(key!=='dialog')key?refreshScenario(key):render();return result??true}catch(e){const node=$('#menu-apply-error');if(node){node.textContent=e.message;node.hidden=false}toast(e.message,1);return false}}
function renderAction(action,id){const route=S.view,result=ui(action);if(result!==false&&route==='menu'&&S.view===route&&$('#mod').style.display!=='flex')$('#'+id)?.focus({preventScroll:true});return result}
function input(key,value){return ui(()=>{if(String(value).trim()==='')throw Error('Informe um valor');key=='variation'?setVariation(Number(value)):update({[key]:Number(value)})},key)}
function requestApply(){return ui(()=>{
 if(S.role!='Gerente')throw Error('Somente Gerente pode aplicar preço');const result=simulate(state.id,state.values),product=S.P.find(p=>p.id==state.id);
 modal(`<section id="menu-price-review"><h3>Aplicar preço de ${esc(product.n)}</h3><p>Preço base atual: ${R(product.p)}. Promoção atual: ${product.o==null?'sem promoção':R(product.o)}. Preço escolhido: <b>${R(result.scenario.price)}</b>.</p><p>Vigência: imediatamente após confirmar, no cadastro local. Regras de horário ativas ainda podem reduzir o preço efetivo. Vendas registradas preservam seus valores; comandas abertas consultam o preço vigente.</p><p id="menu-apply-error" role="alert" hidden></p><p><button class="btn" onclick="MENU_SIM.applyUI('base')">Aplicar como preço base e encerrar promoção</button></p><p><button class="btn s" onclick="MENU_SIM.applyUI('promotion')">Aplicar como promoção, mantendo preço base</button></p><button class="btn s" onclick="closeM()">Cancelar</button></section>`);
 pending={signature:signature(),node:$('#mb #menu-price-review')};
 },'dialog')}
function matrix(){
 const data=rows().map(row=>({...row,product:S.P.find(p=>p.id==row.id)})).filter(row=>row.product&&!row.product.off&&row.volume>0),quantity=data.reduce((n,row)=>n+row.volume,0),average=quantity?Money.sum(data.map(row=>Money.sum([row.revenue,-row.cost])))/quantity:0;
 const classes={Estrela:['ok','Manter destaque e proteger qualidade'],'Cavalo de batalha':['wn','Revisar porção, receita ou preço'],'Quebra-cabeça':['in','Dar visibilidade e sugerir no atendimento'],Abacaxi:['bad','Reformular ou avaliar retirada']};
 return`<div class="card" style="overflow:auto"><h3>Matriz de popularidade × margem</h3><table><tr><th>Produto</th><th>Vendidos</th><th>Popularidade</th><th>Margem unitária histórica</th><th>Classe</th><th>Ação sugerida</th></tr>${data.map(row=>{const margin=(row.revenue-row.cost)/row.volume,popular=row.volume/quantity>=.7/data.length,high=margin>=average,name=popular?high?'Estrela':'Cavalo de batalha':high?'Quebra-cabeça':'Abacaxi';return`<tr><td>${esc(row.product.n)}</td><td>${row.volume}</td><td>${pp(row.volume/quantity)}</td><td>${R(margin)}</td><td><span class="tag ${classes[name][0]}">${name}</span></td><td>${classes[name][1]}</td></tr>`}).join('')||'<tr><td colspan="6">Sem vendas detalhadas para classificar. O simulador continua disponível.</td></tr>'}</table><small>Fonte: vendas detalhadas e seus snapshots, com desconto rateado e custo da venda. A matriz histórica considera receita menos CMV, antes de taxas e tributos. Referência: 70% da participação média e margem média ponderada de ${R(average)}. Não inclui os totais sintéticos de 60 dias.</small></div>`;
}
function view(){
 const products=S.P.filter(p=>!p.off);if(!products.length)return'<h2>Engenharia de Cardápio</h2><div class="card">Nenhum produto ativo para simular.</div>';
 if(!products.some(p=>p.id==state.id))select(products[0].id);
 const result=simulate(state.id,state.values),c=result.current,s=result.scenario,percentValue=value=>Number(value.toFixed(2)),fmt=value=>value==null?'Não calculado':R(value),pct=value=>value==null?'—':value.toFixed(2).replace('.',',')+'%',delta=(a,b)=>a==null||b==null?'—':((a-b)>=0?'+':'−')+R(Math.abs(Money.sum([a,-b]))),
 row=(label,key,type='money')=>`<tr><td>${label}</td><td>${type=='percent'?pct(c[key]):type=='number'?c[key]:fmt(c[key])}</td><td>${type=='percent'?pct(s[key]):type=='number'?s[key]:fmt(s[key])}</td><td>${type=='money'?delta(s[key],c[key]):'—'}</td></tr>`,
 field=(key,label,step='0.01')=>{const estimated=['feeRate','taxRate'].includes(key);return`<label for="ms_${key}">${label}</label><input id="ms_${key}" type="number" min="0" step="${step}" value="${estimated?percentValue(s[key]):s[key]}" ${estimated?'aria-describedby="ms-percent-precision"':''} onchange="MENU_SIM.input('${key}',this.value)">`};
 return`<h2>Engenharia de Cardápio</h2>${matrix()}<div class="card"><h3>Simulador de preço e margem</h3><p><small>Cenário isolado: simular não altera produtos nem vendas. O botão Aplicar preço abre a escolha explícita entre preço base e promoção.</small></p><label for="ms_product">Produto ativo</label><select id="ms_product" onchange="MENU_SIM.selectUI(this.value)">${products.map(p=>`<option value="${esc(p.id)}" ${p.id==state.id?'selected':''}>${esc(p.n)}</option>`).join('')}</select><div class="g" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-top:12px"><div>${field('price','Preço no cenário (R$)')}</div><div>${field('cost','Custo unitário no cenário (R$)')}</div><div>${field('volume','Volume no cenário','1')}</div><div><label for="ms_variation">Variação do volume (%)</label><input id="ms_variation" type="number" min="-100" step="5" value="${percentValue(c.volume?(s.volume/c.volume-1)*100:0)}" aria-describedby="ms-percent-precision" onchange="MENU_SIM.input('variation',this.value)"></div><div>${field('feeRate','Taxa efetiva de adquirência (%)')}</div><div id="menu-tax-slot">${s.service?'<p class="wn">Serviço: tributo não calculado pelo Anexo I; ISS/NFS-e a validar.</p>':field('taxRate','Tributo efetivo gerencial (%)')}</div><div>${field('targetMargin','Margem de contribuição alvo (%)')}</div></div><p id="ms-percent-precision"><small>Taxa, tributo e variação exibidos com até duas casas decimais; os cálculos mantêm a precisão da hipótese.</small></p><p><small>${esc(result.source)}. Tributo inicial por produto: alíquota efetiva e segregação do motor de Tributos; não há nova apuração fiscal neste cenário. Despesas fixas e elasticidade da demanda não estão modeladas.</small></p><div id="menu-scenario-results"><div style="overflow:auto"><table><tr><th>Indicador</th><th>Atual</th><th>Cenário</th><th>Diferença</th></tr>${row('Preço efetivo','price')}${row('Volume','volume','number')}${row('Custo unitário','cost')}${row('Taxa unitária de adquirência','unitFee')}${row('Tributo unitário','unitTax')}${row('Contribuição unitária antes do tributo','unitBeforeTax')}${row('Contribuição unitária após taxas e tributo','unitContribution')}${row('Receita total','revenue')}${row('Taxas totais','fee')}${row('Tributo total','tax')}${row('Contribuição total','contribution')}${row('CMV sobre preço','cmvPercent','percent')}${row('Margem de contribuição','marginPercent','percent')}</table></div><p><b>Preço indicativo para margem alvo de ${pct(s.targetMargin)}: ${s.targetPrice==null?s.service?'não calculado para serviço':'inviável com estas taxas e margem':R(s.targetPrice)}</b></p><small>Fórmula indicativa: custo ÷ (1 − taxas − tributo − margem alvo), arredondada para cima ao centavo. Arredondamentos dos encargos podem afetar a margem efetiva em centavos. Totais são arredondados sobre a receita simulada e podem diferir de unitário × volume.</small>${s.price<s.cost?'<p class="bad"><b>Preço abaixo do custo unitário.</b></p>':''}${s.unitContribution!=null&&s.unitContribution<0?'<p class="bad"><b>Contribuição negativa: cada unidade amplia a perda antes das despesas fixas.</b></p>':''}${!s.volume?'<p class="wn">Volume zero: não há receita nem contribuição total neste cenário.</p>':''}${!s.price?'<p class="wn">Preço zero: CMV% e margem percentual não são definidos.</p>':''}</div><p><button id="ms_reset" class="btn s" onclick="MENU_SIM.resetUI()">Restaurar hipóteses</button> ${S.role=='Gerente'?'<button id="ms_apply" class="btn" onclick="MENU_SIM.requestApply()">Aplicar preço no cadastro</button>':'<small>Somente Gerente pode aplicar preço.</small>'}</p></div>`;
}
window.MENU_SIM={calculate,simulate,select,update,get,reset,setVariation,apply,rows,isService,view,input,requestApply,selectUI:id=>ui(()=>select(id),'product'),resetUI:()=>renderAction(()=>reset(),'ms_reset'),applyUI:mode=>renderAction(()=>{if(!pending||!pending.node||$('#mod').style.display!=='flex'||$('#mb #menu-price-review')!==pending.node)throw Error('Prévia encerrada. Refaça a conferência.');if(pending.signature!==signature())throw Error('O cenário mudou. Refaça a conferência antes de aplicar.');const result=apply(mode,true);pending=null;closeM();return result},'ms_apply')};
const modal0=window.modal;window.modal=function(...args){pending=null;return modal0.apply(this,args)};
const close=window.closeM;window.closeM=function(...args){pending=null;return close.apply(this,args)};
V.menu=view;
for(const key of ['demoReset','demoLoad']){const previous=window[key];if(typeof previous=='function')window[key]=function(...args){reset();if(key==='demoLoad'&&typeof args[0]==='string'){try{const data=JSON.parse(args[0]);if(data.X){delete data.X.rbt;delete data.X.mes}args[0]=JSON.stringify(data)}catch(_){}}return previous.apply(this,args)}}
})();
