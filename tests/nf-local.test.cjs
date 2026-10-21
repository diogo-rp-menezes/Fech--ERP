const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{app}=require('./harness.cjs');
function setup(){const a=app();a.w.eval(fs.readFileSync('src/sales.js','utf8'));a.w.eval(fs.readFileSync('src/nf-local.js','utf8'));a.run(`S.SL=[{id:'MIX',date:Sales.today(),src:'PDV',it:[[2,1],[6,1]],d:3,sv:1,pay:{din:0,pix:11.7,cartao:11.7,fiado:0}}];S.HD=[];S.NF=[];S.X.rbt0=100000;S.X.mes0=0;S.LC=[];S.cz={};S.CP=[];S.CO=[];S.PE=[];S.SS=[];S.fc=[];`);return a}
test('mercadoria, couvert e gorjeta: desconto e pagamentos separados no XML',()=>{const a=setup();try{
 const c=a.run('Sales.components(S.SL[0])');assert.equal(c.goodsNet,14);assert.equal(c.serviceNet,7);assert.equal(c.tips,2.4);assert.equal(c.total,23.4);
 const p=a.run('Sales.paymentSplit(S.SL[0])');assert.equal(p.goods.pix,7);assert.equal(p.goods.cartao,7);
 a.run('nfEmit(0)');const r=a.run('S.NF[0]');assert.equal(r.st,'Autorizada');assert.equal(r.v,14);assert(r.xml);assert(!r.xml.includes('Couvert'));assert(r.xml.includes('<vDesc>2.00</vDesc>'));assert(r.xml.includes('<vNF>14.00</vNF>'));assert.equal((r.xml.match(/<vPag>7.00<\/vPag>/g)||[]).length,2);assert(r.msg.includes('ilustrativo'));
}finally{a.close()}});
test('documento preserva preço, quantidade, desconto e nome históricos',()=>{const a=setup();try{
 a.run(`Sales.freeze(S.SL[0]);P(2).p=999;P(2).k=999;P(2).n='ALTERADO';P(6).bom='Revenda';nfEmit(0)`);const xml=a.run('S.NF[0].xml');assert(xml.includes('Cerveja IPA'));assert(!xml.includes('ALTERADO'));assert(xml.includes('<vUnCom>16.0000</vUnCom>'));
 const before=xml;a.run(`S.FX[2].ncm='000';nfEnsure(S.NF[0])`);assert.equal(a.run('S.NF[0].xml'),before);
}finally{a.close()}});
test('serviço puro e seed sem venda não geram XML/chave/autorização',()=>{const a=setup();try{
 a.run(`S.SL=[{id:'SERV',it:[[6,1]],d:0,sv:0,pay:{pix:8}}];nfEmit(0)`);assert.equal(a.run('S.NF[0].st'),'Serviço separado');assert(!a.run('S.NF[0].xml'));assert(!a.run('S.NF[0].chave'));
 a.run(`nfRun({n:99,c:'SEM-VENDA',it:[2],st:'Autorizada'})`);const r=a.run(`nfEnsure({n:99,c:'SEM-VENDA',it:[2],st:'Autorizada'})`);assert.equal(r.st,'Rejeitada');assert(!r.xml);assert(!r.chave);
}finally{a.close()}});
test('checks locais bloqueiam parametrização, CNPJ, UF e pagamentos inválidos',()=>{for(const change of [`S.FX[2].ncm='123'`,`S.FX[2].csosn='999'`,`S.FX[2].cfop='foo'`,`delete S.FX[2].cest`,`S.emp.cnpj='12.ABC.345/01DE-35'`,`S.emp.uf='SP'`,`S.SL[0].pay.pix=1`]){const a=setup();try{a.run(change+';nfEmit(0)');assert.equal(a.run('S.NF[0].st'),'Rejeitada',change);assert(!a.run('S.NF[0].xml'),change);assert(!a.run('S.NF[0].chave'),change)}finally{a.close()}}});
test('offline válido tem XML ilustrativo e reenvio online não duplica',()=>{const a=setup();try{
 a.run('S.on=false;nfEmit(0)');assert.equal(a.run('S.NF[0].st'),'Contingência');assert(a.run('S.NF[0].xml'));a.run('S.on=true;nfRe(S.NF[0].n);nfAuto()');assert.equal(a.run('S.NF.length'),1);assert.equal(a.run('S.NF[0].st'),'Autorizada');
}finally{a.close()}});
test('split conserva formas/componentes em valores pequenos e pagamentos mistos',()=>{const a=setup();try{for(let n=1;n<20;n++){
 a.run(`P(2).p=${n/100};P(6).p=.03;S.SL=[{id:'SMALL',it:[[2,1],[6,1]],d:0,sv:0,pay:{din:.01,pix:${(n+1)/100},cartao:.01}}]`);
 const c=a.run('Sales.components(S.SL[0])'),p=a.run('Sales.paymentSplit(S.SL[0])');for(const k of ['din','pix','cartao','fiado'])assert.equal(a.w.Money.sum([p.goods[k],p.services[k],p.tips[k]]),a.run(`S.SL[0].pay.${k}||0`));assert.equal(a.w.Money.sum(Object.values(p.goods)),c.goodsNet);assert.equal(a.w.Money.sum(Object.values(p.services)),c.serviceNet);
 }}finally{a.close()}});
