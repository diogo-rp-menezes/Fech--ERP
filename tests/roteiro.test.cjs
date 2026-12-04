const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
test('roteiro tem troca de turno efetiva, pacote e duração de 7–10 minutos',()=>{
 const a=app();try{
  assert.equal(a.w.DemoGuide.steps.length,13);const duration=a.w.DemoGuide.steps.reduce((s,r)=>s+r[2],0);assert(duration>=420&&duration<=600);
  const ids=a.run('S.C.map(c=>c.id).join()');a.w.DemoGuide.open(0);
  assert(a.w.document.querySelector('#mb').textContent.includes('Passar o caixa'));assert(a.w.document.querySelector('#xmo'));assert.equal(a.run('S.C.map(c=>c.id).join()'),ids);
  a.w.DemoGuide.open(9);assert(a.w.document.querySelector('#mb').textContent.includes('Pacote do contador'));
  assert.equal(a.run("V.demo().includes('13 passos')"),true);
 }finally{a.close()}
});
test('13 destinos do roteiro abrem em três passagens de navegação',()=>{
 for(let round=0;round<3;round++){
  const a=app();try{
   for(let i=0;i<a.w.DemoGuide.steps.length;i++){
    const [view]=a.w.DemoGuide.steps[i];a.w.DemoGuide.open(i);
    assert.equal(a.run('S.view'),view,`rodada ${round+1}, passo ${i+1}`);
    assert(a.w.document.querySelector('#main').innerHTML.length>0,`tela vazia no passo ${i+1}`);
    a.w.closeM();
   }
   assert.deepEqual(a.errors,[],`erros na rodada ${round+1}`);
  }finally{a.close()}
 }
});
