const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');

test('todas as telas registradas renderizam sem exceção de JavaScript',()=>{
 const a=app();try{
  const screens=a.run('Object.keys(V)');
  assert(screens.length>20,'a varredura deve percorrer a navegação completa');
  for(const screen of screens){
   a.w.go(screen);
   assert(a.w.document.querySelector('#main').innerHTML.length>0,screen+' deve produzir conteúdo');
  }
  assert.deepEqual(a.errors,[],'a navegação não deve gerar erros do JSDOM');
 }finally{a.close()}
});
