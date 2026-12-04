const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
function fixture(a,sale){a.run(`S.SL=[${JSON.stringify(sale)}];S.HD=[];S.X.rbt0=100000;S.X.mes0=0;S.X.fx={Folha:0};S.CP=[];S.PE=[];S.CO=[];S.SS=[];S.LC=[];S.cz={};`)}
test('serviço não compõe receita/DAS e provisão segue a segregação',()=>{
 const a=app();try{fixture(a,{id:'GOR',it:[[2,1]],d:0,sv:1,pay:{din:0,pix:17.60,cartao:0,fiado:0}});
  assert.equal(a.run('slTot()'),16);assert.equal(a.run('fin().rev'),16);
  const liq=a.run('xTax().liq');a.run('CX.cz()');
  assert.equal(a.run("S.LC.find(l=>l.hist.includes('Simples Nacional sobre venda')).lin[0].v"),a.w.Money.round(liq));
  assert.equal(a.run("S.LC.find(l=>l.hist=='Venda GOR').lin.find(x=>x.c=='2.1.02.02').v"),1.6);
  assert.equal(a.run('S.LC.every(l=>Money.cents(l.lin.reduce((s,x)=>s+(x.t=="D"?x.v:-x.v),0))==0)'),true);
 }finally{a.close()}
});
test('desconto rateado conserva receita e participações somam 100%',()=>{
 const a=app();try{fixture(a,{id:'DESC',it:[[1,1],[2,1]],d:5,sv:0,pay:{din:21,pix:0,cartao:0,fiado:0}});
  assert.equal(a.run('fin().rev'),21);assert.equal(a.run('Object.values(fin().abc).reduce((a,b)=>a+b,0)'),21);
  assert(Math.abs(a.run('xTax().o.reduce((s,x)=>s+x.sh,0)')-1)<1e-12);
 }finally{a.close()}
});
test('preço e custo de vendas/histórico ficam estáveis ao editar produtos',()=>{
 const a=app();try{
  const before=a.run('JSON.stringify(finH())');
  a.run('S.P.forEach(p=>{p.p*=2;p.k*=2;if(p.o)p.o*=2})');
  assert.equal(a.run('JSON.stringify(finH())'),before);
 }finally{a.close()}
});
test('sem receita e sem RBT12 não aparece NaN/Infinity nos tributos',()=>{
 const a=app();try{a.run('S.SL=[];S.HD=[];S.X.rbt0=0;S.X.mes0=0');
  assert.equal(a.run('xTax().liq'),0);assert.equal(a.run('xTax().rate'),0);
  assert(!a.run('V.trib()').match(/NaN|Infinity/));
 }finally{a.close()}
});
test('reset mantém a semente contabilizada e captura o estado final dos módulos',()=>{
 const a=app();try{
  const before=a.run('JSON.stringify(S.LC)');a.run('S.P[0].p=999;demoReset()');
  assert.equal(a.run('JSON.stringify(S.LC)'),before);assert.equal(a.run('CX.sync(true)'),0);
 }finally{a.close()}
});
test('delivery registra comissão e recebível líquido sem duplicidade',()=>{
 const a=app();try{
  a.run("dvAdv(7001,'Novo');S.K.filter(k=>k.deliveryId===7001).forEach(k=>{KDS.advance(k.id,0,KDS.token(k));KDS.advance(k.id,1,KDS.token(k))});dvAdv(7001,'Preparo');dvAdv(7001,'Saiu')");
  const fee=a.run('S.DL.find(x=>x.id==7001).fee'),before=a.run('fin().tx');
  a.run('CX.sync()');
  assert.equal(a.run("S.LC.find(l=>l.id==S.cz['COM:DL-7001']).lin.find(x=>x.c=='3.3.09').v"),a.w.Money.round(fee));
  assert.equal(a.run("S.LC.find(l=>l.hist=='Venda DL-7001').lin.find(x=>x.c=='1.1.01.04').v"),50);
  assert.equal(a.run("S.LC.flatMap(l=>l.lin).filter(x=>x.c=='1.1.01.04').reduce((v,x)=>v+(x.t=='D'?x.v:-x.v),0)"),a.w.Money.round(50-fee));
  assert(before>=fee);const count=a.run('S.LC.length');a.run('CX.sync()');assert.equal(a.run('S.LC.length'),count);
 }finally{a.close()}
});
test('contabilização parcial pode retomar CMV após reativar a conta',()=>{
 const a=app();try{fixture(a,{id:'RETRY',it:[[2,1]],d:0,sv:0,pay:{din:16,pix:0,cartao:0,fiado:0}});
  a.run("S.PC.find(c=>c.cod=='3.1.02').a=0;CX.sync();S.PC.find(c=>c.cod=='3.1.02').a=1");
  assert(a.run('CX.sync(true)')>0);a.run('CX.sync()');
  assert(a.run("!!S.cz['CMV:RETRY']"));assert.equal(a.run("S.LC.filter(l=>l.hist=='Venda RETRY').length"),1);
 }finally{a.close()}
});
test('preço fracionário tem a mesma unidade no checkout e no registro',()=>{
 const a=app();try{a.run("P(2).p=1.005;delete P(2).o;S.SL=[];S.C=[{id:999,t:1,i:[{p:2,q:2,s:2}],sv:0,d:0}];S.cid=999");
  const total=a.run('tot(cmd())');fixture(a,{id:'CENT',it:[[2,2]],d:0,sv:0,pay:{din:total,pix:0,cartao:0,fiado:0}});
  assert.equal(a.run('Sales.freeze(S.SL[0]).total'),total);a.run('CX.sync()');assert(a.run("!!S.cz['SL:CENT']"));
 }finally{a.close()}
});
test('cadastro alterado antes de contabilizar usa o mesmo tratamento da apuração',()=>{
 const a=app();try{fixture(a,{id:'FISC',it:[[2,1]],d:0,sv:0,pay:{din:16,pix:0,cartao:0,fiado:0}});
  a.run("fin();S.FX[2]={ncm:'1602.49.00',csosn:'102',cfop:'5.102'}");const due=a.run('Money.round(xTax().liq)');a.run('CX.sync()');
  assert.equal(a.run("S.LC.find(l=>l.hist=='Simples Nacional sobre venda FISC').lin[0].v"),due);
 }finally{a.close()}
});
test('recebimento divergente permanece como evento pendente',()=>{
 const a=app();try{fixture(a,{id:'INVALID',it:[[2,1]],d:0,sv:0,pay:{din:1,pix:0,cartao:0,fiado:0}});
  assert(a.run('CX.sync(true)')>0);a.run('CX.sync()');assert(!a.run("S.cz['SL:INVALID']"));
 }finally{a.close()}
});
test('rateio usa serviço efetivo e conserva centavos, sem repetir fechamento',()=>{
 const a=app();try{fixture(a,{id:'TIP',date:a.run('Sales.today()'),it:[[2,1]],d:0,sv:1,pay:{din:17.60,pix:0,cartao:0,fiado:0}});
  assert.equal(a.run('rtCalc().base'),1.6);assert.equal(a.run('Money.sum(rtCalc().rows.map(r=>r.v))'),a.run('rtCalc().dist'));
  assert(a.w.rtClose());assert(a.w.Rateio.confirm());const count=a.run('S.RT.H.length');assert.equal(a.run('rtCalc().base'),0);a.run('rtClose()');assert.equal(a.run('S.RT.H.length'),count);
  assert.equal(a.run("S.LC.find(l=>l.or=='Rateio de gorjeta').lin.find(x=>x.c=='2.1.03.02').v"),.32);
 }finally{a.close()}
});
test('fornecedor em dinheiro reduz gaveta uma vez e contabiliza contra Caixa',()=>{
 const a=app();try{a.run("S.CP=[{id:99,d:'Teste fornecedor',v:25,pg:0}];S.din=100;pagarF(99,'din')");
  assert.equal(a.run('S.din'),75);a.run("pagarF(99,'din')");assert.equal(a.run('S.din'),75);a.run('CX.sync()');
  assert.equal(a.run("S.LC.find(l=>l.id==S.cz['CPG:99']).lin.find(x=>x.t=='C').c"),'1.1.01.01');
 }finally{a.close()}
});
test('data operacional segue a abertura do turno em São Paulo',()=>{
 const a=app();try{a.run("S.SS=[{id:808,ini:Date.parse('2026-10-21T02:30:00Z')}];S.cur=808");
  assert.equal(a.w.Sales.today(Date.parse('2026-10-21T04:30:00Z')),'2026-10-21');assert.equal(a.w.Sales.businessDate(),'2026-10-20');
 }finally{a.close()}
});
test('rateio de desconto nunca aumenta uma linha acima de seu bruto',()=>{
 const a=app();try{a.run('S.P.slice(0,3).forEach(p=>{p.p=.01;delete p.o})');fixture(a,{id:'MIN',it:[[1,1],[2,1],[3,1]],d:.01,sv:0,pay:{din:.02,pix:0,cartao:0,fiado:0}});
  assert(a.run('Sales.freeze(S.SL[0]).items.every(i=>i.net>=0&&Money.cents(i.net)<=Money.cents(i.u*i.q))'));
 }finally{a.close()}
});
