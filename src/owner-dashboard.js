/* Etapa 4: entrada gerencial com bases explícitas e pendências acionáveis. */
(()=>{
 const esc=window.safeHTML||((value)=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
 const money=value=>R(Money.round(Number.isFinite(value)?value:0));
 const percent=(part,total)=>total?pp(part/total):'—';
 const canManage=()=>S.role==='Gerente';
 const baseLabel='Realizado no cenário local';
 const copy=v=>JSON.parse(JSON.stringify(v));
 let selectedDate=null,returnContext=null;
 function current(date=selectedDate||Sales.businessDate()){
  const selection=Reports.select(S.SL,{start:date,end:date,shift:'all',operator:'all'}),rows=selection.rows;
  const sales=Sales.fin(copy(rows)),result=Money.sum([sales.rev,-sales.cmv,-sales.tx]);
  const credit=Money.sum(rows.map(row=>row.pay?.fiado||0)),received=Money.sum(rows.flatMap(row=>['din','pix','cartao'].map(key=>row.pay?.[key]||0)));
  const history=(S.HD||[]).reduce((sum,row)=>Money.sum([sum,Number.isFinite(row.rev)?row.rev:0]),0);
  return{sales,result,history,date,credit,received,excluded:selection.excluded.unknownDate};
 }
 function alerts(){if(window.OwnerEvidence)return OwnerEvidence.alerts();return xAl().map((row,index)=>({id:index,level:Math.max(1,Math.min(3,Number(row.s)||1)),title:String(row.t||'Pendência sem título'),detail:String(row.d||'Sem detalhe disponível'),route:String(row.v||'radar')}));}
 function closure(){
  const nfPending=(S.NF||[]).filter(row=>row.st!=='Autorizada'&&row.st!=='Cancelada'),withoutDocument=(S.SL||[]).filter(sale=>!(S.NF||[]).some(doc=>doc.c==sale.id)),unmatched=(S.CO||[]).filter(row=>(window.RECON?RECON.viewStatus(row):row.st)!=='ok'&&row.st!=='excluido'),cash=(S.TU||[]).filter(turn=>!(window.Cash?Cash.status(turn):turn.st).startsWith('Conferido'));
  const checks=[
   {ok:!S.cur&&!S.C.length,title:'Operação encerrada',detail:S.cur?'Caixa ainda aberto':S.C.length+' comanda(s) ainda em atendimento',route:'caixa'},
   {ok:!cash.length,title:'Turnos de caixa conferidos',detail:cash.length+' turno(s) pendente(s) ou divergente(s)',route:'conf'},
   ...(window.FiscalClosure?FiscalClosure.checks():[{ok:!nfPending.length&&!withoutDocument.length,title:'Documentos locais conferidos',detail:nfPending.length+' pendente(s)/rejeitada(s) · '+withoutDocument.length+' venda(s) sem nota',route:'fiscal'}]),
   {ok:!unmatched.length,title:'Conciliação PagBank sem divergência',detail:unmatched.length+' lançamento(s) · '+money(unmatched.reduce((sum,row)=>sum+(Number(row.b)||0),0)),route:'conc'}
  ];
  return{checks,open:checks.filter(check=>!check.ok).length};
 }
 function context(kind){
  const c=current(),tags={
   dono:[['Recorte',baseLabel],['Data operacional',c.date],['Origem','vendas, ficha técnica e eventos do cenário']],
   radar:[['Fila',baseLabel],['Atualização','estado atual do cenário'],['Regra','críticos aparecem primeiro']],
   exec:[['Base da projeção','saldo-base + histórico sintético e vendas datadas do mês corrente'],['Natureza','receita parcial usada como base do cenário; não é apuração oficial'],['Mix de CMV e taxas','registros datados da janela declarada em Origem da estimativa']],
   dash:[['Base da DRE','histórico sintético + todas as vendas do cenário'],['Custos fixos','mensais ÷ 30 × registros sintéticos + premissa adicional de R$ 800'],['Diferença para o painel','painel usa uma data; esta DRE agrega o cenário e não deduz DAS']],
   hist:[['Base',(S.HD||[]).length+' registro(s) sintético(s) carregado(s)'],['Uso','totais sintéticos separados da referência datada e da receita-base mensal'],['Limite','não representa documentos individuais']]
  }[kind]||[];
  return`<div class="owner-context" aria-label="Contexto dos dados">${tags.map(([name,value])=>`<span><b>${esc(name)}:</b> ${esc(value)}</span>`).join('')}</div>`;
 }
 function closureSummary(c){
  const rows=c.checks.map(check=>`<div class="owner-check"><span class="${check.ok?'ok':'bad'}" aria-label="${check.ok?'Concluído':'Pendente'}">${check.ok?'●':'●'}</span><span><b>${esc(check.title)}</b><small>${esc(check.detail)}</small></span><button class="btn sm s" type="button" onclick="go('${esc(check.route)}')">Ver</button></div>`).join('');
  const latest=(S.ownerClosures||[]).find(row=>row.date===Sales.businessDate());
  return`<section class="owner-panel"><h3>Fechamento do dia</h3><p>Posição atual de todas as pendências do cenário. Registro gerencial local após encerrar a operação, sem certificar encerramento fiscal.</p>${rows}<div class="owner-status ${c.open?'':'ok'}">${c.open?`${c.open} pendência(s) ainda bloqueiam o registro final.`:`Sem bloqueio gerencial nesta leitura; limites fiscais permanecem declarados.`}${latest?.fiscalScope==='gerencial-com-ressalva'?' Fechamento original com ressalva de serviço sem NFS-e.':''}${latest?` Último registro: ${esc(latest.by)} às ${esc(latest.at)}.`:''}</div><button class="btn" type="button" ${c.open||!canManage()||latest?'disabled':''} onclick="OwnerDashboard.closeDay()">Registrar fechamento conferido</button>${!canManage()?'<small>Somente o Gerente pode registrar o fechamento.</small>':''}</section>`;
 }
 function owner(){
  const c=current(),a=alerts().slice(0,5),close=closure(),gross=c.sales.rev-c.sales.cmv;
  const alertRows=a.length?a.map(row=>`<article class="owner-alert" data-level="${row.level}"><i aria-hidden="true"></i><div><b>${esc(row.title)}</b><p>${esc(row.detail)}</p></div><button class="btn sm s" type="button" onclick="OwnerDashboard.open('${esc(row.route)}')">Resolver</button><button class="btn sm s owner-alert-source" id="owner-alert-${row.id}" onclick="OwnerDashboard.alertDetail('${row.id}')">Ver origens</button></article>`).join(''):'<div class="owner-empty">Nenhuma pendência priorizada neste cenário.</div>';
  return`<div class="owner-app"><h2>Painel do Dono</h2>${context('dono')}<label for="owner-date">Data operacional<input id="owner-date" type="date" value="${esc(c.date)}" onchange="OwnerDashboard.period(this.value)"></label><p>${c.excluded} venda(s) sem data completa ficam fora deste recorte. <button class="btn s" onclick="OwnerDashboard.report()">Conferir vendas desta data</button></p><div class="owner-kpis"><article class="owner-kpi"><small>Receita de vendas</small><b>${money(c.sales.rev)}</b><small>${baseLabel} · ${c.sales.n} venda(s) · serviço de 10% separado</small></article><article class="owner-kpi"><small>Margem bruta</small><b class="${gross<0?'bad':'ok'}">${percent(gross,c.sales.rev)}</b><small>Receita menos CMV da ficha técnica</small></article><article class="owner-kpi"><small>Resultado antes de fixos e DAS</small><b class="${c.result<0?'bad':'ok'}">${money(c.result)}</b><small>Receita − CMV − taxas de recebimento</small></article><article class="owner-kpi"><small>Histórico sintético do cenário</small><b>${money(c.history)}</b><small>Histórico sintético, separado do realizado</small></article></div><p>Meios recebidos nas vendas: ${money(c.received)} (inclui serviço). Fiado lançado: ${money(c.credit)}; recebimentos de dívidas anteriores são consultados no Caixa.</p><div class="owner-grid"><section class="owner-panel"><h3>Próximas ações</h3><p>Posição atual do cenário, independente da data das vendas acima.</p>${alertRows}<div class="owner-actions"><button class="btn s" type="button" onclick="go('radar')">Ver todas no Radar</button><button class="btn s" type="button" onclick="OwnerDashboard.open('dash')">Analisar DRE</button><button class="btn s" type="button" onclick="OwnerDashboard.open('exec')">Ver projeção</button></div></section>${closureSummary(close)}</div></div>`;
 }
 function radar(){
  const rows=alerts(),counts=[0,0,0,0];rows.forEach(row=>counts[row.level]++);
  return`<main class="owner-app"><h2>Radar do Gerente</h2><p>Fila de problemas: cada alerta informa origem e próxima ação. Não é uma nova apuração financeira.</p>${context('radar')}<div class="owner-kpis"><article class="owner-kpi"><small>Críticos</small><b class="bad">${counts[3]}</b><small>Interrompem ou exigem decisão imediata</small></article><article class="owner-kpi"><small>Atenção</small><b class="wn">${counts[2]}</b><small>Resolver no ciclo operacional</small></article><article class="owner-kpi"><small>Informativos</small><b>${counts[1]}</b><small>Acompanhar sem bloquear a operação</small></article><article class="owner-kpi"><small>Origem</small><b>${rows.length}</b><small>Fiscal, caixa, estoque e financeiro</small></article></div><section class="owner-panel"><h3>Prioridade atual</h3>${rows.length?rows.map(row=>`<article class="owner-alert" data-level="${row.level}"><i aria-hidden="true"></i><div><b>${esc(row.title)}</b><p>${esc(row.detail)}</p></div><button class="btn sm" type="button" onclick="go('${esc(row.route)}')">Abrir detalhe</button><button class="btn sm s owner-alert-source" id="owner-alert-${row.id}" onclick="OwnerDashboard.alertDetail('${row.id}')">Ver origens</button></article>`).join(''):'<div class="owner-empty">Nenhuma pendência aberta.</div>'}</section></main>`;
 }
 function closeDay(){
  if(!canManage()){toast('Somente o Gerente registra o fechamento.',1);return false}
  const c=closure();
  if(c.open){toast('Fechamento bloqueado: resolva as '+c.open+' pendência(s) listadas.',1);return false}
  const date=Sales.businessDate(),records=S.ownerClosures||(S.ownerClosures=[]);
  if(records.some(row=>row.date===date)){toast('O fechamento deste dia já foi registrado.',1);return false}
  const snapshot=current(date),auditBefore=copy(S.AUD),recordsBefore=copy(records);
  try{
  records.unshift({date,by:S.role,at:new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}),revenue:snapshot.sales.rev,sales:snapshot.sales.n,alerts:0,...(window.FiscalClosure?FiscalClosure.closureSnapshot():{})});
  log('Painel do Dono · fechamento conferido em '+date+' · receita '+money(snapshot.sales.rev)+' · '+snapshot.sales.n+' venda(s)');
  }catch(e){S.ownerClosures=recordsBefore;S.AUD=auditBefore;toast('Fechamento não registrado: '+e.message,1);return false}
  toast('Fechamento conferido e registrado na trilha local.');render();return true;
 }
 const old={dono:V.dono,radar:V.radar,exec:V.exec,dash:V.dash,hist:V.hist};
 const withReturn=html=>html.replaceAll('onclick="go(', 'onclick="OwnerDashboard.open(');
 V.dono=()=>withReturn(owner());V.radar=()=>withReturn(radar());
 V.exec=function(){return context('exec')+old.exec.apply(this,arguments).replace('Receita mensal (projeção)','Receita-base projetada (mês)')};
 V.dash=function(){return context('dash')+old.dash.apply(this,arguments)
  .replace('Período: histórico sintético de 60 dias + vendas de hoje. Despesas fixas do histórico = parâmetros mensais ÷ 30 × dias, mais R$ 800 do dia.','Base acumulada: todos os registros sintéticos carregados + todas as vendas do cenário, sem filtro mensal. Despesas fixas = parâmetros mensais ÷ 30 × registros sintéticos + premissa adicional de R$ 800.')
  .replace('DRE gerencial (competência)','DRE gerencial do cenário')};
 V.hist=function(){
  const H=S.HD||[],dates=H.map(h=>Reports.dateOf({t:h.t})).filter(Boolean).sort(),range=dates.length?dates[0]+' a '+dates.at(-1):'sem registros sintéticos datados',total=Money.sum(H.map(h=>h.rev)),count=H.reduce((n,h)=>n+h.n,0),t=Sales.tax(),r=t.ref,template=document.createElement('template');
  template.innerHTML=old.hist.apply(this,arguments);template.content.querySelector('h2').textContent='Histórico sintético carregado';
  template.content.querySelector('.card > small.wn').textContent='Totais diários fictícios do cenário carregado. Não há vendas individuais, NFC-e nem lançamentos contábeis para esses registros. Os totais sintéticos abaixo usam todos os registros; a referência RBT12 e a receita-base mensal usam somente a janela datada descrita em Conferir bases.';
  const labels={
   'Faturamento (60 dias)':['Faturamento sintético carregado',H.length?range+(H.length>dates.length?' · '+(H.length-dates.length)+' registro(s) sem data completa':''):'sem histórico sintético'],
   'Vendas':['Vendas sintéticas',count>0?null:'Sem vendas sintéticas para calcular o ticket médio'],
   'CMV':['CMV sintético',total>0?null:'Margem bruta não apurada: sem receita sintética'],
   'Taxas de adquirência':['Taxas estimadas',total>0?null:'Sem receita sintética para calcular o percentual'],
   'RBT12':['Referência RBT12 (estimada)','Saldo informado + registros datados na janela da referência'],
   'Faixa do Simples':['Faixa estimada do modelo'],
   'Faturamento do mês':['Receita-base do mês (estimada)','DAS estimado sem segregação '+R(t.das)],
   'Quebra de caixa (60 dias)':['Quebra sintética carregada',total>0?null:'Sem receita sintética para calcular o percentual']
  };
  for(const card of template.content.querySelectorAll('.kpi')){const smalls=card.querySelectorAll('small'),next=labels[smalls[0]?.textContent];if(next){smalls[0].textContent=next[0];if(next[1])smalls[1].textContent=next[1];if(next[0]==='CMV sintético'&&!(total>0))card.querySelector('b').textContent='Sem amostra'}}
  const origins=`<details class="card" id="owner-history-reference"><summary>Conferir bases da referência e do mês</summary><p>Referência estimada RBT12: saldo informado ${R(S.X.rbt0)} + sintético datado ${R(r.synthetic)} + vendas detalhadas datadas ${R(r.detailed)} = ${R(r.rbt)}, na janela de ${esc(r.start)} a ${esc(r.asOf)}.</p><p>Receita-base ${esc(r.month)} até ${esc(r.asOf)}: saldo informado ${R(S.X.mes0)} + sintético do mês ${R(r.monthSynthetic)} + vendas detalhadas do mês ${R(r.monthDetailed)} = ${R(r.mes)}.</p><p>${r.unknown} venda(s) sem data completa e ${r.outside} fora da janela excluídas da referência. O total sintético carregado pode incluir registros fora dessa janela. Taxas estimadas usam as premissas vigentes; CMV e quebra sintéticos vêm dos registros. A faixa e o DAS usam o modelo de Tributos, sem apuração legal por vigência. Serviço e gorjeta ficam fora deste DAS; validar premissas com o contador.</p></details>`;
  return context('hist')+template.innerHTML+origins;
 };
 let indicatorDates=null;
 V.indic=function(){const dates=indicatorDates||{start:Sales.today(),end:Sales.today()},report=Reports.query('sla',dates);return`<div class="owner-app"><h2>Indicadores Operacionais</h2><p>Pedido até pronto · medições do período selecionado</p><div class="owner-context"><label>Desde<input id="owner-indic-start" type="date" value="${dates.start}"></label><label>Até<input id="owner-indic-end" type="date" value="${dates.end}"></label><button class="btn" onclick="OwnerDashboard.indicatorPeriod()">Aplicar período</button></div><div class="owner-kpis">${report.k.map(([name,value])=>`<article class="owner-kpi"><small>${esc(name)}</small><b>${esc(value)}</b></article>`).join('')}</div><section class="owner-panel"><table><thead><tr>${report.h.map(name=>`<th>${esc(name)}</th>`).join('')}</tr></thead><tbody>${report.r.map(row=>`<tr>${row.map(value=>`<td>${esc(value)}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="4">Sem amostra de pedidos concluídos com tempo conhecido.</td></tr>'}</tbody></table>${report.notices.map(note=>`<p>${esc(note)}</p>`).join('')}<p>Fila atual: ${S.K.length} ticket(s), independente do período das medições.</p></section></div>`};
 window.OwnerDashboard={current,alerts,closure,closeDay,period(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Reports.day(value+'T12:00:00Z')!==value)return false;selectedDate=value;render();$('#owner-date')?.focus();return true},open(route){if(!NAV.some(n=>n[0]===route))return false;returnContext={route:S.view,scroll:$('#main').scrollTop,focus:document.activeElement?.id};go(route);return true},report(){const date=current().date;Reports.issue('vpg',{start:date,end:date,shift:'all',operator:'all',basis:'detailed'});this.open('rel')},back(){if(!returnContext)return;const target=returnContext;returnContext=null;go(target.route);$('#main').scrollTop=target.scroll;document.getElementById(target.focus)?.focus({preventScroll:true})}};
 const render0=window.render;window.render=function(...args){const result=render0.apply(this,args);if(returnContext&&S.view!==returnContext.route)$('#main').insertAdjacentHTML('afterbegin','<button class="btn s owner-return" onclick="OwnerDashboard.back()">← Voltar ao '+(returnContext.route==='radar'?'Radar':'Painel do Dono')+'</button>');return result};
 const openDetail=OwnerDashboard.open;OwnerDashboard.open=function(...args){const result=openDetail.apply(this,args);if(result){$('#main').scrollTop=0;$('#main .owner-return')?.focus({preventScroll:true})}return result};
 const reset0=window.demoReset;window.demoReset=function(...args){selectedDate=null;returnContext=null;S.ownerClosures=[];return reset0.apply(this,args)};
 const load0=window.demoLoad;window.demoLoad=function(source,...args){let data;try{data=JSON.parse(source)}catch(e){return load0.call(this,source,...args)}if(!data||!Array.isArray(data.SL)||!Array.isArray(data.PC)||!data.X)return load0.call(this,source,...args);if(data.ownerClosures!==undefined&&(!Array.isArray(data.ownerClosures)||data.ownerClosures.some(row=>!row||typeof row.date!=='string'||typeof row.by!=='string'||!Number.isFinite(row.revenue)))){toast('Fechamentos do cenário inválidos.',1);return false}data.ownerClosures=data.ownerClosures||[];selectedDate=null;returnContext=null;return load0.call(this,JSON.stringify(data),...args)};
 S.ownerClosures=S.ownerClosures||[];
 OwnerDashboard.indicatorPeriod=()=>{try{const next={start:$('#owner-indic-start').value,end:$('#owner-indic-end').value};Reports.context('sla',next);indicatorDates=next;render();return true}catch(e){toast(e.message,1);return false}};
 window.fechaDia=closeDay;
})();
