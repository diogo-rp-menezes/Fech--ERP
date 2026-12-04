const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
const el=(a,id)=>a.w.document.getElementById(id),saved=a=>a.run('JSON.stringify([S.CL,S.C,S.SL,S.LOY,S.AUD])');
function setup(a){a.run("S.C=[{id:991,t:1,i:[{p:2,q:2,s:2}],d:0,sv:0,n:'',cl:30,aw:0,ss0:S.cur}];S.cid=991;S.t=1;CL(30).pt=40;CL(30).lgpd=true;go('salao')");}
function redeem(a){a.w.resg(30,991);return a.w.Loyalty.confirm()}
function pay(a){a.w.POS.checkout();a.w.POS.fill('din');return a.w.pay()}
function check(name,fn){test('Fidelidade: '+name,()=>{const a=app();try{setup(a);fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}})}
check('resgate revisa efeito antes de retirar pontos e aplica desconto real uma vez',a=>{
 const before=saved(a);a.w.resg(30,991);assert.equal(saved(a),before);assert.match(el(a,'mod').textContent,/32[,.]00.*22[,.]00/s);assert(a.w.Loyalty.confirm());assert.equal(a.run('CL(30).pt'),20);assert.equal(a.run('tot(cmd())'),22);assert.equal(a.run('S.LOY.redemptions[0].status'),'reserved');const after=saved(a);assert.equal(a.w.Loyalty.confirm(),false);assert.equal(saved(a),after);
});
check('cancelar prévia ou alterar preço revoga resgate sem consumir pontos',a=>{
 a.w.resg(30,991);a.w.closeM();const before=saved(a);assert.equal(a.w.Loyalty.confirm(),false);assert.equal(saved(a),before);a.w.resg(30,991);a.run('P(2).p=20');const changed=saved(a);assert.equal(a.w.Loyalty.confirm(),false);assert.equal(saved(a),changed);
});
check('consentimento pontos saldo e perfil são conferidos antes do benefício',a=>{
 const L=a.w.Loyalty;assert(L);for(const code of ["CL(30).lgpd=false","CL(30).lgpd=true;CL(30).pt=19","CL(30).pt=40;S.role='Garçom'"]){a.run(code);const before=saved(a);assert.equal(a.w.resg(30,991),false);assert.equal(saved(a),before)}
});
check('benefício não é aplicado em outra comanda ou sem valor suficiente de mercadoria',a=>{
 const L=a.w.Loyalty;assert(L);a.run('cmd().cl=31');const before=saved(a);assert.equal(a.w.resg(30,991),false);assert.equal(saved(a),before);a.run('cmd().cl=30;cmd().i=[{p:6,q:5,s:5}]');const service=saved(a);assert.equal(a.w.resg(30,991),false);assert.equal(saved(a),service);
});
check('desfazer resgate devolve pontos e desconto manual sem apagar histórico',a=>{
 a.run('cmd().d=3');assert(redeem(a));assert.equal(a.run('cmd().d'),13);assert(a.w.Loyalty.reviewRelease(991));assert(a.w.Loyalty.confirm());assert.equal(a.run('cmd().d'),3);assert.equal(a.run('CL(30).pt'),40);assert.equal(a.run('S.LOY.redemptions[0].status'),'released');assert.equal(a.run('S.LOY.events.length'),2);const after=saved(a);assert.equal(a.w.Loyalty.confirm(),false);assert.equal(saved(a),after);
});
check('cliente desconto e redução abaixo do benefício exigem desfazer antes',a=>{
 assert(redeem(a));const before=saved(a);assert.equal(a.w.POS.set('cl',31),false);assert.equal(a.w.POS.set('d',0),false);assert.equal(saved(a),before);a.run('cmd().i[0].s=0');assert(a.w.POS.change(2,-1));const one=saved(a);assert.equal(a.w.POS.change(2,-1),false);assert.equal(saved(a),one);
});
check('cancelamento de comanda libera benefício e conserva prova de cancelamento',a=>{
 assert(redeem(a));a.w.POS.cancel();el(a,'pos-reason').value='Cliente desistiu do atendimento';assert(a.w.POS.confirmCancel());assert.equal(a.run('S.C.some(c=>c.id===991)'),false);assert.equal(a.run('CL(30).pt'),40);assert.equal(a.run('S.LOY.redemptions[0].status'),'released');assert.equal(a.run('S.posVoids.at(-1).command.loyaltyId'),'LOY-1');
});
check('pagamento consome benefício uma vez e pontua mercadoria líquida sem gorjeta',a=>{
 a.run('cmd().sv=1');assert(redeem(a));assert(pay(a));assert.equal(a.run('S.LOY.redemptions[0].status'),'used');assert.equal(a.run('S.SL.find(s=>s.id===991).loyalty.id'),'LOY-1');assert.equal(a.run('S.SL.find(s=>s.id===991).snapshot.net'),22);assert.equal(a.run('S.SL.find(s=>s.id===991).snapshot.service'),3.2);assert.equal(a.run('CL(30).pt'),22);const before=saved(a);assert.equal(a.w.pay(),false);assert.equal(saved(a),before);
});
check('desconto da fidelidade não reduz couvert nem gorjeta na venda congelada',a=>{
 a.run('cmd().i=[{p:2,q:1,s:1},{p:6,q:1,s:1}];cmd().sv=1');assert(redeem(a));assert(pay(a));assert.equal(a.run('S.SL.find(s=>s.id===991).snapshot.items.find(i=>i.id===6).net'),8);assert.equal(a.run('S.SL.find(s=>s.id===991).snapshot.items.find(i=>i.id===2).net'),6);assert.equal(a.run('S.SL.find(s=>s.id===991).snapshot.service'),2.4);assert.equal(a.run('CL(30).pt'),20);
});
check('falha de auditoria desfaz benefício pontos e comprovante',a=>{
 const L=a.w.Loyalty;assert(L);a.w.resg(30,991);const before=saved(a);a.run("log=()=>{throw Error('Auditoria indisponível')}");assert.equal(L.confirm(),false);assert.equal(saved(a),before);assert.match(el(a,'mod').textContent,/Auditoria/);
});
check('pagamento pelo App usa o mesmo benefício e trilha sem pontuar serviço',a=>{
 a.run("cmd().guest=1;S.ap={m:1,cid:991,tab:'conta',lines:[],orders:[],cart:{}}");assert(redeem(a));a.w.go('cliente');assert(a.w.Guest.openPay());assert(a.w.Guest.pay());assert.equal(a.run('S.LOY.redemptions[0].status'),'used');assert.equal(a.run('CL(30).pt'),22);assert.equal(a.run('S.SL.find(s=>s.id===991).snapshot.total'),22);
});
check('cadastro oferece acesso à trilha de pontos e benefícios do cliente',a=>{
 a.w.go('clientes');const card=el(a,'main').querySelector('[data-catalog-edit="30"]').closest('article'),button=[...card.querySelectorAll('button')].find(b=>b.textContent==='Pontos e benefícios');assert(button);button.click();assert.match(el(a,'mod').textContent,/Saldo disponível 40/);
});
check('cliente com resgate devolvido não perde o histórico ao zerar saldo',a=>{
 a.run("S.CL.push({id:999,n:'Cliente com trilha',pt:40,l:0,d:0,cpf:'111.444.777-35',lgpd:true});cmd().cl=999");a.w.resg(999,991);assert(a.w.Loyalty.confirm());a.w.Loyalty.reviewRelease(991);assert(a.w.Loyalty.confirm());a.run('S.C=[];CL(999).pt=0');const before=saved(a);assert.equal(a.w.delCli(999),false);assert.equal(saved(a),before);
});
check('reset e carga legada não herdam reserva de pontos de outro cenário',a=>{
 const legacy=a.run('JSON.stringify(S)');assert(redeem(a));a.w.demoReset();assert.equal(a.run('S.LOY.redemptions.length'),0);setup(a);assert(redeem(a));const data=JSON.parse(legacy);delete data.LOY;a.w.demoLoad(JSON.stringify(data));assert.equal(a.run('S.LOY.redemptions.length'),0);assert.equal(a.run('CL(30).pt'),40);
});
check('carga com benefício pendente divergente é recusada antes de trocar cenário',a=>{
 assert(redeem(a));for(const change of [d=>d.LOY.redemptions[0].value=100,d=>d.C[0].d=0,d=>d.C[0].cl=31,d=>d.LOY.redemptions.push({...d.LOY.redemptions[0]})]){const data=JSON.parse(a.run('JSON.stringify(S)'));change(data);const before=saved(a);assert.equal(a.w.demoLoad(JSON.stringify(data)),false);assert.equal(saved(a),before)}
});
check('carga conserva resgate pago sem devolver ou consumir pontos outra vez',a=>{
 assert(redeem(a));assert(pay(a));const data=a.run('JSON.stringify(S)'),points=a.run('CL(30).pt');assert.notEqual(a.w.demoLoad(data),false);assert.equal(a.run('CL(30).pt'),points);assert.equal(a.run('S.LOY.redemptions[0].status'),'used');assert.equal(a.run('S.LOY.awards.length'),1);
});
check('falha contábil mantém benefício reservado e pontos sem novo acúmulo',a=>{
 assert(redeem(a));a.run("S.PC.find(c=>c.cod==='1.1.01.01').a=0");const before=saved(a);assert.equal(pay(a),false);assert.equal(saved(a),before);assert.equal(a.run('S.LOY.redemptions[0].status'),'reserved');
});
check('XML fiscal válido salvo pode ser carregado mas conteúdo ativo não',a=>{
 assert(redeem(a));assert(pay(a));const clean=a.run('JSON.stringify(S)');assert.notEqual(a.w.demoLoad(clean),false);const data=JSON.parse(clean),before=saved(a);data.NF.find(n=>n.xml).xml='<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><script>alert(1)</script></NFe>';assert.equal(a.w.demoLoad(JSON.stringify(data)),false);assert.equal(saved(a),before);
});
check('acúmulo sem autorização não altera saldo legado nem cria extrato artificial',a=>{a.run('CL(30).lgpd=false');assert(pay(a));assert.equal(a.run('CL(30).pt'),40);assert.equal(a.run('S.LOY.awards.length'),0);});
check('rateio manual mantém política de resto no maior peso e fidelidade só reduz mercadoria',a=>{a.run('cmd().i=[{p:2,q:1,s:1},{p:6,q:1,s:1}];cmd().d=1');assert(redeem(a));assert(pay(a));assert.equal(a.run('S.SL.find(s=>s.id===991).snapshot.items.find(i=>i.id===6).net'),7.66);assert.equal(a.run('S.SL.find(s=>s.id===991).snapshot.items.find(i=>i.id===2).net'),5.34);assert.equal(a.run('S.SL.find(s=>s.id===991).snapshot.net'),13);});
check('carga não aceita reserva sobre mercadoria removida',a=>{assert(redeem(a));const data=JSON.parse(a.run('JSON.stringify(S)'));data.C[0].i=[{p:6,q:5,s:5}];const before=saved(a);assert.equal(a.w.demoLoad(JSON.stringify(data)),false);assert.equal(saved(a),before);});
check('acúmulo acima da precisão segura não conclui venda nem corrompe pontos',a=>{a.run('CL(30).pt=Number.MAX_SAFE_INTEGER');const before=saved(a);assert.equal(pay(a),false);assert.equal(saved(a),before);});
check('carga não apaga trilha de venda nova nem troca cliente interno do benefício',a=>{
 assert(redeem(a));assert(pay(a));for(const change of [d=>delete d.LOY,d=>d.SL.find(s=>s.id===991).loyalty.clientId=31,d=>d.LOY.awards=[]]){const data=JSON.parse(a.run('JSON.stringify(S)'));change(data);const before=saved(a);assert.equal(a.w.demoLoad(JSON.stringify(data)),false);assert.equal(saved(a),before)}
});
check('manual com centavos não invalida benefício por soma binária',a=>{a.run('cmd().d=1.12');assert(redeem(a));assert.equal(a.run('tot(cmd())'),20.88);assert(pay(a));assert.equal(a.run('S.SL.find(s=>s.id===991).snapshot.net'),20.88);});
