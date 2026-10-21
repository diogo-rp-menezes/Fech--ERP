const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
test('roteiro tem troca de turno efetiva, pacote e duração de 7–10 minutos',()=>{
 const a=app();try{
  assert.equal(a.w.DemoGuide.steps.length,13);const duration=a.w.DemoGuide.steps.reduce((s,r)=>s+r[2],0);assert(duration>=420&&duration<=600);
  const ids=a.run('S.C.map(c=>c.id).join()');a.w.DemoGuide.open(0);
  assert(a.w.document.querySelector('#mb').textContent.includes('Fechar caixa'));assert.equal(a.run('S.C.map(c=>c.id).join()'),ids);
  a.w.DemoGuide.open(9);assert(a.w.document.querySelector('#mb').textContent.includes('Pacote do contador'));
  assert.equal(a.run("V.demo().includes('13 passos')"),true);
 }finally{a.close()}
});
