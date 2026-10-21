const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{app}=require('./harness.cjs');
const moduleCode=()=>fs.readFileSync('src/reconciliation.js','utf8');
function setup(){const a=app();a.w.eval(moduleCode());a.run(`S.role='Gerente';S.on=true;S.SL=[{id:'SALE-1',date:Sales.today(),h:'12:00',src:'PDV',it:[[2,10]],d:0,sv:0,pay:{din:0,pix:160,cartao:0,fiado:0}}];S.CO=[];S.CP=[];S.PE=[];S.SS=[];S.HD=[];S.LC=[];S.cz={};S.fc=[];S.X.rbt0=100000;`);return a}
const event=(extra={})=>({n:'E1',m:'PIX',b:160,saleId:'SALE-1',fee:2.1,...extra});
function receive(a,data=event()){a.w.RECON.ingest({...data,date:a.w.Sales.today()});return a.run('S.CO[0]')}
test('conciliação exige justificativa e venda real com valor exato',()=>{const a=setup();try{
 receive(a,event({saleId:null,b:159}));assert.equal(a.run('S.CO[0].st'),'orf');
 assert.throws(()=>a.w.RECON.resolve('E1',{saleId:'SALE-1',reason:'curto'}),/justificativa/i);
 assert.throws(()=>a.w.RECON.resolve('E1',{saleId:'INEXISTENTE',reason:'Análise do comprovante'}),/venda/i);
 assert.throws(()=>a.w.RECON.resolve('E1',{saleId:'SALE-1',reason:'Análise do comprovante'}),/valor/i);
 a.w.RECON.resolve('E1',{action:'adjust',saleId:'SALE-1',reason:'Extrato simulado corrigido pelo comprovante'});
 assert.equal(a.run('S.CO[0].b'),160);assert.equal(a.run('S.CO[0].original.b'),159);assert.equal(a.run('S.CO[0].st'),'ok');assert.equal(a.run('S.LC.length'),0);
 assert(a.run('S.CO[0].trail.length')>=2);
}finally{a.close()}});
test('idempotência, duplicidade de contraparte e exclusão justificada',()=>{const a=setup();try{
 receive(a);receive(a);assert.equal(a.run('S.CO.length'),1);
 a.w.RECON.ingest({...event({n:'E2'}),date:a.w.Sales.today()});assert.equal(a.run('S.CO[1].st'),'div');
 assert.throws(()=>a.w.RECON.resolve('E2',{saleId:'SALE-1',reason:'Conferência pelo extrato'}),/duplic|outro evento/i);
 assert.throws(()=>a.w.RECON.resolve('E2',{action:'exclude',saleId:'SALE-1',duplicateOf:'E1',reason:'curto'}),/justificativa/i);
 a.w.RECON.resolve('E2',{action:'exclude',saleId:'SALE-1',duplicateOf:'E1',reason:'Evento duplicado confirmado no extrato'});
 assert.equal(a.run('S.CO[1].st'),'excluido');assert.equal(a.run('S.CO[1].duplicateOf'),'E1');assert.equal(a.run('S.LC.length'),0);
}finally{a.close()}});
test('tarifa real válida e LC09 usa valor cobrado; liquidação repetida não duplica',()=>{const a=setup();try{
 receive(a);assert.throws(()=>a.w.RECON.setFee('E1',160.01,'Tarifa validada no extrato'),/tarifa/i);
 a.w.RECON.setFee('E1',2.1,'Tarifa validada no extrato');const first=a.w.RECON.settle('E1');
 assert.equal(first.feeDelta,.5);assert.equal(first.net,157.9);
 const n=a.run('S.LC.length');a.w.RECON.settle('E1');assert.equal(a.run('S.LC.length'),n);
 const lines=a.run("S.LC.find(l=>l.id==S.cz['LQ:E1']).lin");
 assert.equal(lines.find(x=>x.c=='1.1.01.02').v,157.9);assert.equal(lines.find(x=>x.c=='3.3.06').v,2.1);assert.equal(lines.find(x=>x.c=='1.1.01.03').v,160);
 assert.equal(a.w.Money.sum(Array.from(lines,x=>x.t=='D'?x.v:-x.v)),0);
 assert.throws(()=>a.w.RECON.setFee('E1',2,'Ajuste indevido após liquidar'),/liquid/i);
}finally{a.close()}});
test('offline, perfil, mês fechado e conta inativa bloqueiam sem efeitos',()=>{const a=setup();try{
 receive(a);const before=a.run('JSON.stringify([S.LC,S.cz,S.CO])');
 a.run('S.on=false');assert.throws(()=>a.w.RECON.settle('E1'),/offline|conexão/i);a.run('S.on=true');
 a.run("S.role='Garçom'");assert.throws(()=>a.w.RECON.settle('E1'),/perfil/i);a.run("S.role='Gerente';S.fc=[Sales.today().slice(0,7)]");
 assert.throws(()=>a.w.RECON.settle('E1'),/fechado/i);a.run("S.fc=[];S.PC.find(c=>c.cod=='1.1.01.02').a=0");
 assert.throws(()=>a.w.RECON.settle('E1'),/conta/i);assert.equal(a.run('JSON.stringify([S.LC,S.cz,S.CO])'),before);
}finally{a.close()}});
test('tarifa ausente não é substituída silenciosamente pela contratada',()=>{const a=setup();try{
 const r=event();delete r.fee;receive(a,r);assert.throws(()=>a.w.RECON.settle('E1'),/tarifa/i);
 assert.equal(a.run('S.LC.length'),0);
}finally{a.close()}});
test('janela de liquidação e rollback se contabilização falhar',()=>{const a=setup();try{
 receive(a,event({expectedDate:'2020-01-01'}));assert.equal(a.run('S.CO[0].st'),'div');
 assert.throws(()=>a.w.RECON.resolve('E1',{saleId:'SALE-1',reason:'Conferência do recebimento'}),/janela|data/i);
 a.w.RECON.resolve('E1',{saleId:'SALE-1',expectedDate:a.w.Sales.today(),reason:'Prazo simulado confirmado no comprovante'});
 a.run('CX.sync=()=>{}');const before=a.run('JSON.stringify([S.LC,S.cz,S.CO])');assert.throws(()=>a.w.RECON.settle('E1'),/contabil/i);assert.equal(a.run('JSON.stringify([S.LC,S.cz,S.CO])'),before);
}finally{a.close()}});
test('tarifa zero e tarifa igual ao bruto fecham sem linhas zeradas',()=>{for(const fee of [0,160]){const a=setup();try{
 receive(a,event({fee}));const result=a.w.RECON.settle('E1');assert.equal(result.net,160-fee);
 assert.equal(a.run("S.LC.find(l=>l.id==S.cz['LQ:E1']).lin.every(x=>x.v>0)"),true);
}finally{a.close()}}});
test('referências com aspas não quebram ações HTML e trilha renderiza',()=>{const a=setup();try{
 const id='EV\'";window.injetado=1;//';receive(a,event({n:id}));a.run("S.view='conc';render()");
 const button=Array.from(a.w.document.querySelectorAll('main button')).find(b=>b.textContent=='Conferir tarifa');assert(button);button.click();
 assert.equal(a.w.injetado,undefined);assert(a.w.document.querySelector('#mb h3').textContent.includes(id));
 assert.equal(a.errors.length,0);
}finally{a.close()}});
test('legado sem vínculo oferece resolução e não burla LC09 pelo sync',()=>{const a=setup();try{
 a.run("S.CO=[{n:'LEGACY',m:'PIX',b:160,fee:2.1,liq:1,st:'ok'}];CX.sync();S.view='conc';render()");
 assert.equal(a.run("S.cz['LQ:LEGACY']"),undefined);
 assert(Array.from(a.w.document.querySelectorAll('main button')).some(b=>b.textContent=='Resolver'));
 a.w.RECON.resolve('LEGACY',{saleId:'SALE-1',date:a.w.Sales.today(),reason:'Vínculo legado conferido pelo comprovante'});
 assert(!a.run('S.CO[0].liq'));a.w.RECON.settle('LEGACY');assert(a.run("!!S.cz['LQ:LEGACY']"));
}finally{a.close()}});
test('duplicidade excluída não infla a previsão de caixa',()=>{const a=setup();try{
 receive(a);a.w.RECON.ingest({...event({n:'E2'}),date:a.w.Sales.today()});
 a.w.RECON.resolve('E2',{action:'exclude',saleId:'SALE-1',duplicateOf:'E1',reason:'Duplicidade confirmada pelo comprovante'});
 const f=a.w.CashForecast.build(a.w.Sales.today(),1);assert.equal(f.events.filter(e=>e.source=='conciliação').length,1);assert.equal(f.incoming,157.9);assert(!a.run('V.fluxo()').includes('R$ 316,80'));
}finally{a.close()}});
test('provocação guiada cria contraparte fictícia e permite resolver e liquidar',()=>{const a=setup();try{
 const saleId=a.w.RECON.demo(),r=a.run('S.CO[0]');assert.equal(r.st,'div');assert.equal(r.saleId,saleId);
 assert(a.run('S.NF.some(n=>n.c=='+JSON.stringify(saleId)+')'));
 a.w.RECON.resolve(r.n,{action:'adjust',saleId,reason:'Diferença do extrato simulado validada pelo comprovante'});
 a.w.RECON.setFee(r.n,.15,'Tarifa simulada conferida pelo operador');const result=a.w.RECON.settle(r.n);assert.equal(result.feeActual,.15);
}finally{a.close()}});
