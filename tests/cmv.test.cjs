const test=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
test('CMV alerta estritamente acima de 5%, inclusive consumo sem teórico',()=>{const a=app();try{
 assert.equal(a.run('CMV.check(100,105).alert'),false);
 assert.equal(a.run('CMV.check(100,105.01).alert'),true);
 assert.equal(a.run('CMV.check(0,1).alert'),true);
 assert.equal(a.run('CMV.check(0,0).percent'),null);
 assert.equal(a.run('CMV.check(100,90).alert'),false);
}finally{a.close()}});
test('CMV distingue evidência vinculada de hipótese e não altera estoque',()=>{const a=app();try{
 const before=a.run('JSON.stringify(S.P)');
 a.run("S.FT.push({id:999,prod:1,n:'Teste',rend:10});S.PE.push({id:999,tp:'F',ref:999,q:2,mot:'Quebra de rendimento',d:'21/10',v:3});S.PE.push({id:998,tp:'I',ref:2,q:8,mot:'Vencimento',d:'21/10',v:4});");
 const evidence=a.run('CMV.row(1).evidence');
 assert(evidence.some(x=>x.includes('Perda #999')));
 assert(!evidence.some(x=>x.includes('#998')));
 assert.equal(a.run('JSON.stringify(S.P)'),before);
 assert.match(a.run('V.cmv()'),/Hipóteses a verificar/);
 assert(!/NaN|Infinity/.test(a.run('V.cmv()')));
}finally{a.close()}});
test('inventário preserva contagem anterior e nova como evidência',()=>{const a=app();try{
 a.run("P(1).s=5;go('inv');document.getElementById('iv_1').value=3;ivApply();document.getElementById('stock-count-reason').value='Duas unidades ausentes na contagem física';StockOperations.confirmInventory()");
 const e=a.run('S.inventoryEvidence[0]');
 assert.equal(e.before-e.after,2);
 assert(a.run('CMV.row(1).evidence').some(x=>x.includes('Contagem')));
}finally{a.close()}});
