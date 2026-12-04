/* A3/A4/A6/A10: valores de venda congelados e base tributária sem gorjeta. */
window.Sales=(()=>{
const round=v=>Money.round(v),sum=v=>Money.sum(v);
function today(value=Date.now()){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value)).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day}
function businessDate(id=S.cur){const turn=(S.SS||[]).find(t=>t.id==id);return today(turn?turn.ini:Date.now())}
function order(c){
 const gross=sum(c.i.map(x=>round(pr(P(x.p))*x.q))),discount=round(Math.min(gross,Math.max(0,c.d||0))),net=round(gross-discount),service=c.sv?round(gross*.1):0;
 return{gross,discount,net,service,total:sum([net,service])};
}
function freeze(s){
 if(s.snapshot){if(!s.snapshot.fxCaptured&&S.FX){s.snapshot.items.forEach(i=>i.fx={...S.FX[i.id]});s.snapshot.fxCaptured=true}return s.snapshot}
 const items=s.it.map(([id,q])=>{const p=P(id);return{id,q,u:round(pr(p)),cost:round(p.k||0),cat:p.c,kind:/servi[cç]o/i.test(p.bom||'')||/servi[cç]o/i.test(p.cat||'')?'service':'goods',stock:p.bom=='Revenda'?'1.1.04.03':'1.1.04.01',name:p.n,fx:{...(S.FX||{})[id]}}});
 const gross=sum(items.map(i=>round(i.u*i.q))),discount=round(Math.min(gross,Math.max(0,s.d||0))),net=round(gross-discount),paid=sum(Object.values(s.pay||{})),service=s.sv===undefined?round(Math.max(0,paid-net)):s.sv?round(gross*.1):0;
 let parts;
 if(s.loyalty){const r=s.loyalty;if(r.value!==10||r.points!==20||r.clientId!==s.cl||Money.sum([r.baseDiscount,10])!==discount)throw Error('Benefício inválido na venda.');const manualNet=round(gross-r.baseDiscount),base=Money.allocateCapped(manualNet,items.map(i=>i.u*i.q),items.map(i=>Money.cents(i.u*i.q))),caps=base.map((v,i)=>items[i].kind==='goods'?v:0);if(caps.reduce((n,v)=>n+v,0)<1000)throw Error('Mercadorias insuficientes para o benefício.');const take=Money.allocateCapped(10,caps,caps);parts=base.map((v,i)=>v-take[i]);}
 else parts=gross?Money.allocateCapped(net,items.map(i=>i.u*i.q),items.map(i=>Money.cents(i.u*i.q))):items.map(()=>0);
 items.forEach((i,k)=>i.net=parts[k]/100);
 s.snapshot={items,gross,discount,net,service,total:sum([net,service]),cmv:sum(items.map(i=>round(i.cost*i.q))),fxCaptured:!!S.FX};
 s.date=s.date||businessDate(s.ss);s.snapshotOrigin=s.snapshotOrigin||'Preços e custos capturados no cenário de demonstração';
 return s.snapshot;
}
function fin(rows=S.SL){
 const abc={},q={},revenues=[],costs=[],fees=[];let service=0,serviceItems=0;
 for(const s of rows){const f=freeze(s);revenues.push(f.net);costs.push(f.cmv);service=sum([service,f.service]);
  for(const i of f.items){abc[i.id]=sum([abc[i.id]||0,i.net]);q[i.id]=(q[i.id]||0)+i.q;if(i.kind=='service')serviceItems=sum([serviceItems,i.net])}
  for(const [k,v]of Object.entries(s.pay||{}))fees.push(round(v*txr(k)));
  if(s.src=='Delivery'){const d=(S.DL||[]).find(o=>'DL-'+o.id==s.id);if(d)fees.push(round(d.fee||0))}
 }
 const rev=sum(revenues);return{rev,serviceItems,goodsRev:sum([rev,-serviceItems]),cmv:sum(costs),tx:sum(fees),n:rows.length,abc,q,service};
}
function historical(h){
 if(!h.abc){const ids=Object.keys(h.q),weights=ids.map(id=>pr(P(id))*h.q[id]),parts=weights.some(v=>v>0)?Money.allocate(h.rev,weights):weights.map(()=>0);h.abc=Object.fromEntries(ids.map((id,k)=>[id,parts[k]/100]))}
 return h.abc;
}
function all(sales=S.SL,history=S.HD||[]){
 const r=fin(sales);
 for(const h of history){r.rev=sum([r.rev,h.rev]);r.cmv=sum([r.cmv,h.cmv]);r.tx=sum([r.tx,round(h.pay.pix*txr('pix')+h.pay.cartao*txr('cartao'))]);r.n+=h.n;
  for(const [id,v] of Object.entries(historical(h)))r.abc[id]=sum([r.abc[id]||0,v]);
  for(const [id,v] of Object.entries(h.q))r.q[id]=(r.q[id]||0)+v;
 }return r;
}
function reference(asOf=today()){
 const valid=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value||'')))return false;const d=new Date(value+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value};
 if(!valid(asOf))throw Error('Data de referência inválida.');
 const cutoff=new Date(asOf+'T12:00:00Z');cutoff.setUTCFullYear(cutoff.getUTCFullYear()-1);const start=cutoff.toISOString().slice(0,10),month=asOf.slice(0,7),copy=x=>JSON.parse(JSON.stringify(x));
 const dateOf=s=>{for(const k of ['date','operationalDate','businessDate','d'])if(valid(s[k]))return s[k];for(const k of ['occurredAt','completedAt','issuedAt','at','t'])if((typeof s[k]==='number'||/^\d{4}-\d{2}-\d{2}T/.test(String(s[k]||'')))&&Number.isFinite(+new Date(s[k])))return today(s[k]);return null};
 let unknown=0,outside=0;const sales=(S.SL||[]).filter(s=>{const d=dateOf(s);if(!d){unknown++;return false}if(d<start||d>asOf){outside++;return false}return true}).map(copy);
 const history=(S.HD||[]).filter(h=>Number.isFinite(+new Date(h.t))&&today(h.t)>=start&&today(h.t)<=asOf).map(copy);
 const monthSales=sales.filter(s=>dateOf(s).startsWith(month)),monthHistory=history.filter(h=>today(h.t).startsWith(month)),mix=all(sales,history),monthly=all(monthSales,monthHistory);
 const monthDetailed=fin(monthSales).rev,monthSynthetic=sum(monthHistory.map(h=>h.rev)),detailed=fin(sales).rev,synthetic=sum(history.map(h=>h.rev));
 return{asOf,start,month,mix,monthly,unknown,outside,sales,history,monthSales,monthHistory,monthDetailed,monthSynthetic,detailed,synthetic,mes:sum([S.X.mes0||0,monthly.rev]),rbt:sum([S.X.rbt0||0,mix.rev])};
}
function tax(){
 const X=S.X,ref=reference(),f=ref.mix,rbt=ref.rbt,mes=ref.mes;let i=ANX.findIndex(a=>rbt<=a[0]);if(i<0)i=5;
 const a=ANX[i],ef=rbt>0?Math.max(0,(rbt*a[1]-a[2])/rbt):0,ic=i<2?.34:i<5?.335:0,pf=i<5?.155:.344;
 const goods=Object.entries(f.abc).filter(([id,v])=>v>0&&!(P(+id)&&(/servi[cç]o/i.test(P(+id).bom||'')||/servi[cç]o/i.test(P(+id).c||'')))),goodsRev=sum(goods.map(([,v])=>v));
 const o=goods.map(([id,v])=>{const x=S.FX[id]||{};return{id:+id,sh:goodsRev?v/goodsRev:0,st:X.stCs.includes(String(x.csosn)),mo:X.mono.some(p=>String(x.ncm||'').replace(/\D/g,'').startsWith(p))}});
 const goodsMes=f.rev?round(mes*goodsRev/f.rev):0,das=round(goodsMes*ef),liq=o.length?round(o.reduce((s,m)=>s+goodsMes*m.sh*ef*(1-(m.st?ic:0)-(m.mo?pf:0)),0)):0;
 return{inc:o.filter(m=>{const x=S.FX[m.id]||{};return String(x.ncm||'').replace(/\D/g,'').length!=8||!x.csosn||!x.cfop||(String(x.csosn)=='500'&&!x.cest)}).map(m=>P(m.id).n),service:Math.max(0,f.rev-goodsRev),goodsMes,ref,i,a,ef,ic,pf,o,das,liq,eco:das-liq,rate:mes?liq/mes:0,f};
}
function post(s,put,date){
 const key='SL:'+s.id;const f=freeze(s),pay=s.pay||{};
 if(!f.total)return;
 const lin=[],add=(c,t,v)=>{v=round(v);if(v>0)lin.push({c,t,v})};
 if(s.src=='Delivery'){
  add('1.1.01.04','D',f.total);
 }else{
  add('1.1.01.01','D',pay.din||0);add('1.1.01.03','D',sum([pay.pix||0,pay.cartao||0]));add('1.1.02.01','D',pay.fiado||0);
 }
 const services=f.items.filter(i=>i.kind=='service'),goods=f.items.filter(i=>i.kind!='service'),food=sum(goods.filter(i=>i.cat!='Bar').map(i=>i.net)),drink=round(sum(goods.map(i=>i.net))-food),serviceNet=sum(services.map(i=>i.net));
 add('4.1.01','C',food);add('4.1.02','C',drink);add('4.1.03','C',serviceNet);add('2.1.02.02','C',f.service);
 const ok=S.cz[key]||put(s.date||date(),'Venda','Venda '+s.id,lin,key,'Vendas');if(!ok)return;
 if(s.src=='Delivery'&&!S.cz['COM:'+s.id]){const d=(S.DL||[]).find(o=>'DL-'+o.id==s.id),fee=round(d?.fee||0);if(fee>0)put(s.date||date(),'Comissão de marketplace','Comissão sobre venda '+s.id,[{c:'3.3.09',t:'D',v:fee},{c:'1.1.01.04',t:'C',v:fee}],'COM:'+s.id,'Delivery')}
 const cd={},cc={};for(const i of f.items){const v=round(i.cost*i.q),c=i.cat=='Bar'?'3.1.02':'3.1.01';cd[c]=sum([cd[c]||0,v]);cc[i.stock]=sum([cc[i.stock]||0,v])}
 const cl=[...Object.entries(cd).map(([c,v])=>({c,t:'D',v})),...Object.entries(cc).map(([c,v])=>({c,t:'C',v}))].filter(x=>x.v>0);
 if(cl.length>=2&&!S.cz['CMV:'+s.id])put(s.date||date(),'Custo da mercadoria vendida (CMV)','CMV da venda '+s.id,cl,'CMV:'+s.id,'Vendas');
 const t=tax(),due=round(f.items.filter(i=>i.kind!='service').reduce((v,i)=>{const x=S.FX[i.id]||{},ncm=String(x.ncm||'').replace(/\D/g,''),st=S.X.stCs.includes(String(x.csosn)),mo=S.X.mono.some(p=>ncm.startsWith(p));return v+i.net*t.ef*(1-(st?t.ic:0)-(mo?t.pf:0))},0));
 if(due>0&&!S.cz['SN:'+s.id])put(s.date||date(),'Provisão do Simples Nacional','Simples Nacional sobre venda '+s.id,[{c:'4.2.01',t:'D',v:due},{c:'2.1.03.01',t:'C',v:due}],'SN:'+s.id,'Fiscal');
}
function tips(){
 const collected=fin().service,closed=sum((S.RT.H||[]).map(h=>h.base||0)),base=round(Math.max(0,collected-closed)),ret=round(base*S.RT.reg/100),dist=round(base-ret),active=S.EQ.filter(e=>e.a),points=active.map(e=>Math.max(0,S.RT.w[e.r]||0)),tp=points.reduce((s,v)=>s+v,0),parts=tp?Money.allocate(dist,points):points.map(()=>0);
 return{base,ret,dist,tp,rows:active.map((e,i)=>({e,p:points[i],v:parts[i]/100}))};
}
function components(s){
 const f=freeze(s),goodsItems=f.items.filter(i=>(i.kind||'goods')=='goods'),serviceItems=f.items.filter(i=>(i.kind||'goods')=='service');
 const goodsNet=sum(goodsItems.map(i=>i.net)),serviceNet=sum(serviceItems.map(i=>i.net));
 return{snapshot:f,goodsItems,serviceItems,goodsNet,serviceNet,tips:f.service,total:f.total};
}
function paymentSplit(s){
 const c=components(s),methods=['din','pix','cartao','fiado'],caps=methods.map(k=>Money.cents((s.pay||{})[k]||0)),out={goods:{},services:{},tips:{}};
 let remaining=caps.slice();
 for(const [name,value] of [['goods',c.goodsNet],['services',c.serviceNet],['tips',c.tips]]){
  const cents=Money.cents(value),parts=cents?Money.allocateCapped(value,caps,remaining):remaining.map(()=>0);
  methods.forEach((k,i)=>{out[name][k]=parts[i]/100;remaining[i]-=parts[i]});
 }
 if(remaining.some(Boolean))throw Error('Pagamentos não fecham com o total da venda');
 return out;
}
return{order,freeze,fin,all,tax,reference,post,tips,today,businessDate,components,paymentSplit};
})();
