const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
const saved=a=>a.run('JSON.stringify([S.P,S.SL,S.HD,S.AUD])');
function check(name,fn){test('Preços: '+name,()=>{const a=app();try{fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}})}
check('aplicar não inventa data para venda legada e preserva preço capturável',a=>{
 a.run("S.SL=[{id:'LEGACY',it:[[2,1]],pay:{pix:16},sv:0,d:0}]");
 a.w.MENU_SIM.select(2);a.w.MENU_SIM.update({price:20});a.w.MENU_SIM.apply('base',true);
 assert.equal(a.run('S.SL[0].snapshot.items[0].u'),16);assert.equal(a.run('S.SL[0].date'),undefined);assert.equal(a.run('P(2).p'),20);
});
check('falha de auditoria reverte preço e congelamento das bases',a=>{
 a.run("S.SL=[{id:'LEGACY',it:[[2,1]],pay:{pix:16},sv:0,d:0}]");a.w.MENU_SIM.select(2);a.w.MENU_SIM.update({price:20});const before=saved(a);
 a.run("log=()=>{S.AUD.push({n:'parcial'});throw Error('Auditoria indisponível')}");
 assert.throws(()=>a.w.MENU_SIM.apply('base',true),/Auditoria/);assert.equal(saved(a),before);
});
check('cancelar prévia revoga confirmação antiga e clique repetido não reaplica',a=>{
 a.w.MENU_SIM.select(2);a.w.MENU_SIM.update({price:20});a.w.MENU_SIM.requestApply();a.w.closeM();const before=saved(a);
 assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(saved(a),before);
 a.w.MENU_SIM.requestApply();assert(a.w.MENU_SIM.applyUI('base'));const after=saved(a);assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(saved(a),after);
});
check('mudança de produto ou cenário invalida preço conferido',a=>{
 a.w.MENU_SIM.select(2);a.w.MENU_SIM.update({price:20});a.w.MENU_SIM.requestApply();a.run('P(2).p=25');const before=saved(a);
 assert.equal(a.w.MENU_SIM.applyUI('base'),false);assert.equal(saved(a),before);assert.match(a.w.document.getElementById('mod').textContent,/mud|atualiz|refaça/i);
});
check('zero pode ser simulado mas não aplicado como preço de venda',a=>{
 a.w.MENU_SIM.select(2);a.w.MENU_SIM.update({price:0});const before=saved(a);assert.throws(()=>a.w.MENU_SIM.apply('base',true),/maior|zero/i);assert.equal(saved(a),before);
});
check('horário de prévia e rascunho não mudam preço de PDV nem regra vigente',a=>{
 a.w.go('hh');const before=a.run('JSON.stringify([S.P,S.HH,S.SL,S.HHh])');
 const hour=a.w.document.getElementById('hh-preview-hour');assert(hour,'seletor isolado de prévia');hour.value='18';hour.dispatchEvent(new a.w.Event('change',{bubbles:true}));
 const discount=a.w.document.getElementById('hh-off-1');assert(discount);discount.value='25';discount.dispatchEvent(new a.w.Event('change',{bubbles:true}));
 assert.equal(a.run('JSON.stringify([S.P,S.HH,S.SL,S.HHh])'),before);assert.match(a.w.document.getElementById('main').textContent,/12[,.]00/);
});
check('prévia compara menor preço sem acumular promoções e respeita vigência',a=>{
 const rules=[{id:1,cat:'Bar',ini:17,fim:20,off:20,on:1,from:'2026-10-24',until:'2026-10-24'},{id:2,cat:'Bar',ini:18,fim:22,off:25,on:1}];
 const p=a.w.PriceSchedule;assert(p,'motor de prévia');
 assert.equal(p.preview(rules,18,'2026-10-24').find(r=>r.id===2).scenario,12);
 assert.equal(p.preview([rules[0]],18,'2026-10-25').find(r=>r.id===2).scenario,16);
 a.run('P(2).o=10');assert.equal(p.preview(rules,18,'2026-10-24').find(r=>r.id===2).scenario,10);
 assert.equal(p.preview([{id:3,cat:'Todos',ini:0,fim:24,off:50,on:1}],18,'2026-10-24').find(r=>r.id===6).scenario,8);
});
check('regra inválida não é corrigida silenciosamente nem gravada',a=>{
 const p=a.w.PriceSchedule;assert(p,'motor de prévia');const before=saved(a);
 for(const patch of [{ini:20,fim:17},{off:-1},{off:61},{ini:17.5},{from:'2026-02-30'},{from:'2026-10-25',until:'2026-10-24'}])assert.throws(()=>p.preview([{id:1,cat:'Bar',ini:17,fim:20,off:20,on:1,...patch}],18,'2026-10-24'));
 assert.equal(saved(a),before);
});
check('aplicação por horário é revisada, auditável, idempotente e não redatada',a=>{
 const p=a.w.PriceSchedule;assert(p,'motor de prévia');a.run("S.SL=[{id:'LEGACY',it:[[2,1]],pay:{pix:16},sv:0,d:0}]");
 p.edit();p.setClock('simulation',18);const before=saved(a);p.review();assert.equal(saved(a),before);assert(p.confirm());
 assert.equal(a.run('P(2).o'),12.8);assert.equal(a.run('S.SL[0].snapshot.items[0].u'),16);assert.equal(a.run('S.SL[0].date'),undefined);
 const after=saved(a);assert.equal(p.confirm(),false);assert.equal(saved(a),after);a.w.go('salao');assert.match(a.w.document.getElementById('price-clock-banner').textContent,/18h|simulad/i);
});
check('cancelamento, cenário alterado e perfil sem permissão não aplicam regras',a=>{
 const p=a.w.PriceSchedule;assert(p,'motor de prévia');p.edit();p.setClock('simulation',18);p.review();a.w.closeM();const before=saved(a);assert.equal(p.confirm(),false);assert.equal(saved(a),before);
 p.review();a.run('P(2).p=19');const changed=saved(a);assert.equal(p.confirm(),false);assert.equal(saved(a),changed);
 a.run("S.role='Garçom'");assert.equal(p.review(),false);assert.equal(saved(a),changed);
});
check('falha de auditoria desfaz horário, regras, preços e snapshots',a=>{
 const p=a.w.PriceSchedule;assert(p,'motor de prévia');p.edit();p.setClock('simulation',18);p.review();const before=a.run('JSON.stringify([S.P,S.HH,S.HHh,S.HHclock,S.SL,S.HD,S.AUD])');
 a.run("log=()=>{throw Error('Auditoria indisponível')}");assert.equal(p.confirm(),false);assert.equal(a.run('JSON.stringify([S.P,S.HH,S.HHh,S.HHclock,S.SL,S.HD,S.AUD])'),before);assert.match(a.w.document.getElementById('mod').textContent,/Auditoria/);
});
check('reiniciar e carregar legado não conservam relógio simulado da sessão anterior',a=>{
 const p=a.w.PriceSchedule;assert(p);p.edit();p.setClock('simulation',18);p.review();p.confirm();assert.equal(a.run('P(2).o'),12.8);
 a.w.demoReset();assert.equal(a.run('P(2).o'),undefined);assert.equal(a.w.document.getElementById('price-clock-banner'),null);
 const legacy=a.run('JSON.stringify(S)');p.edit();p.setClock('simulation',18);p.review();p.confirm();a.w.demoLoad(legacy);assert.equal(a.run('P(2).o'),undefined);assert.equal(a.w.document.getElementById('price-clock-banner'),null);
});
check('cenário com regra malformada é recusado antes de trocar qualquer dado',a=>{
 const data=JSON.parse(a.run('JSON.stringify(S)'));data.HH[0].off=-20;const before=a.run('JSON.stringify(S)');assert.equal(a.w.demoLoad(JSON.stringify(data)),false);assert.equal(a.run('JSON.stringify(S)'),before);
});
check('editar regra mantém foco no controle e contexto de rolagem',a=>{
 a.w.go('hh');const input=a.w.document.getElementById('hh-off-1');input.focus();input.value='25';a.w.document.getElementById('main').scrollTop=240;input.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(a.w.document.activeElement.id,'hh-off-1');assert.equal(a.w.document.getElementById('main').scrollTop,240);
});
check('praça, vigência e ativação mantêm foco ao editar por teclado',a=>{
 a.w.go('hh');for(const [id,value] of [['hh-cat-1','Todos'],['hh-from-1','2026-10-24'],['hh-until-1','2026-10-25'],['hh-on-1',false]]){const input=a.w.document.getElementById(id);assert(input,'controle identificado '+id);input.focus();if(typeof value==='boolean')input.checked=value;else input.value=value;input.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(a.w.document.activeElement.id,id)}
});
check('mudança no blur não substitui campos que participam da sequência Tab',a=>{
 a.w.go('hh');const input=a.w.document.getElementById('hh-off-1'),next=a.w.document.getElementById('hh-from-1');input.focus();input.value='25';input.blur();input.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(input.isConnected,true);assert.equal(a.w.document.getElementById('hh-off-1'),input);assert.equal(a.w.document.getElementById('hh-from-1'),next);
});
