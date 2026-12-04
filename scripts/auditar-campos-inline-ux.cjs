/* Inventário dos controles iniciais das rotas; não executa edição nem prova AX nativo. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{app}=require('../tests/harness.cjs');
process.chdir(path.resolve(__dirname,'..'));
const a=app(),results=[];
try{
 a.w.setRole('Gerente');
 const routes=[...a.run('NAV.map(n=>n[0])'),'ctb'];
 for(const route of routes){
  const start=a.errors.length,accepted=a.w.go(route),root=a.w.document.getElementById('main'),ids=new Set(),duplicates=[];
  const fields=[...root.querySelectorAll('input:not([type="hidden"]),select,textarea')].map(n=>{
   const aria=n.getAttribute('aria-label'),reference=n.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>a.w.document.getElementById(id)?.textContent||'').join(' '),label=[...n.labels||[]].map(l=>l.textContent).join(' '),fallback=['button','submit','reset'].includes(n.type)?n.value:n.title;
   const raw=aria||reference||label||fallback||'',name=raw.trim().replace(/\s+/g,' ');
   return{id:n.id||null,type:n.type,tag:n.tagName,name:name||null,nameSource:aria?'aria-label':reference?'aria-labelledby':label?'label':fallback?'fallback':null,handler:n.getAttribute('onchange')||n.getAttribute('oninput')||null,rowContext:n.closest('tr')?.textContent.trim().replace(/\s+/g,' ').slice(0,180)||null};
  });
  for(const n of root.querySelectorAll('[id]')){if(ids.has(n.id))duplicates.push(n.id);ids.add(n.id)}
  results.push({route,accepted:accepted!==false,actual:a.run('S.view'),fields,duplicateIds:duplicates,errors:a.errors.slice(start).map(e=>e.message)});
 }
}finally{a.close()}
const missing=results.flatMap(r=>r.fields.filter(f=>!f.name).map(f=>({route:r.route,...f}))),routeErrors=results.filter(r=>!r.accepted||r.actual!==r.route||r.errors.length||r.duplicateIds.length);
const result={at:new Date().toISOString(),sha256:crypto.createHash('sha256').update(fs.readFileSync('Fecho_ERP_v10_17.html')).digest('hex'),scope:'Estado inicial de43destinos+ctb, Gerente, DOM/JSDOM. Não inclui formulários condicionais, todos os estados/perfis, ordem de Tab, árvore acessível real ou revisão visual.',results,missing,routeErrors};
fs.writeFileSync('.superpowers/sdd/plano-de-ataque-ux-2026-10-23/auditoria-inline-atual.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({routes:results.length,fields:results.reduce((n,r)=>n+r.fields.length,0),missing,routeErrors},null,2));
process.exitCode=missing.length||routeErrors.length?1:0;
