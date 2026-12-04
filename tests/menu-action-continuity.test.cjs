const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
const el=(a,id)=>a.w.document.getElementById(id),button=(a,code,root='main')=>[...el(a,root).querySelectorAll('button')].find(n=>n.getAttribute('onclick')===code),sources=a=>a.run('JSON.stringify([S.P,S.SL,S.HD,S.FX,S.HH,S.HHclock,S.AUD])');
function check(name,fn){test('Ações do simulador: '+name,()=>{const a=app();try{a.w.setRole('Gerente');a.w.go('menu');fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}})}
function select(a,id,blur=false){const selector=el(a,'ms_product'),next=el(a,'ms_price');selector.focus();selector.value=String(id);if(blur){selector.blur();next.focus()}selector.dispatchEvent(new a.w.Event('change',{bubbles:true}));return{selector,next}}
function change(a,id,value){const n=el(a,id);n.value=String(value);n.dispatchEvent(new a.w.Event('change',{bubbles:true}))}
function clock(a){a.w.go('hh');a.w.PriceSchedule.edit();a.w.PriceSchedule.setClock('simulation',18);a.w.PriceSchedule.review();assert.ok(a.w.PriceSchedule.confirm());a.w.go('menu')}
function review(a,value){change(a,'ms_price',value);const trigger=button(a,'MENU_SIM.requestApply()');trigger.focus();trigger.click();assert.equal(el(a,'mod').style.display,'flex');return trigger}
check('selecionar produto preserva seletor e o próximo campo após blur',a=>{
 const before=sources(a),{selector,next}=select(a,2,true);assert.equal(el(a,'ms_product'),selector);assert.equal(el(a,'ms_price'),next);assert.equal(a.w.document.activeElement,next);assert.equal(Number(next.value),a.w.MENU_SIM.get().values.price);assert.equal(a.w.MENU_SIM.get().id,2);assert.equal(sources(a),before);
});
check('produto → serviço → produto preserva campos comuns e troca somente o tributo condicional',a=>{
 const selector=el(a,'ms_product'),price=el(a,'ms_price'),cost=el(a,'ms_cost'),before=sources(a);select(a,6,true);assert.equal(el(a,'ms_product'),selector);assert.equal(el(a,'ms_price'),price);assert.equal(el(a,'ms_cost'),cost);assert.equal(a.w.document.activeElement,price);assert.equal(el(a,'ms_taxRate'),null);assert.equal(a.w.MENU_SIM.get().values.taxRate,null);select(a,2,true);assert.equal(el(a,'ms_product'),selector);assert.equal(el(a,'ms_price'),price);assert.ok(el(a,'ms_taxRate'));assert.equal(a.w.document.activeElement,price);assert.equal(sources(a),before);
});
check('seleção com foco no próprio seletor não o desconecta',a=>{
 const {selector,next}=select(a,2);assert.equal(a.w.document.activeElement,selector);assert.equal(selector.isConnected,true);assert.equal(el(a,'ms_price'),next);
});
check('restaurar hipóteses devolve foco ao botão e mantém relógio, preços e banner',a=>{
 clock(a);select(a,2);change(a,'ms_price',19);const before=sources(a),trigger=button(a,'MENU_SIM.resetUI()');trigger.focus();trigger.click();assert.equal(a.w.document.activeElement,button(a,'MENU_SIM.resetUI()'));assert.equal(a.w.MENU_SIM.get().id,1);assert.equal(Number(el(a,'ms_price').value),a.w.MENU_SIM.simulate(1).current.price);assert.equal(a.run('S.HHclock.hour'),18);assert.ok(el(a,'price-clock-banner'));assert.equal(sources(a),before);
});
check('aplicar base devolve foco e reavalia o preço efetivo pelo horário vigente',a=>{
 clock(a);select(a,2);assert.equal(a.run('pr(P(2))'),12.8);review(a,20);const confirm=button(a,"MENU_SIM.applyUI('base')",'mb');confirm.focus();confirm.click();assert.equal(a.run('P(2).p'),20);assert.equal(a.run('pr(P(2))'),16);assert.equal(a.w.document.activeElement,button(a,'MENU_SIM.requestApply()'));assert.ok(el(a,'price-clock-banner'));const after=sources(a);assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(sources(a),after);assert.equal(a.w.document.activeElement,button(a,'MENU_SIM.requestApply()'));
});
check('aplicar promoção conserva base, horário e retorno ao acionador',a=>{
 clock(a);select(a,2);review(a,10);const confirm=button(a,"MENU_SIM.applyUI('promotion')",'mb');confirm.focus();confirm.click();assert.equal(a.run('P(2).p'),16);assert.equal(a.run('pr(P(2))'),10);assert.equal(a.run('P(2)._o'),10);assert.equal(a.w.document.activeElement,button(a,'MENU_SIM.requestApply()'));assert.equal(a.run('S.HHclock.hour'),18);
});
check('cancelar conserva o acionador conectado e não aplica preço',a=>{
 const before=sources(a),trigger=review(a,19);assert.equal(trigger.isConnected,true);a.w.closeM();assert.equal(a.w.document.activeElement,trigger);assert.equal(sources(a),before);assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(sources(a),before);assert.equal(a.w.document.activeElement,trigger);
});
check('falha de auditoria mantém revisão e permite confirmar uma vez após corrigir',a=>{
 review(a,19);const before=sources(a),confirm=button(a,"MENU_SIM.applyUI('base')",'mb'),log=a.w.log;confirm.focus();a.w.log=()=>{throw Error('Auditoria indisponível')};assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(sources(a),before);assert.equal(el(a,'mod').style.display,'flex');assert.equal(a.w.document.activeElement,confirm);a.w.log=log;confirm.click();assert.equal(a.w.document.activeElement,button(a,'MENU_SIM.requestApply()'));assert.equal(a.run('P(1).p'),19);const after=sources(a);assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(sources(a),after);
});
check('perda de permissão recusa aplicação sem puxar foco ao conteúdo',a=>{
 review(a,19);const confirm=button(a,"MENU_SIM.applyUI('base')",'mb');confirm.focus();a.run("S.role='Caixa'");const before=sources(a);assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(sources(a),before);assert.equal(a.w.document.activeElement,confirm);assert.equal(el(a,'mod').style.display,'flex');
});
check('ação antiga em outra rota não captura foco nem altera fontes',a=>{
 review(a,19);a.w.closeM();a.w.go('fiado');const heading=el(a,'main').querySelector('h2');heading.tabIndex=-1;heading.focus();const before=sources(a);assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(a.w.document.activeElement,heading);assert.equal(a.run('S.view'),'fiado');assert.equal(sources(a),before);
});
