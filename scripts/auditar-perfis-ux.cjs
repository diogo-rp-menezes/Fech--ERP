/* Auditoria DOM dos contratos de rota/perfil/estados. Não mede UX renderizada. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');process.chdir(root);
const {app}=require('../tests/harness.cjs');
if(process.argv[2]==='--child'){
 const role=process.argv[3],mode=process.argv[4],a=app(),rows=[];
 try{
  if(mode==='offline')a.run('S.on=false');
  if(mode==='no-movement')a.run("S.C=[];S.cur=0;S.SS=[];S.TU=[];S.K=[];S.KH=[];S.SL=[];S.HD=[];S.CO=[];S.DL=[];S.WL=[];S.RV=[];S.CP=[];S.FI=[];S.FiadoReceipts=[];S.CL.forEach(c=>c.d=0);S.LC=[];S.cz={};S.PE=[];S.OP=[];S.productionBatches=[];S.inventoryEvidence=[];S.stockReceipts=[];S.FiscalSuggestions=[];S.NF=[];S.RT.H=[];S.X.mes0=0;S.X.rbt0=0");
  a.w.setRole(role);const menu=a.run('NAV.map(n=>n[0])'),expected=a.run('JSON.parse(JSON.stringify(ROLE['+JSON.stringify(role)+']))'),initialErrors=a.errors.map(e=>e.message);
  for(const route of [...menu,'ctb']){
   const permitted=route==='ctb'?role==='Gerente':expected.includes(route),before=a.run('S.view'),start=a.errors.length;
   try{const result=a.w.go(route),main=a.w.document.getElementById('main'),actual=a.run('S.view'),text=main.textContent.replace(/\s+/g,' ').trim(),badText=permitted?text.match(/(?:^|[^\p{L}\p{N}_])(NaN|Infinity|undefined)(?=$|[^\p{L}\p{N}_])/u)?.[1]:null;
    rows.push({route,permitted,accepted:result!==false,actual,title:main.querySelector('h1,h2')?.textContent.trim()||'',routeMatches:permitted?actual===route:actual===before,empty:permitted&&!text,badText:badText||null,errors:a.errors.slice(start).map(e=>e.message),menuVisible:[...a.w.document.querySelectorAll('#nav [data-nav-route]')].some(n=>n.dataset.navRoute===route)});
   }catch(e){rows.push({route,permitted,error:e.message,errors:a.errors.slice(start).map(e=>e.message)})}
  }
  process.stdout.write(JSON.stringify({role,mode,initialErrors,expectedMenu:menu.filter(r=>expected.includes(r)),rows}));
 }finally{a.close()}
}else{
 const seed=app();let roles,menu;try{roles=seed.run('Object.keys(ROLE)');menu=seed.run('JSON.parse(JSON.stringify(NAV))')}finally{seed.close()}
 const runs=[];for(const mode of ['default','offline','no-movement'])for(const role of roles){const run=spawnSync(process.execPath,['--max-old-space-size=512','--max-semi-space-size=8',__filename,'--child',role,mode],{cwd:root,encoding:'utf8',timeout:60000,maxBuffer:2e6});if(run.status!==0){runs.push({role,mode,processError:run.error?.message||run.stderr||'exit '+run.status});continue}try{runs.push(JSON.parse(run.stdout))}catch(e){runs.push({role,mode,processError:'Saída não JSON: '+run.stdout.slice(0,300)})}}
 const failures=runs.flatMap(r=>r.processError?[{role:r.role,mode:r.mode,error:r.processError}]:[...r.initialErrors.map(error=>({role:r.role,mode:r.mode,error})),...r.rows.filter(x=>x.error||x.errors.length||x.permitted!==x.accepted||!x.routeMatches||x.empty||x.badText||x.menuVisible!==(x.route==='ctb'?false:x.permitted)).map(x=>({role:r.role,mode:r.mode,...x}))]);
 const result={at:new Date().toISOString(),artifact:'Fecho_ERP_v10_17.html',sha256:crypto.createHash('sha256').update(fs.readFileSync('Fecho_ERP_v10_17.html')).digest('hex'),scope:'Navegação e renderização DOM/JSDOM, não teste visual, de formulário ou autenticação. Estados sem movimento são fixtures isoladas, não migração homologada.',roles,menu,states:['default','offline','no-movement'],attempts:runs.reduce((n,r)=>n+(r.rows?.length||0),0),runs,failures};
 const output=path.join(root,'.superpowers/sdd/plano-de-ataque-ux-2026-10-23/auditoria-perfis-atual.json');fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({output,roles:roles.length,menu:menu.length,runs:runs.length,attempts:result.attempts,failures},null,2));process.exitCode=failures.length?1:0;
}
