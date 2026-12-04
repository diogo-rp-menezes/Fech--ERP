const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
function setup(){const a=app();a.run("go('cliente')");assert(a.w.Guest,'módulo cliente integrado no build');return a}
function order(a,id=2,q=1,note=''){a.w.Guest.join(1);assert(a.w.Guest.add(id,q,note));assert(a.w.Guest.send());return a.w.Guest.state().orders.at(-1)}

test('cliente: primeiro acesso mostra catálogo e contexto sem câmera fictícia ou controles de cozinha',()=>{const a=setup();try{
 const root=a.w.document.querySelector('#guest-app');assert(root);assert(root.querySelectorAll('.ga-product').length>=5);assert(root.textContent.includes('Mesa'));assert(!root.textContent.includes('Câmera'));assert(!root.querySelector('[onclick^="adv("]'));assert(a.w.document.querySelector('.ga-demo'));assert.equal(root.querySelectorAll('input[placeholder*="CPF"]').length,0);assert.deepEqual(a.errors,[]);
}finally{a.close()}});

test('cliente: busca sem acento e categorias isoladas do PDV; estado vazio permite recuperação',()=>{const a=setup();try{
 const initial=a.run('S.cat');a.w.Guest.search('caipirinha');assert.equal(a.w.document.querySelectorAll('.ga-product').length,1);a.w.Guest.category('Cervejas');assert.equal(a.run('S.cat'),initial);assert(a.w.document.querySelector('#ga-results').textContent.includes('Nenhum item'));a.w.Guest.clearSearch();assert(a.w.document.querySelectorAll('.ga-product').length>=5);
}finally{a.close()}});

test('cliente: sacola editável preserva observação, separa personalizações e só reserva no envio',()=>{const a=setup();try{
 const stock=a.run('P(2).s');assert(a.w.Guest.add(2,1,'Sem gelo'));assert(a.w.Guest.add(2,1,'Copo separado'));assert.equal(a.w.Guest.state().lines.length,2);a.w.Guest.note('Trazer junto com a porção');a.w.Guest.go('sacola');a.w.Guest.go('menu');a.w.Guest.go('sacola');assert.equal(a.w.document.querySelector('#ga-order-note').value,'Trazer junto com a porção');assert.equal(a.run('P(2).s'),stock);const id=a.w.Guest.state().lines[0].id;a.w.Guest.change(id,1);assert.equal(a.w.Guest.totals().n,3);a.w.Guest.remove(id);assert.equal(a.w.Guest.totals().n,1);
}finally{a.close()}});

test('cliente: valida quantidades, estoque agregado e produtos inativos/serviços sem descartar rascunho',()=>{const a=setup();try{
 a.run('P(2).s=2');assert(a.w.Guest.add(2,2,'Nota A'));const before=JSON.stringify(a.w.Guest.state().lines);assert.equal(a.w.Guest.add(2,1,'Nota B'),false);assert.equal(a.w.Guest.add(1,-1),false);assert.equal(a.w.Guest.add(6,1),false);a.run('P(3).off=1');assert.equal(a.w.Guest.add(3,1),false);assert.equal(JSON.stringify(a.w.Guest.state().lines),before);assert.equal(a.run('P(2).s'),2);
}finally{a.close()}});

test('cliente: confirmação de mesa e envio criam comanda própria e lotes únicos sem acessar vizinhas',()=>{const a=setup();try{
 a.w.Guest.add(2,1,'Copo à parte');assert.equal(a.w.Guest.send(),false);a.w.Guest.join(3);const before=a.run('S.C.length');const id=a.w.Guest.send();assert(id);assert.equal(a.run('S.C.length'),before+1);const c=a.w.Guest.command();assert(![444,445].includes(c.id));assert.equal(c.t,3);assert.equal(c.cl,0);assert.equal(a.w.Guest.state().lines.length,0);assert.equal(a.w.Guest.state().orders.length,1);const k=a.run('S.K.at(-1)');assert.equal(k.guestOrder,id);assert(k.n.includes('Copo à parte'));const count=a.run('S.K.length');assert.equal(a.w.Guest.send(),false);assert.equal(a.run('S.K.length'),count);
}finally{a.close()}});

test('cliente: falha de estoque no envio é atômica e mantém notas e sacola',()=>{const a=setup();try{
 a.w.Guest.join(1);a.w.Guest.add(2,2,'Observação');a.w.Guest.note('Pedido junto');a.run('P(2).s=1');const before=a.run('JSON.stringify([S.C,S.K,S.P])');assert.equal(a.w.Guest.send(),false);assert.equal(a.run('JSON.stringify([S.C,S.K,S.P])'),before);assert.equal(a.w.Guest.totals().n,2);assert.equal(a.w.Guest.state().note,'Pedido junto');
}finally{a.close()}});

test('cliente: novo lote do mesmo produto não herda status do primeiro, e entrega exige evento KDS',()=>{const a=setup();try{
 const first=order(a),id=first.kitchenIds[0];a.w.adv(id,a.run(`S.K.find(k=>k.id===${id}).st`),a.w.KDS.token(a.run(`S.K.find(k=>k.id===${id})`)));a.w.adv(id,a.run(`S.K.find(k=>k.id===${id}).st`),a.w.KDS.token(a.run(`S.K.find(k=>k.id===${id})`)));assert.equal(a.w.Guest.status(first).key,'ready');a.w.Guest.add(2,1);a.w.Guest.send();const second=a.w.Guest.state().orders.at(-1);assert.equal(a.w.Guest.status(second).key,'received');a.w.adv(id,a.run(`S.K.find(k=>k.id===${id}).st`),a.w.KDS.token(a.run(`S.K.find(k=>k.id===${id})`)));a.w.KDS.confirmDelivery();assert.equal(a.w.Guest.status(first).key,'delivered');assert.equal(a.w.Guest.status(second).key,'received');a.run(`S.K=S.K.filter(k=>k.id!==${second.kitchenIds[0]})`);assert.equal(a.w.Guest.status(second).key,'unknown');
}finally{a.close()}});

test('cliente: offline bloqueia envio, atendimento e PIX e conserva estado financeiro',()=>{const a=setup();try{
 order(a);a.w.Guest.openPay();a.w.Guest.add(2,1);a.run('S.on=false');const before=a.run('JSON.stringify([S.C,S.K,S.SL,S.CO,S.ch])');assert.equal(a.w.Guest.send(),false);assert.equal(a.w.Guest.call(),false);assert.equal(a.w.Guest.openPay(),false);assert.equal(a.w.Guest.pay(),false);assert.equal(a.run('JSON.stringify([S.C,S.K,S.SL,S.CO,S.ch])'),before);assert.equal(a.w.Guest.totals().n,1);
}finally{a.close()}});

test('cliente: chamados e pedido de conta têm confirmação persistente sem duplicar eventos',()=>{const a=setup();try{
 order(a);a.w.Guest.call();a.w.Guest.ask();const count=a.run('S.AUD.length');a.w.Guest.call();a.w.Guest.ask();assert.equal(a.run('S.AUD.length'),count);assert.equal(a.run('S.ch[1]'),1);assert.equal(a.w.Guest.command().aw,1);a.w.Guest.go('conta');assert(a.w.document.querySelector('#guest-app').textContent.includes('Conta já solicitada'));
}finally{a.close()}});

test('cliente: pagamento PIX fecha valores com serviço e desconto, registra fiscal/razão uma vez',()=>{const a=setup();try{
 order(a,2,2);a.w.Guest.command().d=3;a.w.Guest.service(true);const total=a.run('Sales.order(Guest.command()).total'),before=a.run('S.SL.length');assert(a.w.Guest.openPay());const saleId=a.w.Guest.pay();assert(saleId);assert.equal(a.run('S.SL.length'),before+1);assert.equal(a.run('S.SL.at(-1).pay.pix'),total);assert.equal(a.run('S.SL.at(-1).snapshot.service'),3.2);assert.equal(a.run(`S.NF.filter(n=>n.c===${saleId}).length`),1);assert(a.run(`!!S.cz['SL:${saleId}']`));const after=a.run('JSON.stringify([S.SL,S.CO,S.LC,S.NF])');assert.equal(a.w.Guest.pay(),false);assert.equal(a.run('JSON.stringify([S.SL,S.CO,S.LC,S.NF])'),after);assert.equal(a.w.Guest.command(),null);assert(!a.w.document.querySelector('#guest-app').textContent.includes('enviado por e-mail'));assert.deepEqual(a.errors,[]);
}finally{a.close()}});

test('cliente: mudança na conta invalida confirmação e sacola pendente bloqueia cobrança',()=>{const a=setup();try{
 order(a);assert(a.w.Guest.openPay());a.w.Guest.command().d=1;const before=a.run('S.SL.length');assert.equal(a.w.Guest.pay(),false);assert.equal(a.run('S.SL.length'),before);assert.match(a.w.Guest.state().error,/mudou/);a.w.Guest.add(2,1);assert.equal(a.w.Guest.openPay(),false);assert.match(a.w.Guest.state().error,/sacola/);
}finally{a.close()}});

test('cliente: falha contábil no pagamento desfaz venda, banco e NFC-e',()=>{const a=setup();try{
 order(a);a.w.Guest.openPay();a.run("S.PC.find(c=>c.cod==='4.1.02').a=0");const before=a.run('JSON.stringify([S.C,S.SL,S.CO,S.NF,S.LC])');assert.equal(a.w.Guest.pay(),false);assert.equal(a.run('JSON.stringify([S.C,S.SL,S.CO,S.NF,S.LC])'),before);assert(a.w.Guest.command());
}finally{a.close()}});

test('cliente: não troca mesa com rascunho ou comanda ativa e não expõe comanda transferida',()=>{const a=setup();try{
 a.w.Guest.join(1);a.w.Guest.add(2,1);assert.equal(a.w.Guest.join(2),false);a.w.Guest.send();assert.equal(a.w.Guest.join(2),false);a.w.Guest.command().t=2;assert.equal(a.w.Guest.command(),null);a.w.Guest.add(2,1);assert.equal(a.w.Guest.send(),false);
}finally{a.close()}});

test('cliente: nomes e notas hostis ficam texto; botões e navegação têm nomes e seleção acessíveis',()=>{const a=setup();try{
 const payload='<img src=x onerror=window.__xss=1>';a.run(`P(2).n=${JSON.stringify(payload)};render()`);a.w.Guest.add(2,1,payload);a.w.Guest.go('sacola');const root=a.w.document.querySelector('#guest-app');assert.equal(root.querySelector('img'),null);assert(root.textContent.includes(payload));assert(root.querySelector('button[aria-label^="Aumentar"]'));assert(root.querySelector('button[aria-label^="Diminuir"]'));assert(root.querySelector('[aria-current="page"]'));assert(root.querySelector('textarea').hasAttribute('maxlength'));assert(a.w.document.querySelector('#fecho-guest-app').textContent.includes('prefers-reduced-motion'));
}finally{a.close()}});

test('cliente: edição de observação e quantidades mantém foco no controle da sacola',()=>{const a=setup();try{
 a.w.Guest.add(2,1);a.w.Guest.go('sacola');const id=a.w.Guest.state().lines[0].id;a.w.document.getElementById('ga-increase-'+id).focus();a.w.Guest.change(id,1);assert.equal(a.w.document.activeElement.id,'ga-increase-'+id);a.w.Guest.editNote(id);a.w.document.getElementById('ga-edit-note').value='Copos separados';a.w.Guest.saveNote();assert.equal(a.w.Guest.state().lines[0].note,'Copos separados');assert.equal(a.w.document.activeElement.id,'ga-note-'+id);
}finally{a.close()}});

test('cliente: divisão de referência mantém resultado e foco visíveis',()=>{const a=setup();try{
 order(a);a.w.Guest.go('conta');a.w.document.querySelector('.ga-split').open=true;a.w.document.getElementById('ga-people').focus();a.w.Guest.people(3);assert.equal(a.w.document.querySelector('.ga-split').open,true);assert.equal(a.w.document.activeElement.id,'ga-people');assert(a.w.document.querySelector('.ga-split').textContent.includes('3 pessoas'));
}finally{a.close()}});

test('cliente: consumo de ficha usa a mesma rotina do PDV uma vez e é desfeito se falhar',()=>{const a=setup();try{
 const before=a.run('S.IN.find(n=>n.id===1).s');const o=order(a,1);assert.equal(a.run('S.IN.find(n=>n.id===1).s'),before-.25);assert(a.run(`S.MV.some(k=>JSON.stringify(k).includes('${o.id}'))`));const after=a.run('S.IN.find(n=>n.id===1).s');a.w.Guest.send();assert.equal(a.run('S.IN.find(n=>n.id===1).s'),after);a.w.Guest.add(3,1);a.run("PX.consumeSale=()=>{S.IN[0].s=0;throw Error('Falha de consumo')}");const snapshot=a.run('JSON.stringify([S.P,S.IN,S.K,S.MV,S.C])');assert.equal(a.w.Guest.send(),false);assert.equal(a.run('JSON.stringify([S.P,S.IN,S.K,S.MV,S.C])'),snapshot);assert.equal(a.w.Guest.totals().n,1);
}finally{a.close()}});

test('cliente: cancelar o modal PIX revoga a confirmação e reset não reaproveita cobrança',()=>{const a=setup();try{
 order(a);a.w.Guest.openPay();a.w.closeM();const before=a.run('S.SL.length');assert.equal(a.w.Guest.pay(),false);assert.equal(a.run('S.SL.length'),before);a.w.Guest.openPay();a.w.demoReset();assert.equal(a.w.Guest.pay(),false);
}finally{a.close()}});

test('cliente: fechamento pelo caixa oferece comprovante e novo atendimento sem perder rascunho',()=>{const a=setup();try{
 order(a);const c=a.w.Guest.command();a.run(`S.SL.push({id:${c.id},mesa:1,it:[[2,1]],d:0,sv:0,pay:{din:16,pix:0,cartao:0,fiado:0}});S.C=S.C.filter(c=>c.id!==${c.id})`);a.w.Guest.add(2,1,'Novo pedido');a.w.Guest.go('conta');assert(a.w.document.querySelector('#guest-app').textContent.includes('Esta comanda foi encerrada'));assert(a.w.Guest.closedReceipt());assert(a.w.Guest.newVisit());assert.equal(a.w.Guest.totals().n,1);assert.equal(a.w.Guest.state().cid,0);assert(a.w.Guest.send());assert.notEqual(a.w.Guest.command().id,c.id);
}finally{a.close()}});

test('cliente: comprovante atual prevalece sobre recibo de uma visita anterior',()=>{const a=setup();try{
 order(a);a.w.Guest.openPay();const old=a.w.Guest.pay();a.w.Guest.newVisit();a.w.Guest.add(3,1);a.w.Guest.send();const c=a.w.Guest.command();assert.equal(a.w.Guest.closedReceipt(),null);c.t=2;assert.equal(a.w.Guest.closedReceipt(),null);c.t=1;a.run(`S.SL.push({id:${c.id},mesa:1,it:[[3,1]],d:0,sv:0,pay:{din:15,pix:0,cartao:0,fiado:0}});S.C=S.C.filter(c=>c.id!==${c.id})`);const r=a.w.Guest.closedReceipt();assert.notEqual(r.saleId,old);assert.equal(r.saleId,c.id);assert.equal(r.amount,15);a.w.Guest.receipt();assert(a.w.document.querySelector('#mb').textContent.includes('Dinheiro: R$ 15,00'));assert(!a.w.document.querySelector('#mb').textContent.includes('Total via PIX'));
}finally{a.close()}});

test('cliente: falha no detalhe do item aparece no diálogo sem apagar a observação',()=>{const a=setup();try{
 a.w.Guest.detail(2);const input=a.w.document.getElementById('ga-item-note');input.value='Copo separado';input.dispatchEvent(new a.w.Event('input',{bubbles:true}));a.run('P(2).s=0');a.w.Guest.detailAdd();const error=a.w.document.getElementById('ga-modal-error');assert.equal(error.hidden,false);assert(error.textContent.includes('saldo'));assert.equal(a.w.document.getElementById('ga-item-note').value,'Copo separado');assert.equal(a.w.Guest.totals().n,0);
}finally{a.close()}});

test('cliente: extração da baixa compartilhada preserva o envio original do PDV',()=>{const a=setup();try{
 a.run("S.C.push({id:990,t:1,i:[{p:1,q:1,s:0}],d:0,sv:0,n:'',cl:0});S.cid=990;S.t=1");const before=a.run('S.IN.find(n=>n.id===1).s');a.w.send();assert.equal(a.run('S.IN.find(n=>n.id===1).s'),before-.25);a.w.send();assert.equal(a.run('S.IN.find(n=>n.id===1).s'),before-.25);
}finally{a.close()}});
