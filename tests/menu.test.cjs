const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{app}=require('./harness.cjs');
function setup(){const a=app();a.w.eval(fs.readFileSync('src/menu-simulator.js','utf8'));return a}
const values={price:10,cost:4,volume:3,feeRate:5,taxRate:5,targetMargin:50,service:false};
test('simulação analítica separa taxas, contribuição e preço para margem alvo',()=>{const a=setup();try{
 const x=a.w.MENU_SIM.calculate(values);assert.equal(x.unitFee,.5);assert.equal(x.unitTax,.5);assert.equal(x.unitContribution,5);assert.equal(x.contribution,15);assert.equal(x.revenue,30);assert.equal(x.cmvPercent,40);assert.equal(x.marginPercent,50);assert.equal(x.targetPrice,10);
}finally{a.close()}});
test('zero, preço abaixo do custo, taxas inviáveis e limites são explícitos',()=>{const a=setup();try{
 const M=a.w.MENU_SIM;assert.equal(M.calculate({...values,volume:0}).contribution,0);assert.equal(M.calculate({...values,price:0}).cmvPercent,null);assert.equal(M.calculate({...values,price:0}).marginPercent,null);
 assert(M.calculate({...values,price:2}).unitContribution<0);assert.equal(M.calculate({...values,feeRate:60,taxRate:10}).targetPrice,null);
 for(const patch of [{feeRate:-1},{taxRate:101},{price:-1},{cost:NaN},{volume:-1},{targetMargin:100},{price:Number.MAX_SAFE_INTEGER}])assert.throws(()=>M.calculate({...values,...patch}));
 assert.throws(()=>M.calculate({...values,price:1e10,volume:1e10}));
}finally{a.close()}});
test('simular não altera produtos, vendas ou histórico e cenário não entra em S',()=>{const a=setup();try{
 const before=a.run('JSON.stringify(S)');a.w.MENU_SIM.simulate(2,{price:19.99,volume:0});a.w.MENU_SIM.select(2);a.w.MENU_SIM.update({price:18,volume:12});assert.equal(a.run('JSON.stringify(S)'),before);
 assert.equal(a.w.MENU_SIM.get().values.price,18);assert(!a.run("Object.keys(S).some(k=>k=='MENU_SIM'||k=='menuSimulation')"));
}finally{a.close()}});
test('aplicar exige Gerente e confirmação explícita, preserva vendas passadas',()=>{const a=setup();try{
 const before=a.run('JSON.stringify(finH())');a.w.MENU_SIM.select(2);a.w.MENU_SIM.update({price:1.005});assert.equal(a.w.MENU_SIM.get().values.price,1.01);
 assert.throws(()=>a.w.MENU_SIM.apply('base'),/confirm/i);a.run("S.role='Caixa'");assert.throws(()=>a.w.MENU_SIM.apply('base',true),/Gerente/);a.run("S.role='Gerente';P(2).o=8");
 a.w.MENU_SIM.apply('base',true);assert.equal(a.run('P(2).p'),1.01);assert.equal(a.run('P(2).o'),undefined);assert.equal(a.run('JSON.stringify(finH())'),before);
}finally{a.close()}});
test('preço promocional mantém preço base e reset/carregar limpam estado volátil',()=>{const a=setup();try{
 const price=a.run('P(2).p');a.w.MENU_SIM.select(2);a.w.MENU_SIM.update({price:12});a.w.MENU_SIM.apply('promotion',true);assert.equal(a.run('P(2).p'),price);assert.equal(a.run('P(2).o'),12);
 a.w.demoReset();assert.equal(a.w.MENU_SIM.get().id,null);a.w.MENU_SIM.select(2);a.w.demoLoad(a.run('JSON.stringify(S)'));assert.equal(a.w.MENU_SIM.get().id,null);
}finally{a.close()}});
test('serviço não recebe taxa do Anexo I nem contribuição final indevida',()=>{const a=setup();try{
 const x=a.w.MENU_SIM.simulate(6,{price:10,volume:2});assert.equal(x.current.taxRate,null);assert.equal(x.scenario.unitTax,null);assert.equal(x.scenario.unitContribution,null);assert.equal(x.scenario.contribution,null);assert.equal(x.scenario.targetPrice,null);assert.equal(x.scenario.revenue,20);
 assert.throws(()=>a.w.MENU_SIM.calculate({...values,service:true,taxRate:5}),/serviço/i);
}finally{a.close()}});
test('volume por variação e matriz sem vendas não geram NaN',()=>{const a=setup();try{
 a.w.MENU_SIM.select(2);const volume=a.w.MENU_SIM.get().values.volume;a.w.MENU_SIM.setVariation(50);assert.equal(a.w.MENU_SIM.get().values.volume,volume*1.5);assert.throws(()=>a.w.MENU_SIM.setVariation(-101));
 a.run('S.SL=[];S.HD=[]');a.w.MENU_SIM.reset();const view=a.run('V.menu()');assert(!view.includes('NaN'));assert(!view.includes('Infinity'));assert(view.includes('Sem vendas'));
}finally{a.close()}});
