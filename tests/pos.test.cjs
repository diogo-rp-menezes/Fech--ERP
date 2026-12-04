const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
function setup(){const a=app();a.run("S.C=[];S.K=[];S.SL=[];S.NF=[];S.CO=[];S.posVoids=[];S.role='Gerente';S.t=1;S.cid=null;S.on=true;S.posUi={};go('salao');newC()");return a}
function check(name,fn){test('PDV: '+name,()=>{const a=setup();try{fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}})}
const el=(a,id)=>a.w.document.getElementById(id),saleState=a=>a.run('JSON.stringify([S.C,S.K,S.P,S.IN,S.MV,S.SL,S.NF,S.CO,S.din,S.FI,S.LC,S.cz])');
function payment(a){a.w.send();a.w.checkout();a.w.POS.fill('pix')}

check('mesa livre → abertura → busca → lançamento → envio → caixa e fiscal',a=>{
 const id=a.run('S.cid'),stock=a.run('P(2).s');a.w.POS.search('b001');assert.equal(a.w.POS.filtered().length,1);a.w.add(2);assert.equal(a.run('P(2).s'),stock-1);payment(a);assert.equal(a.w.pay(),id);assert.equal(a.run('S.SL.length'),1);assert.equal(a.run('S.K.length'),1);assert(a.run('S.cz["SL:"+S.SL[0].id]'));assert.equal(a.run('S.NF[0].c'),id);assert.equal(a.run('S.C.length'),0);assert.match(el(a,'mb').textContent,/encerrada/);
});
check('menos remove só pendentes e normaliza desconto',a=>{
 a.w.add(2,2);a.w.setc('d',30);a.w.chg(2,-1);assert.equal(a.run('cmd().d'),16);assert.equal(a.run('cmd().i[0].q'),1);const stock=a.run('P(2).s');a.w.send();assert.equal(a.w.chg(2,-1),false);assert.equal(a.run('P(2).s'),stock);assert.equal(a.run('cmd().i[0].s'),1);assert.equal(el(a,'pos-minus-2').disabled,true);
});
check('envios usam somente o delta, conservam notas e consomem ficha uma vez',a=>{
 a.run('P(1).s=10');const meat=a.run('S.IN.find(n=>n.id===1).s');a.w.add(1);a.w.POS.itemNote(1);el(a,'pos-note').value='Lote um';a.w.POS.saveNote();a.w.send();a.w.add(1);a.w.POS.itemNote(1);el(a,'pos-note').value='Lote dois';a.w.POS.saveNote();a.w.send();a.w.send();assert.equal(a.run('S.K.length'),2);assert.match(a.run('S.K[0].n'),/Lote um/);assert.match(a.run('S.K[1].n'),/Lote dois/);assert.equal(a.run('S.IN.find(n=>n.id===1).s'),meat-.5);assert.equal(a.run('cmd().i[0].s'),2);
});
check('falha na baixa restaura estoque de insumos, tickets e pendências',a=>{
 a.w.add(1);const before=saleState(a);a.run("PX.consumeSale=()=>{S.IN[0].s=0;throw Error('Falha de consumo')}");assert.equal(a.w.send(),false);assert.equal(saleState(a),before);assert.equal(a.run('cmd().i[0].s'),0);
});
check('serviço é registrado sem KDS, reserva ou consumo de ingrediente',a=>{
 const before=a.run('JSON.stringify([P(6).s,S.IN,S.MV])');a.w.add(6);assert.equal(a.w.send(),true);assert.equal(a.run('S.K.length'),0);assert.equal(a.run('JSON.stringify([P(6).s,S.IN,S.MV])'),before);payment(a);assert(a.w.pay());assert.equal(a.run('S.SL[0].pay.pix'),8);
});
check('estoque controlado bloqueia quantidade indisponível sem mutação',a=>{
 a.run('P(2).s=1');const before=saleState(a);assert.equal(a.w.add(2,2),false);assert.equal(saleState(a),before);a.w.POS.quantity(2);assert.equal(el(a,'pos-product-2').disabled,true);
});
check('sem comanda catálogo fica desabilitado e nova comanda vazia é reutilizada',a=>{
 const id=a.run('S.cid');a.w.newC();assert.equal(a.run('S.cid'),id);assert.equal(a.run('S.C.length'),1);a.w.selT(2);assert.equal(a.w.POS.ui().mode,'ticket');assert.equal(el(a,'pos-product-2').disabled,true);assert.equal(a.w.add(2),false);assert.equal(a.run('S.C.length'),1);
});
check('mesa lembra a comanda escolhida e chamado requer reconhecimento explícito',a=>{
 a.w.add(2);a.w.newC();const id=a.run('S.cid');a.run('S.ch[1]=1');a.w.selT(2);a.w.selT(1);assert.equal(a.run('S.cid'),id);assert.equal(a.run('S.ch[1]'),1);a.w.POS.attended();assert.equal(a.run('S.ch[1]'),undefined);assert.equal(a.run('S.C.length'),2);
});
check('transferência muda somente a comanda e os seus tickets',a=>{
 a.w.add(2);a.w.send();const id=a.run('S.cid');a.run('S.K.push({id:999,c:999,m:"Mesa 01",st:0})');a.w.transfer();el(a,'tt').value=3;a.w.POS.confirmTransfer();assert.equal(a.run('cmd().t'),3);assert.equal(a.run('S.t'),3);assert.equal(a.run(`S.K.find(k=>k.c===${id}).m`),'Mesa 03');assert.equal(a.run('S.K.find(k=>k.c===999).m'),'Mesa 01');
});
check('cancelamento de enviado exige gerente, motivo e não restitui consumo',a=>{
 a.run('P(1).s=10');a.w.add(1);a.w.send();a.w.add(1);const stock=a.run('P(1).s'),meat=a.run('S.IN[0].s');a.run("S.role='Garçom'");assert.equal(a.w.canc(),false);a.run("S.role='Gerente'");a.w.canc();el(a,'pos-reason').value='abc';assert.equal(a.w.POS.confirmCancel(),false);assert.equal(a.run('S.C.length'),1);el(a,'pos-reason').value='Cliente desistiu da visita';a.w.POS.confirmCancel();assert.equal(a.run('S.C.length'),0);assert.equal(a.run('S.K.length'),0);assert.equal(a.run('P(1).s'),stock+1);assert.equal(a.run('S.IN[0].s'),meat);assert.equal(a.run('S.posVoids.length'),1);assert.equal(a.run('S.posVoids[0].command.i[0].s'),1);
});
check('cancelamento só de pendentes devolve reserva e não produz venda',a=>{
 const stock=a.run('P(2).s');a.w.add(2,2);a.w.canc();el(a,'pos-reason').value='Mesa desocupada';a.w.POS.confirmCancel();assert.equal(a.run('P(2).s'),stock);assert.equal(a.run('S.SL.length'),0);
});
check('pagamento bloqueia pendentes, perfil e caixa fechado no handler',a=>{
 a.w.add(2);a.w.checkout();el(a,'m_pix').value=16;assert.equal(a.w.pay(),false);assert.equal(a.run('S.SL.length'),0);a.w.closeM();a.w.send();a.run("S.role='Garçom'");assert.equal(a.w.checkout(),false);a.run("S.role='Gerente';S.cur=0");assert.equal(a.w.checkout(),false);
});
check('pagamento misto dá troco somente no dinheiro e fecha uma vez',a=>{
 a.w.add(2);a.w.send();const cash=a.run('S.din');a.w.checkout();el(a,'m_din').value=10;el(a,'m_pix').value=10;a.w.upd();assert.match(el(a,'m_r').textContent,/Troco.*4,00/);assert(a.w.pay());assert.equal(a.run('S.SL[0].pay.din'),6);assert.equal(a.run('S.din'),cash+6);assert.equal(a.w.pay(),false);assert.equal(a.run('S.SL.length'),1);
});
check('excesso eletrônico e fiado sem cliente/limite são recusados',a=>{
 a.w.add(2);a.w.send();a.w.checkout();el(a,'m_pix').value=17;assert.equal(a.w.pay(),false);el(a,'m_pix').value=0;el(a,'m_fiado').value=16;assert.equal(a.w.pay(),false);assert.equal(a.run('S.SL.length'),0);a.w.closeM();a.w.setc('cl',30);a.run('CL(30).l=0');a.w.checkout();el(a,'m_fiado').value=16;assert.equal(a.w.pay(),false);
});
check('fiado permitido gera título, razão e venda sem duplicação',a=>{
 a.w.add(2);a.w.send();a.w.setc('cl',30);a.run('CL(30).l=10000');a.w.checkout();a.w.POS.fill('fiado');const id=a.run('S.cid');assert(a.w.pay());assert.equal(a.run(`S.FI.filter(t=>t.saleId===${id}).length`),1);assert.equal(a.run(`S.FI.find(t=>t.saleId===${id}).open`),16);
});
check('offline mantém dinheiro e bloqueia eletrônico mesmo por chamada direta',a=>{
 a.w.add(2);a.w.send();a.run('S.on=false');a.w.checkout();assert.equal(el(a,'m_pix').disabled,true);el(a,'m_pix').value=16;assert.equal(a.w.pay(),false);el(a,'m_pix').value=0;a.w.POS.fill('din');assert(a.w.pay());assert.equal(a.run('S.NF[0].st'),'Contingência');
});
check('cobrança fica vinculada a ID, preço, quantidade, serviço e turno',a=>{
 a.w.add(2);payment(a);a.run('cmd().sv=1');assert.equal(a.w.pay(),false);a.w.closeM();a.w.checkout();a.w.POS.fill('pix');a.run('P(2).p=17');assert.equal(a.w.pay(),false);a.w.closeM();a.w.checkout();a.w.POS.fill('pix');a.w.newC();assert.equal(a.w.pay(),false);assert.equal(a.run('S.SL.length'),0);
});
check('fechar modal e reiniciar cenário revogam autorização de recebimento',a=>{
 a.w.add(2);payment(a);a.w.closeM();assert.equal(a.w.pay(),false);a.w.checkout();a.w.POS.fill('pix');a.w.demoReset();assert.equal(a.w.pay(),false);
});
check('falha contábil desfaz efeitos e restaura diálogo sem comprovante de sucesso',a=>{
 a.w.add(2);payment(a);const before=saleState(a);a.run("CX.sync=()=>{throw Error('Falha contábil simulada')}");assert.equal(a.w.pay(),false);assert.equal(saleState(a),before);assert(el(a,'pos-confirm'));assert.equal(el(a,'m_pix').value,'16.00');assert.match(el(a,'pos-payment-error').textContent,/Falha contábil/);assert.doesNotMatch(el(a,'mb').textContent,/encerrada|Cupom não fiscal/);assert.match(el(a,'main').textContent,/#446/);
});
check('consulta sem acento/código/EAN e estado vazio seguro',a=>{
 a.w.POS.search('caipirinha');assert.equal(a.w.POS.filtered()[0].id,4);a.w.POS.search('7891234560012');assert.equal(a.w.POS.filtered()[0].id,2);a.w.POS.search('xyz');assert.match(el(a,'cat').textContent,/Nenhum produto/);a.w.POS.clearSearch();assert.equal(a.w.POS.filtered().length,6);a.w.POS.search('" autofocus onfocus="window.__xss=1');a.w.render();assert.equal(el(a,'pos-search').getAttribute('onfocus'),null);assert.equal(el(a,'pos-search').hasAttribute('autofocus'),false);
});
check('Enter em busca exata lança, resultado ambíguo não lança',a=>{
 const key=()=>el(a,'pos-search').dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));a.w.POS.search('B001');el(a,'pos-search').value='B001';key();assert.equal(a.run('cmd().i[0].p'),2);a.w.POS.search('a');key();assert.equal(a.run('cmd().i.length'),1);
});
check('teclado funciona após busca e foco sobrevive ao lançamento/quantidade',a=>{
 a.w.POS.search('cerveja');let b=el(a,'pos-product-2');assert.equal(b.tagName,'BUTTON');b.focus();b.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));assert.equal(a.w.document.activeElement.id,'pos-product-2');el(a,'pos-plus-2').focus();el(a,'pos-plus-2').click();assert.equal(a.w.document.activeElement.id,'pos-plus-2');assert.equal(a.run('cmd().i[0].q'),2);
});
check('F2/F4/F8 ficam suspensos no diálogo e em campos de edição',a=>{
 a.w.add(2);a.w.checkout();const before=saleState(a);el(a,'pos-confirm').focus();for(const key of ['F2','F4','F8'])el(a,'pos-confirm').dispatchEvent(new a.w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));assert.equal(saleState(a),before);a.w.closeM();el(a,'pos-search').focus();el(a,'pos-search').dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'F2',bubbles:true,cancelable:true}));assert.equal(a.run('S.K.length'),0);
});
check('cupom e observação tratam conteúdo hostil como texto',a=>{
 a.run('P(2).n="<img src=x onerror=window.__xss=1>"');a.w.add(2);a.w.setc('n','<svg onload=alert(1)>');payment(a);assert(a.w.pay());assert.equal(el(a,'mb').querySelector('img,svg'),null);assert.match(el(a,'mb').textContent,/<img src=x/);
});
check('App do Cliente não paga pendências do PDV e mostra cancelamento real',a=>{
 a.run("S.C=[];S.cid=null;S.ap={m:0,tab:'menu',cart:{}};go('cliente')");a.w.Guest.join(1);a.w.Guest.add(2);a.w.Guest.send();const c=a.w.Guest.command();a.run(`S.cid=${c.id};S.t=1;go('salao')`);a.w.add(3);a.run("go('cliente')");assert.equal(a.w.Guest.openPay(),false);assert.equal(a.w.Guest.pay(),false);assert.equal(a.run('S.SL.length'),0);a.run("go('salao')");a.w.canc();el(a,'pos-reason').value='Atendimento cancelado a pedido';a.w.POS.confirmCancel();a.run("go('cliente')");assert.equal(a.w.Guest.status(a.w.Guest.state().orders[0]).key,'cancelled');a.w.Guest.go('conta');assert.match(el(a,'guest-app').textContent,/cancelada pela equipe/);assert(a.w.Guest.newVisit());
});
