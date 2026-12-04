const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');

function check(name,fn){test('Delivery: '+name,()=>{const a=app();try{fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}})}
const run=a=>a.run("S.role='Gerente';S.DL=[];S.K=[];S.kdsDone=[];S.kdsEvents=[];S.SL=[];S.cz={};S.CZ=[];const p=S.P.find(x=>!x.off&&!/servi[cç]o/i.test((x.bom||'')+' '+(x.cat||''))&&x.s>=1);window.__deliveryProduct=p.id;S.DL.push({id:9001,ch:'iFood',c:'Teste Delivery',it:[[p.id,1]],st:'Novo'});");
function completeKitchen(a){
 const id=a.run('S.DL[0].ticketIds[0]');assert(Number.isSafeInteger(id),'aceite deve criar ticket de produção');
 a.run('KDS.advance('+id+',0,KDS.token(S.K.find(k=>k.id==='+id+')))');
 a.run('KDS.advance('+id+',1,KDS.token(S.K.find(k=>k.id==='+id+')))');
 a.run('KDS.advance('+id+',2,KDS.token(S.K.find(k=>k.id==='+id+')))');
 assert.equal(a.w.KDS.confirmDelivery(),true);
}

check('aceite reserva estoque, consome ficha e congela preço, custo e comissão',a=>{
 run(a);const before=a.run('JSON.stringify([S.P,S.IN,S.MV,S.K,S.SL])');
 assert.equal(a.w.Delivery.accept(9001),true);assert.equal(a.run('S.DL[0].st'),'Em preparo');assert.equal(a.run('S.SL.length'),0);assert.equal(a.run('S.DL[0].saleDraft.snapshot.items[0].u'),a.run('pr(P(__deliveryProduct))'));
 assert.notEqual(a.run('JSON.stringify([S.P,S.IN,S.MV,S.K,S.SL])'),before);assert.equal(a.run('S.DL[0].fee'),a.run('Money.round(S.DL[0].saleDraft.snapshot.total*(S.DX.com+S.DX.onl)/100)'));
});
check('produção no KDS libera despacho e confirma uma única venda congelada',a=>{
 run(a);assert(a.w.Delivery.accept(9001));const price=a.run('S.DL[0].saleDraft.snapshot.items[0].u'),cost=a.run('S.DL[0].saleDraft.snapshot.items[0].cost'),fee=a.run('S.DL[0].fee');
 a.run('P(__deliveryProduct).p=999;P(__deliveryProduct).k=777;S.DX.com=55;S.DX.onl=20');completeKitchen(a);assert.equal(a.run('S.DL[0].st'),'Pronto');assert(a.w.Delivery.dispatch(9001));assert(a.w.Delivery.deliver(9001));
 assert.equal(a.run('S.DL[0].st'),'Entregue');assert.equal(a.run('S.SL.length'),1);assert.equal(a.run('S.SL[0].snapshot.items[0].u'),price);assert.equal(a.run('S.SL[0].snapshot.items[0].cost'),cost);assert.equal(a.run('S.DL[0].fee'),fee);const sales=a.run('S.SL.length');assert.equal(a.w.Delivery.deliver(9001),false);assert.equal(a.run('S.SL.length'),sales);
});
check('saldo insuficiente bloqueia o aceite sem mutação parcial',a=>{
 run(a);a.run('P(__deliveryProduct).r=1;P(__deliveryProduct).s=0');const before=a.run('JSON.stringify([S.DL,S.P,S.IN,S.K,S.MV,S.SL])');assert.equal(a.w.Delivery.accept(9001),false);assert.equal(a.run('JSON.stringify([S.DL,S.P,S.IN,S.K,S.MV,S.SL])'),before);
});
check('recusa exige motivo e não cria estoque, ticket ou venda',a=>{
 run(a);const before=a.run('JSON.stringify([S.P,S.IN,S.K,S.SL])');assert.equal(a.w.Delivery.reject(9001,'curto'),false);assert.equal(a.run('S.DL[0].st'),'Novo');assert(a.w.Delivery.reject(9001,'Cliente solicitou cancelamento antes do aceite.'));assert.equal(a.run('S.DL[0].st'),'Recusado');assert.equal(a.run('JSON.stringify([S.P,S.IN,S.K,S.SL])'),before);
});
check('perfil sem permissão não altera pedidos nem premissas',a=>{
 run(a);a.run("S.role='Garçom'");const before=a.run('JSON.stringify([S.DL,S.DX])');assert.equal(a.w.Delivery.accept(9001),false);assert.equal(a.w.Delivery.settings(),false);assert.equal(a.run('JSON.stringify([S.DL,S.DX])'),before);
});
