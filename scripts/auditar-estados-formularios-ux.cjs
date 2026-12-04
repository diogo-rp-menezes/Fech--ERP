/* Matriz finita de estados funcionais. DOM/JSDOM; não é revisão visual. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');process.chdir(root);
const {app}=require('../tests/harness.cjs');
const artifactHash=()=>crypto.createHash('sha256').update(fs.readFileSync('Fecho_ERP_v10_17.html')).digest('hex'),initialSha256=artifactHash(),startedAt=new Date().toISOString();
const cases=[
 {id:'produto',route:'produtos',open:"Catalog.open('product',2)",fill:{d_n:'Produto auditado'},invalid:['d_k','-1'],stage:'Catalog.save()',button:'Catalog.save()'},
 {id:'cliente',route:'clientes',open:"Catalog.open('client',31)",fill:{d_n:'Cliente auditado'},invalid:['d_l','-1'],stage:'Catalog.save()',button:'Catalog.save()'},
 {id:'fornecedor',route:'fornec',open:"Catalog.open('supplier',1)",fill:{d_n:'Fornecedor auditado'},invalid:['d_prazo','1.5'],stage:'Catalog.save()',button:'Catalog.save()'},
 {id:'novo-produto',route:'produtos',open:"Catalog.open('product')",fill:{d_n:'Produto novo auditado',d_cod:'AUD-NOVO-2026',d_p:'19.90',d_k:'4.25'},invalid:['d_k','-1'],stage:'Catalog.save()',button:'Catalog.save()'},
 {id:'novo-cliente',route:'clientes',open:"Catalog.open('client')",fill:{d_n:'Cliente novo auditado',d_cpf:'12345678909',d_l:'75'},invalid:['d_l','-1'],stage:'Catalog.save()',button:'Catalog.save()'},
 {id:'novo-fornecedor',route:'fornec',open:"Catalog.open('supplier')",fill:{d_n:'Fornecedor novo auditado',d_cnpj:'04252011000110',d_prazo:'15'},invalid:['d_prazo','1.5'],stage:'Catalog.save()',button:'Catalog.save()'},
 {id:'empresa',route:'empresa',open:'EMP.edit()',fill:{x_n:'Empresa auditada'},invalid:['x_cnpj','123'],stage:'EMP.save()',button:'EMP.save()'},
 {id:'equipe',route:'equipe',open:'eq()',fill:{'team-name':'Colaborador da auditoria'},invalid:['team-name',''],stage:'Team.save()',button:'Team.save()'},
 {id:'planejar-op',route:'prod',open:'PX.op()',fill:{'sj-lots':'2'},invalid:['sj-lots','0'],stage:'PX.opSave()',button:'PX.opSave()',confirm:'StockJourney.confirmOrder()'},
 {id:'ficha',route:'prod',open:'PX.ft(1)',fill:{x_n:'Ficha auditada'},invalid:['x_rend','0'],stage:'PX.ftSave()',button:'PX.ftSave()'},
 {id:'perda',route:'prod',open:'PX.pe()',fill:{x_ref:'I1',x_q:'1',x_mot:'Quebra / avaria',x_obs:'Perda conferida nesta auditoria isolada'},invalid:['x_q','0'],stage:'PX.peSave()',button:'PX.peSave()',confirm:'StockOperations.confirmLoss()'},
 {id:'insumo',route:'prod',open:'PX.ins(1)',fill:{x_n:'Insumo auditado'},invalid:['x_s',''],stage:'PX.insSave()',button:'PX.insSave()'},
 {id:'reserva',route:'resv',open:"Reservations.open('rv')",fill:{f_n:'Grupo da auditoria',f_pax:'2',f_h:'21:00'},invalid:['f_pax','1.5'],stage:'Reservations.save()',button:'saveF()'},
 {id:'espera',route:'resv',open:"Reservations.open('wl')",fill:{f_n:'Grupo em espera',f_pax:'2'},invalid:['f_pax','0'],stage:'Reservations.save()',button:'saveF()'},
 {id:'parametros-delivery',route:'deliv',open:'Delivery.parameters()',fill:{'delivery-com':'5'},invalid:['delivery-com','-1'],stage:'Delivery.saveParameters()',button:'Delivery.saveParameters()'},
 {id:'movimento-caixa',route:'caixa',open:'Cash.move()',fill:{mt:'Suprimento',mvv:'1',mm:'Troco conferido nesta auditoria isolada'},invalid:['mvv','-1'],stage:'Cash.submitMove()',button:'Cash.submitMove()'},
 {id:'fechar-caixa',route:'caixa',open:'Cash.openClose("turno")',fill:{xmo:'150',xfd:'100',xob:'Passagem conferida nesta auditoria'},invalid:['xmo','-1'],stage:'Cash.submitClose()',button:'ccConfirm()',confirm:'Cash.submitClose()'},
 {id:'abrir-caixa',route:'caixa',prepare:'Cash.openClose("turno");document.getElementById("xmo").value="150";document.getElementById("xfd").value="100";Cash.submitClose();Cash.submitClose()',open:'Cash.openShift()',fill:{xfu:'100',xci:true},invalid:['xfu','-1'],stage:'Cash.submitOpen()',button:'opConfirm()'},
 {id:'receber-fiado',route:'fiado',open:'Fiado.prompt(30)',fill:{fi_value:'1',fi_note:'Comprovante conferido na auditoria'},invalid:['fi_value','-1'],stage:'Fiado.receiveUI(30)',button:'Fiado.receiveUI(30)',confirm:'Fiado.confirmUI()'},
 {id:'resolver-conciliacao',route:'conc',prepare:'RECON.demo()',open:'RECON.edit("PIX-DEMO-CONC-1")',fill:{rc_action:'adjust',rc_reason:'Comprovante conferido nesta auditoria'},invalid:['rc_reason','curto'],stage:'RECON.saveResolution("PIX-DEMO-CONC-1")',button:'RECON.saveResolution("PIX-DEMO-CONC-1")'},
 {id:'tarifa-conciliacao',route:'conc',prepare:'RECON.demo()',open:'RECON.feeDialog("PIX-DEMO-CONC-1")',fill:{rc_fee:'0.15',rc_reason:'Tarifa conferida nesta auditoria'},invalid:['rc_fee','-1'],stage:'RECON.saveFee("PIX-DEMO-CONC-1")',button:'RECON.saveFee("PIX-DEMO-CONC-1")'},
 {id:'taxas-inline',route:'taxas',inline:true,field:'finance-tax-pix',valid:'1.23',invalidValue:'21'},
 {id:'fixas-inline',route:'fixas',inline:true,field:'finance-fixed-0',valid:'123.45',invalidValue:'-1'}
];
const keys=['P','FX','CL','FO','emp','EQ','RT','OP','FT','IN','PE','RV','WL','DX','DL','C','K','KH','SS','TU','MOV','din','cur','FI','FiadoReceipts','CO','LC','cz','AUD','teamHistory','stockReceipts','productionBatches','inventoryEvidence','attendance','NFI','FiscalSuggestions','TX','X','SL','HD'];
function inspect(c,phase){
 const a=app(),el=id=>a.w.document.getElementById(id),snapshot=()=>a.run('JSON.stringify('+JSON.stringify(keys)+'.map(k=>S[k]))');
 const row={id:c.id,phase,passed:false};
 try{
  a.w.setRole('Gerente');assert.equal(a.w.go(c.route),true);if(c.prepare){a.run(c.prepare);row.prepare=c.prepare}
  const beforeOpen=snapshot();if(!c.inline)a.run(c.open);
  assert.equal(snapshot(),beforeOpen,'abrir não altera fontes de negócio');
  const fill=()=>{for(const [id,value]of Object.entries(c.fill||{})){assert(el(id),'campo '+id);if(typeof value==='boolean')el(id).checked=value;else el(id).value=value}};
  const stage=(requireButton=false)=>{const button=[...el('mb').querySelectorAll('button[onclick]')].find(n=>n.getAttribute('onclick')===c.button);if(requireButton)assert(button,'ação de salvar/revisar disponível no formulário');button?.focus();return a.run(c.stage)};
  const finish=()=>{const result=stage(true);assert.notEqual(result,false,'entrada válida chega à gravação/revisão');if(c.confirm)assert.notEqual(a.run(c.confirm),false,'revisão válida confirma')};
  const inlineChange=value=>{const field=el(c.field);assert(field);field.focus();field.value=value;field.dispatchEvent(new a.w.Event('change',{bubbles:true}))};
  if(c.inline){
   if(phase==='open')assert(el(c.field),'campo inline');
   if(phase==='invalid-recover'){const before=snapshot();inlineChange(c.invalidValue);assert.equal(snapshot(),before,'inválido não altera fontes');inlineChange(c.valid);assert.notEqual(snapshot(),before,'correção válida aplica premissa')}
   if(phase==='permission'){a.run("S.role='Painel TV'");const before=snapshot();inlineChange(c.valid);assert.equal(snapshot(),before,'perfil não altera premissa')}
   if(phase==='save-repeat'){inlineChange(c.valid);const value=a.run(c.id==='taxas-inline'?'S.TX.pix':'Object.values(S.X.fx)[0]');inlineChange(c.valid);assert.equal(a.run(c.id==='taxas-inline'?'S.TX.pix':'Object.values(S.X.fx)[0]'),value,'reaplicar mantém mesmo valor');row.note='Premissa aplicada ao change; não é confirmação com token. Auditoria pode registrar a reaplicação.'}
  }else{
   assert.equal(el('mod').style.display,'flex','formulário aberto');fill();
   if(phase==='open')assert.equal(snapshot(),beforeOpen,'editar rascunho não altera fonte');
   if(['cancel','escape','reset','load','permission'].includes(phase)){
    if(phase==='cancel')a.w.closeM();
    if(phase==='escape')a.w.document.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    if(phase==='reset')a.w.demoReset();
    if(phase==='load')assert.notEqual(a.w.demoLoad(a.run('JSON.stringify(S)')),false,'carga válida');
    if(phase==='permission')a.run("S.role='Painel TV'");
    const before=snapshot();row.result=stage();assert.equal(snapshot(),before,'ação antiga/sem perfil não altera fontes');assert.equal(row.result,false,'ação antiga/sem perfil recusada');
    if(['cancel','escape'].includes(phase))assert.equal(el('mod').style.display,'none','ação cancelada não reabre revisão');
   }
   if(phase==='invalid-recover'){
    const [id,value]=c.invalid,field=el(id),validValue=field.value,before=snapshot();field.value=value;row.invalidResult=stage(true);row.invalidFocus=a.w.document.activeElement.id||a.w.document.activeElement.tagName;
    assert.equal(row.invalidResult,false,'inválido recusado');assert.equal(snapshot(),before,'inválido conserva fontes');assert.equal(el('mod').style.display,'flex','inválido conserva formulário');assert.equal(row.invalidFocus,id,'foco no campo inválido representativo');
    el(id).value=validValue;finish();assert.notEqual(snapshot(),before,'corrigir e confirmar grava');
   }
   if(phase==='save-repeat'){const before=snapshot();finish();assert.notEqual(snapshot(),before,'gravação válida tem efeito');const after=snapshot(),result=a.run(c.confirm||c.stage);assert.equal(result,false,'repetição é recusada');assert.equal(snapshot(),after,'repetição não duplica efeito');if(c.confirm)row.note='Repete a confirmação final; não repete toda a cadeia de revisão.'}
  }
  assert.deepEqual(a.errors,[],'sem erro JavaScript');row.passed=true;
 }catch(error){row.error=error.message;row.javascriptErrors=a.errors.map(e=>e.message)}finally{a.close()}
 return row;
}
if(process.argv[2]==='--child'){
 const c=cases.find(c=>c.id===process.argv[3]);assert(c,'caso conhecido');const phases=c.inline?['open','invalid-recover','permission','save-repeat']:['open','cancel','escape','reset','load','permission','invalid-recover','save-repeat'];
 const rows=phases.map(phase=>{const result=inspect(c,phase);global.gc?.();return result});
 process.stdout.write(JSON.stringify({id:c.id,route:c.route,open:c.open||null,inline:!!c.inline,notApplicable:c.inline?['cancel','escape','reset de pedido','carga de pedido']:[],rows}));
}else{
 const results=[];for(const c of cases){const run=spawnSync(process.execPath,['--max-old-space-size=512','--max-semi-space-size=8','--expose-gc',__filename,'--child',c.id],{cwd:root,encoding:'utf8',timeout:60000,maxBuffer:2e6});if(run.status!==0){results.push({id:c.id,processError:run.error?.message||run.stderr||'exit '+run.status});continue}try{results.push(JSON.parse(run.stdout))}catch(error){results.push({id:c.id,processError:error.message,output:run.stdout.slice(0,400)})}}
 const rows=results.flatMap(r=>r.rows||[]),sha256=artifactHash(),inputsUnchanged=sha256===initialSha256,failures=[...results.filter(r=>r.processError),...rows.filter(r=>!r.passed)];if(!inputsUnchanged)failures.push({id:'artifact',error:'HTML mudou durante a auditoria'});
 const result={startedAt,at:new Date().toISOString(),initialSha256,sha256,inputsUnchanged,scope:'21 casos modais (incluindo criação/edição dos três cadastros, fechamento e abertura de turno) e 2 páginas inline, estados finitos de entradas representativas no Gerente e recusa de chamada antiga com Painel TV. Pureza de abertura medida depois de navegar e preparar a contraparte demonstrativa quando indicada. Não cobre todos os campos/combinações/perfis, descoberta, validação visual, teclado nativo ou homologação.',cases:results,attempts:rows.length,passed:rows.filter(r=>r.passed).length,failures};
 const output='.superpowers/sdd/plano-de-ataque-ux-2026-10-23/auditoria-estados-formularios-atual.json',before='.superpowers/sdd/plano-de-ataque-ux-2026-10-23/auditoria-estados-formularios-inicial.json';if(fs.existsSync(output)&&!fs.existsSync(before))fs.copyFileSync(output,before);
 fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({cases:results.length,attempts:result.attempts,passed:result.passed,inputsUnchanged,failures},null,2));process.exitCode=failures.length?1:0;
}
