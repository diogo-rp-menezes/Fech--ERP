/* Inventário estrutural da demonstração. Não mede layout nem substitui ensaio de uso. */
const fs=require('node:fs'),path=require('node:path'),{app}=require('../tests/harness.cjs');
const root=path.resolve(__dirname,'..');process.chdir(root);
const a=app(),rows=[];
try{
 const routes=a.run('Object.keys(V)'),nav=a.run('JSON.parse(JSON.stringify(NAV))'),roles=a.run('JSON.parse(JSON.stringify(ROLE))');
 for(const route of routes){
  const start=a.errors.length;
  try{
   a.w.go(route);const main=a.w.document.getElementById('main'),entry=nav.find(n=>n[0]===route);
   rows.push({route,label:entry?.[1]||route,group:entry?.[2]||'Sem entrada no menu',roles:Object.entries(roles).filter(([,keys])=>keys.includes(route)).map(([name])=>name),title:main.querySelector('h1,h2')?.textContent.trim()||'',headings:[...main.querySelectorAll('h3')].map(n=>n.textContent.trim()),buttons:[...main.querySelectorAll('button')].map(n=>({text:n.textContent.trim().replace(/\s+/g,' '),disabled:n.disabled,action:n.getAttribute('onclick')})),inputs:main.querySelectorAll('input,select,textarea').length,tables:main.querySelectorAll('table').length,text:main.textContent.replace(/\s+/g,' ').trim(),errors:a.errors.slice(start).map(e=>e.message)});
  }catch(e){rows.push({route,error:e.message})}
 }
 const result={artifact:'Fecho_ERP_v10_17.html',date:'2026-10-23',method:'Inspeção estrutural e renderização DOM/JSDOM. Sem medição visual ou execução de todos os fluxos.',routes:routes.length,navigationEntries:nav.length,managerMenu:roles.Gerente.length,rows};
 fs.writeFileSync(path.join(root,'validacao/inventario-ux-2026-10-23.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({routes:result.routes,navigationEntries:result.navigationEntries,managerMenu:result.managerMenu,errors:rows.filter(r=>r.error||r.errors?.length),screens:rows.map(r=>({route:r.route,label:r.label,buttons:r.buttons?.length,inputs:r.inputs,tables:r.tables}))},null,2));
}finally{a.close()}
