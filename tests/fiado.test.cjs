const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
test('saldo legado não ganha vencimento fictício e risco explicita a lacuna',()=>{const a=app();try{
 const r=a.w.Fiado.risk(a.run('CL(30)'));assert(r.unknown.length);assert.equal(r.overdue.length,0);assert.match(a.run('V.fiado()'),/sem vencimento/);
}finally{a.close()}});
test('título novo nasce de fiado, vence em 14 dias e mantém limite sincronizado',()=>{const a=app();try{
 const before=a.run('S.CL.find(c=>c.id==30).d');a.run("Fiado.create({id:'FI-NEW',cl:30,date:'2026-10-20',ss:0,pay:{fiado:33}})");
 const t=a.run("S.FI.find(t=>t.saleId=='FI-NEW')");assert.equal(t.dueDate,'2026-11-03');assert.equal(t.open,33);assert.equal(a.run('CL(30).d'),before+33);
}finally{a.close()}});
test('recebimento parcial baixa vencimento mais antigo, conserva centavos e registra LC',()=>{const a=app();try{
 a.run("S.FI=[];Fiado.create({id:'A',cl:30,date:'2026-10-01',pay:{fiado:10.01}});Fiado.create({id:'B',cl:30,date:'2026-10-02',pay:{fiado:10.02}})");
 const cash=a.run('S.din'),r=a.w.Fiado.receive(30,12.34,'din','Comprovante 123');assert.equal(r.remaining,7.69);assert.equal(a.run("S.FI.find(t=>t.saleId=='A').open"),0);assert.equal(a.run("S.FI.find(t=>t.saleId=='B').open"),7.69);assert.equal(a.run('S.din'),cash+12.34);assert(a.run("S.LC.some(l=>l.or=='Fiado')"));
 assert.throws(()=>a.w.Fiado.receive(30,999,'din'),/maior/);
}finally{a.close()}});
test('cenário vazio não gera NaN no painel de fiado',()=>{const a=app();try{a.run('S.CL=[];S.FI=[]');const v=a.run('V.fiado()');assert(!/NaN|Infinity/.test(v));}finally{a.close()}});
test('cadastro legado de cliente rejeita CPF inválido e aceita dígitos válidos',()=>{const a=app();try{
 const before=a.run('S.CL.length');a.w.cli();a.w.document.querySelector('#f_n').value='Cliente de teste';a.w.document.querySelector('#f_cpf').value='00000000000';a.w.saveF();
 assert.equal(a.run('S.CL.length'),before);assert.equal(a.w.document.querySelector('#mod').style.display,'flex');
 a.w.document.querySelector('#f_cpf').value='12345678909';a.w.saveF();assert.equal(a.run('S.CL.length'),before+1);assert(a.run("S.CL.some(c=>c.cpf==='123.456.789-09')"));
}finally{a.close()}});
