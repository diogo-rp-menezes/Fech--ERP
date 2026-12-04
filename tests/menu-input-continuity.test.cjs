const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
const el=(a,id)=>a.w.document.getElementById(id),sources=a=>a.run('JSON.stringify([S.P,S.SL,S.HD,S.FX,S.X,S.AUD])');
function check(name,fn){test('Continuidade do simulador: '+name,()=>{const a=app();try{a.w.setRole('Gerente');a.w.go('menu');fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}})}
function change(a,id,value){const n=el(a,id);n.value=String(value);n.dispatchEvent(new a.w.Event('change',{bubbles:true}));return n}
const controls=a=>[...el(a,'main').querySelectorAll('input,select,button')];
check('editar preço conserva todos os controles e o foco no próprio campo',a=>{
 const before=sources(a),nodes=controls(a),price=el(a,'ms_price'),value=Number(price.value)+1;price.focus();change(a,'ms_price',value);assert.equal(a.w.document.activeElement,price);for(const node of nodes)assert.equal(node.isConnected,true);assert.equal(el(a,'ms_price'),price);assert.equal(a.w.MENU_SIM.get().values.price,value);assert.match(el(a,'menu-scenario-results').textContent,new RegExp('R\\$ '+value.toFixed(2)));assert.equal(sources(a),before);
});
check('change após sair para o próximo campo não recria nem rouba o foco dele',a=>{
 const price=el(a,'ms_price'),next=el(a,'ms_cost'),before=sources(a);price.focus();price.value=String(Number(price.value)+1);price.blur();next.focus();price.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(el(a,'ms_cost'),next);assert.equal(next.isConnected,true);assert.equal(a.w.document.activeElement,next);assert.equal(sources(a),before);
});
check('sair do preço para Aplicar mantém o botão e permite abrir a revisão uma vez',a=>{
 const price=el(a,'ms_price'),button=[...el(a,'main').querySelectorAll('button')].find(n=>n.getAttribute('onclick')==='MENU_SIM.requestApply()'),before=sources(a);price.focus();price.value='19';price.blur();button.focus();price.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(button.isConnected,true);assert.equal(a.w.document.activeElement,button);button.click();assert.equal(el(a,'mod').style.display,'flex');assert.match(el(a,'mb').textContent,/19[,.]00/);assert.equal(sources(a),before);a.w.closeM();assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(sources(a),before);
});
check('todos os campos numéricos permanecem conectados ao editar',a=>{
 const before=sources(a),nodes=controls(a);for(const [key,value]of Object.entries({price:12,cost:4,volume:10,variation:21,feeRate:1.23,taxRate:2.34,targetMargin:35})){const field=el(a,'ms_'+key);field.focus();change(a,'ms_'+key,value);assert.equal(el(a,'ms_'+key),field);assert.equal(a.w.document.activeElement,field);for(const node of nodes)assert.equal(node.isConnected,true)}assert.equal(sources(a),before);
});
check('volume e variação atualizam o campo relacionado e os resultados sem recriar controles',a=>{
 const M=a.w.MENU_SIM;M.select(2);a.w.render();const volume=el(a,'ms_volume'),variation=el(a,'ms_variation'),before=sources(a),base=M.simulate(2).current.volume;variation.focus();change(a,'ms_variation',21);assert.equal(Number(volume.value),base*1.21);assert.equal(a.w.document.activeElement,variation);volume.focus();change(a,'ms_volume',10);assert.equal(Number(variation.value),Number(((10/base-1)*100).toFixed(2)));assert.equal(el(a,'ms_volume'),volume);assert.equal(el(a,'ms_variation'),variation);assert.equal(M.get().values.volume,10);assert.equal(sources(a),before);
});
check('entrada inválida mantém rascunho e permite corrigir sem perder os campos',a=>{
 const price=el(a,'ms_price'),next=el(a,'ms_cost'),model=JSON.stringify(a.w.MENU_SIM.get()),before=sources(a);price.focus();change(a,'ms_price','');assert.equal(el(a,'ms_price'),price);assert.equal(price.value,'');assert.equal(JSON.stringify(a.w.MENU_SIM.get()),model);price.blur();next.focus();price.value='18';price.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(el(a,'ms_price'),price);assert.equal(el(a,'ms_cost'),next);assert.equal(a.w.document.activeElement,next);assert.equal(a.w.MENU_SIM.get().values.price,18);assert.equal(sources(a),before);
});
