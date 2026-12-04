const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');
const main=a=>a.w.document.getElementById('main'),money=(a,value)=>a.run('R('+value+')');
function seed(a){a.w.setRole('Gerente');a.run("const end=Sales.today(),prior=new Date(end+'T12:00:00Z');prior.setUTCDate(prior.getUTCDate()-3);S.SL=[{id:'BASIS-TODAY',date:end,ss:0,it:[[2,1]],d:0,sv:0,pay:{pix:16}},{id:'BASIS-PRIOR',date:prior.toISOString().slice(0,10),ss:0,it:[[2,2]],d:0,sv:0,pay:{pix:32}}];S.SL.forEach(s=>Sales.freeze(s));S.HD=S.HD.slice(-2);");}
function check(name,fn){test('Bases gerenciais: '+name,()=>{const a=app();try{seed(a);fn(a);assert.deepEqual(a.errors,[])}finally{a.close()}})}
check('DRE inclui venda anterior e descreve o agregado sem chamá-lo hoje ou competência mensal',a=>{
 const before=a.run('JSON.stringify([S.SL,S.HD,S.LC,S.cz,S.AUD])'),expected=a.run('Sales.all().rev');a.w.go('dash');const text=main(a).textContent;
 assert.ok(text.includes(money(a,expected)));assert.match(text,/todas as vendas do cenário/);assert.doesNotMatch(text,/vendas de hoje|histórico sintético de 60 dias|DRE gerencial \(competência\)|800 do dia/i);assert.match(text,/premissa adicional/i);assert.equal(a.run('JSON.stringify([S.SL,S.HD,S.LC,S.cz,S.AUD])'),before);
});
check('histórico carregado separa dois registros das bases datadas e do DAS sem segregação',a=>{
 const ref=a.w.Sales.reference(),tax=a.w.Sales.tax(),total=a.run('Money.sum(S.HD.map(h=>h.rev))'),before=a.run('JSON.stringify([S.SL,S.HD,S.LC,S.cz,S.AUD])');assert.ok(tax.das>tax.liq);a.w.go('hist');const text=main(a).textContent;
 assert.match(main(a).querySelector('h2').textContent,/Histórico sintético carregado/);assert.match(text,/2 registro\(s\) sintético\(s\)/);assert.doesNotMatch(text,/60 dias|vendas de hoje|DAS provisionado/i);
 assert.ok(text.includes(money(a,total)));const origins=main(a).querySelector('#owner-history-reference');assert.ok(origins);for(const value of [ref.synthetic,ref.detailed,ref.monthSynthetic,ref.monthDetailed,ref.rbt,ref.mes])assert.ok(origins.textContent.includes(money(a,value)));assert.ok(origins.textContent.includes(ref.start));assert.ok(origins.textContent.includes(ref.asOf));assert.match(text,/DAS estimado sem segregação/);assert.ok(text.includes(money(a,tax.das)));assert.equal(a.run('JSON.stringify([S.SL,S.HD,S.LC,S.cz,S.AUD])'),before);
});
check('histórico vazio não transforma a referência com venda anterior em realizado sintético',a=>{
 a.run("S.HD=[];S.SL=S.SL.filter(s=>s.id==='BASIS-PRIOR')");const ref=a.w.Sales.reference(),before=a.run('JSON.stringify([S.SL,S.HD,S.LC,S.cz,S.AUD])');a.w.go('hist');const text=main(a).textContent;
 assert.match(text,/0 registro\(s\) sintético\(s\)/);assert.match(text,/sem histórico|sem registros sintéticos/i);assert.doesNotMatch(text,/60 dias|vendas de hoje|NaN|Infinity/);const origins=main(a).querySelector('#owner-history-reference');assert.ok(origins);assert.ok(origins.textContent.includes(money(a,ref.detailed)));assert.match(origins.textContent,/janela|referência/i);assert.equal(a.run('JSON.stringify([S.SL,S.HD,S.LC,S.cz,S.AUD])'),before);
});
check('sem receita sintética não anuncia margem bruta de 100% ou percentuais sem base',a=>{
 const row=a.run('JSON.parse(JSON.stringify(S.HD[0]))');
 for(const history of [[],[{...row,rev:0,cmv:0,q:{},abc:{},pay:{din:0,pix:0,cartao:0,fiado:0},qb:0,n:1}]]){
  a.run('S.HD='+JSON.stringify(history));a.w.go('hist');const cards=[...main(a).querySelectorAll('.kpi')],cmv=cards.find(n=>n.querySelector('small')?.textContent==='CMV sintético');assert.ok(cmv);assert.equal(cmv.querySelector('b').textContent,'Sem amostra');assert.doesNotMatch(cmv.textContent,/100[,.]0%|margem bruta 100/i);
  for(const label of ['Taxas estimadas','Quebra sintética carregada']){const card=cards.find(n=>n.querySelector('small')?.textContent===label);assert.match(card.textContent,/sem receita sintética/i);assert.doesNotMatch(card.querySelectorAll('small')[1].textContent,/%/)}
 }
});
