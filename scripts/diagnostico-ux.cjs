/* Reproduções de achados abertos para priorizar a próxima rodada. Não altera o HTML. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{app}=require('../tests/harness.cjs');
const root=path.resolve(__dirname,'..');process.chdir(root);
const cases=[];
function probe(id,title,reproduction,fn){const a=app();try{cases.push({id,title,reproduction,evidence:fn(a)})}catch(e){cases.push({id,title,reproduction,error:e.message})}finally{a.close()}}
for(const route of ['exec','dash'])probe('UX-0'+(route==='exec'?1:2),'Painel sem vendas: '+route,`S.SL=[];S.HD=[];go('${route}')`,a=>{a.run('S.SL=[];S.HD=[]');try{a.w.go(route);return{throws:false}}catch(e){return{throws:true,message:e.message}}});
probe('UX-03','Indicadores sem produção',"S.KH=[];go('indic')",a=>{a.run("S.KH=[];go('indic')");const text=a.w.document.getElementById('main').textContent;return{hasNaN:text.includes('NaN%'),text:text.replace(/\s+/g,' ').trim()}});
probe('UX-04','Resultado consolidado negativo em classe positiva',"go('exec') no cenário padrão",a=>{a.w.go('exec');const values=[...a.w.document.querySelectorAll('#main b.ok')].map(n=>n.textContent.trim());return{positiveClassValues:values,negativeInPositiveClass:values.filter(v=>/-\s*R\$|R\$\s*-|−\s*R\$/.test(v))}});
probe('UX-05','Mudança para pronto registrada como entregue',"S.K=[{id:90001,c:444,p:2,m:'Mesa 03',n:'1× Cerveja',cat:'Bar',t:Date.now(),st:1}];adv(90001)",a=>{a.run("S.K=[{id:90001,c:444,p:2,m:'Mesa 03',n:'1× Cerveja',cat:'Bar',t:Date.now(),st:1}];S.view='kds';adv(90001)");return{ticketState:a.run('S.K[0].st'),audit:a.run('S.AUD[0]')}});
probe('UX-06','Caixa reúne turno corrente e histórico na mesma página',"go('caixa') no cenário padrão",a=>{a.w.go('caixa');return{text:a.w.document.getElementById('main').textContent.replace(/\s+/g,' ').trim()}});
probe('UX-07','Afirmações de prontidão na tela fiscal',"go('fiscal') no cenário padrão",a=>{a.w.go('fiscal');const main=a.w.document.getElementById('main');return{headings:[...main.querySelectorAll('h3')].map(n=>n.textContent),claims:[...main.querySelectorAll('.row')].map(n=>n.textContent.trim()).filter(t=>/transmissão|LGPD|NFC-e com/.test(t))}});
const result={date:'2026-10-23',artifact:'Fecho_ERP_v10_17.html',sha256:crypto.createHash('sha256').update(fs.readFileSync('Fecho_ERP_v10_17.html')).digest('hex'),method:'Casos isolados em JSDOM. Achados abertos para planejamento; sem inspeção visual.',cases};
fs.writeFileSync(path.join(root,'validacao/diagnostico-ux-2026-10-23.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
