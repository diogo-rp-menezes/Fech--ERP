const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
function check(name,fn){test('Capacidade fiscal: '+name,()=>{const a=app();try{a.w.setRole('Gerente');fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}})}
const sources=a=>a.run('JSON.stringify([S.FX,S.NF,S.SL,S.LC,S.cz,S.AUD])');
function surface(a){a.w.go('saude');const main=a.w.document.getElementById('main'),table=[...main.querySelectorAll('table')].find(t=>t.querySelector('th')?.textContent==='Produto'),row=[...table.querySelectorAll('tr')].find(r=>r.querySelector('td')?.textContent==='Cerveja IPA 500ml');assert.ok(row);return{main,table,row}}
check('campos presentes não prometem emissão quando o emissor local recusa o NCM',a=>{
 a.run("S.FX[2].ncm='1'");assert.equal(a.run('sfAll().lin.find(l=>l.p.id===2).blk'),false);
 assert.match(a.run("NFLocal.validateSale({id:'CAPABILITY-INVALID',date:Sales.today(),ss:0,it:[[2,1]],d:0,sv:0,pay:{pix:16}})"),/NCM inválido/);
 const before=sources(a),{main,table,row}=surface(a);assert.match(table.querySelector('tr').textContent,/Campos básicos/);assert.match(row.textContent,/Campos básicos presentes/);assert.doesNotMatch(row.textContent,/Emite|Bloqueia a emissão/);assert.match(main.textContent,/não valida.*emissão local N1.*SEFAZ/i);assert.equal(sources(a),before);
});
check('campo ausente informa preenchimento incompleto sem substituir o validador local',a=>{
 a.run("S.FX[2].ncm=''");assert.equal(a.run('sfAll().lin.find(l=>l.p.id===2).blk'),true);const before=sources(a),{main,row}=surface(a);assert.match(row.textContent,/Campos básicos ausentes/);assert.doesNotMatch(row.textContent,/Emite|Bloqueia a emissão/);assert.match(main.textContent,/NCM, CFOP e CSOSN/);assert.equal(sources(a),before);
});
