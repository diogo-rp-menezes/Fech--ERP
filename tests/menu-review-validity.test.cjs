const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
const el=(a,id)=>a.w.document.getElementById(id),sources=a=>a.run('JSON.stringify([S.P,S.SL,S.HD,S.FX,S.HH,S.HHclock,S.AUD])');
function check(name,fn){test('MENU-REVIEW01: '+name,()=>{const a=app();try{a.w.setRole('Gerente');a.w.go('menu');const price=el(a,'ms_price');price.value='19.75';price.dispatchEvent(new a.w.Event('change',{bubbles:true}));const trigger=el(a,'ms_apply');trigger.focus();trigger.click();const oldButton=[...el(a,'mb').querySelectorAll('button')].find(n=>n.getAttribute('onclick')==="MENU_SIM.applyUI('base')");assert.ok(oldButton);fn(a,oldButton);assert.deepEqual(a.errors,[])}finally{a.close()}})}
check('botão desconectado não aplica preço nem fecha outro diálogo', (a,oldButton)=>{
 a.w.Fiado.detail(30);const before=sources(a),node=el(a,'mb').firstElementChild,active=a.w.document.activeElement,markup=el(a,'mb').innerHTML;assert.equal(oldButton.isConnected,false);oldButton.click();assert.equal(sources(a),before);assert.equal(el(a,'mod').style.display,'flex');assert.equal(el(a,'mb').firstElementChild,node);assert.equal(el(a,'mb').innerHTML,markup);assert.equal(a.w.document.activeElement,active);
});
check('modal clonado com os mesmos IDs não reutiliza a confirmação',a=>{
 const markup=el(a,'mb').innerHTML;a.w.modal(markup);const before=sources(a),node=el(a,'mb').firstElementChild,active=a.w.document.activeElement;assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(sources(a),before);assert.equal(el(a,'mod').style.display,'flex');assert.equal(el(a,'mb').firstElementChild,node);assert.equal(a.w.document.activeElement,active);
});
check('troca direta do conteúdo também invalida o nó da revisão',a=>{
 const markup=el(a,'mb').innerHTML;el(a,'mb').innerHTML=markup;const node=el(a,'mb').firstElementChild,active=el(a,'mb').querySelector('button');active.focus();const before=sources(a);assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(sources(a),before);assert.equal(el(a,'mod').style.display,'flex');assert.equal(el(a,'mb').firstElementChild,node);assert.equal(a.w.document.activeElement,active);
});
