/* B8: calendário de 30 dias. Só agenda evento aberto com data conhecida. */
(()=>{
 const round=v=>Money.round(v),sum=v=>Money.sum(v),iso=()=>Sales.today(),add=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)},valid=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(v||'')))return false;const d=new Date(v+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v};
 function event(date,value,kind,label,source){return{date,value:round(value),kind,label,source}}
 function build(start=iso(),days=30){
  if(!valid(start)||!Number.isInteger(days)||days<1||days>366)throw Error('Período de projeção inválido');
  const end=add(start,days-1),events=[],excluded=[];
  // A gaveta é saldo de abertura observado; saldos bancários não são inferidos.
  for(const s of S.SL||[])if(s.src==='Delivery'&&s.receivable&&!s.receivable.settlement)excluded.push({source:'Delivery',label:'Pedido '+(s.deliveryId||s.id)+' · '+(s.channel||s.receivable.channel||'canal'),reason:'repasse do canal não confirmado; sem data de liquidação, fora da disponibilidade projetada'});
  for(const r of S.CO||[]){
   if(r.st==='excluido'||(window.RECON&&RECON.isBooked(r)))continue;
   if(r.liq){excluded.push({source:'Conciliação',label:r.n,reason:'marcação legada de liquidado sem contrapartida contábil comprovada'});continue}
   if(r.st!=='ok'){excluded.push({source:'Conciliação',label:r.n,reason:'evento não conciliado'});continue}
   const date=r.expectedDate||r.date;if(!valid(date)){excluded.push({source:'Conciliação',label:r.n,reason:'sem data de liquidação'});continue}
   if(date<start||date>end)continue;if(r.fee==null){excluded.push({source:'Conciliação',label:r.n,reason:'tarifa real ainda não conferida'});continue}
   events.push(event(date,round(r.b-r.fee),'in','Repasse '+r.n,'conciliação'));
  }
  for(const c of S.CP||[]){
   if(c.pg)continue;const date=c.dueDate;if(!valid(date)){excluded.push({source:'Contas a pagar',label:c.d,reason:'vencimento sem ano/data ISO'});continue}if(date<start||date>end)continue;events.push(event(date,-c.v,'out','Fornecedor: '+c.d,'contas a pagar'));
  }
  if(window.Fiado)for(const c of S.CL||[])for(const t of Fiado.titles(c.id)){
   if(!(t.open>0))continue;if(!valid(t.dueDate)){excluded.push({source:'Fiado',label:c.n+' · '+t.id,reason:t.dueDate?'vencimento inválido':'saldo sem vencimento'});continue}if(t.dueDate<start){excluded.push({source:'Fiado',label:c.n+' · '+t.id,reason:'título vencido; sem nova data de recebimento confirmada'});continue}if(t.dueDate>end)continue;events.push(event(t.dueDate,t.open,'in','Fiado: '+c.n,'fiado'));
  }
  const rows=[];let balance=round(S.din||0);for(let i=0;i<days;i++){const date=add(start,i),dayEvents=events.filter(e=>e.date===date),incoming=sum(dayEvents.filter(e=>e.value>0).map(e=>e.value)),outgoing=sum(dayEvents.filter(e=>e.value<0).map(e=>-e.value));balance=sum([balance,incoming,-outgoing]);rows.push({date,incoming,outgoing,balance,events:dayEvents})}
  return{start,end,openingCash:round(S.din||0),events,excluded,rows,ending:balance,incoming:sum(events.filter(e=>e.value>0).map(e=>e.value)),outgoing:sum(events.filter(e=>e.value<0).map(e=>-e.value))};
 }
 function view(){const f=build(),late=f.rows.filter(r=>r.balance<0),upcoming=f.rows.filter(r=>r.events.length),fmt=r=>r.date.slice(8)+'/'+r.date.slice(5,7);return`<h2>Retaguarda: Fluxo de Caixa · 30 dias</h2><div class="card"><small>Agenda somente recebimentos e pagamentos em aberto com data conhecida. Saldo inicial é a gaveta observada; saldo bancário não foi inferido. Eventos conciliados já liquidados, duplicidades excluídas e pendências não são contados novamente.</small></div><div class="g g4"><div class="card kpi"><small>Gaveta na abertura</small><b>${R(f.openingCash)}</b></div><div class="card kpi"><small>Entradas agendadas</small><b>${R(f.incoming)}</b></div><div class="card kpi"><small>Saídas agendadas</small><b>${R(f.outgoing)}</b></div><div class="card kpi"><small>Saldo no dia 30</small><b class="${f.ending<0?'bad':'ok'}">${R(f.ending)}</b></div></div><div class="card" style="overflow:auto"><h3>Calendário</h3><table><tr><th>Data<th>Entradas<th>Saídas<th>Saldo projetado<th>Eventos</tr>${f.rows.map(r=>`<tr><td>${fmt(r)}<td>${r.incoming?R(r.incoming):'—'}<td>${r.outgoing?R(r.outgoing):'—'}<td class="${r.balance<0?'bad':''}">${R(r.balance)}<td><small>${r.events.map(e=>esc(e.label)+' ('+R(e.value)+')').join('<br>')||'—'}</small></tr>`).join('')}</table></div><div class="card"><h3>Excluídos da projeção</h3>${f.excluded.length?`<table><tr><th>Origem<th>Referência<th>Motivo</tr>${f.excluded.map(e=>`<tr><td>${esc(e.source)}<td>${esc(e.label)}<td>${esc(e.reason)}</tr>`).join('')}</table>`:'<p>Não há eventos excluídos.</p>'}${late.length?`<p class="bad"><b>Saldo negativo projetado em ${late.map(r=>fmt(r)).join(', ')}.</b> Revise vencimentos, saldo bancário e recebimentos.</p>`:'<p class="ok">Nenhum saldo negativo projetado no horizonte.</p>'}</div>`}
 window.CashForecast={build,view};V.fluxo=view;
})();
