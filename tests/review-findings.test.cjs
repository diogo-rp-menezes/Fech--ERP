const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');

test('checkout rejeita meios negativos sem alterar caixa, comanda ou venda',()=>{const a=app();try{
 a.run("S.C=[];S.SL=[];S.CO=[];S.NF=[];S.cur=1;S.SS.push({id:1,op:'Teste',st:'Aberto',fund:100,ini:Date.now()});S.din=100;S.C.push({id:901,t:1,i:[{p:2,q:1,s:0}],d:0,sv:0,n:'',cl:0,aw:0});S.cid=901;S.t=1;S.on=false;go('salao');checkout()")
 a.w.document.querySelector('#m_din').value='17';a.w.document.querySelector('#m_pix').value='-1';a.w.pay();
 assert.equal(a.run('S.SL.length'),0);assert.equal(a.run('S.din'),100);assert.equal(a.run('S.C.length'),1);assert.match(a.w.document.querySelector('#toast').textContent,/negativo|inválido/i);
}finally{a.close()}});

test('recebimento de fiado eletrônico offline não baixa título nem lança banco',()=>{const a=app();try{
 a.run("S.on=false;S.FI=[];Fiado.create({id:'DEBT-TEST',cl:30,date:Sales.today(),pay:{fiado:10}})");
 assert.throws(()=>a.w.Fiado.receive(30,5,'pix','comprovante teste'),/offline|conexão/i);
 assert.equal(a.run('S.FI[0].open'),10);assert.equal(a.run("S.LC.some(l=>l.or=='Fiado')"),false);
}finally{a.close()}});

test('Couvert Artístico fica fora do Anexo I e vai para receita de serviço',()=>{const a=app();try{
 a.run("S.SL=[{id:'SERV',it:[[6,1]],d:0,sv:0,pay:{din:8,pix:0,cartao:0,fiado:0}}];S.HD=[];S.X.rbt=100000;S.X.mes=8;S.LC=[];S.cz={};CX.sync()");
 assert.equal(a.run('Sales.tax().liq'),0);assert.equal(a.run("S.LC.find(l=>l.hist=='Venda SERV').lin.find(x=>x.c=='4.1.03')?.v"),8);
 assert.equal(a.run("S.LC.find(l=>l.hist=='Venda SERV').lin.some(x=>x.c=='4.1.01'||x.c=='4.1.02')"),false);
}finally{a.close()}});

test('cadastro de produto com marcação HTML permanece texto no PDV',()=>{const a=app();try{
 const payload='<img src=x onerror=window.__xss=1>';
 a.run("go('salao')");
 a.run(`P(1).n=${JSON.stringify(payload)};go('salao')`);
 assert.equal(a.w.document.querySelector('#main img'),null);assert(a.w.document.querySelector('#main').textContent.includes(payload));
}finally{a.close()}});

test('cenário JSON com marcação HTML é recusado antes de substituir o estado',()=>{const a=app();try{
 const payload='<img src=x onerror=window.__xss=1>',before=a.run('JSON.stringify(S.P)');const data=JSON.parse(a.run('JSON.stringify(S)'));data.P[0].n=payload;a.w.demoLoad(JSON.stringify(data));
 assert.equal(a.run('JSON.stringify(S.P)'),before);a.run("go('salao')");assert.equal(a.w.document.querySelector('#main img'),null);
}finally{a.close()}});

test('nome hostil vindo de XML continua texto após importar e abrir estoque',async()=>{const a=app();try{
 const payload='<img src=x onerror=window.__xss=1>',xml=require('node:fs').readFileSync('Fecho_ERP_v10_17.html','utf8').match(/const SAMPLE=`([\s\S]*?)`;/)[1].replace('<xProd>Cerveja IPA 500ml</xProd>','<xProd>&lt;img src=x onerror=window.__xss=1&gt;</xProd>');await a.w.nfeFiles([{text:async()=>xml}]);a.w.nfeApply();a.run("go('prod');S.px.tab='ins';render()");
 assert.equal(a.w.document.querySelector('#main img'),null);assert(a.w.document.querySelector('#main').textContent.includes(payload));
}finally{a.close()}});
test('nota livre de passagem permanece texto ao abrir caixa e relatório',()=>{const a=app();try{
 const payload='<img src=x onerror=window.__xss=1>';a.run(`S.NT={de:${JSON.stringify(payload)},obs:${JSON.stringify(payload)}};S.cur=0;openCaixa()`);
 assert.equal(a.w.document.querySelector('#mb img'),null);assert(a.w.document.querySelector('#mb').textContent.includes(payload));a.w.closeM();
 a.run(`S.SS[0].rec={ab:[],fund:100,din:0,pix:0,cartao:0,fiado:0,sang:0,sup:0,he:0,heN:0,esp:0,cont:0,cofre:0,left:0,nt:${JSON.stringify(payload)}};rpt(S.SS[0].id)`);
 assert.equal(a.w.document.querySelector('#mb img'),null);assert(a.w.document.querySelector('#mb').textContent.includes(payload));
}finally{a.close()}});

test('navegação usa botões nativos e cards de produto são acionáveis por teclado',()=>{const a=app();try{
 a.run("go('salao')");
 const nav=a.w.document.querySelector('#nav-serve');assert(nav);assert.equal(nav.tagName,'BUTTON');assert.equal(nav.type,'button');assert.equal(nav.tabIndex,0);nav.focus();assert.equal(a.w.document.activeElement,nav);
 const product=a.w.document.querySelector('#cat .prod');assert(product);assert(product.hasAttribute('tabindex'));assert.equal(product.getAttribute('role'),'button');
 const before=a.run('cmd().i.find(x=>x.p==1).q');product.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));assert.equal(a.run('cmd().i.find(x=>x.p==1).q'),before+1);
}finally{a.close()}});

test('conferência vazia apresenta percentual válido',()=>{const a=app();try{
 a.run("S.TU=[];go('conf')");assert.match(a.w.document.querySelector('#main').textContent,/0%|sem turnos/i);assert.doesNotMatch(a.w.document.querySelector('#main').textContent,/NaN|Infinity/);
}finally{a.close()}});

test('modal recebe semântica de diálogo, foco e restaura o foco ao fechar',()=>{const a=app();try{
 const trigger=a.w.document.querySelector('#nav-serve');trigger.focus();a.w.modal('<h3>Teste</h3><button id="inside">Ok</button>');
 const dialog=a.w.document.querySelector('#mod > div');assert.equal(dialog.getAttribute('role'),'dialog');assert.equal(dialog.getAttribute('aria-modal'),'true');assert.equal(a.w.document.activeElement.id,'inside');
 a.w.closeM();assert.equal(a.w.document.activeElement,trigger);
}finally{a.close()}});
test('foco atravessa modal de fechamento seguido imediatamente por relatório',()=>{const a=app();try{
 a.run("document.querySelector('#main').innerHTML='<button id=\"trigger\">Abrir fechamento</button>'");const trigger=a.w.document.querySelector('#trigger');trigger.focus();
 a.w.modal('<h3>Fechar caixa</h3><button>Confirmar</button>');a.run("render();modal('<h3>Relatório de passagem</h3><button>Fechar</button>')");
 assert.equal(a.w.document.querySelector('.wrap').inert,true);a.w.closeM();assert.equal(a.w.document.querySelector('#mod').style.display,'none');assert.equal(a.w.document.activeElement,a.w.document.querySelector('#main h2'));
}finally{a.close()}});

