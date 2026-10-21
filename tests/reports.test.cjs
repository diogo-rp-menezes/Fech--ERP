const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
test('A15 consulta movimentos sem mutar cenário e divulga dados sem turno',()=>{const a=app();try{
 const before=a.run('JSON.stringify(S)');const today=a.run('Sales.today()');
 const r=a.w.Reports.query('vpg',{start:today,end:today,shift:'all'});
 assert.equal(r.filters.kind,'movement');assert.match(a.w.Reports.csv(r),/Vendas por forma/);assert.equal(a.run('JSON.stringify(S)'),before);
 const shifted=a.w.Reports.query('vpg',{start:today,end:today,shift:'999'});assert(shifted.notices.join(' ').includes('exclu'));
}finally{a.close()}});
test('posição e competência passada não simulam histórico inexistente',()=>{const a=app();try{
 const today=a.run('Sales.today()'),past='2020-01';
 const stock=a.w.Reports.query('est',{asOf:'2020-01-01'});assert.equal(stock.unavailable,true);assert.match(stock.notices.join(' '),/histórica indisponível/);
 const sim=a.w.Reports.query('sim',{month:past});assert.equal(sim.unavailable,true);assert.match(sim.notices.join(' '),/RBT12/);
 const dre=a.w.Reports.query('dre',{month:past});assert.match(dre.title,/DRE contábil/);
 assert.throws(()=>a.w.Reports.query('dre',{month:today.slice(0,7),shift:'1'}),/Turno/);
}finally{a.close()}});
test('virada civil de São Paulo e intervalo inclusivo são determinísticos',()=>{const a=app();try{
 assert.equal(a.w.Reports.day('2026-10-01T02:30:00Z'),'2026-09-30');
 assert.equal(a.w.Reports.day('2026-10-01T03:30:00Z'),'2026-10-01');
 const c=a.w.Reports.context('vpg',{start:'2026-02-28',end:'2026-02-28'});const s=a.w.Reports.select([{date:'2026-02-28'},{date:'2026-03-01'},{}],c);assert.equal(s.rows.length,1);assert.equal(s.excluded.unknownDate,1);
}finally{a.close()}});
