/* Vínculo temporário entre a mensagem de validação e o campo corrigível. */
(()=>{
 const marked=new WeakMap(),owners=new WeakMap();
 function clear(alert){
  if(!alert)return;
  const entry=marked.get(alert);
  if(entry){
   const {field,invalid,added}=entry;
   if(field.getAttribute('aria-invalid')==='true')invalid===null?field.removeAttribute('aria-invalid'):field.setAttribute('aria-invalid',invalid);
   if(added){const ids=(field.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==alert.id);ids.length?field.setAttribute('aria-describedby',ids.join(' ')):field.removeAttribute('aria-describedby')}
   marked.delete(alert);owners.delete(field);
  }
  alert.hidden=true;
 }
 function at(id,fn){try{return fn()}catch(error){if(!error.field)error.field=id;throw error}}
 function show(alert,error){
  if(!alert)return;
  clear(alert);alert.hidden=false;alert.textContent=error.message||String(error);
  const container=alert.closest('#mb')||alert.closest('#main'),modal=alert.closest('#mod');
  if(modal&&modal.style.display!=='flex'||!modal&&document.getElementById('mod')?.style.display==='flex')return;
  const field=error.field&&document.getElementById(error.field);
  if(field&&container?.contains(field)&&!field.disabled&&!field.closest('[hidden], [inert], [aria-hidden="true"]')){
   const ids=(field.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean),added=!ids.includes(alert.id);
   marked.set(alert,{field,invalid:field.getAttribute('aria-invalid'),added});owners.set(field,alert);
   if(added)field.setAttribute('aria-describedby',[...ids,alert.id].join(' '));field.setAttribute('aria-invalid','true');field.focus();
  }else{alert.tabIndex=-1;alert.focus()}
 }
 for(const type of ['input','change'])document.addEventListener(type,event=>{const alert=owners.get(event.target);if(alert)clear(alert)});
 window.FormFeedback={at,show,clear,error:(message,field)=>Object.assign(Error(message),{field})};
})();
