/* Identificação e continuidade dos parâmetros financeiros editados na página. */
(()=>{
 let pending=null,sequence=0;
 const fixedId=i=>'finance-fixed-'+i;
 function decorate(){
  if(!['taxas','fixas'].includes(S.view))return;
  const main=document.getElementById('main'),keys=Object.keys(S.X.fx);
  for(const input of main.querySelectorAll('input[onchange]')){
   const action=input.getAttribute('onchange')||'',tax=action.match(/^txSet\('(pix|cartao)',/),fixed=action.match(/^fxSet\((\d+),/);
   if(tax){input.id='finance-tax-'+tax[1];input.setAttribute('aria-label',(tax[1]==='pix'?'PIX':'Cartão')+' · taxa percentual estimada')}
   else if(fixed){const i=Number(fixed[1]);input.id=fixedId(i);input.setAttribute('aria-label','Valor mensal de '+keys[i]+' em reais')}
  }
  for(const button of main.querySelectorAll('button[onclick]')){
   const action=button.getAttribute('onclick')||'',match=action.match(/^fxDel\((\d+)\)/),destination=action.match(/^go\('([a-z]+)'\)$/);
   if(match){const i=Number(match[1]);button.id='finance-fixed-remove-'+i;button.setAttribute('aria-label','Remover despesa '+keys[i])}
   else if(destination)button.id='finance-link-'+destination[1];
   else if(action==='fxAdd()')button.id='finance-fixed-add';
  }
  if(!document.getElementById('finance-field-note'))main.querySelector('.card')?.insertAdjacentHTML('afterbegin','<p id="finance-field-note">Alterações são aplicadas ao sair do campo e ficam registradas na auditoria do cenário. São premissas: não criam pagamento nem alteram tarifas reais já liquidadas.</p>');
 }
 const render0=window.render;
 window.render=function(...args){const main=document.getElementById('main'),active=document.activeElement,route=S.view,focus=['taxas','fixas'].includes(route)&&main?.contains(active)?active.id:null,result=render0.apply(this,args);decorate();if(focus&&route===S.view)document.getElementById(focus)?.focus({preventScroll:true});return result};

 const remove0=window.fxDel;
 window.fxDel=function(index){
  if(S.role!=='Gerente'){toast('Perfil sem permissão para remover despesa.',1);return false}
  const keys=Object.keys(S.X.fx),key=keys[index];
  if(!Number.isInteger(index)||!key){toast('Despesa indisponível. Abra a lista novamente.',1);return false}
  if(key==='Folha'){toast('A folha alimenta o ponto de equilíbrio e não pode ser removida.',1);return false}
  pending={id:++sequence,index,key,value:S.X.fx[key],keys:JSON.stringify(keys)};
  modal(`<h3>Revisar remoção de despesa</h3><p>Remover <b>${safeHTML(key)}</b>, atualmente ${R(pending.value)} por mês, das premissas da projeção?</p><p>Isso altera a estimativa de despesas e resultado; não cancela conta a pagar nem desfaz pagamento. A decisão fica na auditoria do cenário.</p><button class="btn" id="finance-fixed-delete-confirm" data-token="${pending.id}" onclick="FinanceFields.confirmRemove(${pending.id})">Confirmar remoção</button> <button class="btn s" id="finance-fixed-delete-cancel" onclick="closeM()">Cancelar</button>`);
  return true;
 };
 function confirmRemove(id){
  const p=pending,button=document.getElementById('finance-fixed-delete-confirm');
  if(!p||p.id!==id||document.getElementById('mod').style.display!=='flex'||button?.dataset.token!==String(id)){toast('Prévia indisponível. Abra a remoção novamente.',1);return false}
  if(S.role!=='Gerente'){toast('Perfil sem permissão para remover despesa.',1);return false}
  if(p.keys!==JSON.stringify(Object.keys(S.X.fx))||S.X.fx[p.key]!==p.value){pending=null;closeM();toast('A despesa mudou. Confira a lista e abra a remoção novamente.',1);return false}
  if(remove0(p.index)===false)return false;
  if(Object.hasOwn(S.X.fx,p.key)){toast('Remoção não concluída. Confira a despesa.',1);return false}
  pending=null;closeM();
  const target=document.getElementById(fixedId(Math.min(p.index,Object.keys(S.X.fx).length-1)))||document.getElementById('fxn');target?.focus({preventScroll:true});
  return true;
 }
 window.FinanceFields={confirmRemove};
})();
