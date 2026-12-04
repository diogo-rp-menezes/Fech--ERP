"""Monta o HTML entregue a partir da base preservada e de módulos locais."""
from pathlib import Path
import re

root=Path(__file__).resolve().parent.parent
s=(root/'Fecho_ERP_v10_16.html').read_text(encoding='utf-8')
s=s.replace('v10.16','v10.17')
# O encerramento da apresentação deve descrever os fluxos locais já disponíveis.
s=s.replace('Leitura local do XML, estoque, custo médio e contas a pagar',
            'Leitura local do XML, revisão de destino e conversão por embalagem, estoque, custo médio e contas a pagar')
s=s.replace('Teste com XML reais de fornecedores e conversão por embalagem',
            'Validação com XML reais de fornecedores e conferência das conversões informadas')
s=s.replace('Extrato de exemplo com divergências provocadas',
            'Extrato de exemplo; revisão de bruto, tarifa informada e liquidação contábil local')
s=s.replace('Integração e arquivo OFX real, tarifa real na liquidação',
            'Integração com adquirente e importação de extrato real; repasse externo')
# A lista não possui agenda, comprovantes ou alertas de vencimento implementados.
s=re.sub(r"OB=\[\['DAS \(PGDAS-D\)'.*?\];", lambda _: "OB=[['DAS (PGDAS-D)','Prazo e apuração a conferir com o contador','A validar','wn'],['FGTS Digital e eSocial (folha e gorjeta rateada)','Obrigações e calendário a conferir com o responsável','A validar','wn'],['DEFIS (declaração anual do Simples)','Prazo e exigibilidade a conferir com o contador','A validar','wn'],['ECAD: música ao vivo','Licença e contrato a conferir com o responsável','A validar','wn'],['Alvará, Vigilância Sanitária e AVCB','Validades a conferir; sem alerta automático neste protótipo','A validar','wn']];", s, count=1)
s=s.replace('<h3>Calendário de obrigações</h3>',
            '<h3>Obrigações a conferir</h3><p>Lista ilustrativa, sem agenda, alerta automático ou comprovação de entrega. Prazos, exigibilidade e situação real precisam ser conferidos pelo responsável.</p>')
s=s.replace('uReal=id=>EI(id)+(ENT[id]||0)-P(id).s', 'uReal=id=>EI(id)+(ENT[id]||0)+(window.StockOperations?StockOperations.incoming(id):0)-P(id).s')
# PDV e app consomem a mesma ficha técnica; a função permanece no escopo que conhece kx/IN.
s=re.sub(r'^const _s=window.send;window.send=function\(\).*$', "PX.consumeSale=function(c,entries,reference){for(const [id,d]of entries){const f=d>0&&S.FT.find(t=>t.prod==id);if(f)f.itens.forEach(it=>{const n=IN(it.i);if(!n)return;const q=it.q*it.fc/f.rend*d;n.s=Math.max(0,n.s-q);kx('Baixa por venda',n.n,-q,n.cm,reference||'Comanda #'+c.id)})}};const _s=window.send;window.send=function(){const c=cmd(),bf=c?c.i.map(x=>[x,x.s]):[];_s();if(c)PX.consumeSale(c,bf.map(([x,b])=>[x.p,x.s-b]));if(S.view=='prod')render()};",s,flags=re.M)
# Mantém o relatório de passagem no mesmo diálogo do fechamento: evita perder foco entre modais.
s=s.replace("closeM();render();rpt(s.id)", "render();rpt(s.id)")
# A chave da NF-e de exemplo deve passar pelo DV dos 43 dígitos anteriores.
s=s.replace('53261011444777000161550010000048211000048213','53261011444777000161550010000048211000048210')
# Preserva tanto CSOSN quanto CST recebido no XML; não converte CST em CSOSN.
s=s.replace("const cs=g(e,'CSOSN'),q=num(g(e,'qCom'))", "const cs=g(e,'CSOSN'),cst=g(e,'CST'),q=num(g(e,'qCom'))")
s=s.replace("cfop:g(e,'CFOP'),csosn:cs,un:g(e,'uCom')", "cfop:g(e,'CFOP'),csosn:cs,cst,taxCode:cs||cst,un:g(e,'uCom')")
s=s.replace("st:cs=='500'", "st:cs=='500'||cst=='60'")
s=s.replace("CFOP / CSOSN<th>Estoque", "CFOP / CST-CSOSN<th>Estoque")
s=s.replace("i.cfop} / ${i.csosn}${i.st?", "i.cfop} / ${i.taxCode}${i.st?")
s=s.replace("lê NCM, CEST, CFOP e CSOSN (ST retido)", "lê NCM, CEST, CFOP e CST/CSOSN (ST indicado na entrada)")
s=s.replace(".map(e=>{const cs=g(e,'CSOSN')", ".map((e,line)=>{const cs=g(e,'CSOSN')")
s=s.replace("return{cod:g(e,'cProd'),n:g(e,'xProd')", "return{line:e.getAttribute('nItem')||String(line+1),cod:g(e,'cProd'),n:g(e,'xProd')")
s=s.replace("map(e=>({vc:dm(g(e,'dVenc')),v:num(g(e,'vDup'))}))", "map(e=>({vc:dm(g(e,'dVenc')),due:g(e,'dVenc'),v:num(g(e,'vDup'))}))")
s=s.replace("dup=[{vc:'—',v:vNF}]", "dup=[{vc:'—',due:'',v:vNF}]")
s=s.replace("const vNF=num(g(inf,'vNF'));if(!dup.length)", "const totals=(()=>{const t=inf.getElementsByTagName('ICMSTot')[0],o={hasVProd:!!(t&&g(t,'vProd'))};for(const k of ['vProd','vDesc','vFrete','vSeg','vOutro','vII','vIPI','vIPIDevol','vST','vFCPST'])o[k]=num(t?g(t,k):'');return o})();const vNF=num(g(inf,'vNF'));if(!dup.length)")
s=s.replace("it,dup,vNF,mt:it.map", "it,dup,vNF,totals,mt:it.map")
s=s.replace("v:x.v,vc:x.vc,pg:0", "v:x.v,vc:x.vc,dueDate:x.due||'',pg:0")
s=s.replace("m.csosnE=i.csosn||m.csosnE", "m.csosnE=i.taxCode||m.csosnE")
s=s.replace("csosnE:i.csosn,a:1", "csosnE:i.taxCode||'',a:1")
s=s.replace('pr=p=>p.o??p.p','pr=p=>Money.round(p.o??p.p)')
s=s.replace("R=v=>'R$ '+v.toFixed(2)","R=v=>'R$ '+Money.round(v).toFixed(2)")
# Substituir definições na origem mantém um único cálculo, inclusive na inicialização.
s=re.sub(r'^function fin\(\).*$', 'function fin(){return Sales.fin()}',s,flags=re.M)
s=re.sub(r'^function finH\(\).*$', 'function finH(){return Sales.all()}',s,flags=re.M)
s=s.replace('Math.round(100*ok/rows.length)', '(rows.length?Math.round(100*ok/rows.length):0)')
s=s.replace("window.slTot=()=>Math.round(S.SL.reduce((a,s)=>a+Object.values(s.pay||{}).reduce((b,v)=>b+v,0),0)*100)/100;", "window.slTot=()=>Sales.fin().rev;")
s=s.replace("get(){return this.rbt0+hdTot()+slTot()}", "get(){return Sales.reference().rbt}")
s=s.replace("get(){return this.mes0+hdMes()+slTot()}", "get(){return Sales.reference().mes}")
s=s.replace('return`<h2>Painel Executivo</h2>', 'if(!f.rev||!m)return`<h2>Painel Executivo</h2><div class="card">Base de vendas insuficiente para projetar custos e ponto de equilíbrio. Registre vendas datadas ou reveja a receita-base em Tributos.</div>`;return`<h2>Painel Executivo</h2>')
# Mesma base de mercadorias em Tributos, Saúde e simulador; serviços/gorjeta ficam separados.
s=s.replace('red=(x,s)=>X.mes*s*t.ef*', 'red=(x,s)=>t.goodsMes*s*t.ef*')
s=s.replace('return(r*q[1]-q[2])/r', 'return r>0?Math.max(0,(r*q[1]-q[2])/r):0')
s=s.replace('pf=i<5?.155:.344,das=mes*ef;let red=0;', 'pf=i<5?.155:.344,goodsRatio=a.t.ref.mes?a.t.goodsMes/a.t.ref.mes:0,goodsMes=mes*goodsRatio,das=goodsMes*ef;let red=0;')
s=s.replace('red+=mes*l.s*ef*', 'red+=goodsMes*l.s*ef*')
s=s.replace('return{rbt,mes,i,ef,das,liq:das-red,eco:red,fora:rbt>TETO}', 'return{rbt,mes,i,ef,das:Money.round(das),liq:Money.round(das-red),eco:Money.round(red),fora:rbt>TETO}')
s=s.replace("'RBT12 = saldo anterior ao histórico (editável) + histórico de 60 dias ('+R(hdTot())+') + vendas do sistema ('+R(slTot())+') = '+R(X.rbt)", "'Referência RBT12: saldo informado (editável) + registros datados = '+R(X.rbt)")
s=s.replace("'Faturamento do mês = saldo inicial (editável) + histórico do mês ('+R(hdMes())+') + vendas do sistema = '+R(X.mes)", "'Receita-base do mês: saldo informado (editável) + sintético e vendas datadas do mês = '+R(X.mes)")
# Arquivos e relatório usam o mesmo mix, mercadorias e origens; exportar não congela legado.
s=s.replace('tax=xTax();const X=S.X,f=finH()', 'tax=xTax();const X=S.X,f=tax.f')
s=s.replace('money(X.mes*o.sh)', 'money(tax.goodsMes*o.sh)')
s=s.replace('money(X.mes*o.sh*tax.ef*', 'money(tax.goodsMes*o.sh*tax.ef*')
origin="""  add('origens_faturamento.csv',[['competencia','componente','valor'],[m,'Saldo informado - referência RBT12',money(X.rbt0)],[m,'Histórico sintético datado - referência RBT12',money(tax.ref.synthetic)],[m,'Vendas datadas - referência RBT12',money(tax.ref.detailed)],[m,'Saldo informado do mês',money(X.mes0)],[m,'Histórico sintético do mês',money(tax.ref.monthSynthetic)],[m,'Vendas detalhadas do mês sem gorjeta',money(tax.ref.monthDetailed)],[m,'Mercadorias estimadas pelo mix',money(tax.goodsMes)],[m,'Vendas sem data completa excluídas',tax.ref.unknown],[m,'Vendas fora da janela excluídas',tax.ref.outside]],'Receita-base do mês e referência de '+tax.ref.start+' a '+tax.ref.asOf+'; gorjeta fora da receita, serviço fora deste DAS; não é apuração oficial');"""
s=re.sub(r"^  add\('origens_faturamento.csv'.*$",lambda _:origin,s,flags=re.M)
s=s.replace("const sub=c=>c.i.reduce((a,x)=>a+pr(P(x.p))*x.q,0),tot=c=>sub(c)*(c.sv?1.1:1)-c.d;", "const sub=c=>Sales.order(c).gross,tot=c=>Sales.order(c).total;")
s=s.replace("const tv2=s=>s.it.reduce((a,[id,q])=>a+pr(P(id))*q,0)-(s.d||0),fxok=", "const tv2=s=>Sales.freeze(s).net,fxok=")
start=s.index('function xTax(){');end=s.index('\nV.trib=',start)
s=s[:start]+'function xTax(){return Sales.tax()}'+s[end:]
start=s.index('S.SL.forEach(s=>{const k=\'SL:\'+s.id;',s.index('function cz(dry)'))
end=s.index('\nS.CP.forEach',start)
s=s[:start]+"S.SL.forEach(s=>Sales.post(dry?JSON.parse(JSON.stringify(s)):s,put,iso));"+s[end:]
s=s.replace("1.1.02|Clientes|S", "1.1.01.04|Marketplaces a receber|A|1.01.02.01.01\n1.1.02|Clientes|S")
s=s.replace("4.1.02|Vendas de bebidas|A|3.01.01.01.11", "4.1.02|Vendas de bebidas|A|3.01.01.01.11\n4.1.03|Receita de serviços (couvert)|A|3.01.01.01.12")
s=s.replace("d:c.d,pay:{", "d:c.d,sv:c.sv,cl:c.cl,loyalty:window.Loyalty?.saleDetails(c),date:Sales.businessDate(),occurredAt:new Date().toISOString(),pay:{")
s=s.replace('if(cl)cl.pt+=Math.floor(T/10);','')
s=s.replace(".toLocaleTimeString('pt-BR')", ".toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'})")
s=s.replace(".toLocaleDateString('pt-BR')", ".toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})")
s=s.replace(".toLocaleString('pt-BR')", ".toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})")
s=s.replace("L(iso(),'Folha de pagamento do mês','Folha de pagamento',[['3.3.03','D',31000],['2.1.02.01','C',31000]]);cz();", "L(iso(),'Folha de pagamento do mês','Folha de pagamento',[['3.3.03','D',31000],['2.1.02.01','C',31000]]);")
s=s.replace('const CX=window.CX={','const CX=window.CX={sync:cz,post:lc,',1)
s=s.replace('2.1.03.01|Simples Nacional a recolher|A|2.01.01.03.01','2.1.03.01|Simples Nacional a recolher|A|2.01.01.03.01\n2.1.03.02|Encargos sobre gorjeta a recolher|A|2.01.01.03.02')
s=s.replace('3.3.06|Tarifas de adquirentes|A|3.01.01.07.06','3.3.06|Tarifas de adquirentes|A|3.01.01.07.06\n3.3.09|Comissões de marketplace|A|3.01.01.07.09')
s=s.replace(',INIT=snap();', ';let INIT=snap();window.demoRebase=()=>{INIT=snap()};',1)
s=re.sub(r'^function rtCalc\(\).*$', 'function rtCalc(){return Sales.tips()}',s,flags=re.M)
s=s.replace('Serviço arrecadado (estimado)','Serviço detalhado a ratear')
s=re.sub(r'<label>% das comandas com serviço<input.*?</label>','',s)
s=s.replace('Fechar competência e enviar para a folha','Registrar rateio para a folha (demo)')
s=s.replace('A base é estimada a partir do faturamento.','A base é o serviço efetivamente registrado nas vendas detalhadas, descontados os rateios já registrados. O histórico sintético não contém gorjetas. Sem pagamento nem envio externo à folha.')
# B5: contrapartes explícitas no seed e nos novos pagamentos, sem vínculo por valor.
s=s.replace("m:'PIX',b:120,st:'ok'", "m:'PIX',b:120,st:'ok',saleId:'D-01',date:Sales.today(),expectedDate:Sales.today()")
s=s.replace("m:'Cartão',b:222,st:'ok'", "m:'Cartão',b:222,st:'ok',saleId:'D-01',date:Sales.today(),expectedDate:Sales.today(Date.now()+864e5)")
s=s.replace("m:l,b:mv(k),st:'ok'", "m:l,b:mv(k),st:'ok',saleId:c.id,date:Sales.today(),expectedDate:Sales.today(Date.now()+(k=='cartao'?864e5:0))")
s=s.replace("m:'PIX',b:T,st:'ok'", "m:'PIX',b:T,st:'ok',saleId:c.id,date:Sales.today(),expectedDate:Sales.today()")
s=s.replace("put(iso(),'Liquidação '+r.n,'Repasse de adquirente'", "put(r.date||iso(),'Repasse de adquirente','Liquidação '+r.n")
s=s.replace("r.fee!=null){const f=rd(r.fee)", "r.fee!=null&&RECON.canPost(r)){const f=rd(r.fee)")
s=s.replace("S.CO.filter(f).reduce((a,r)=>a+r.b,0)", "S.CO.filter(r=>r.st!='excluido').filter(f).reduce((a,r)=>a+r.b,0)")
s=s.replace("r=>r.st!='ok'", "r=>r.st!='ok'&&r.st!='excluido'")
s=s.replace("x=>x.st!='ok'", "x=>x.st!='ok'&&x.st!='excluido'")
s=s.replace("orf:B('Órfão','wn')", "orf:B('Órfão','wn'),excluido:B('Duplicidade excluída','mu')")
s=re.sub(r'^window.demoConc=.*$', 'window.demoConc=()=>RECON.demo();',s,flags=re.M)
s=s.replace('Cria um PIX divergente de R$ 150,00','Cria uma venda fictícia e seu extrato com R$ 1,00 de diferença para tratar')
guide_start=s.index('<div class="card"><h3>Roteiro sugerido (7 a 10 minutos)</h3>')
guide_end=s.index('</div>`};})();',guide_start)+len('</div>')
s=s[:guide_start]+'${DemoGuide.html()}'+s[guide_end:]
# Moeda única: substituir os antigos helpers monetários mantendo percentuais e quantidades.
def centralize_rounding(text):
    out=[];pos=0
    while True:
        start=text.find('Math.round(',pos)
        if start<0: out.append(text[pos:]);break
        i=start+len('Math.round(');depth=1;j=i
        while depth and j<len(text):
            if text[j]=='(':depth+=1
            elif text[j]==')':depth-=1
            j+=1
        body=text[i:j-1]
        if text[j:j+4]=='/100' and body.endswith('*100'):
            out.append(text[pos:start]+'Money.round('+body[:-4]+')');pos=j+4
        else:out.append(text[pos:j]);pos=j
    return ''.join(out)
s=centralize_rounding(s)
# Vínculo de turno é capturado no evento; render não atribui histórico sem origem ao caixa atual.
s=s.replace("if(s.ss===undefined)s.ss=S.cur||0", "if(s.ss===undefined)s.ss=0")
s=s.replace("S.EQ.map(e=>e.n)", "S.EQ.filter(e=>e.a).map(e=>e.n)")
s=s.replace("if(m.ss===undefined)m.ss=S.cur||0", "if(m.ss===undefined)m.ss=0")
s=s.replace("if(c.ss0===undefined)c.ss0=S.cur||0", "if(c.ss0===undefined)c.ss0=0")
s=s.replace("m:'Comanda #'+c.id", "ss:S.cur||0,date:Sales.businessDate(),saleId:c.id,m:'Comanda #'+c.id")
s=s.replace("S.C.push({id:nid,", "S.C.push({ss0:S.cur||0,id:nid,")
s=s.replace("S.C.push({id:nid++,", "S.C.push({ss0:S.cur||0,id:nid++,")

# Líquido em espécie após troco tem precisão monetária antes de gravar venda/movimento.
s=s.replace("const din=mv('din')-Math.max(tr,0);S.din+=din;","const din=Money.round(mv('din')-Math.max(tr,0));S.din=Money.sum([S.din,din]);")
early='\n'.join('<script>\n'+(root/'src'/m).read_text(encoding='utf-8')+'\n</script>' for m in ['money.js','sales.js'])
s=s.replace('<script>',early+'\n<script>',1)
# Preserve CNPJ alfanumérico nas saídas de texto. O emissor N1 tem guarda explícita.
s=s.replace("cnpj.replace(/\\D/g,'')","cnpj.toUpperCase().replace(/[^A-Z0-9]/g,'')")
s=s.replace("if(!o.n||dg.length!=11)return bad('Informe nome e CPF com 11 dígitos')", "if(!o.n||!cpfOk(dg))return bad('Informe nome e CPF válido')")
s=s.replace('<span>Filial 01 · Brasília · Turno Noite</span>','<span id="filial-info">Filial 01 · DF · Turno Noite</span>')
s=s.replace('<span>Perfil</span><select id="role" onchange="setRole(this.value)"></select>', '<span id="profile-label">Perfil</span><select id="role" aria-labelledby="profile-label" onchange="setRole(this.value)"></select>')
s=s.replace("function render(){let g='';","function render(){const fi=document.getElementById('filial-info');if(fi&&S.emp)fi.textContent='Filial 01 · '+S.emp.uf+' · Turno Noite';let g='';",1)
s=s.replace('Filial 01 Brasília · Competência','Filial 01 ${esc(S.emp.uf)} · Competência')
s=s.replace('Filial 01 Brasília\\r\\n','Filial 01 ${S.emp.uf}\\r\\n')
s=s.replace('Compras com ST retido no XML ainda não são cruzadas com o produto vendido.','Compras com ST retido geram evidência revisável; associação automática exige nome normalizado único e não altera CFOP/CSOSN de saída nem o DAS.')
s=s.replace('const $=s=>document.querySelector(s),R=', "window.safeHTML=s=>String(s??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));const $=s=>document.querySelector(s),R=",1)
# A consulta de tabela é texto dentro de um atributo; aspas não podem quebrar seu handler.
s=s.replace('value="${st.q}"', 'value="${safeHTML(st.q)}"')
for field in ['p.n','x.n','c.n','f.n','e.n','m.n','n.n','a.n','k.n','w.n','o.n','r.e.n','x.p.n','S.emp.n','S.NT.de','S.NT.obs','r.nt']:
    s=s.replace('${'+field+'}', '${safeHTML('+field+')}')
s=s.replace('${P(x.p).n}', '${safeHTML(P(x.p).n)}')
s=s.replace('${P(id).n}', '${safeHTML(P(id).n)}')
s=s.replace('${P(m.id).n}', '${safeHTML(P(m.id).n)}')
s=s.replace("${c?c.n+': <b>'+c.pt+' pontos</b>':'CPF não encontrado'}", "${c?safeHTML(c.n)+': <b>'+c.pt+' pontos</b>':'CPF não encontrado'}")
s=s.replace('${L}\\n', '${safeHTML(L)}\\n')
s=s.replace('if(S.view==\'kds\')render()', 'if(S.view==\'kds\'&&!window.KDS)render()')
s=s.replace('if(S.view==\'tv\')render()', 'if(S.view==\'tv\'&&!window.KDS)render()')
s=s.replace('<b class="ok">${R(ebC)}</b>', '<b class="${ebC<0?\'bad\':\'ok\'}">${R(ebC)}</b>')
for name in ['guest-app','pos','kds','cash-operations','owner-dashboard','stock-operations','catalog-operations','delivery-operations','loyalty-operations','team-stage-operations','navigation','tip-operations','service-closure','fiscal-journey']:
    s=s.replace('</head>', '<style id="fecho-'+name+'">\n'+(root/'src'/(name+'.css')).read_text(encoding='utf-8')+'\n</style></head>',1)
modules=['empresa.js','nf-empresa.js','finance-ui.js','demo-guide.js','reconciliation.js','cmv.js','menu-simulator.js','nf-local.js','reports.js','fiado.js','cash-forecast.js','nfe-fiscal.js','responsive.js','guest-app.js','pos.js','kds.js','cash-operations.js','owner-dashboard.js','stock-operations.js','fiscal-context.js','accountant-package.js','catalog-operations.js','price-schedules.js','reservations.js','delivery-operations.js','loyalty-operations.js','team-stage-operations.js','delivery-cancellation.js','tip-operations.js','finance-migration.js','service-closure.js','owner-evidence.js','stock-journey.js','recipe-fields.js','fiscal-journey.js','navigation.js','runtime-guards.js']
modules.insert(0,'form-feedback.js')
modules.extend(['finance-fields.js','stock-editor-state.js'])
tail='\n'.join('<script>\n'+(root/'src'/m).read_text(encoding='utf-8')+'\n</script>' for m in modules)
s=s.replace('<script>render();</script>',tail+'\n<script>CX.sync();demoRebase();render();</script>')
(root/'Fecho_ERP_v10_17.html').write_text(s,encoding='utf-8')
print('Fecho_ERP_v10_17.html gerado; módulos: '+', '.join(modules))
