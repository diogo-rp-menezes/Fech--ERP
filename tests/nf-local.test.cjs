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
test('pagamento do PDV gera NFC-e ilustrativa vinculada uma única vez',()=>{const a=app();try{
 a.run(`S.C=[];S.SL=[];S.NF=[];S.cur=1;S.SS.push({id:1,op:'Teste',st:'Aberto',fund:100,ini:Date.now()});S.din=100;S.C.push({id:900,t:1,i:[{p:2,q:1,s:0}],d:0,sv:0,n:'',cl:0,aw:0});S.cid=900;S.t=1;go('salao')`);
 a.w.send();a.w.checkout();const total=a.run('tot(cmd())');a.w.document.querySelector('#m_din').value='0';a.w.document.querySelector('#m_pix').value=String(total);a.w.document.querySelector('#m_pix').dispatchEvent(new a.w.Event('input',{bubbles:true}));a.w.pay();
 assert.equal(a.run('S.SL.length'),1);assert.equal(a.run('S.NF.length'),1);assert.equal(a.run('S.NF[0].c'),900);assert.equal(a.run('S.NF[0].st'),'Autorizada');assert(a.run('S.NF[0].xml').includes('<mod>65</mod>'));
 const key=a.run('S.NF[0].chave');assert.match(key,/^\d{44}$/);assert.equal(a.w.NFEFiscal?.keyValid?.(key)??a.run(`(()=>{let s=0,w=2;for(let i=42;i>=0;i--){s+=+${JSON.stringify(key)}[i]*w;w=w===9?2:w+1}return (s%11<2?0:11-s%11)===+${JSON.stringify(key)}[43]})()`),true);
 assert(a.run('S.NF[0].xml').includes('Id="NFe'+key+'"'));assert(a.run('S.NF[0].xml').includes('<cDV>'+key[43]+'</cDV>'));
 a.w.nfAuto();assert.equal(a.run('S.NF.length'),1);assert.deepEqual(a.errors,[]);
}finally{a.close()}});
test('XML N1 usa o grupo ICMS correto para CSOSN 102, 103 e 500',()=>{const a=setup();try{
 a.run("S.FX[2].csosn='500';S.SL=[{id:'ST',it:[[2,1]],d:0,sv:0,pay:{pix:16,fiado:0}}];nfEmit(0)");let xml=a.run('S.NF[0].xml');assert.match(xml,/<ICMSSN500><orig>0<\/orig><CSOSN>500<\/CSOSN><\/ICMSSN500>/);assert.doesNotMatch(xml,/<ICMSSN102><orig>0<\/orig><CSOSN>500/);
 a.run("S.FX[2].csosn='103';S.SL=[{id:'SN',it:[[2,1]],d:0,sv:0,pay:{pix:16,fiado:0}}];nfEmit(0)");xml=a.run('S.NF[1].xml');assert.match(xml,/<ICMSSN102><orig>0<\/orig><CSOSN>103<\/CSOSN><\/ICMSSN102>/);assert.doesNotMatch(xml,/<ICMSSN103>/);
}finally{a.close()}});
test('split conserva formas/componentes em valores pequenos e pagamentos mistos',()=>{const a=setup();try{for(let n=1;n<20;n++){
 a.run(`P(2).p=${n/100};P(6).p=.03;S.SL=[{id:'SMALL',it:[[2,1],[6,1]],d:0,sv:0,pay:{din:.01,pix:${(n+1)/100},cartao:.01}}]`);
 const c=a.run('Sales.components(S.SL[0])'),p=a.run('Sales.paymentSplit(S.SL[0])');for(const k of ['din','pix','cartao','fiado'])assert.equal(a.w.Money.sum([p.goods[k],p.services[k],p.tips[k]]),a.run(`S.SL[0].pay.${k}||0`));assert.equal(a.w.Money.sum(Object.values(p.goods)),c.goodsNet);assert.equal(a.w.Money.sum(Object.values(p.services)),c.serviceNet);
 }}finally{a.close()}});
