/* Validade dos editores de ficha/insumo; cálculos e gravações continuam no núcleo. */
(()=>{
 const copy=v=>JSON.parse(JSON.stringify(v));
 const keys=['P','IN','FT','FX','OP','PE','MV','AUD'];
 let request=null,drawing=null;
 const signature=()=>JSON.stringify([S.P,S.IN,S.FT,S.FX,S.OP,S.PE]);
 function manager(){if(S.role!=='Gerente')throw Error('Somente o Gerente altera fichas e insumos.')}
 function fail(e){
  const root=request?.node;
  if(root?.isConnected&&document.getElementById('mod').style.display==='flex'){
   const message=root.querySelector('#stock-editor-error');message.hidden=false;message.textContent=e.message;
   const field=e.field&&document.getElementById(e.field);
   if(field&&root.contains(field)){field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','stock-editor-error');field.focus()}
   else{message.tabIndex=-1;message.focus()}
  }
  toast(e.message,1);return false;
 }
 function valid(kind){
  manager();
  const r=request;
  if(!r||r.kind!==kind||r.node!==document.getElementById('stock-editor-form')||document.getElementById('mod').style.display!=='flex'||Number(S.px.ed||0)!==r.id)throw Error('Reabra o editor atual antes de continuar.');
  if(r.signature!==signature())throw Error('A ficha, o insumo ou sua base mudou. Reabra o editor para preservar dados recentes.');
  return r;
 }
 function origin(){const main=document.getElementById('main'),active=document.activeElement;return{route:S.view,trigger:main.contains(active)?{id:active.id,action:active.getAttribute('onclick')}:null}}
 function returnFocus(r){
  if(S.view!==r.route||document.getElementById('mod').style.display==='flex')return;
  const main=document.getElementById('main'),byId=r.trigger?.id&&document.getElementById(r.trigger.id),byAction=r.trigger?.action&&[...main.querySelectorAll('[onclick]')].find(n=>n.getAttribute('onclick')===r.trigger.action),target=byId&&main.contains(byId)?byId:byAction||main.querySelector('h2')||main;
  if(!target.hasAttribute('tabindex')&&!/^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(target.tagName))target.tabIndex=-1;
  target.focus({preventScroll:true});
 }
 const modal0=window.modal;
 window.modal=function(html,...args){
  request=null;
  if(drawing)html='<section id="stock-editor-form">'+html+'<p id="stock-editor-error" role="alert" hidden></p></section>';
  const result=modal0.call(this,html,...args);
  if(drawing)request={...drawing,node:document.getElementById('stock-editor-form')};
  return result;
 };
 for(const [name,kind]of [['ft','recipe'],['ins','ingredient']]){
  const previous=PX[name];
  PX[name]=function(id,...args){try{manager();drawing={kind,id:Number(id||0),signature:signature(),...origin()};const result=previous.call(this,id,...args);return result??true}catch(e){return fail(e)}finally{drawing=null}};
 }
 for(const name of ['ftAdd','ftDel','ftIt']){
  const previous=PX[name];
  PX[name]=function(...args){try{
   drawing=valid('recipe');
   const fields=[...drawing.node.querySelectorAll('input[type="number"][id]')].filter(n=>n.id.startsWith('x_')).map(n=>[n.id,n.value]);
   const result=previous.apply(this,args);
   for(const [id,value]of fields){const field=document.getElementById(id);if(field&&request?.node.contains(field))field.value=value}
   const incomplete=fields.filter(([,value])=>value.trim()===''||!Number.isFinite(Number(value)));
   if(incomplete.length&&request){const message=request.node.querySelector('#stock-editor-error');message.hidden=false;message.textContent='Prévia de custo incompleta: preencha os campos numéricos antes de salvar; zero deve ser informado explicitamente quando permitido.';for(const [id]of incomplete){const field=document.getElementById(id);field?.setAttribute('aria-invalid','true');field?.setAttribute('aria-describedby','stock-editor-error')}}
   return result;
  }catch(e){return fail(e)}finally{drawing=null}};
 }
 function validateFields(r){
  for(const field of r.node.querySelectorAll('[aria-invalid]')){field.removeAttribute('aria-invalid');field.removeAttribute('aria-describedby')}
  for(const field of r.node.querySelectorAll('input[type="number"]'))if(field.value.trim()===''||!Number.isFinite(Number(field.value)))throw Object.assign(Error('Preencha um valor numérico válido; informe zero explicitamente quando permitido.'),{field:field.id});
  for(const id of r.kind==='recipe'?['x_n']:['x_cod','x_n'])if(!document.getElementById(id)?.value.trim())throw Object.assign(Error('Informe código e descrição ou nome do cadastro.'),{field:id});
  const value=id=>Number(document.getElementById(id)?.value),invalid=(field,message)=>{throw Object.assign(Error(message),{field})};
  if(r.kind==='ingredient'){
   for(const id of ['x_s','x_cm','x_min'])if(value(id)<0)invalid(id,'Saldo, custo e estoque mínimo não podem ser negativos.');
   if(value('x_fc')<1)invalid('x_fc','Fator de correção mínimo: 1,00.');
   if(value('x_max')&&value('x_min')>value('x_max'))invalid('x_min','Estoque mínimo maior que o máximo.');
  }else{
   if(value('x_rend')<=0)invalid('x_rend','Rendimento deve ser maior que zero.');
   for(const field of r.node.querySelectorAll('[id^="recipe-item-"]')){if(field.id.endsWith('-q')&&Number(field.value)<=0)invalid(field.id,'Quantidade líquida deve ser maior que zero.');if(field.id.endsWith('-fc')&&Number(field.value)<1)invalid(field.id,'Fator de correção mínimo: 1,00.')}
  }
 }
 for(const [name,kind]of [['ftSave','recipe'],['insSave','ingredient']]){
  const previous=PX[name];
  PX[name]=function(...args){let before;try{
   const r=valid(kind);validateFields(r);
   before=Object.fromEntries(keys.map(k=>[k,S[k]===undefined?undefined:copy(S[k])]));
   const result=previous.apply(this,args);
   if(result===false){const message=document.querySelector('#mb #stock-error')?.textContent||[...document.querySelectorAll('#toast div')].at(-1)?.textContent||'Revise os dados antes de salvar.';return fail(Error(message))}
   request=null;returnFocus(r);return true;
  }catch(e){if(before)for(const key of keys)if(before[key]===undefined)delete S[key];else S[key]=before[key];return fail(e)}};
 }
 const close0=window.closeM;
 window.closeM=function(...args){const r=request;request=null;const result=close0.apply(this,args);if(r)returnFocus(r);return result};
 for(const name of ['demoLoad','demoReset']){const prior=window[name];window[name]=function(...args){let accepted=name==='demoReset';if(name==='demoLoad')try{const data=JSON.parse(args[0]);accepted=!!data&&Array.isArray(data.SL)&&Array.isArray(data.PC)&&!!data.X}catch(_){}const result=prior.apply(this,args);if(accepted&&result!==false)request=null;return result}};
})();
