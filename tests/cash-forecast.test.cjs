const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
test('calendário agenda só eventos abertos, datados e ainda não liquidados',()=>{const a=app();try{
 const start='2026-10-20';a.run(`S.din=100;S.CP=[{id:1,d:'Datado',v:40,pg:0,dueDate:'2026-10-22'},{id:2,d:'Legado',v:50,pg:0,vc:'22/10'}];S.CO=[{n:'OK',st:'ok',b:30,fee:1,date:'2026-10-20',expectedDate:'2026-10-21',liq:0},{n:'LQ',st:'ok',b:30,fee:1,date:'2026-10-20',expectedDate:'2026-10-21',liq:1},{n:'DIV',st:'div',b:50,date:'2026-10-20',expectedDate:'2026-10-21'}];S.FI=[];Fiado.create({id:'DUE',cl:30,date:'2026-10-20',pay:{fiado:20}})`);
 const f=a.w.CashForecast.build(start,4);assert.equal(f.openingCash,100);assert.equal(f.incoming,29);assert.equal(f.outgoing,40);assert.equal(f.ending,89);assert(f.excluded.some(e=>e.label=='Legado'));assert(f.excluded.some(e=>e.label=='DIV'));
}finally{a.close()}});
test('projeção não altera cenário e não duplica recebíveis a cada consulta',()=>{const a=app();try{
 const before=a.run('JSON.stringify(S)');const x=a.w.CashForecast.build('2026-10-20'),y=a.w.CashForecast.build('2026-10-20');assert.deepEqual(x.events,y.events);assert.equal(a.run('JSON.stringify(S)'),before);
}finally{a.close()}});
test('horizonte vazio e saldo negativo permanecem legíveis',()=>{const a=app();try{
 a.run("S.din=0;S.CP=[{id:1,d:'Aluguel',v:1,pg:0,dueDate:Sales.today()}];S.CO=[];S.FI=[];S.CL=[]");const f=a.w.CashForecast.build(a.run('Sales.today()'),1);assert.equal(f.ending,-1);const v=a.run('V.fluxo()');assert(!/NaN|Infinity/.test(v));assert.match(v,/Saldo negativo/);
 assert.throws(()=>a.w.CashForecast.build('ruim'),/inválido/);
}finally{a.close()}});
