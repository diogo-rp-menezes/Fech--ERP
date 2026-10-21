const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
test('Empresa integrada: formulário, erros atômicos, CNPJ preservado e NFC-e bloqueada',()=>{
 const a=app();try{
  assert.equal(a.errors.length,0,a.errors.map(e=>e.message).join('\n'));
  a.run("go('empresa');EMP.edit()");
  assert(a.w.document.querySelector('#mb').textContent.includes('Editar empresa'));
  const before=a.run('JSON.stringify(S.emp)');
  a.run("document.querySelector('#x_cnpj').value='123'");
  a.w.EMP.save();assert.equal(a.run('JSON.stringify(S.emp)'),before);
  a.run("EMP.commit({...S.emp,n:'Empresa Nova',cnpj:'12.ABC.345/01DE-35'});render()");
  assert(a.w.PK.build().files.find(f=>f.name=='LEIA-ME.txt').text.includes('12.ABC.345/01DE-35'));
  a.run("rOpen('dre')");assert(a.run("V.rel()").includes('Empresa Nova'));
  assert.equal(a.run("(()=>{const r={n:999,it:[1],st:''};nfRun(r);return r.st+':'+r.msg})()").startsWith('Rejeitada:Emissor N1'),true);
  assert.equal(a.run("nfEnsure({n:999,st:'Rejeitada'}).xml"),undefined);
 }finally{a.close()}
});
