"""Monta o HTML entregue a partir da base preservada e de módulos locais."""
from pathlib import Path
import re

root=Path(__file__).resolve().parent.parent
s=(root/'Fecho_ERP_v10_16.html').read_text(encoding='utf-8')
s=s.replace('v10.16','v10.17')
s=s.replace('pr=p=>p.o??p.p','pr=p=>Money.round(p.o??p.p)')
s=s.replace("R=v=>'R$ '+v.toFixed(2)","R=v=>'R$ '+Money.round(v).toFixed(2)")
# Substituir definições na origem mantém um único cálculo, inclusive na inicialização.
s=re.sub(r'^function fin\(\).*$', 'function fin(){return Sales.fin()}',s,flags=re.M)
s=re.sub(r'^function finH\(\).*$', 'function finH(){return Sales.all()}',s,flags=re.M)
s=s.replace("window.slTot=()=>Math.round(S.SL.reduce((a,s)=>a+Object.values(s.pay||{}).reduce((b,v)=>b+v,0),0)*100)/100;", "window.slTot=()=>Sales.fin().rev;")
s=s.replace("const sub=c=>c.i.reduce((a,x)=>a+pr(P(x.p))*x.q,0),tot=c=>sub(c)*(c.sv?1.1:1)-c.d;", "const sub=c=>Sales.order(c).gross,tot=c=>Sales.order(c).total;")
s=s.replace("const tv2=s=>s.it.reduce((a,[id,q])=>a+pr(P(id))*q,0)-(s.d||0),fxok=", "const tv2=s=>Sales.freeze(s).net,fxok=")
start=s.index('function xTax(){');end=s.index('\nV.trib=',start)
s=s[:start]+'function xTax(){return Sales.tax()}'+s[end:]
start=s.index('S.SL.forEach(s=>{const k=\'SL:\'+s.id;',s.index('function cz(dry)'))
end=s.index('\nS.CP.forEach',start)
s=s[:start]+"S.SL.forEach(s=>Sales.post(s,put,iso));"+s[end:]
s=s.replace("1.1.02|Clientes|S", "1.1.01.04|Marketplaces a receber|A|1.01.02.01.01\n1.1.02|Clientes|S")
s=s.replace("d:c.d,pay:{", "d:c.d,sv:c.sv,cl:c.cl,date:Sales.businessDate(),occurredAt:new Date().toISOString(),pay:{")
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
early='\n'.join('<script>\n'+(root/'src'/m).read_text(encoding='utf-8')+'\n</script>' for m in ['money.js','sales.js'])
s=s.replace('<script>',early+'\n<script>',1)
# Preserve CNPJ alfanumérico nas saídas de texto. O emissor N1 tem guarda explícita.
s=s.replace("cnpj.replace(/\\D/g,'')","cnpj.toUpperCase().replace(/[^A-Z0-9]/g,'')")
s=s.replace('<span>Filial 01 · Brasília · Turno Noite</span>','<span id="filial-info">Filial 01 · DF · Turno Noite</span>')
s=s.replace("function render(){let g='';","function render(){const fi=document.getElementById('filial-info');if(fi&&S.emp)fi.textContent='Filial 01 · '+S.emp.uf+' · Turno Noite';let g='';",1)
s=s.replace('Filial 01 Brasília · Competência','Filial 01 ${esc(S.emp.uf)} · Competência')
s=s.replace('Filial 01 Brasília\\r\\n','Filial 01 ${S.emp.uf}\\r\\n')
modules=['empresa.js','nf-empresa.js','finance-ui.js','demo-guide.js','reconciliation.js','cmv.js','menu-simulator.js','nf-local.js','reports.js','fiado.js','cash-forecast.js']
tail='\n'.join('<script>\n'+(root/'src'/m).read_text(encoding='utf-8')+'\n</script>' for m in modules)
s=s.replace('<script>render();</script>',tail+'\n<script>CX.sync();demoRebase();render();</script>')
(root/'Fecho_ERP_v10_17.html').write_text(s,encoding='utf-8')
print('Fecho_ERP_v10_17.html gerado; módulos: '+', '.join(modules))
