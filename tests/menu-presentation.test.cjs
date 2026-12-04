const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
const el=(a,id)=>a.w.document.getElementById(id),sources=a=>a.run('JSON.stringify([S.P,S.SL,S.HD,S.FX,S.X,S.AUD])');
function check(name,fn){test('MENU-01: '+name,()=>{const a=app();try{a.w.setRole('Gerente');a.w.go('menu');fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}})}
check('estimativas de taxa e tributo exibem até duas casas sem arredondar o cenário',a=>{
 const M=a.w.MENU_SIM,model=JSON.stringify(M.get()),before=sources(a),result=JSON.stringify(M.simulate(M.get().id,M.get().values));assert.equal(M.get().values.feeRate,1.3719512195121952,'estimativa completa da base de exemplo');
 for(const key of ['feeRate','taxRate']){const input=el(a,'ms_'+key);assert.ok(input);assert.match(input.value,/^\d+(?:\.\d{1,2})?$/);assert.equal(Number(input.value),Number(M.get().values[key].toFixed(2)));assert.equal(input.getAttribute('aria-describedby'),'ms-percent-precision')}
 assert.match(el(a,'ms-percent-precision').textContent,/precisão.*hipótese/i);assert.equal(JSON.stringify(M.get()),model);assert.equal(sources(a),before);assert.equal(JSON.stringify(M.simulate(M.get().id,M.get().values)),result);
});
check('editar preço e redesenhar preserva a estimativa completa usada nos cálculos',a=>{
 const M=a.w.MENU_SIM,before=sources(a),rates=M.get().values,price=el(a,'ms_price');price.value=String(rates.price+1);price.dispatchEvent(new a.w.Event('change',{bubbles:true}));
 assert.equal(M.get().values.feeRate,rates.feeRate);assert.equal(M.get().values.taxRate,rates.taxRate);assert.equal(M.get().values.price,rates.price+1);const expected=M.simulate(M.get().id,M.get().values);a.w.render();assert.equal(M.get().values.feeRate,rates.feeRate);assert.equal(M.get().values.taxRate,rates.taxRate);assert.equal(M.simulate(M.get().id,M.get().values).scenario.contribution,expected.scenario.contribution);assert.equal(sources(a),before);
});
check('variação não exibe resíduos binários e mantém volume calculado e estado sem amostra',a=>{
 const M=a.w.MENU_SIM;M.select(2);const original=M.simulate(2).current.volume;assert.ok(original>0);M.setVariation(21);const volume=M.get().values.volume,before=sources(a);a.w.render();assert.equal(el(a,'ms_variation').value,'21');assert.equal(M.get().values.volume,volume);assert.equal(volume,original*1.21);assert.equal(el(a,'ms_variation').getAttribute('aria-describedby'),'ms-percent-precision');assert.equal(sources(a),before);
 a.run('S.SL=[];S.HD=[]');M.reset();a.w.render();assert.equal(el(a,'ms_variation').value,'0');assert.doesNotMatch(el(a,'main').textContent,/NaN|Infinity/);
});
