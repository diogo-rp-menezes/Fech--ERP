const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
test('cenário de regressão usa relógio fixo fora do happy hour e conserva datas explícitas',()=>{
 const a=app();try{assert.equal(a.run('Date.now()'),Date.parse('2026-10-29T15:00:00Z'));assert.equal(a.run('pr(P(2))'),16);assert.equal(a.run("new Date('2026-01-01T00:00:00Z').toISOString()"),'2026-01-01T00:00:00.000Z');}finally{a.close();}
});
test('cenário ainda permite exercitar explicitamente o happy hour',()=>{
 const a=app();try{a.run("S.HHclock={mode:'simulation',hour:17};hhApply()");assert.equal(a.run('pr(P(2))'),12.8);}finally{a.close();}
});
