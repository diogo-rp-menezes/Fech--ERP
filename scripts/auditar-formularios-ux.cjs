/* Diagnóstico DOM de formulários nomeados. Não é auditoria visual ou de todos os estados. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{app}=require('../tests/harness.cjs');
process.chdir(path.resolve(__dirname,'..'));
const cases=[
 ['produto','produtos',"Catalog.open('product')"],['cliente','clientes',"Catalog.open('client')"],['fornecedor','fornec',"Catalog.open('supplier')"],
 ['empresa','empresa','EMP.edit()'],['equipe','equipe','eq()'],['planejar-op','prod','PX.op()'],['ficha','prod','PX.ft(1)'],['perda','prod','PX.pe()'],['insumo','prod','PX.ins()'],
 ['reserva','resv',"Reservations.open('rv')"],['espera','resv',"Reservations.open('wl')"],['parametros-delivery','deliv','Delivery.parameters()'],['movimento-caixa','caixa','Cash.move()'],['receber-fiado','fiado','Fiado.prompt(30)'],
 ['resolver-conciliacao','conc','RECON.demo();RECON.edit("PIX-DEMO-CONC-1")'],['tarifa-conciliacao','conc','RECON.demo();RECON.feeDialog("PIX-DEMO-CONC-1")'],
 ['taxas-inline','taxas',null,'page'],['fixas-inline','fixas',null,'page']
];
const results=[];
for(const [id,route,open,surface='modal']of cases){const a=app();try{a.w.setRole('Gerente');const accepted=a.w.go(route);if(open)a.run(open);const mod=a.w.document.getElementById('mod'),root=mod.style.display==='flex'?a.w.document.getElementById('mb'):a.w.document.getElementById('main'),opened=accepted!==false&&a.run('S.view')===route&&(surface==='page'?root.id==='main':root.id==='mb'),ids=new Set(),duplicates=[];
 const controls=[...root.querySelectorAll('input:not([type="hidden"]),select,textarea')].map(n=>{const name=n.getAttribute('aria-label')||n.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>a.w.document.getElementById(id)?.textContent||'').join(' ')||[...n.labels||[]].map(l=>l.textContent).join(' ');return{id:n.id||null,tag:n.tagName,type:n.type,name:name?.trim().replace(/\s+/g,' ')||null,disabled:n.disabled}});
 for(const node of root.querySelectorAll('[id]')){if(ids.has(node.id))duplicates.push(node.id);ids.add(node.id)}
 results.push({id,route,open,surface,opened,modal:root.id==='mb',title:root.querySelector('h1,h2,h3')?.textContent||null,fields:controls.length,unnamed:controls.filter(c=>!c.name),duplicateIds:duplicates,focusInside:root.contains(a.w.document.activeElement),errors:a.errors.map(e=>e.message)});
 }catch(e){results.push({id,route,open,error:e.message})}finally{a.close()}}
const out={at:new Date().toISOString(),sha256:crypto.createHash('sha256').update(fs.readFileSync('Fecho_ERP_v10_17.html')).digest('hex'),scope:'Diagnóstico de abertura, nomes/IDs e foco DOM de 16 formulários modais e 2 páginas com campos inline do Gerente. Conciliação prepara contraparte por ação demonstrativa antes de abrir. Não altera campos nem salva formulários; não comprova toda validação, teclado real ou aparência.',results};
fs.writeFileSync('.superpowers/sdd/plano-de-ataque-ux-2026-10-23/auditoria-formularios-atual.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({cases:results.length,modals:results.filter(r=>r.surface==='modal').length,pages:results.filter(r=>r.surface==='page').length,fields:results.reduce((n,r)=>n+(r.fields||0),0),issues:results.filter(r=>r.error||r.errors?.length||r.unnamed?.length||r.duplicateIds?.length||!r.opened||!r.focusInside)},null,2));
