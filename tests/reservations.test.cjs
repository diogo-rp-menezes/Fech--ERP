const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
const el=(a,id)=>a.w.document.getElementById(id),saved=a=>a.run('JSON.stringify([S.RV,S.WL,S.C,S.tableCapacity,S.attendance,S.AUD])');
function check(name,fn){test('Reservas: '+name,()=>{const a=app();try{fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}})}
check('sentar exige conferência e não escolhe automaticamente mesa sem capacidade',a=>{
 const before=saved(a);a.w.rvSeat('rv',1);assert.equal(saved(a),before);assert.match(el(a,'mod').textContent,/capacidade|lotação/i);
});
check('grupos fracionários e hora impossível não são cadastrados',a=>{
 a.w.rvNew();el(a,'f_n').value='Grupo teste';el(a,'f_pax').value='1.5';el(a,'f_h').value='99:99';const before=saved(a);a.w.saveF();assert.equal(saved(a),before);assert.match(el(a,'mod').textContent,/inteiro|horário|pessoas/i);
});
check('mesa com capacidade menor ou já ocupada não recebe o grupo',a=>{
 const R=a.w.Reservations;assert(R,'fluxo revisado');a.run('S.tableCapacity={12:4};S.C=S.C.filter(c=>c.t!==12)');const before=saved(a);a.w.rvSeat('rv',1);assert.equal(saved(a),before);assert.equal(el(a,'resv-confirm-seat'),null);
 a.run('S.tableCapacity[12]=8;S.C.push({id:999,t:12,i:[],d:0,sv:0})');const occupied=saved(a);a.w.rvSeat('rv',1);assert.equal(saved(a),occupied);assert.equal(el(a,'resv-confirm-seat'),null);
});
check('confirmar assento vincula comanda e grupo uma vez e conserva evidência',a=>{
 const R=a.w.Reservations;assert(R);a.run('S.tableCapacity={12:8};S.C=S.C.filter(c=>c.t!==12)');a.w.rvSeat('rv',1);assert(el(a,'resv-confirm-seat'));el(a,'resv-legacy-date').checked=true;
 const n=a.run('S.C.length');assert(R.confirmSeat());assert.equal(a.run('S.C.length'),n+1);assert.equal(a.run('S.RV[0].st'),'Sentada');assert.equal(a.run('S.C.at(-1).reservation.id'),1);assert.equal(a.run('S.C.at(-1).reservation.pax'),6);assert.equal(a.run('S.RV[0].commandId'),a.run('S.C.at(-1).id'));
 const after=saved(a);assert.equal(R.confirmSeat(),false);assert.equal(a.w.rvSeat('rv',1),false);assert.equal(saved(a),after);
});
check('fila sentada sai da fila ativa mas mantém vínculo e histórico do grupo',a=>{
 const R=a.w.Reservations;assert(R);a.run('S.tableCapacity={12:4};S.C=S.C.filter(c=>c.t!==12)');a.w.rvSeat('wl',1);assert(R.confirmSeat());assert.equal(a.run('S.WL.some(w=>w.id===1)'),false);assert.equal(a.run('S.attendance.at(-1).source'),'wl');assert.equal(a.run('S.C.at(-1).reservation.name'),'Patrícia');
});
check('cancelar e mudar ocupação após a prévia revogam o assento',a=>{
 const R=a.w.Reservations;assert(R);a.run('S.tableCapacity={12:8};S.C=S.C.filter(c=>c.t!==12)');a.w.rvSeat('wl',1);a.w.closeM();const before=saved(a);assert.equal(R.confirmSeat(),false);assert.equal(saved(a),before);
 a.w.rvSeat('wl',1);a.run('S.C.push({id:999,t:12,i:[],d:0,sv:0})');const changed=saved(a);assert.equal(R.confirmSeat(),false);assert.equal(saved(a),changed);
});
check('falha de auditoria desfaz assento, contador de comanda e histórico',a=>{
 const R=a.w.Reservations;assert(R);a.run('S.tableCapacity={12:8};S.C=S.C.filter(c=>c.t!==12)');a.w.rvSeat('wl',1);const before=saved(a),next=a.run('nid');a.run("log=()=>{throw Error('Auditoria indisponível')}");assert.equal(R.confirmSeat(),false);assert.equal(saved(a),before);assert.equal(a.run('nid'),next);
});
check('perfil não autorizado não cadastra nem altera estado e reserva sentada não vira no-show',a=>{
 const R=a.w.Reservations;assert(R);a.run("S.role='Músico'");const before=saved(a);assert.equal(a.w.rvNew(),false);assert.equal(a.w.rvSeat('rv',1),false);assert.equal(a.w.rvNs(1),false);assert.equal(saved(a),before);
 a.run("S.role='Gerente';S.RV[0].st='Sentada'");const seated=saved(a);assert.equal(a.w.rvNs(1),false);assert.equal(saved(a),seated);
});
check('sem reservas a tela não calcula percentual fictício nem perde os estados vazios',a=>{
 a.run('S.RV=[];S.WL=[]');a.w.go('resv');assert.match(el(a,'main').textContent,/Sem reservas|Nenhuma reserva/);assert.doesNotMatch(el(a,'main').textContent,/NaN|Infinity/);assert.match(el(a,'main').textContent,/Fila vazia/);
});
check('novo grupo após retirar a fila recebe identidade diferente do histórico',a=>{
 const R=a.w.Reservations;assert(R);a.run("S.WL=[{id:1,n:'Primeiro',pax:2,t:Date.now()}];S.tableCapacity={12:4};S.C=S.C.filter(c=>c.t!==12)");a.w.rvSeat('wl',1);R.confirmSeat();a.w.wlNew();el(a,'f_n').value='Segundo';el(a,'f_pax').value='2';a.w.saveF();assert.equal(a.run('S.WL[0].id'),2);
});
check('formulário de reserva não intercepta salvamento posterior de outro cadastro',a=>{
 a.w.rvNew();a.w.closeM();a.w.cli(31);el(a,'f_n').value='Cliente após cancelar reserva';a.w.saveF();assert.equal(a.run('CL(31).n'),'Cliente após cancelar reserva');
});
check('capacidade desconhecida não substitui capacidade de grupo sentado',a=>{
 const R=a.w.Reservations;assert(R);a.run("S.tableCapacity={12:8};S.C.push({id:999,t:12,i:[],reservation:{pax:6}})");R.capacity();el(a,'resv-cap-12').value='';const before=saved(a);assert.equal(R.saveCapacity(),false);assert.equal(saved(a),before);
});
check('cadastro datado, edição e cancelamento mantêm busca e trilha do grupo',a=>{
 const R=a.w.Reservations;assert(R);a.w.rvNew();el(a,'f_n').value='Grupo Aurora';el(a,'f_pax').value='4';el(a,'f_date').value=a.w.Sales.today();el(a,'f_h').value='21:30';assert(a.w.saveF());const id=a.run('S.RV.at(-1).id');
 a.w.go('resv');R.search('Aurora');R.open('rv',id);el(a,'f_pax').value='5';assert(a.w.saveF());assert.equal(el(a,'resv-query').value,'Aurora');assert.equal(a.run('S.RV.at(-1).pax'),5);
 R.status('rv',id,'Cancelada');el(a,'resv-reason').value='Cliente desistiu';assert(R.confirmStatus());assert.equal(a.run('S.RV.at(-1).st'),'Cancelada');assert.equal(a.run('S.attendance.at(-1).reason'),'Cliente desistiu');
});
check('carga legada não herda capacidade ou assentos de outro cenário',a=>{
 const legacy=a.run('JSON.stringify(S)');a.run("S.tableCapacity={12:8};S.attendance=[{source:'wl',sourceId:1,action:'seated'}]");a.w.demoLoad(legacy);assert.deepEqual(JSON.parse(a.run('JSON.stringify(S.tableCapacity||{})')),{});assert.equal(a.run('(S.attendance||[]).length'),0);
});
check('carga com grupo ou capacidade inválidos é recusada sem trocar cenário',a=>{
 for(const mutate of [d=>d.RV[0].pax=1.5,d=>d.RV[0].h='29:99',d=>d.tableCapacity={12:-4}]){const data=JSON.parse(a.run('JSON.stringify(S)'));mutate(data);const before=a.run('JSON.stringify(S)');assert.equal(a.w.demoLoad(JSON.stringify(data)),false);assert.equal(a.run('JSON.stringify(S)'),before)}
});
check('abrir atendimento mostra grupo e pessoas no PDV inclusive após transferência',a=>{
 const R=a.w.Reservations;a.run('S.tableCapacity={12:8};S.C=S.C.filter(c=>c.t!==12)');a.w.rvSeat('rv',1);el(a,'resv-legacy-date').checked=true;R.confirmSeat();const id=a.run('S.RV[0].commandId');assert(R.attend(id));assert.match(el(a,'main').textContent,/Família Almeida.*6 pessoas/);assert.equal(a.run('S.posUi.mode'),'ticket');
 a.w.POS.transfer();el(a,'tt').value=11;a.w.POS.confirmTransfer();a.w.go('resv');assert(R.attend(id));assert.equal(a.run('S.t'),11);assert.match(el(a,'main').textContent,/Família Almeida.*6 pessoas/);
});
check('grupo encerrado consulta venda ou cancelamento sem abrir outra comanda',a=>{
 const R=a.w.Reservations;a.run("S.attendance=[{source:'rv',sourceId:1,action:'seated',commandId:999,name:'Família Almeida',pax:6,at:Date.now()}];S.SL.push({id:999,it:[[2,1]],pay:{pix:16},sv:0,d:0});S.posVoids=[{cid:998,reason:'Grupo desistiu antes do envio'}]");const before=a.run('S.C.length');assert(R.attend(999));assert.match(el(a,'mod').textContent,/16[,.]00/);assert(R.attend(998));assert.match(el(a,'mod').textContent,/Grupo desistiu/);assert.equal(a.run('S.C.length'),before);
});
check('erro após cancelar formulário permanece na página de reservas',a=>{a.w.go('resv');a.w.rvNew();a.w.closeM();assert.equal(a.w.rvNs(1),false);assert.equal(el(a,'resv-page-error').hidden,false);assert.match(el(a,'resv-page-error').textContent,/data/);});
check('filtros de data e busca mantêm identidade DOM e sequência de teclado no change',a=>{a.w.go('resv');const date=el(a,'resv-date'),query=el(a,'resv-query');date.focus();date.value='legacy';date.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(el(a,'resv-date'),date);assert.equal(a.w.document.activeElement,date);date.blur();date.value='all';date.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(el(a,'resv-date'),date);query.focus();query.value='Almeida';query.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(el(a,'resv-query'),query);assert.equal(a.w.document.activeElement,query);assert.match(el(a,'resv-results').textContent,/Família Almeida/);assert.doesNotMatch(el(a,'resv-results').textContent,/Juliana/);a.w.Reservations.clear();assert.equal(el(a,'resv-query'),query);assert.equal(query.value,'');assert.equal(date.value,'all');});
check('busca responde ao digitar sem recriar resultados no blur e perder o próximo clique',a=>{a.w.go('resv');const q=el(a,'resv-query');q.focus();q.value='Almeida';q.dispatchEvent(new a.w.Event('input',{bubbles:true}));assert.doesNotMatch(el(a,'resv-results').textContent,/Juliana/);const button=el(a,'resv-results').querySelector('button');q.blur();q.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(el(a,'resv-results').querySelector('button'),button);assert.equal(button.isConnected,true);});
