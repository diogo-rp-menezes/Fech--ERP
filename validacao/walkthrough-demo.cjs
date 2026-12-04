/* HISTÓRICO de21/10: seletores anteriores às revisões de Caixa/PDV/Pacote.
 * Preservado como reprodução da evidência daquela versão; não executar como gate do build atual.
 * Contratos funcionais atuais: tests/jornadas-integradas.test.cjs.
 * Ensaio renderizado atual segue pendente; não usar este histórico para certificá-lo.
 */
const {chromium}=require('playwright');
const path=require('node:path');
const check=(ok,message)=>{if(!ok)throw Error(message)};
async function runPass(browser,round){
 const page=await browser.newPage({viewport:{width:1365,height:900}});
 page.setDefaultTimeout(3500);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
 await page.goto('file:///'+path.resolve('Fecho_ERP_v10_17.html').replace(/\\/g,'/'));
 await page.evaluate(()=>demoReset());
 const openStep=async index=>{
  const selector=`#main button[aria-label="Abrir passo ${index+1}"]`;
  if(!await page.locator(selector).count())await page.evaluate(()=>go('demo'));
  await page.locator(selector).click();
 };
 // 1 · Close the current shift and open the next one with inherited tables.
 await openStep(0);
 const cash=await page.evaluate(()=>S.din);
 await page.locator('#xmo').fill(String(cash));
 await page.locator('#xfd').fill(String(cash));
 await page.locator('#mb button').filter({hasText:'Confirmar fechamento'}).click();
 check(await page.locator('#xfu').count(),'Next shift did not open');
 await page.locator('#xfu').fill(String(cash));
 if(await page.locator('#xci').count())await page.locator('#xci').check();
 await page.locator('#mb button[onclick="opConfirm()"]',{}).click();
 check(await page.evaluate(()=>S.cur>0&&S.C.length===3),'Open tables did not carry to the next shift');
 // 2–3 · Close an actual seeded product sale and review its local NFC-e.
 await openStep(1);
 await page.getByText('+ Nova comanda',{exact:true}).click();
 await page.locator('#cat .prod').filter({hasText:'Cerveja IPA 500ml'}).first().click();
 await page.getByText('Fechar (F4)',{exact:true}).click();
 const total=await page.evaluate(()=>tot(cmd()));
 await page.locator('#m_pix').fill(String(total));
 await page.locator('#mb button').filter({hasText:'Confirmar pagamento'}).click();
 const sale=await page.evaluate(()=>({count:S.SL.length,nf:S.NF.length,status:S.NF.at(-1)?.st}));
 check(sale.status==='Autorizada','Payment/NFC-e failed: '+JSON.stringify(sale));
 await page.locator('#mb button').filter({hasText:'Fechar'}).click();
 await openStep(2);
 check(await page.evaluate(()=>S.NF.length===4),'New NFC-e is missing from Fiscal');
 // 4 · Review the cash-conference screen.
 await openStep(3);
 check(await page.locator('#main table').count()>0,'Cash conference screen is empty');
 // 5 · Create and resolve a linked reconciliation divergence.
 await page.evaluate(()=>go('demo'));
 await page.locator('button[onclick="demoConc()"]',{}).click();
 const event=await page.evaluate(()=>S.CO.at(-1).n);
 await openStep(4);
 const row=page.locator('#main tr').filter({hasText:event}).last();
 await row.getByText('Resolver',{exact:true}).click();
 await page.locator('#rc_action').selectOption('adjust');
 const saleId=await page.locator('#rc_sale option').evaluateAll(options=>options.find(option=>option.textContent.includes('DEMO-CONC-1'))?.value);
 check(saleId,'Demo sale is missing from reconciliation options');
 await page.locator('#rc_sale').selectOption(saleId);
 await page.locator('#rc_reason').fill('Ajuste confirmado no ensaio');
 await page.locator('#mb button').filter({hasText:'Registrar resolução'}).click();
 check(await page.evaluate(id=>S.CO.find(event=>event.n===id).st==='ok',event),'Reconciliation resolution failed');
 // 6 · Preview and import the example supplier XML.
 await openStep(5);
 await page.getByText('Usar XML de exemplo',{exact:true}).click();
 await page.getByText('Confirmar importação',{exact:true}).click();
 check(await page.evaluate(()=>S.NFI.length===1),'Purchase XML did not import');
 // 7–9 · Review taxes, provoke a fiscal issue, and open the DAS simulator.
 await openStep(6);
 check((await page.locator('#main h2').first().innerText()).includes('Tributos'),'Tax view did not open');
 await page.evaluate(()=>go('demo'));
 await page.locator('button[onclick="demoSaude()"]',{}).click();
 await openStep(7);
 check((await page.locator('#main').innerText()).includes('a validar com o contador'),'Fiscal challenge is missing');
 await openStep(8);
 check((await page.locator('#main h2').first().innerText()).includes('Simulador'),'DAS simulator did not open');
 // 10 · Build and download the accountant ZIP.
 await openStep(9);
 check((await page.locator('#mb').innerText()).includes('Ver arquivos e bases'),'Accountant package preview did not open');
 const downloadPromise=page.waitForEvent('download');
 await page.getByText('Baixar pacote ZIP',{exact:true}).click();
 const download=await downloadPromise;
 check(download.suggestedFilename().endsWith('.zip'),'ZIP download did not start');
 await page.locator('#mb button').filter({hasText:'Fechar'}).click();
 // 11–13 · Close on owner dashboard, 60-day history, and roadmap.
 await openStep(10);await openStep(11);await openStep(12);
 check((await page.locator('#main').innerText()).includes('Protótipo'),'Roadmap screen did not open');
 check(errors.length===0,'Browser errors: '+errors.join('; '));
 console.log(`Passagem ${round}: 13 passos; turno, venda/NFC-e, conciliação, XML, cenário fiscal, simulador e ZIP aprovados.`);
 await page.close();
}
(async()=>{const browser=await chromium.launch({headless:true});for(let round=1;round<=3;round++)await runPass(browser,round);await browser.close()})().catch(error=>{console.error(error);process.exit(1)});
