/* B9: desvio de CMV com limiar único, rastreável e sem inferir causas como fatos. */
window.CMV=(()=>{
 const round=v=>Money.round(v);
 function check(theoretical,actual){
  const delta=round(actual-theoretical),percent=theoretical>0?delta/theoretical:null;
  return {theoretical,actual,delta,percent,alert:theoretical===0?actual>0:delta>theoretical*.05};
 }
 function productForLoss(loss){
  if(loss.tp==='I') return null; // IDs de insumo e produto pertencem a cadastros distintos.
  const f=(S.FT||[]).find(x=>x.id===loss.ref);
  return f&&S.P.find(p=>p.id===f.prod)||null;
 }
 function evidence(productId){
  const out=[];
  for(const p of S.PE||[]){
   const product=productForLoss(p);
   if(product&&product.id===productId)out.push('Perda #'+p.id+': '+p.mot+' · '+R(p.v||0));
  }
  for(const e of S.inventoryEvidence||[]){
   if(e.productId===productId)out.push('Contagem: '+e.before+' → '+e.after+' un. · '+e.date);
  }
  for(const o of S.DL||[]){
   const i=o.st==='Cancelado'&&o.cancellation?.items.find(i=>i.id===productId&&i.lossQty>0);
   if(i)out.push('Delivery #'+o.id+' cancelado: '+i.lossQty+' perdido(s) · custo capturado '+R(i.lossValue));
  }
  return out;
 }
 function row(productId){
  const p=P(productId),theoretical=uTeo(productId),actual=uReal(productId),x=check(theoretical,actual);
  return {...x,p,evidence:evidence(productId)};
 }
 function render(){
  const rows=S.P.filter(p=>p.k>0).map(p=>row(p.id));
  const theoretical=round(rows.reduce((a,x)=>a+x.theoretical*x.p.k,0));
  const actual=round(rows.reduce((a,x)=>a+x.actual*x.p.k,0));
  const total=check(theoretical,actual);
  const why=x=>x.evidence.length?x.evidence.join('<br>'):'Sem evidência vinculada. Hipóteses a verificar: desperdício, cortesia sem registro, porcionamento ou entrada.';
  return `<h2>Retaguarda: CMV Real x Teórico</h2><div class="card"><small>Alerta quando o consumo real excede o teórico em mais de 5%. O consumo físico é acumulado desde o saldo inicial da demonstração; esta tela não apresenta um recorte histórico como inventário fechado.</small></div><div class="g g4"><div class="card kpi"><small>CMV teórico</small><b>${R(theoretical)}</b></div><div class="card kpi"><small>CMV real</small><b>${R(actual)}</b></div><div class="card kpi"><small>Desvio</small><b class="${total.alert?'bad':'ok'}">${R(total.delta)}${total.percent===null?'':` · ${(total.percent*100).toFixed(1)}%`}</b></div><div class="card kpi"><small>Itens a investigar</small><b class="${rows.filter(x=>x.alert).length?'bad':'ok'}">${rows.filter(x=>x.alert).length}</b></div></div><div class="card"><table><tr><th>Produto<th>Teórico<th>Real<th>Desvio<th>Desvio %<th>Evidência / investigação<th>Situação</tr>${rows.map(x=>`<tr><td>${esc(x.p.n)}<td>${x.theoretical}<td>${x.actual}<td>${x.delta}<td>${x.percent===null?'—':(x.percent*100).toFixed(1)+'%'}<td><small>${why(x)}</small><td>${x.alert?'<span class="tag bad">Investigar</span>':'<span class="tag ok">Dentro da meta</span>'}</tr>`).join('')}</table><small>As hipóteses são pontos de checagem, não causas afirmadas pelo sistema. Registrar uma perda ou uma contagem cria a evidência exibida acima.</small></div>`;
 }
 function instrumentInventory(){
  if(window.__cmvInventoryWrapped)return;
  window.__cmvInventoryWrapped=true;S.inventoryEvidence=S.inventoryEvidence||[];
  const original=window.ivApply;
  window.ivApply=function(){
   const changes=S.P.map(p=>{const el=document.getElementById('iv_'+p.id);return el&&el.value!==''&&+el.value!==p.s?{productId:p.id,before:p.s,after:+el.value,date:Sales.today()}:null}).filter(Boolean);
   const value=original.apply(this,arguments);
   changes.forEach(x=>S.inventoryEvidence.unshift(x));
   return value;
  };
 }
 instrumentInventory();
 return {check,row,evidence,render};
})();
V.cmv=()=>CMV.render();
