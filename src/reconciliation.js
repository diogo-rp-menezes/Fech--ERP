/* B5 · conciliação de extrato simulado; UC08 / ADR12 / LC09.
 * Nenhuma operação deste módulo recebe webhook real ou cria receita sem venda.
 */
(()=>{
const copy=value=>JSON.parse(JSON.stringify(value)),today=()=>Sales.today(),
 kind=record=>/cart[aã]o/i.test(record.m)?'cartao':/^pix/i.test(record.m)?'pix':null,
 snapshot=r=>Object.fromEntries(['n','m','b','st','saleId','date','expectedDate','fee','liq','duplicateOf','settlement'].filter(k=>r[k]!==undefined).map(k=>[k,copy(r[k])])),
 active=r=>r.st!='excluido',jsarg=value=>esc(JSON.stringify(String(value)));
function access(){if(!['Gerente','Caixa'].includes(S.role))throw Error('Perfil sem acesso à conciliação');if(!S.on)throw Error('Offline: conciliação e liquidação exigem conexão no cenário')}
function reasonText(value){const text=String(value||'').trim();if(text.length<10)throw Error('Informe justificativa com pelo menos 10 caracteres');return text}
function dateValue(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value||'')))throw Error('Data inválida: use o calendário');
 const date=new Date(value+'T12:00:00Z');if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!=value)throw Error('Data inválida');return date;
}
function expectedDate(record,sale){
 if(record.expectedDate){dateValue(record.expectedDate);return record.expectedDate}
 const date=dateValue(sale.date);date.setUTCDate(date.getUTCDate()+(kind(record)=='cartao'?1:0));return date.toISOString().slice(0,10);
}
function expectedFee(record){const method=kind(record);if(!method)throw Error('Meio de pagamento não suportado');return Money.round(record.b*txr(method))}
function feeValue(value,gross){const cents=Money.cents(value),max=Money.cents(gross);if(cents<0||cents>max)throw Error('Tarifa real deve estar entre zero e o valor bruto');return cents/100}
function classify(record,sales=S.SL,records=S.CO){
 const sale=sales.find(s=>String(s.id)==String(record.saleId));if(!sale)return{st:'orf',message:'Sem venda vinculada'};
 const method=kind(record);if(!method)return{st:'div',message:'Meio de pagamento não suportado'};
 if(!(Number.isFinite(sale.pay?.[method])&&Money.cents(sale.pay[method])>0))return{st:'div',message:'Venda sem pagamento neste meio'};
 if(Money.cents(record.b)!=Money.cents(sale.pay[method]))return{st:'div',message:'Valor do extrato difere do pagamento da venda'};
 if(records.some(r=>r!==record&&active(r)&&r.st=='ok'&&String(r.saleId)==String(sale.id)&&kind(r)==method))return{st:'div',message:'Outro evento já concilia este pagamento; possível duplicidade'};
 try{const actual=dateValue(record.date),expected=dateValue(expectedDate(record,sale));if(Math.abs(+actual-expected)>864e5)return{st:'div',message:'Data fora da janela simulada de liquidação (±1 dia)'}}catch(e){return{st:'div',message:e.message}}
 return{st:'ok',message:'Referência, meio, valor e janela conferem',sale,method};
}
function canPost(record){try{return !!S.cz['SL:'+record.saleId]&&classify(record).st=='ok'&&record.fee!=null&&feeValue(record.fee,record.b)>=0}catch(e){return false}}
function isBooked(r){return !!(r.liq&&S.cz['LQ:'+r.n]&&S.LC.some(l=>l.id==S.cz['LQ:'+r.n]))}
function viewStatus(r){if(!active(r))return 'excluido';try{return classify(r).st}catch(e){return 'div'}}
function find(id){const rows=S.CO.filter(r=>r.n==id);if(rows.length!=1)throw Error(rows.length?'Referência de evento duplicada no cenário':'Evento não encontrado');return rows[0]}
function trace(record,action,reason,before){
 if(!record.original)record.original=copy(before||snapshot(record));
 (record.trail||(record.trail=[])).push({at:new Date().toISOString(),by:S.role,action,reason,before:before||null,after:snapshot(record)});
}
function ingest(event){
 access();if(!event||typeof event.n!='string'||!event.n.trim())throw Error('Evento precisa de referência única');
 const existing=S.CO.find(r=>r.n==event.n);if(existing){trace(existing,'reprocessamento ignorado','Chave de idempotência já recebida',snapshot(existing));return existing}
 if(!(Money.cents(event.b)>0))throw Error('Bruto do evento deve ser positivo');
 const record=copy(event);if(record.fee!=null)record.fee=feeValue(record.fee,record.b);
 record.original=copy(event);record.st=classify(record).st;record.trail=[];trace(record,'recebido','Evento de extrato simulado recebido',null);S.CO.push(record);return record;
}
function resolve(id,options={}){
 access();const reason=reasonText(options.reason),record=find(id);if(isBooked(record)||record.st=='excluido')throw Error('Evento liquidado ou excluído não pode ser resolvido novamente');
 const next={...record},before=snapshot(record),action=options.action||'link';if(record.liq&&!isBooked(record)){next.liq=0;next.settlement=null}
 if(!['link','adjust','exclude'].includes(action))throw Error('Ação de resolução inválida');
 next.saleId=options.saleId??record.saleId;
 const sale=S.SL.find(s=>String(s.id)==String(next.saleId));if(!sale)throw Error('Selecione uma venda real para vincular o evento');
 const method=kind(next),gross=sale.pay?.[method];if(!method||!Number.isFinite(gross)||Money.cents(gross)<=0)throw Error('Venda sem pagamento neste meio');
 if(options.date!==undefined)next.date=options.date;
 if(options.expectedDate!==undefined)next.expectedDate=options.expectedDate;
 if(action=='adjust')next.b=Money.round(gross);
 if(options.fee!==undefined)next.fee=feeValue(options.fee,next.b);
 if(next.fee!=null)next.fee=feeValue(next.fee,next.b);
 if(action=='exclude'){
  const other=find(options.duplicateOf);
  if(other===record||!active(other)||other.st!='ok'||String(other.saleId)!=String(sale.id)||kind(other)!=method||Money.cents(other.b)!=Money.cents(next.b))throw Error('Identifique o outro evento conciliado do mesmo pagamento e valor para excluir a duplicidade');
  next.st='excluido';next.duplicateOf=other.n;
 }else{
  // Ignora a própria instância antiga na verificação de duplicidade.
  const status=classify(next,S.SL,S.CO.filter(r=>r!==record));if(status.st!='ok')throw Error(status.message);
  next.st='ok';next.expectedDate=expectedDate(next,sale);
 }
 Object.assign(record,next);trace(record,action=='exclude'?'duplicidade excluída':action=='adjust'?'extrato ajustado e vinculado':'venda vinculada',reason,before);log('Conciliação '+record.n+': '+reason);return record;
}
function setFee(id,value,reason){
 access();reason=reasonText(reason);const record=find(id);if(record.liq||!active(record))throw Error('Evento liquidado ou excluído não permite editar tarifa');
 const fee=feeValue(value,record.b),before=snapshot(record);record.fee=fee;record.feeSource='Extrato simulado informado pelo operador';trace(record,'tarifa real conferida',reason,before);log('Tarifa conferida '+record.n+': '+reason);return record;
}
function liquidation(record){
 if(record.fee==null)throw Error('Informe e confira a tarifa real do extrato antes de liquidar');
 const actual=feeValue(record.fee,record.b),expected=expectedFee(record),net=Money.sum([record.b,-actual]);
 const lines=[{c:'1.1.01.03',t:'C',v:Money.round(record.b)}];
 if(net>0)lines.push({c:'1.1.01.02',t:'D',v:net});if(actual>0)lines.push({c:'3.3.06',t:'D',v:actual});
 return{gross:Money.round(record.b),feeExpected:expected,feeActual:actual,feeDelta:Money.sum([actual,-expected]),net,lines};
}
function settle(id){
 access();const record=find(id),key='LQ:'+record.n;
 if(record.liq&&S.cz[key]){if(!S.LC.some(l=>l.id==S.cz[key]))throw Error('Liquidação sem lançamento contábil correspondente');return{...record.settlement,journalId:S.cz[key],already:true}}
 if(record.liq)throw Error('Evento marcado como liquidado sem contabilização; confira a trilha');
 if(record.st!='ok')throw Error('Somente eventos conciliados podem liquidar');
 const status=classify(record);if(status.st!='ok')throw Error(status.message);
 const plan=liquidation(record),date=record.date;
 if(S.CO.some(r=>r!==record&&r.liq&&r.st=='ok'&&!S.cz['LQ:'+r.n]))throw Error('Regularize os outros eventos marcados como liquidados sem contabilização');
 if(S.fc.includes(date.slice(0,7)))throw Error('Período contábil fechado: liquidação bloqueada');
 if(plan.lines.some(line=>!S.PC.some(account=>account.cod==line.c&&account.t=='A'&&account.a)))throw Error('Conta contábil analítica ausente ou inativa');
 const before=snapshot(record),ledger=copy(S.LC),keys=copy(S.cz),sales=copy(S.SL),history=copy(S.HD||[]);
 try{
  record.liq=1;CX.sync();
  const saleEntry=S.LC.find(l=>l.id==S.cz['SL:'+status.sale.id]),journal=S.LC.find(l=>l.id==S.cz[key]);
  if(!saleEntry||!journal||!saleEntry.lin.some(l=>l.c=='1.1.01.03'&&l.t=='D'&&Money.cents(l.v)>=Money.cents(record.b)))throw Error('Contabilização da venda ou liquidação não confirmada');
  if(Money.cents(Money.sum(journal.lin.map(l=>l.t=='D'?l.v:-l.v)))!=0)throw Error('Contabilização da liquidação ficou desbalanceada');
  record.settlement={...plan,lines:undefined,date,journalId:journal.id};trace(record,'liquidado e contabilizado','Tarifa real do extrato simulado reconhecida em LC09',before);log('Liquidação '+record.n+' contabilizada com tarifa real');return record.settlement;
 }catch(error){S.LC=ledger;S.cz=keys;S.SL=sales;S.HD=history;delete record.liq;if(before.liq!==undefined)record.liq=before.liq;throw error}
}
function ui(action){try{const result=action();render();return result}catch(e){toast(e.message,1)}}
function edit(id){ui(()=>{
 const r=find(id),sale=S.SL.find(s=>String(s.id)==String(r.saleId));
 modal(`<h3>Conferir evento ${esc(r.n)}</h3><p>Extrato simulado · ${esc(r.m)} · bruto ${R(r.b)}</p><label>Resolução<select id="rc_action"><option value="link">Vincular à venda, preservando o bruto</option><option value="adjust">Corrigir bruto do extrato para o pagamento da venda</option><option value="exclude">Excluir evento duplicado da conciliação</option></select></label><label>Venda de referência<select id="rc_sale"><option value="">Selecione</option>${S.SL.filter(s=>Number.isFinite(s.pay?.[kind(r)])&&s.pay[kind(r)]>0).map(s=>`<option value="${esc(s.id)}" ${String(s.id)==String(r.saleId)?'selected':''}>${esc(s.id)} · ${R(s.pay[kind(r)])} · ${esc(s.date||'sem data')}</option>`).join('')}</select></label><label>Data do extrato<input id="rc_date" type="date" value="${esc(r.date||today())}"></label><label>Data prevista no cenário (PIX D+0; cartão D+1)<input id="rc_expected" type="date" value="${esc(r.expectedDate||(sale?expectedDate(r,sale):today()))}"></label><label>Duplicado do evento<select id="rc_dup"><option value="">Somente ao excluir duplicidade</option>${S.CO.filter(x=>x!==r&&x.st=='ok').map(x=>`<option value="${esc(x.n)}">${esc(x.n)} · ${esc(x.saleId||'sem vínculo')} · ${R(x.b)}</option>`).join('')}</select></label><label>Justificativa (mínimo 10 caracteres)<textarea id="rc_reason"></textarea></label><p><small>Ajustar o extrato não altera a venda nem cria receita. A resolução guarda antes/depois e responsável. Datas são premissas simuladas, com janela de ±1 dia.</small></p><button class="btn" onclick="RECON.saveResolution(${jsarg(r.n)})">Registrar resolução</button> <button class="btn s" onclick="closeM()">Cancelar</button>`);
 })}
function saveResolution(id){ui(()=>{resolve(id,{action:$('#rc_action').value,saleId:$('#rc_sale').value,date:$('#rc_date').value,expectedDate:$('#rc_expected').value,duplicateOf:$('#rc_dup').value,reason:$('#rc_reason').value});closeM()})}
function feeDialog(id){ui(()=>{const r=find(id);modal(`<h3>Tarifa do extrato simulado · ${esc(r.n)}</h3><p>Bruto ${R(r.b)} · tarifa contratada ${R(expectedFee(r))}</p><label>Tarifa cobrada no extrato (R$)<input id="rc_fee" type="number" min="0" max="${r.b}" step="0.01" value="${r.fee??''}"></label><label>Justificativa (mínimo 10 caracteres)<textarea id="rc_reason"></textarea></label><button class="btn" onclick="RECON.saveFee(${jsarg(r.n)})">Conferir tarifa</button> <button class="btn s" onclick="closeM()">Cancelar</button>`);})}
function saveFee(id){ui(()=>{if($('#rc_fee').value==='')throw Error('Informe a tarifa real, inclusive quando zero');setFee(id,Number($('#rc_fee').value),$('#rc_reason').value);closeM()})}
function trailDialog(id){ui(()=>{const r=find(id);modal(`<h3>Trilha · ${esc(r.n)}</h3><p>Original preservado; nenhuma resolução apaga a origem.</p><pre>${esc(JSON.stringify({original:r.original||snapshot(r),trail:r.trail||[]},null,2))}</pre><button class="btn s" onclick="closeM()">Fechar</button>`);$('#mb').style.width='760px'})}
function demo(){return ui(()=>{access();const p=S.P.find(p=>!p.off&&pr(p)>0&&(!p.r||p.s>=1));if(!p)throw Error('Sem produto disponível para a venda fictícia');const id='DEMO-CONC-'+(S.SL.filter(s=>String(s.id).startsWith('DEMO-CONC-')).length+1),gross=pr(p),sale={id,h:new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'}).slice(0,5),date:Sales.businessDate(),ss:S.cur||0,src:'Demonstração',it:[[p.id,1]],d:0,sv:0,pay:{din:0,pix:gross,cartao:0,fiado:0}};p.s--;S.SL.push(sale);Sales.freeze(sale);ingest({n:'PIX-'+id,m:'PIX',b:Money.sum([gross,1]),saleId:id,date:today(),expectedDate:today()});nfAuto();log('Demo: venda fictícia '+id+' e extrato com R$ 1,00 de divergência');toast('Venda fictícia criada; ajuste o extrato com justificativa para demonstrar a conciliação');return id})}
window.RECON={demo,canPost,isBooked,viewStatus,kind,classify,expectedFee,expectedDate,feeValue,liquidation,ingest,resolve,setFee,settle,active,edit,saveResolution,feeDialog,saveFee,trailDialog,settleUI:id=>ui(()=>settle(id))};
V.conc=()=>{
 if(!['Gerente','Caixa'].includes(S.role))return '<div class="card">Perfil sem acesso à conciliação.</div>';
 const records=S.CO.filter(active),pending=records.filter(r=>viewStatus(r)!='ok'),liquidated=records.filter(isBooked),labels={ok:['Conciliado','ok'],div:['Divergente','wn'],orf:['Órfão','bad'],excluido:['Duplicidade excluída','mu']};
 return`<h2>Conciliação PagBank · extrato simulado</h2><div class="card"><small>Sem conexão real com PagBank. Correspondência por venda, meio e valor exato; datas simuladas com tolerância de ±1 dia. Tarifa real informada do extrato, distinta da contratada. Eventos sem venda permanecem para apuração.</small></div><div class="g g4"><div class="card kpi"><small>Bruto ativo</small><b>${R(Money.sum(records.map(r=>r.b)))}</b></div><div class="card kpi"><small>Pendências</small><b class="${pending.length?'bad':'ok'}">${pending.length}</b></div><div class="card kpi"><small>Tarifa real liquidada</small><b>${R(Money.sum(liquidated.map(r=>r.settlement?.feeActual??r.fee??0)))}</b></div><div class="card kpi"><small>Diferença para contratada</small><b>${R(Money.sum(liquidated.map(r=>r.settlement?.feeDelta??0)))}</b></div></div><button class="btn i" onclick="hook()">Simular evento PIX sem venda</button> <button class="btn s" onclick="RECON.demo()">Simular divergência vinculada</button><div class="card" style="margin-top:12px;overflow:auto"><table><tr><th>Evento / data</th><th>Venda</th><th>Meio</th><th>Bruto</th><th>Contratada</th><th>Cobrada</th><th>Diferença</th><th>Status</th><th>Ações</th></tr>${S.CO.map(r=>{const view=viewStatus(r),booked=isBooked(r),label=labels[view]||['A conferir','wn'],expected=r.settlement?.feeExpected??expectedFee(r),actual=r.settlement?.feeActual??r.fee;return`<tr><td>${esc(r.n)}<br><small>${esc(r.date||'data a conferir')}</small></td><td>${esc(r.saleId||'Sem vínculo')}</td><td>${esc(r.m)}</td><td>${R(r.b)}</td><td>${R(expected)}</td><td>${actual==null?'A conferir':R(actual)}</td><td>${actual==null?'—':R(Money.sum([actual,-expected]))}</td><td><span class="${label[1]}">${label[0]}${booked?' · liquidado':r.liq?' · marcação legada a conferir':''}</span></td><td>${active(r)&&!booked?`${view!='ok'||r.liq?`<button class="btn sm s" onclick="RECON.edit(${jsarg(r.n)})">Resolver</button> `:''}<button class="btn sm s" onclick="RECON.feeDialog(${jsarg(r.n)})">Conferir tarifa</button> ${view=='ok'&&!r.liq?`<button class="btn sm" onclick="RECON.settleUI(${jsarg(r.n)})">Liquidar</button>`:''}`:''} <button class="btn sm s" onclick="RECON.trailDialog(${jsarg(r.n)})">Trilha</button></td></tr>`}).join('')}</table></div><div class="card"><h3>Como a liquidação fecha</h3><p>Débito em Bancos pelo líquido + débito em 3.3.06 pela tarifa efetivamente cobrada; crédito em Adquirentes a receber pelo bruto. A diferença para a taxa contratada aparece acima e na trilha, sem duplicar a despesa.</p><small>Eventos excluídos por duplicidade não liquidam nem criam receita. Período fechado, conta inativa, vínculo inconsistente e offline bloqueiam a liquidação.</small></div>`;
};
window.liqAll=()=>ui(()=>{let count=0;for(const r of S.CO.filter(r=>r.st=='ok'&&!r.liq)){settle(r.n);count++}toast(count?count+' evento(s) liquidado(s)':'Nada a liquidar')});
})();
