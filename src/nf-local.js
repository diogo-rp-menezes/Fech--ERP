/* N1 demonstrativo local: documento ilustrativo, sem assinatura nem SEFAZ. */
(()=>{
 const escXml=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const fmt=v=>Money.round(v).toFixed(2),digits=v=>String(v||'').replace(/\D/g,'');
 function accessKey(r, tp){
  const now=new Date(),aamm=String(now.getFullYear()).slice(-2)+String(now.getMonth()+1).padStart(2,'0');
  const cnpj=digits(S.emp.cnpj).padStart(14,'0'),number=String(Math.max(1,Number(r.n)||1)).slice(-9).padStart(9,'0');
  const cnf=String((Number(r.n||1)*7919+13)%100000000).padStart(8,'0');
  const base='53'+aamm+cnpj+'65001'+number+tp+cnf;
  let weight=2,sum=0;for(let i=base.length-1;i>=0;i--){sum+=Number(base[i])*weight;weight=weight===9?2:weight+1}
  const rest=sum%11;return base+(rest<2?0:11-rest);
 }
 function reject(r,msg){r.st='Rejeitada';r.msg=msg;delete r.xml;delete r.chave;return r}
 function emitterReason(){
  if(!EMP.cnpjValid(S.emp.cnpj)||/[A-Z]/i.test(S.emp.cnpj))return 'Emissor N1: CNPJ inválido ou alfanumérico ainda não implementado na chave demonstrativa';
  if(S.emp.uf!='DF'||!/^53\d{5}$/.test(S.emp.mun||''))return 'Emissor N1 demonstrado apenas para DF com município IBGE 53';
  return '';
 }
 function validateSale(s){
  if(!s)return 'Venda não encontrada';const c=Sales.components(s);
  if(!c.goodsItems.length)return 'Serviço separado: NFC-e não emitida para item de serviço nesta demonstração';
  const emitter=emitterReason();if(emitter)return emitter;
  if(Money.cents(c.total)!==Money.cents(Money.sum(Object.values(s.pay||{}))))return 'Pagamentos não fecham com o total do cupom';
  for(const i of c.goodsItems){const f=i.fx||S.FX[i.id]||{},ncm=digits(f.ncm);if(ncm.length!=8)return 'NCM inválido: '+i.name;if(!['102','103','500'].includes(String(f.csosn)))return 'CSOSN não suportado: '+i.name;if(!['5101','5102','5405','5949'].includes(digits(f.cfop)))return 'CFOP não suportado: '+i.name;if(String(f.csosn)=='500'&&!digits(f.cest))return 'CEST obrigatório: '+i.name}
  return '';
 }
 function xmlFor(s){
  const c=Sales.components(s),split=Sales.paymentSplit(s),items=c.goodsItems;
  const det=items.map((i,n)=>`<det nItem="${n+1}"><prod><cProd>${i.id}</cProd><xProd>${escXml(i.name)}</xProd><NCM>${digits((i.fx||{}).ncm)}</NCM><CFOP>${digits((i.fx||{}).cfop)}</CFOP><uCom>UN</uCom><qCom>${Number(i.q).toFixed(4)}</qCom><vUnCom>${i.u.toFixed(4)}</vUnCom><vProd>${fmt(i.u*i.q)}</vProd><vDesc>${fmt((i.u*i.q)-i.net)}</vDesc></prod></det>`).join('');
  const pays=Object.entries(split.goods).filter(([,v])=>v>0).map(([k,v])=>`<pag><tPag>${k==='din'?'01':k==='pix'?'17':k==='cartao'?'03':'99'}</tPag><vPag>${fmt(v)}</vPag></pag>`).join('');
  const tp=r=>r.st==='Contingência'?9:1,now=new Date(),aamm=String(now.getFullYear()).slice(-2)+String(now.getMonth()+1).padStart(2,'0');
  return {det,pays,c,aamm,tp};
 }
 function xmlFor(s,r={n:1,st:'Autorizada'}){const {det,pays,c}=partsFor(s),tp=r.st==='Contingência'?9:1,chave=accessKey(r,tp),iso=new Date(Date.now()-3*36e5).toISOString().slice(0,19)+'-03:00';return `<?xml version="1.0" encoding="UTF-8"?><NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe Id="NFe${chave}" versao="4.00"><ide><cUF>53</cUF><cNF>${chave.slice(35,43)}</cNF><natOp>VENDA</natOp><mod>65</mod><serie>1</serie><nNF>${Number(r.n)||1}</nNF><dhEmi>${iso}</dhEmi><tpNF>1</tpNF><idDest>1</idDest><cMunFG>${escXml(S.emp.mun||'5300108')}</cMunFG><tpImp>4</tpImp><tpEmis>${tp}</tpEmis><cDV>${chave[43]}</cDV><tpAmb>2</tpAmb><finNFe>1</finNFe><indFinal>1</indFinal><indPres>1</indPres></ide><emit><CNPJ>${digits(S.emp.cnpj)}</CNPJ><xNome>${escXml(S.emp.n)}</xNome><enderEmit><UF>${escXml(S.emp.uf)}</UF></enderEmit><IE>${escXml(S.emp.ie)}</IE><CRT>1</CRT></emit>${det}<total><ICMSTot><vBC>0.00</vBC><vICMS>0.00</vICMS><vProd>${fmt(c.goodsItems.reduce((a,i)=>a+i.u*i.q,0))}</vProd><vDesc>${fmt(c.goodsItems.reduce((a,i)=>a+(i.u*i.q-i.net),0))}</vDesc><vNF>${fmt(c.goodsNet)}</vNF></ICMSTot></total><transp><modFrete>9</modFrete></transp><pag>${pays}</pag></infNFe><!-- XML demonstrativo N1: sem assinatura XMLDSig, validação XSD ou autorização SEFAZ --></NFe>`}
 function partsFor(s){const c=Sales.components(s),split=Sales.paymentSplit(s),items=c.goodsItems;
  const det=items.map((i,n)=>{const code=String(i.fx?.csosn||'102'),icms=code==='500'?'ICMSSN500':'ICMSSN102';return `<det nItem="${n+1}"><prod><cProd>${escXml(i.id)}</cProd><cEAN>SEM GTIN</cEAN><xProd>${escXml(i.name)}</xProd><NCM>${digits(i.fx?.ncm)}</NCM>${digits(i.fx?.cest)?`<CEST>${digits(i.fx.cest)}</CEST>`:''}<CFOP>${digits(i.fx?.cfop)}</CFOP><uCom>UN</uCom><qCom>${Number(i.q).toFixed(4)}</qCom><vUnCom>${Number(i.u).toFixed(4)}</vUnCom><vProd>${fmt(i.u*i.q)}</vProd><vDesc>${fmt(i.u*i.q-i.net)}</vDesc><cEANTrib>SEM GTIN</cEANTrib><uTrib>UN</uTrib><qTrib>${Number(i.q).toFixed(4)}</qTrib><vUnTrib>${Number(i.u).toFixed(4)}</vUnTrib><indTot>1</indTot></prod><imposto><ICMS><${icms}><orig>0</orig><CSOSN>${escXml(code)}</CSOSN></${icms}></ICMS></imposto></det>`}).join('');
  const codes={din:'01',pix:'17',cartao:'03',fiado:'05'},pays=Object.entries(split.goods).filter(([,v])=>v>0).map(([k,v])=>`<detPag><tPag>${codes[k]||'99'}</tPag><vPag>${fmt(v)}</vPag></detPag>`).join('');
  return{det,pays,c,goodsItems:items};
 }
 function emit(index){const s=typeof index==='object'?index:(S.SL||[])[index];if(!s)throw Error('Venda não encontrada para documento local.');S.NF=S.NF||[];const existing=S.NF.find(n=>String(n.c)===String(s.id));if(existing)return existing;const r={n:Math.max(0,...S.NF.map(n=>Number(n.n)||0))+1,c:s.id,st:'Pendente',v:Sales.components(s).goodsNet,h:s.h||'',date:s.date||Sales.businessDate(s.ss)};S.NF.push(r);return ensure(r,s)}
 function ensure(r,sale){const s=sale||(S.SL||[]).find(x=>String(x.id)===String(r.c));if(!s)return reject(r,'Venda vinculada não encontrada; documento semente não possui XML demonstrativo');const msg=validateSale(s);if(msg){if(msg.startsWith('Serviço separado')){r.st='Serviço separado';r.msg=msg;delete r.xml;delete r.chave;return r}return reject(r,msg)}r.st=S.on===false?'Contingência':'Autorizada';const key=accessKey(r,r.st==='Contingência'?9:1);if(!r.xml||r.chave!==key){r.chave=key;r.xml=xmlFor(s,r)}r.v=Sales.components(s).goodsNet;r.msg='XML ilustrativo em ambiente de demonstração; chave com DV local; sem assinatura, transmissão ou validade fiscal.';return r}
 window.nfEmit=emit;window.nfEnsure=ensure;window.nfRun=r=>{const emitter=emitterReason();return emitter?reject(r,emitter):ensure(r)};window.nfAuto=()=>{const s=(S.SL||[]).at(-1);if(s&&!(S.NF||[]).some(r=>String(r.c)===String(s.id)))emit(s);for(const r of S.NF||[])if(r.st==='Contingência')ensure(r)};window.nfRe=n=>{const r=(S.NF||[]).find(x=>x.n==n);if(r)ensure(r);return r};window.NFLocal={validateSale,xmlFor};
})();
