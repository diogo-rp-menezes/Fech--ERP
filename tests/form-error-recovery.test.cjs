const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
const field=(a,id)=>a.w.document.getElementById(id);
const state=a=>a.run('JSON.stringify([S.EQ,S.teamHistory,S.RV,S.WL,S.attendance,S.DX,S.IN,S.FT,S.P,S.PE,S.productionBatches,S.din,S.MOV,S.LC,S.AUD])');
const cases=[
 {name:'Equipe',route:'equipe',open:'eq()',fill:{'team-name':'Colaborador recuperação'},invalid:['team-name',''],submit:'Team.save()',error:'team-error'},
 {name:'Perda',route:'prod',open:'PX.pe()',fill:{x_ref:'I1',x_q:'1',x_mot:'Quebra / avaria',x_obs:'Perda conferida para recuperação'},invalid:['x_q','0'],submit:'PX.peSave()',error:'stock-error',confirm:'StockOperations.confirmLoss()'},
 {name:'Reserva',route:'resv',open:"Reservations.open('rv')",fill:{f_n:'Grupo recuperação',f_pax:'2',f_h:'21:00'},invalid:['f_pax','1.5'],submit:'Reservations.save()',button:'saveF()',error:'resv-error'},
 {name:'Fila',route:'resv',open:"Reservations.open('wl')",fill:{f_n:'Grupo em espera',f_pax:'2'},invalid:['f_pax','0'],submit:'Reservations.save()',button:'saveF()',error:'resv-error'},
 {name:'Delivery',route:'deliv',open:'Delivery.parameters()',fill:{'delivery-com':'5'},invalid:['delivery-com','-1'],submit:'Delivery.saveParameters()',error:'delivery-error'},
 {name:'Caixa',route:'caixa',open:'Cash.move()',fill:{mt:'Suprimento',mvv:'1',mm:'Troco conferido para recuperação'},invalid:['mvv','-1'],submit:'Cash.submitMove()',error:'cash-dialog-error'}
];
function setup(c,fn){const a=app();try{a.w.setRole('Gerente');a.w.go(c.route);a.run(c.open);for(const [id,value]of Object.entries(c.fill))field(a,id).value=value;fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}}
for(const c of cases)test('Recuperação de erro — '+c.name+': foco, vínculo, rascunho e confirmação',()=>setup(c,a=>{
 const [id,invalid]=c.invalid,n=field(a,id),valid=n.value,before=state(a),draft=Object.fromEntries(Object.keys(c.fill).map(id=>[id,field(a,id).value]));
 n.value=invalid;
 [...field(a,'mb').querySelectorAll('button')].find(n=>n.getAttribute('onclick')===(c.button||c.submit)).focus();
 assert.equal(a.run(c.submit),false);assert.equal(state(a),before);assert.equal(a.w.document.activeElement,n);assert.equal(n.getAttribute('aria-invalid'),'true');assert.ok(n.getAttribute('aria-describedby').split(/\s+/).includes(c.error));assert.equal(field(a,c.error).hidden,false);
 for(const [key,value]of Object.entries(draft))if(key!==id)assert.equal(field(a,key).value,value);
 n.value=valid;n.dispatchEvent(new a.w.Event('input',{bubbles:true}));assert.notEqual(n.getAttribute('aria-invalid'),'true');assert.ok(!(n.getAttribute('aria-describedby')||'').split(/\s+/).includes(c.error));
 assert.equal(a.run(c.submit),true);if(c.confirm)assert.equal(a.run(c.confirm),true);assert.notEqual(state(a),before);const after=state(a);assert.equal(a.run(c.submit),false);assert.equal(state(a),after);
}));
const alternate=[
 {index:0,id:'team-name',value:a=>a.run('S.EQ[0].n')},
 {index:1,id:'x_obs',value:'curto'},
 {index:2,id:'f_n',value:''},
 {index:2,id:'f_date',value:'2000-01-01'},
 {index:2,id:'f_h',value:'25:00'},
 {index:3,id:'f_n',value:''},
 {index:4,id:'delivery-com',value:''},
 {index:4,id:'delivery-onl',value:''},
 {index:4,id:'delivery-onl',value:'-1'},
 {index:4,id:'delivery-onl',value:'2',extra:{'delivery-com':'99'}},
 {index:5,id:'mm',value:'curto'},
 {index:5,id:'mvv',value:a=>String(a.run('S.din')+1),extra:{mt:'Sangria'}}
];
for(const c of alternate)test('Recuperação contextual — '+cases[c.index].name+' / '+c.id+' / '+String(c.value),()=>setup(cases[c.index],a=>{
 for(const [id,value]of Object.entries(c.extra||{}))field(a,id).value=value;
 const n=field(a,c.id);n.value=typeof c.value==='function'?c.value(a):c.value;const before=state(a);
 assert.equal(a.run(cases[c.index].submit),false);assert.equal(state(a),before);assert.equal(a.w.document.activeElement,n);assert.equal(n.getAttribute('aria-invalid'),'true');assert.ok(n.getAttribute('aria-describedby').split(/\s+/).includes(cases[c.index].error));
}));
test('Recuperação: preserva ajuda prévia e transfere apenas a marca temporária de erro',()=>setup(cases[5],a=>{
 const value=field(a,'mvv'),reason=field(a,'mm');field(a,'mb').insertAdjacentHTML('beforeend','<p id="existing-help">Ajuda do valor</p>');value.setAttribute('aria-describedby','existing-help');value.setAttribute('aria-invalid','false');value.value='-1';const before=state(a);
 assert.equal(a.run(cases[5].submit),false);assert.equal(a.run(cases[5].submit),false);assert.equal(value.getAttribute('aria-describedby'),'existing-help cash-dialog-error');
 value.value='1';reason.value='curto';assert.equal(a.run(cases[5].submit),false);assert.equal(a.w.document.activeElement,reason);assert.equal(value.getAttribute('aria-describedby'),'existing-help');assert.equal(value.getAttribute('aria-invalid'),'false');assert.equal(state(a),before);
 reason.value='Motivo conferido para tentativa';reason.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(reason.hasAttribute('aria-invalid'),false);assert.equal(a.run(cases[5].submit),true);
}));
test('Recuperação: ação cancelada não marca campo oculto nem captura foco de outro diálogo',()=>{
 for(const c of cases)setup(c,a=>{a.w.closeM();a.w.modal('<h2>Outro diálogo</h2><button id="other-action">Continuar</button>');const button=field(a,'other-action');button.focus();const before=state(a);assert.equal(a.run(c.submit),false);assert.equal(state(a),before);assert.equal(a.w.document.activeElement,button);assert.equal(field(a,'mb').querySelector('[aria-invalid="true"]'),null)});
});
test('Recuperação: erro de permissão mantém resumo e não acusa um campo válido',()=>{
 for(const c of cases)setup(c,a=>{a.run("S.role='Painel TV'");const before=state(a);assert.equal(a.run(c.submit),false);assert.equal(state(a),before);assert.equal(field(a,c.error).hidden,false);assert.equal(a.w.document.activeElement,field(a,c.error));assert.equal(field(a,'mb').querySelector('[aria-invalid="true"]'),null)});
});
