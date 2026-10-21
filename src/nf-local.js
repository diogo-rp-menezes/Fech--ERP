/* N1 demonstrativo local: documento ilustrativo, sem assinatura nem SEFAZ. */
(()=>{
 const escXml=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const fmt=v=>Money.round(v).toFixed(2),digits=v=>String(v||'').replace(/\D/g,'');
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
  return `<NFe><infNFe><ide><mod>65</mod><tpAmb>2</tpAmb></ide><emit><CNPJ>${digits(S.emp.cnpj)}</CNPJ></emit>${det}<total><ICMSTot><vProd>${fmt(c.goodsItems.reduce((a,i)=>a+i.u*i.q,0))}</vProd><vDesc>${fmt(c.goodsItems.reduce((a,i)=>a+(i.u*i.q-i.net),0))}</vDesc><vNF>${fmt(c.goodsNet)}</vNF></ICMSTot></total>${pays}</infNFe></NFe>`;
 }
 function emit(index){const s=typeof index==='object'?index:(S.SL||[])[index],r={n:(S.NF||[]).length+1,c:s?.id,st:'Pendente'};S.NF=S.NF||[];S.NF.push(r);return ensure(r,s)}
 function ensure(r,sale){const s=sale||(S.SL||[]).find(x=>String(x.id)===String(r.c));if(!s)return reject(r,'Venda vinculada não encontrada; documento semente não possui XML demonstrativo');const msg=validateSale(s);if(msg){if(msg.startsWith('Serviço separado')){r.st='Serviço separado';r.msg=msg;delete r.xml;delete r.chave;return r}return reject(r,msg)}if(!r.xml)r.xml=xmlFor(s);r.v=Sales.components(s).goodsNet;r.chave=r.chave||('53'+digits(S.emp.cnpj).padStart(14,'0')+'65'+String(r.n).padStart(24,'0')).slice(0,43)+'0';r.st=S.on===false?'Contingência':'Autorizada';r.msg='XML ilustrativo em ambiente de demonstração; sem assinatura, transmissão ou validade fiscal.';return r}
 window.nfEmit=emit;window.nfEnsure=ensure;window.nfRun=r=>{const emitter=emitterReason();return emitter?reject(r,emitter):ensure(r)};window.nfAuto=()=>{const s=(S.SL||[]).at(-1);if(s&&!(S.NF||[]).some(r=>String(r.c)===String(s.id)))emit(s);for(const r of S.NF||[])if(r.st==='Contingência')ensure(r)};window.nfRe=n=>{const r=(S.NF||[]).find(x=>x.n==n);if(r)ensure(r);return r};window.NFLocal={validateSale,xmlFor};
})();
