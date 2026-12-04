/* A15: consultas locais por natureza. Nunca filtra substituindo arrays de S.
 * Datas desconhecidas permanecem desconhecidas; posições atuais não viram histórico.
 */
(()=>{
const info={
 vpg:['Vendas por forma de pagamento e canal','Vendas','movement',1],abc:['Curva ABC e margem de contribuição','Vendas','movement',1],
 dre:['DRE gerencial mensal','Financeiro','month',0],cp:['Contas a pagar por vencimento','Financeiro','due',0],
 fia:['Fiado: recebíveis e exposição de crédito','Financeiro','current',0],cxa:['Fechamento de caixa e quebras por turno','Financeiro','movement',1],
 con:['Conciliação com adquirente (PagBank)','Financeiro','movement',1],nfc:['NFC-e: emissão, rejeições e vendas sem nota','Fiscal','movement',1],
 sim:['Apuração do Simples Nacional (DAS)','Fiscal','month',0],bal:['Balancete de verificação','Contábil','movement',1],
 cmv:['CMV real × teórico','Estoque','current',0],est:['Posição de estoque, ruptura e validade','Estoque','current',0],
 per:['Perdas e desperdício','Estoque','movement',1],gor:['Rateio de serviço (gorjeta)','Pessoas','movement',0],
 sla:['Desempenho da cozinha (SLA de preparo)','Operação','movement',1],aud:['Trilha de auditoria','Compliance','movement',1],
 lgp:['LGPD e qualidade do cadastro de clientes','Compliance','current',0],cnf:['Painel de conformidade e obrigações','Compliance','current',0]
};
let definitions=[];
const clone=x=>JSON.parse(JSON.stringify(x)),round=v=>Money.round(Number.isFinite(v)?v:0),sum=a=>Money.sum(a.map(v=>Number.isFinite(v)?v:0)),
 amount=v=>round(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),pct=v=>(Number.isFinite(v)?v*100:0).toFixed(1).replace('.',',')+'%',
 ratio=(a,b)=>b?a/b:0,text=v=>String(v??''),safe=v=>text(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function day(value=Date.now()){
 if(value==null||value==='')return null;
 const d=new Date(value);if(!Number.isFinite(+d))return null;
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
function validDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(text(value)))return false;const d=new Date(value+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value}
function addDays(value,n){const d=new Date(value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function dateOf(r){
 for(const k of ['date','operationalDate','businessDate','d'])if(validDate(r[k]))return r[k];
 for(const k of ['occurredAt','completedAt','issuedAt','at','t'])if((typeof r[k]=='number'||/^\d{4}-\d{2}-\d{2}T/.test(text(r[k])))&&day(r[k]))return day(r[k]);
 return null;
}
function context(id,input={}){
 if(!info[id])throw Error('Relatório desconhecido');
 const today=day(input.now??Date.now()),kind=info[id][2],month=input.month||today.slice(0,7);
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Competência inválida');
 const basis=input.basis||'combined';if(!['combined','detailed'].includes(basis))throw Error('Base de vendas inválida');const start=input.start||today.slice(0,7)+'-01',end=input.end||today;
 if(!validDate(start)||!validDate(end)||start>end)throw Error('Informe intervalo de datas válido, com início anterior ou igual ao fim');
 if(input.branch&&String(input.branch)!='1')throw Error('A demonstração possui somente a Filial 01');
 if(kind!='movement'&&input.shift&&input.shift!='all')throw Error('Turno não se aplica a este relatório');
 if(!info[id][3]&&input.shift&&input.shift!='all')throw Error('Turno não se aplica a este relatório');
 return{id,today,kind,start,end,month,basis,shift:input.shift||'all',operator:info[id][3]?input.operator||'all':'all',asOf:input.asOf||today,branch:'1'};
}
function saleFor(r){const id=r.saleId??r.c;return (S.SL||[]).find(s=>String(s.id)===String(id))}
function shiftOf(r){if(r.ss!=null&&r.ss!==0)return String(r.ss);const s=saleFor(r);if(s?.ss)return String(s.ss);return null}
function operatorOf(r){return r.op||r.u||(S.SS||[]).find(s=>String(s.id)===shiftOf(r))?.op||null}
function select(rows,c,dateFn=dateOf){
 const excluded={unknownDate:0,outsidePeriod:0,withoutShift:0,otherShift:0,otherOperator:0};
 const found=[];for(const r of rows||[]){const d=dateFn(r);if(!d){excluded.unknownDate++;continue}if(d<c.start||d>c.end){excluded.outsidePeriod++;continue}
  if(c.shift!='all'){const s=shiftOf(r);if(!s){excluded.withoutShift++;continue}if(c.shift!=s){excluded.otherShift++;continue}}
  if(c.operator!='all'&&operatorOf(r)!=c.operator){excluded.otherOperator++;continue}found.push(r);
 }return{rows:found,excluded};
}
function snapshot(s){if(s.snapshot)return s.snapshot;return Sales.freeze(clone(s))}
function productName(id){return (S.P||[]).find(p=>String(p.id)===String(id))?.n||'Produto '+id}
function records(c){
 const selected=select(S.SL,c),hist=select(S.HD,c,h=>day(h.t));
 const h=c.basis!=='detailed'&&c.shift=='all'&&c.operator=='all'?hist.rows:[];
 return{sales:selected.rows,history:h,excluded:selected.excluded,syntheticExcluded:c.basis==='detailed'||c.shift!='all'||c.operator!='all'?hist.rows.length:0,unknownHistory:hist.excluded.unknownDate};
}
function totals(sales,history=[]){
 const rows={},payments={din:0,pix:0,cartao:0,fiado:0};let rev=0,cmv=0,fees=0,service=0,count=0;
 const add=(id,name,q,v,c)=>{const r=rows[id]||(rows[id]={id,name,q:0,rev:0,cmv:0});r.q+=q;r.rev=sum([r.rev,v]);r.cmv=sum([r.cmv,c])};
 for(const s of sales){const f=snapshot(s);rev=sum([rev,f.net]);cmv=sum([cmv,f.cmv]);service=sum([service,f.service]);count++;
  for(const i of f.items)add(i.id,i.name||productName(i.id),i.q,i.net,round(i.cost*i.q));
  for(const [k,v] of Object.entries(s.pay||{})){payments[k]=sum([payments[k]||0,v]);fees=sum([fees,round(v*txr(k))])}
  if(s.src=='Delivery'){const d=(S.DL||[]).find(x=>'DL-'+x.id==s.id);fees=sum([fees,d?.fee||0])}
 }
 for(const h of history){rev=sum([rev,h.rev]);cmv=sum([cmv,h.cmv]);count+=h.n||0;
  for(const [k,v] of Object.entries(h.pay||{})){payments[k]=sum([payments[k]||0,v]);fees=sum([fees,round(v*txr(k))])}
  const ids=Object.keys(h.q||{}),weights=ids.map(id=>h.abc?.[id]??((S.P||[]).find(p=>String(p.id)==id)?.p||0)*h.q[id]);
  if(ids.length&&weights.some(v=>v>0)){const shares=h.abc?ids.map(id=>Money.cents(h.abc[id]||0)):Money.allocate(h.rev,weights),cost=Money.allocate(h.cmv,weights);
   ids.forEach((id,i)=>add(id,productName(id),h.q[id],shares[i]/100,cost[i]/100));}
 }
 return{rev,cmv,fees,service,count,rows:Object.values(rows),payments};
}
function fiscal(total,rbt,base){
 let i=ANX.findIndex(a=>rbt<=a[0]);if(i<0)i=5;const a=ANX[i],ef=rbt>0?Math.max(0,(rbt*a[1]-a[2])/rbt):0,ic=i<2?.34:i<5?.335:0,pf=i<5?.155:.344;
 const lines=total.rows.filter(r=>r.rev>0).map(r=>{const x=S.FX[r.id]||{},share=ratio(r.rev,total.rev),st=(S.X.stCs||[]).includes(String(x.csosn)),mo=(S.X.mono||[]).some(p=>String(x.ncm||'').replace(/\D/g,'').startsWith(p));return{...r,share,st,mo,reduction:base*share*ef*((st?ic:0)+(mo?pf:0))}});
 const das=base*ef,saving=lines.reduce((s,r)=>s+r.reduction,0);return{i,ef,das,liq:das-saving,saving,lines};
}
function ledger(c){
 const balances={};let bad=0;for(const l of S.LC||[]){if(!validDate(l.d)||l.d>c.end)continue;
  const event=Object.entries(S.cz||{}).find(([,v])=>v==l.id)?.[0],saleId=event&&/^(SL|CMV|SN|COM):/.test(event)?event.slice(event.indexOf(':')+1):null,sale=saleId&&(S.SL||[]).find(s=>String(s.id)==saleId),record={...l,ss:l.ss??sale?.ss};
  if(c.shift!='all'&&shiftOf(record)!=c.shift)continue;if(c.operator!='all'&&operatorOf(record)!=c.operator)continue;
  if(l.d>=c.start&&Money.cents((l.lin||[]).reduce((s,x)=>s+(x.t=='D'?x.v:-x.v),0))!==0)bad++;
  for(const x of l.lin||[]){const a=balances[x.c]||(balances[x.c]={initial:0,debit:0,credit:0});if(l.d<c.start)a.initial=sum([a.initial,x.t=='D'?x.v:-x.v]);else if(x.t=='D')a.debit=sum([a.debit,x.v]);else a.credit=sum([a.credit,x.v]);}
 }return{balances,bad};
}
function query(id,input={}){
 const c=context(id,input),notices=[],out={id,title:info[id][0],filters:c,k:[],h:[],r:[],notices,scope:'',unavailable:false};
 const rowset=(h,r,k=[])=>{out.h=h;out.r=r;out.k=k};
 const noteSelection=s=>{const e=s.excluded;if(e?.unknownDate)notices.push(e.unknownDate+' registro(s) sem data completa foram excluídos; o ano não foi inferido.');if(e?.withoutShift)notices.push(e.withoutShift+' registro(s) sem turno foram excluídos do turno selecionado.');};
 const use=(rows,fn)=>{const result=select(rows,c,fn);noteSelection(result);return result.rows};
 out.scope=c.kind=='current'?'Posição atual na emissão — sem reconstrução histórica':c.kind=='month'?'Competência '+c.month:c.kind=='due'?'Vencimentos de '+c.start+' a '+c.end:'Movimentos de '+c.start+' a '+c.end;
 if(c.kind=='current'&&c.asOf!=c.today){out.unavailable=true;notices.push('Posição histórica indisponível: não há snapshots suficientes para '+c.asOf+'.');return out}
 if(c.kind=='current')notices.push('Datas e turnos não se aplicam a esta posição atual. Cadastros e saldos não representam uma posição histórica.');
 if(id=='vpg'||id=='abc'){if(c.basis==='detailed'){out.scope+=' · Somente vendas detalhadas';notices.push('Somente vendas detalhadas; histórico sintético excluído por escolha da base.');}
  const set=records(c),f=totals(set.sales,set.history);noteSelection(set);if(set.syntheticExcluded)notices.push(set.syntheticExcluded+(c.basis==='detailed'?' totais diários sintéticos excluídos por escolha da base.':' totais diários sintéticos sem turno/operador excluídos.'));
  if(set.history.length)notices.push(set.history.length+' dias sintéticos incluídos, sem vendas individuais; custos por produto distribuídos proporcionalmente quando não guardados.');
  notices.push('Taxas contratuais vigentes estimadas; gorjeta separada da receita. Valores de recebimento podem incluir serviço.');
  if(id=='vpg'){const names={din:'Dinheiro',pix:'PIX',cartao:'Cartão',fiado:'Fiado'},received=sum(Object.values(f.payments));rowset(['Forma','Recebido','Participação','Taxa vigente','Líquido estimado'],Object.keys(names).map(k=>[names[k],amount(f.payments[k]||0),pct(ratio(f.payments[k]||0,received)),pct(txr(k)),amount((f.payments[k]||0)*(1-txr(k)))]),[['Receita sem gorjeta',amount(f.rev)],['Recebimentos',amount(received)],['Vendas',f.count],['Gorjetas',amount(f.service)]]);}
  else{let accumulated=0;const rows=f.rows.sort((a,b)=>b.rev-a.rev).map(r=>{const previous=accumulated;accumulated+=r.rev;return[r.name,r.q,amount(r.rev),pct(ratio(r.rev,f.rev)),pct(ratio(accumulated,f.rev)),ratio(previous,f.rev)<.8?'A':ratio(previous,f.rev)<.95?'B':'C',amount(r.rev-r.cmv),pct(ratio(r.rev-r.cmv,r.rev))]});rowset(['Produto','Qtd','Receita','Participação','Acumulado','Classe','Margem','Margem %'],rows,[['Receita',amount(f.rev)],['CMV',amount(f.cmv)],['Margem bruta',pct(ratio(f.rev-f.cmv,f.rev))]]);}
 }else if(id=='dre'||id=='sim'){
  if(c.month!=c.today.slice(0,7)){
   if(id=='sim'){out.unavailable=true;notices.push('Apuração histórica não guardada. Não há RBT12 de referência validado nem parâmetros por vigência para esta competência; nenhum DAS atual foi reapresentado como histórico.');return out}
   const period={...c,start:c.month+'-01',end:addDays(c.month=='9999-12'?'9999-12-31':new Date(Date.UTC(+c.month.slice(0,4),+c.month.slice(5,7),1)).toISOString().slice(0,10),-1)},a=ledger(period).balances;
   const net=prefix=>sum(Object.entries(a).filter(([code])=>code==prefix||code.startsWith(prefix+'.')).map(([,x])=>x.debit-x.credit)),rev=-net('4.1'),ded=net('4.2'),cost=net('3.1'),loss=net('3.2'),expense=net('3.3');
   out.title='DRE contábil da competência (base detalhada)';notices.push('DRE gerencial histórica indisponível. Abaixo, apenas lançamentos do razão; histórico sintético e despesas fixas vigentes não foram inventados como escrituração histórica.');rowset(['Linha','Valor'],[['Receita bruta',amount(rev)],['Deduções',amount(-ded)],['CMV e perdas normais',amount(-cost)],['Perdas operacionais',amount(-loss)],['Despesas operacionais',amount(-expense)],['Resultado',amount(rev-ded-cost-loss-expense)]]);return out;
  }
  const current={...c,start:c.month+'-01',end:c.today,shift:'all',operator:'all'},selected=records(current),tax=Sales.tax(),base=tax.ref.mes,rbt=tax.ref.rbt,all=totals(tax.ref.sales,tax.ref.history),t={...tax,saving:tax.eco,lines:tax.o.map(m=>({name:productName(m.id),share:m.sh,st:m.st,mo:m.mo,reduction:tax.goodsMes*m.sh*tax.ef*((m.st?tax.ic:0)+(m.mo?tax.pf:0))}))};
  notices.push('Base de mercadorias estimada pelo mix da referência: '+amount(tax.goodsMes)+'. Receita de serviço e gorjeta ficam fora deste cálculo; tributação do serviço não é apurada aqui. '+tax.ref.unknown+' venda(s) sem data e '+tax.ref.outside+' fora da janela excluídas.');
  notices.push('Estimativa gerencial do mês corrente, parcial até '+c.today+'. Histórico sintético não tem lançamentos ou notas individuais. Referência RBT12 = saldo informado + registros datados de '+tax.ref.start+' a '+tax.ref.asOf+'; não substitui apuração por vigência.');
  notices.push('Tabela, cadastro fiscal, listas de segregação, taxas e despesas fixas vigentes na emissão; não é apuração oficial nem transmissão ao PGDAS-D.');
  if(selected.history.length)notices.push('Cobertura sintética no mês: '+day(selected.history[0].t)+' a '+day(selected.history.at(-1).t)+'.');
  if(id=='sim'){rowset(['Produto','Participação na referência','ICMS-ST','Monofásico','Redução estimada'],t.lines.map(r=>[r.name,pct(r.share),r.st?'Sim':'Não',r.mo?'Sim':'Não',amount(r.reduction)]),[['RBT12 de referência',amount(rbt)],['Faixa / alíquota',(t.i+1)+'ª / '+pct(t.ef)],['DAS sem segregação',amount(t.das)],['DAS com segregação',amount(t.liq)]]);}
  else{const fixed=Object.entries(S.X.fx||{}),cost=base*ratio(all.cmv,all.rev),fees=base*ratio(all.fees,all.rev),result=base-t.liq-cost-fees-sum(fixed.map(([,v])=>v));notices.push('CMV e taxas proporcionais ao mix da janela de referência declarada, como o Painel Executivo; despesas fixas mensais integrais, mesmo com receita parcial.');rowset(['Linha','Valor'],[['Receita bruta',amount(base)],['DAS estimado com segregação',amount(-t.liq)],['Receita líquida',amount(base-t.liq)],['CMV estimado',amount(-cost)],['Taxas estimadas',amount(-fees)],...fixed.map(([n,v])=>[n,amount(-v)]),['Resultado operacional',amount(result)]],[['Receita',amount(base)],['Resultado',amount(result)]]);}
 }else if(id=='cp'){
  const rows=use(S.CP,r=>validDate(r.dueDate)?r.dueDate:validDate(r.vc)?r.vc:null);notices.push('Situação atual dos títulos com vencimento no intervalo; não reconstrói carteira em data passada. Vencimento sem ano permanece desconhecido.');rowset(['Fornecedor','Descrição','Vencimento','Valor','Situação'],rows.map(r=>[(S.FO||[]).find(f=>f.id==r.f)?.n||'Fornecedor não informado',r.d,r.dueDate||r.vc,amount(r.v),r.pg?'Pago':'Em aberto']),[['Em aberto',amount(sum(rows.filter(r=>!r.pg).map(r=>r.v)))],['Títulos',rows.length]]);
 }else if(id=='fia'){
  rowset(['Cliente','Documento','Dívida atual','Limite','Uso','Situação'],(S.CL||[]).map(r=>[r.n,text(r.cpf).replace(/.(?=.{4})/g,'*'),amount(r.d),amount(r.l),pct(ratio(r.d,r.l)),r.d?'Em aberto':'Sem dívida']),[['Fiado atual',amount(sum((S.CL||[]).map(r=>r.d)))],['Clientes',S.CL.length]]);notices.push('Sem histórico de títulos, esta posição não oferece aging por data de origem. Saldos iniciais não têm vencimento presumido.');
 }else if(id=='cxa'){
  const rows=use(S.TU,r=>dateOf(r)||day(r.ini??null)),original=r=>window.Cash?Cash.original(clone(r)):r;
  rowset(['Data operacional','Turno','Operador','Esperado original','Contado no fechamento','Diferença original','Esperado na conferência','Diferença após correções','Situação'],rows.map(r=>{const o=original(r),e=window.Cash?Cash.effective(clone(r)):r;return[dateOf(r)||day(r.ini??null),r.ss||'Sem vínculo',r.op,amount(o.esp),amount(o.cont),amount(o.cont-o.esp),amount(e.esp),amount(o.cont-e.esp),typeof cfSt=='function'?cfSt(clone(r)):r.st]}),[['Fechamentos',rows.length],['Quebra original',amount(sum(rows.map(r=>{const o=original(r);return o.cont-o.esp})))]]);
  notices.push('O fechamento original é preservado. Correções revisam somente o controle da Conferência: não reescrevem venda, extrato nem gaveta ativa.');
 }else if(id=='con'){
  const rows=use(S.CO);notices.push('Período pela data civil do extrato; turno/operador pertencem à venda vinculada. Órfãos sem vínculo não têm turno inferido.');rowset(['Data do extrato','Evento','Venda','Meio','Bruto','Tarifa informada','Status'],rows.map(r=>[dateOf(r),r.n,r.saleId||'Sem vínculo',r.m,amount(r.b),r.fee==null?'A conferir':amount(r.fee),window.RECON?RECON.viewStatus(r):r.st]),[['Eventos',rows.length],['Bruto ativo',amount(sum(rows.filter(r=>r.st!='excluido').map(r=>r.b)))]]);
 }else if(id=='nfc'){
  const rows=use(S.NF,r=>dateOf(r)||dateOf(saleFor(r)||{})),sales=use(S.SL),without=sales.filter(s=>!(S.NF||[]).some(n=>String(n.c)==String(s.id)));notices.push('Documentos sem data própria usam a data operacional da venda vinculada; notas sem vínculo e sem data completa são excluídas. Status é o estado atual do documento simulado.');rowset(['Data de referência','Número','Venda','Valor','Hora','Status','Motivo'],rows.map(r=>[dateOf(r)||dateOf(saleFor(r)||{}),r.n,r.c||'Sem vínculo',amount(r.v),r.h,r.st,r.msg||'']),[['Documentos',rows.length],['Vendas sem nota',without.length]]);
 }else if(id=='bal'){
  const l=ledger(c),rows=Object.entries(l.balances).sort(([a],[b])=>a.localeCompare(b)),debit=sum(rows.map(([,v])=>v.debit)),credit=sum(rows.map(([,v])=>v.credit));rowset(['Conta','Descrição','Saldo anterior D-C','Débitos','Créditos','Saldo final D-C'],rows.map(([code,r])=>[code,(S.PC||[]).find(p=>p.cod==code)?.n||'Fora do plano',amount(r.initial),amount(r.debit),amount(r.credit),amount(sum([r.initial,r.debit,-r.credit]))]),[['Débitos',amount(debit)],['Créditos',amount(credit)],['Lançamentos desbalanceados',l.bad]]);notices.push('Somente contas efetivamente lançadas (analíticas); saldos assinados, devedor positivo. Filtro de turno considera apenas eventos vinculados; manuais e aberturas sem turno não pertencem a um turno presumido.');
 }else if(id=='cmv'){
  const rows=(S.P||[]).filter(p=>p.k>0).map(p=>{const theoretical=uTeo(p.id),actual=uReal(p.id);return[p.n,theoretical,actual,actual-theoretical,amount((actual-theoretical)*p.k)]});rowset(['Produto','Teórico acumulado','Real acumulado','Desvio un.','Desvio estimado'],rows);notices.push('Consumo desde o saldo inicial da demonstração, incluindo comandas abertas. Não há inventários históricos nas fronteiras para comparar um intervalo arbitrário. Valoração pelo custo vigente.');
 }else if(id=='est'){
  const rows=S.IN||[];rowset(['Insumo','Saldo atual','Mínimo','Custo vigente','Valor atual','Dias para vencer'],rows.map(r=>[r.n,r.s,r.min,amount(r.cm),amount(r.s*r.cm),r.venc]),[['Estoque atual',amount(sum(rows.map(r=>r.s*r.cm)))],['Abaixo do mínimo',rows.filter(r=>r.s<=r.min).length]]);
 }else if(id=='per'){
  const rows=use(S.PE),sales=records(c),revenue=totals(sales.sales,sales.history).rev;rowset(['Data','Item','Qtd','Motivo','Setor','Responsável','Valor'],rows.map(r=>[dateOf(r),(r.tp=='F'?S.FT:S.IN)?.find(x=>x.id==r.ref)?.n||'Item não identificado',r.q,r.mot,r.setor,r.resp,amount(r.v)]),[['Perdas',amount(sum(rows.map(r=>r.v)))],['Ocorrências',rows.length],['% da receita no período',pct(ratio(sum(rows.map(r=>r.v)),revenue))]]);
 }else if(id=='gor'){
  const rows=use(S.RT.H||[]),active=rows.filter(h=>!h.reversed);rowset(['Data do registro','Competência da base','Fechamento','Situação','Colaborador','Perfil capturado','Peso capturado','Valor distribuído','Base do fechamento','Retido no fechamento'],rows.flatMap(h=>(h.rows?.length?h.rows:[{id:null,v:h.dist}]).map((r,i)=>[dateOf(h),h.period||h.allocation?.period||'Não guardada',h.id||'Legado',h.reversed?'Estornado':h.version===2?'Registrado':'Legado',r.name||(S.EQ||[]).find(e=>e.id==r.id)?.n||(r.id?'Colaborador '+r.id:'Distribuição individual não guardada'),r.role||'Não guardado',r.points??'Não guardado',amount(r.v),i===0?amount(h.base):'',i===0?amount(h.ret):''])),[['Fechamentos',rows.length],['Base ativa',amount(sum(active.map(r=>r.base)))],['Distribuído ativo',amount(sum(active.map(r=>r.dist)))]]);notices.push('Filtro pela data do registro/fechamento, distinta da competência da base. Estornados conservam original e ficam fora dos totais ativos. Nome, regra e valores novos são capturados; legado sem captura permanece identificado. Sem envio externo à folha ou pagamento.');
 }else if(id=='sla'){
  const selected=use(S.KH),rows=selected.filter(r=>Number.isFinite(r.m)&&r.m>=0),groups={},within=r=>r.m<(Number.isFinite(r.late)?r.late:15);for(const r of rows)(groups[r.cat]||(groups[r.cat]=[])).push(r);rowset(['Praça','Pedidos medidos','Média min','No prazo aplicado'],Object.entries(groups).map(([name,measures])=>[name,measures.length,round(measures.reduce((s,r)=>s+r.m,0)/measures.length),pct(measures.filter(within).length/measures.length)]),[['Medições',rows.length],['No prazo aplicado',rows.length?pct(rows.filter(within).length/rows.length):'Sem amostra']]);notices.push('A fila em andamento é posição atual. '+(selected.length-rows.length)+' medição(ões) sem tempo conhecido foram excluídas. Prazo por conclusão é o registrado pela praça; legado sem referência usa 15 min.');
 }else if(id=='aud'){
  const rows=use(S.AUD);rowset(['Data operacional','Hora/instante','Usuário','Evento'],rows.map(r=>[dateOf(r),r.at||r.h,r.u,r.m]),[['Eventos retidos no período',rows.length],['Sensíveis',rows.filter(r=>/cancel|exclu|diverg|sangria|desconto/i.test(r.m)).length]]);notices.push('A demo mantém uma janela curta de auditoria em memória. Ausência de evento não comprova ausência de operação anterior.');
 }else if(id=='lgp'){
  const rows=S.CL||[];rowset(['Cliente','Autorização de fidelidade informada','Telefone','E-mail','Cidade'],rows.map(r=>[r.n,r.lgpd?'Sim':'Não',r.tel?'Informado':'Ausente',r.em?'Informado':'Ausente',r.cid||'']),[['Clientes',rows.length],['Com autorização informada',rows.filter(r=>r.lgpd).length]]);notices.push('A autorização é uma informação do cadastro, sem comprovante de consentimento guardado. Completude de contato e autorização informada não certificam conformidade com a LGPD, proteção de dados ou autenticação de produção.');
 }else if(id=='cnf'){
  const pending=(S.NF||[]).filter(r=>!['Autorizada','Cancelada'].includes(r.st)).length,without=(S.SL||[]).filter(s=>!(S.NF||[]).some(n=>String(n.c)==String(s.id))).length;rowset(['Item','Situação atual','Base'],[['NFC-e pendentes/rejeitadas',pending,'Cenário atual, emissão simulada'],['Vendas sem nota',without,'Cenário atual'],['Turnos sem conferência',(S.TU||[]).filter(r=>(typeof cfSt=='function'?cfSt(clone(r)):r.st)!='Conferido').length,'Cenário atual'],['Empresa / inscrição estadual',S.emp.cnpj&&S.emp.ie?'Informados':'Incompleto','Cadastro atual'],['Calendário fiscal','A validar com contador','Roadmap; sem comprovação de entrega de obrigação']]);
 }
 out.nt=notices.join(' ');return out;
}
function csv(result){
 const cell=v=>{let s=text(v);if(/^[\s]*[=+@-]/.test(s)&&!/^[-]?\d+(,\d+)?$/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
 const rows=[['Relatório',result.title],['Escopo',result.scope],['Filial','01'],['Turno',result.filters.shift],['Operador',result.filters.operator],['Emitido em',result.emittedAt||'Consulta sem emissão'],...result.notices.map(n=>['Observação',n]),[],...result.k.map(r=>[r[0],r[1]]),[],result.h,...result.r];
 return '\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\r\n')+'\r\n';
}
function controls(id,c){
 const kind=info[id][2],shifts=(S.SS||[]).map(s=>[String(s.id),'#'+s.id+' · '+s.op]),operators=[...new Set((S.SS||[]).map(s=>s.op).concat((S.AUD||[]).map(a=>a.u)).filter(Boolean))],option=(v,n,chosen)=>`<option value="${safe(v)}" ${String(v)==String(chosen)?'selected':''}>${safe(n)}</option>`;
 return `<div class="card np"><div class="g g4">${['vpg','abc'].includes(id)?`<label>Base de vendas<select id="rp_basis">${option('combined','Sintético e vendas detalhadas',c.basis)}${option('detailed','Somente vendas detalhadas',c.basis)}</select></label>`:''}<label>Filial<select disabled><option>01 — única filial da demonstração</option></select></label>${kind=='month'?`<label>Competência<input id="rp_month" type="month" value="${safe(c.month)}"></label>`:kind=='current'?'<div><small>Posição na emissão. Período e turno não se aplicam; não há snapshots históricos desta posição.</small></div>':`<label>${kind=='due'?'Vencimentos desde':'Data inicial'}<input id="rp_start" type="date" value="${c.start}"></label><label>${kind=='due'?'Vencimentos até':'Data final'}<input id="rp_end" type="date" value="${c.end}"></label>`}${info[id][3]?`<label>Turno<select id="rp_shift">${option('all','Todos, incluindo sem vínculo',c.shift)}${shifts.map(([v,n])=>option(v,n,c.shift)).join('')}</select></label><label>Operador<select id="rp_operator">${option('all','Todos',c.operator)}${operators.map(v=>option(v,v,c.operator)).join('')}</select></label>`:''}</div><button class="btn" onclick="Reports.apply()">${kind=='current'?'Atualizar posição':'Aplicar filtros e emitir'}</button></div>`;
}
function issue(id,filters={}){
 const result=query(id,filters);result.emittedAt=new Date().toISOString();result.company={name:S.emp.n,cnpj:S.emp.cnpj,uf:S.emp.uf};S.RL.id=id;S.RL.filters=S.RL.filters||{};S.RL.filters[id]=clone(result.filters);S.RL.emission=result;
 log('Relatório emitido: '+result.title+' · '+result.scope);return result;
}
function apply(){try{const id=S.RL.id,old=S.RL.filters?.[id]||{},value=id=>document.getElementById(id)?.value,next={...old};for(const [field,node]of Object.entries({start:'rp_start',end:'rp_end',month:'rp_month',shift:'rp_shift',operator:'rp_operator',basis:'rp_basis'})){const v=value(node);if(v!==undefined)next[field]=v}delete next.now;issue(id,next);render()}catch(e){toast(e.message,1)}}
function current(){const id=S.RL.id;return S.RL.emission?.id==id?S.RL.emission:issue(id,S.RL.filters?.[id]||{})}
function download(id=S.RL.id){try{const result=id==S.RL.id?current():issue(id,S.RL.filters?.[id]||{}),url=URL.createObjectURL(new Blob([csv(result)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='rel_'+id+'_'+(result.filters.kind=='month'?result.filters.month:result.filters.today)+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);log('Relatório exportado: '+result.title+' · '+result.scope)}catch(e){toast(e.message,1)}}
function renderReport(){
 if(!S.RL.id){const groups=[...new Set(definitions.map(r=>r.c))],cat=S.RL.cat||'Todas';return `<h2>Gestão: Central de Relatórios</h2><div class="card"><p>Movimentos têm período; vencimentos têm janela própria; DRE/DAS têm competência. Posições cadastrais e de estoque são atuais, sem reconstrução histórica.</p><button class="btn" onclick="PK.open()">Pacote do contador (ZIP)</button></div><div class="card">${['Todas',...groups].map(c=>`<button class="btn sm ${c==cat?'':'s'}" onclick="rCat('${safe(c)}')">${safe(c)}</button>`).join(' ')}</div>${groups.filter(g=>cat=='Todas'||cat==g).map(g=>`<h3>${safe(g)}</h3><div class="g g4">${definitions.filter(r=>r.c==g).map(r=>`<button class="card" style="text-align:left;color:var(--tx);cursor:pointer" onclick="rOpen('${r.id}')"><b>${safe(r.n)}</b><p><small>${safe(r.d||'Consulta local com escopo explícito')}</small></p></button>`).join('')}</div>`).join('')}`}
 const o=current(),company=o.company;return `<div class="np row" style="justify-content:flex-start"><button class="btn s" onclick="rBack()">← Central de Relatórios</button><button class="btn" onclick="rCsv('${o.id}')">Exportar CSV</button><button class="btn s" onclick="print()">Imprimir / PDF</button></div><div class="card" style="margin-top:10px"><h2>${safe(o.title)}</h2><small>${safe(company.name)} · CNPJ ${safe(company.cnpj)} · Filial 01 ${safe(company.uf)} · ${safe(o.scope)} · turno ${safe(o.filters.shift)} · operador ${safe(o.filters.operator)}<br>Emitido ${safe(new Date(o.emittedAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}))} · dados fictícios</small></div>${controls(o.id,o.filters)}<div class="g g4">${o.k.map(([n,v,c])=>`<div class="card kpi"><small>${safe(n)}</small><b class="${safe(c||'')}">${safe(v)}</b></div>`).join('')}</div><div class="card">${o.notices.map(n=>`<p><small>${safe(n)}</small></p>`).join('')}${o.unavailable?'<p class="wn">Não há resultado numérico confiável para este escopo.</p>':''}${o.h.length?`<div style="overflow:auto"><table><thead><tr>${o.h.map(h=>`<th>${safe(h)}</th>`).join('')}</tr></thead><tbody>${o.r.map(r=>`<tr>${r.map(v=>`<td>${safe(v)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${o.h.length}">Sem registros com os filtros aplicados.</td></tr>`}</tbody></table></div>`:''}</div>`;
}
function install(original){
 definitions=(original||Object.entries(info).map(([id,[n,c]])=>({id,n,c}))).filter(r=>info[r.id]);
 for(const r of definitions)r.run=filters=>query(r.id,filters||S.RL.filters?.[r.id]||{});
 window.rOpen=id=>{try{issue(id,S.RL.filters?.[id]||{});render()}catch(e){toast(e.message,1)}};window.rBack=()=>{S.RL.id=null;render()};window.rCat=c=>{S.RL.cat=c;render()};window.rCsv=download;window.rAll=()=>PK.open();V.rel=renderReport;
}
window.Reports={query,context,day,dateOf,select,totals,csv,controls,issue,apply,download,install,capabilities:info};
install(window.ReportDefinitions);
})();
