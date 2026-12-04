const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{app}=require('./harness.cjs');
test('NF-e exemplo passa por chave, emitente, itens e duplicatas e importa uma vez',()=>{const a=app();try{
 a.w.nfeDemo();const n=a.w._nfe;assert.equal(a.w.NFEFiscal.valid(n),'');assert.equal(a.w.NFEFiscal.keyValid(n.chave),true);
 const before=a.run('S.IN.length');a.w.nfeApply();assert(a.run('S.NFI.includes('+JSON.stringify(n.chave)+')'));assert(a.run('S.IN.length')>=before);assert(a.run('S.FiscalSuggestions.some(x=>x.item==\'Cerveja IPA 500ml\')'));
 assert(a.run("S.CP.some(c=>c.dueDate==='2026-11-17'&&c.v===1132)"));assert.equal(a.w.CashForecast.build('2026-11-17',1).outgoing,1132);
 const after=a.run('JSON.stringify({NFI:S.NFI,IN:S.IN,CP:S.CP})');a.w.nfeApply();assert.equal(a.run('JSON.stringify({NFI:S.NFI,IN:S.IN,CP:S.CP})'),after);
}finally{a.close()}});
test('chave adulterada ou discordante bloqueia antes de alterar cenário',()=>{for(const mutate of [n=>n.chave=n.chave.slice(0,43)+(n.chave[43]==='0'?'1':'0'),n=>n.em.cnpj='45723174000110',n=>n.nNF='9999']){const a=app();try{
 a.w.nfeDemo();mutate(a.w._nfe);const before=a.run('JSON.stringify({NFI:S.NFI,IN:S.IN,CP:S.CP,FO:S.FO})');assert(a.w.NFEFiscal.valid(a.w._nfe));a.w.nfeApply();assert.equal(a.run('JSON.stringify({NFI:S.NFI,IN:S.IN,CP:S.CP,FO:S.FO})'),before);
}finally{a.close()}}});
test('soma das duplicatas precisa fechar com valor da nota',()=>{const a=app();try{
 a.w.nfeDemo();a.w._nfe.dup[0].v+=1;assert.match(a.w.NFEFiscal.valid(a.w._nfe),/duplicatas/);
}finally{a.close()}});
test('duplicatas precisam de valor positivo e vencimento real quando informadas',()=>{const a=app();try{
 a.w.nfeDemo();const n=a.w._nfe;n.dup[0].v=0;assert.match(a.w.NFEFiscal.valid(n),/valor ou vencimento/);
 n.dup[0].v=1132;n.dup[0].due='2026-02-30';assert.match(a.w.NFEFiscal.valid(n),/valor ou vencimento/);
 n.dup[0].due='2026-11-17';assert.equal(a.w.NFEFiscal.valid(n),'');
}finally{a.close()}});
test('importação bloqueia divergência entre quantidade, custo unitário, itens e total da NF-e',()=>{const a=app();try{
 a.w.nfeDemo();const n=a.w._nfe;n.it[0].v+=1;assert.match(a.w.NFEFiscal.valid(n),/quantidade × custo unitário/);
 a.w.nfeDemo();const m=a.w._nfe;m.totals.vFrete=25;m.vNF+=25;m.dup[0].v+=25;assert.equal(a.w.NFEFiscal.valid(m),'');
 m.totals.vDesc=10;assert.match(a.w.NFEFiscal.valid(m),/não fecha com itens/);
}finally{a.close()}});
test('parser conserva CST 60 e identifica ST recebido sem tratar como CSOSN',async()=>{const a=app();try{
 let xml=fs.readFileSync('Fecho_ERP_v10_17.html','utf8').match(/const SAMPLE=`([\s\S]*?)`;/)[1].replace('<ICMSSN500><orig>0</orig><CSOSN>500</CSOSN></ICMSSN500>','<ICMS60><orig>0</orig><CST>60</CST></ICMS60>');
 await a.w.nfeFiles([{text:async()=>xml}]);const item=a.w._nfe.it[0];
 assert.equal(item.csosn,'');assert.equal(item.cst,'60');assert.equal(item.taxCode,'60');assert.equal(item.st,true);
}finally{a.close()}});
test('sugestão fiscal muda NCM/CEST com ação explícita e preserva CFOP/CSOSN de saída',()=>{const a=app();try{
 a.w.nfeDemo();a.w.nfeApply();const rows=a.run("S.FiscalSuggestions.filter(x=>x.item=='Cerveja IPA 500ml')"),id=rows[0].id,pid=rows[0].productId,before=a.run(`JSON.stringify(S.FX[${pid}])`);a.w.NFEFiscal.apply(id);const after=a.run(`S.FX[${pid}]`),old=JSON.parse(before);assert.equal(after.ncm,'22030000');assert.equal(after.cest,'0300200');assert.equal(after.cfop,old.cfop);assert.equal(after.csosn,old.csosn);assert.equal(a.run(`S.FiscalSuggestions.find(x=>x.id==${JSON.stringify(id)}).status`),'applied');
}finally{a.close()}});
test('coincidência de NCM não associa compra a outro produto com nome diferente',()=>{const a=app();try{
 a.w.nfeDemo();a.w.nfeApply();const rows=a.run("S.FiscalSuggestions.filter(x=>x.item==='Cerveja IPA 500ml')");
 assert(rows.length>0);assert(rows.every(x=>a.run(`P(${x.productId}).n`)==='Cerveja IPA 500ml'));
 assert(!a.run("S.FiscalSuggestions.some(x=>x.item==='Cerveja IPA 500ml'&&P(x.productId).n==='Chopp Pilsen 300ml')"));
}finally{a.close()}});
test('dois produtos com nome equivalente exigem associação manual',()=>{const a=app();try{
 a.run("S.P.push({...P(2),id:99});S.FX[99]={...S.FX[2]}");a.w.nfeDemo();a.w.nfeApply();const rows=a.run('S.FiscalSuggestions');
 assert.equal(rows.length,2);assert(rows.every(x=>x.matchAmbiguous));assert.throws(()=>a.w.NFEFiscal.apply(rows[0].id),/associação manual/);
 assert.doesNotMatch(a.run('V.saude()'),/Aplicar NCM\/CEST/);
}finally{a.close()}});
test('nItem externo nunca entra no ID do handler nem executa JavaScript ao clicar',()=>{const a=app();try{
 a.w.nfeDemo();a.w._nfe.it[0].line="1');window.__xmlInjection=1;//";a.w.nfeApply();a.w.go('saude');
 const button=a.w.document.querySelector('[data-fiscal-review]');assert(button);assert.match(button.getAttribute('onclick'),/^FiscalJourney\.reviewAt\(\d+\)$/);
 button.click();a.w.document.getElementById('fj-reason').value='Produto conferido com evidência original';a.w.document.getElementById('fj-ack').checked=true;assert.equal(a.w.FiscalJourney.confirm(),true);assert.equal(a.w.__xmlInjection,undefined);assert.equal(a.run("S.FiscalSuggestions[0].status"),'applied');
}finally{a.close()}});
test('Saúde fiscal mostra evidência importada e a aplicação explícita a retira da fila',()=>{const a=app();try{
 a.w.nfeDemo();a.w.nfeApply();const rows=a.run("S.FiscalSuggestions.filter(x=>x.status==='pending')");assert(rows.length>0);
 const html=a.run("V.saude()");assert.match(html,/Evidências de compra a revisar/);assert.match(html,/ST retido na entrada/);assert.match(html,/não copia CFOP\/CSOSN de entrada/);assert.doesNotMatch(html,/ainda não são cruzadas com o produto vendido/);
 const chosen=rows.find(x=>!x.ambiguous),before=a.run(`JSON.stringify(S.FX[${chosen.productId}])`);a.w.NFEFiscal.apply(chosen.id);assert.equal(a.run(`S.FiscalSuggestions.find(x=>x.id===${JSON.stringify(chosen.id)}).status`),'applied');
 const prior=JSON.parse(before),next=a.run(`S.FX[${chosen.productId}]`);assert.equal(next.cfop,prior.cfop);assert.equal(next.csosn,prior.csosn);
}finally{a.close()}});
test('linhas diferentes têm sugestões distintas e conflito impede aplicação automática',()=>{const a=app();try{
 a.w.nfeDemo();const n=a.w._nfe;n.it.push({...n.it[0],line:'9',cest:'0300999'});const rows=a.w.NFEFiscal.suggest(n).filter(x=>x.item==='Cerveja IPA 500ml');
 const targets=rows.filter(x=>x.productId===rows[0].productId);assert(targets.length>=2);assert.notEqual(targets[0].id,targets[1].id);assert(targets.every(x=>x.ambiguous));
 const pid=targets[0].productId,before=a.run(`JSON.stringify(S.FX[${pid}])`);assert.throws(()=>a.w.NFEFiscal.apply(targets[0].id),/divergem/);assert.equal(a.run(`JSON.stringify(S.FX[${pid}])`),before);
}finally{a.close()}});

