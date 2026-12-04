from pathlib import Path
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.dml import MSO_THEME_COLOR
from PIL import Image

ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'material-investidor'/'Fecho_ERP_pitch_investidor_v1.pptx'
ASSETS=ROOT/'validacao'
prs=Presentation(); prs.slide_width=Inches(13.333); prs.slide_height=Inches(7.5)
blank=prs.slide_layouts[6]
NAVY=RGBColor(14,31,49); INK=RGBColor(20,38,54); CREAM=RGBColor(247,245,238); WHITE=RGBColor(255,255,255); TEAL=RGBColor(31,191,160); LIME=RGBColor(195,230,110); MUTED=RGBColor(167,184,193); AMBER=RGBColor(247,171,75); RED=RGBColor(237,112,96); LINE=RGBColor(50,72,89)

def shape(slide,x,y,w,h,color,kind=MSO_SHAPE.RECTANGLE,line=None,radius=False):
    s=slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if radius else kind, Inches(x), Inches(y), Inches(w), Inches(h))
    s.fill.solid(); s.fill.fore_color.rgb=color
    s.line.fill.background() if line is None else None
    if line is not None: s.line.color.rgb=line
    return s

def txt(slide,text,x,y,w,h,size=18,color=WHITE,bold=False,font='Aptos',align=None,margin=.02):
    box=slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)); tf=box.text_frame; tf.clear(); tf.word_wrap=True
    tf.margin_left=Inches(margin); tf.margin_right=Inches(margin); tf.margin_top=Inches(margin); tf.margin_bottom=Inches(margin)
    for ix,line in enumerate(str(text).split('\n')):
        p=tf.paragraphs[0] if ix==0 else tf.add_paragraph(); p.text=line; p.font.name=font; p.font.size=Pt(size); p.font.bold=bold; p.font.color.rgb=color
        if align is not None: p.alignment=align
    return box

def base(title,kicker='FECHÔ ERP  /  PROTÓTIPO PARA INVESTIDORES'):
    sl=prs.slides.add_slide(blank); sl.background.fill.solid(); sl.background.fill.fore_color.rgb=NAVY
    txt(sl,kicker,.55,.32,12,.25,9,TEAL,True)
    txt(sl,title,.55,.76,12, .62,27,WHITE,True)
    shape(sl,.55,1.49,.52,.045,TEAL)
    txt(sl,'Demonstração com dados fictícios · v10.17 · 21 out 2026',.55,7.11,12,.24,9,MUTED)
    return sl

def pill(sl,label,x,y,w,color=TEAL):
    shape(sl,x,y,w,.30,color,radius=True); txt(sl,label,x+.08,y+.035,w-.16,.22,10,NAVY,True)

def image(sl,path,x,y,w,h):
    p=Path(path)
    if p.exists():
        with Image.open(p) as im: iw,ih=im.size
        scale=min(w/iw,h/ih); fw,fh=iw*scale,ih*scale
        sl.shapes.add_picture(str(p), Inches(x+(w-fw)/2), Inches(y+(h-fh)/2), width=Inches(fw), height=Inches(fh))

def card(sl,x,y,w,h,title,body,accent=TEAL,body_size=15):
    shape(sl,x,y,w,h,INK,radius=True); shape(sl,x,y,.07,h,accent)
    txt(sl,title,x+.24,y+.22,w-.44,.38,16,WHITE,True)
    txt(sl,body,x+.24,y+.70,w-.48,h-.82,body_size,MUTED)

# 1 — Cover
sl=prs.slides.add_slide(blank); sl.background.fill.solid(); sl.background.fill.fore_color.rgb=NAVY
shape(sl,9.1,-.6,5.2,8.8,INK,radius=True)
shape(sl,.72,.72,.62,.62,TEAL,kind=MSO_SHAPE.OVAL)
txt(sl,'F',.72,.78,.62,.38,23,NAVY,True,align=PP_ALIGN.CENTER)
txt(sl,'FECHÔ ERP',1.52,.86,5,.32,14,WHITE,True)
txt(sl,'Do caixa ao\nfechamento, com\nvisão integrada.',.72,1.82,7.6,2.5,34,WHITE,True)
txt(sl,'Um protótipo integrado para operação, saúde fiscal e gestão financeira de bares e restaurantes.',.78,4.58,6.7,1.0,19,MUTED)
pill(sl,'PROTÓTIPO PARA DEMONSTRAÇÃO',.78,6.15,2.65,LIME)
txt(sl,'v10.17  ·  21 outubro 2026',.78,6.68,5,.25,10,MUTED)
image(sl,ASSETS/'captura-desktop.png',8.0,1.38,4.75,3.6)
shape(sl,8.3,5.35,3.6,1.1,TEAL,radius=True); txt(sl,'PDV  →  Fiscal  →  Contador',8.53,5.70,3.15,.36,15,NAVY,True,align=PP_ALIGN.CENTER)

# 2 — Thesis
sl=base('O problema que queremos resolver: decisões espalhadas')
txt(sl,'A hipótese é que o pequeno restaurante precisa costurar operação, caixa, fiscal e contabilidade entre ferramentas e planilhas.',.65,1.83,5.1,1.72,20,WHITE,True)
txt(sl,'O protótipo testa uma experiência em que a venda já nasce conectada ao fechamento e à leitura gerencial.',.65,3.7,4.8,1.05,16,MUTED)
labels=[('OPERAÇÃO','PDV · mesas · turnos'),('FINANCEIRO','Caixa · conciliação · contas'),('FISCAL','DAS · segregação · revisão'),('CONTADOR','DRE · balancete · pacote')]
for i,(a,b) in enumerate(labels):
    y=1.85+i*1.15; shape(sl,6.1,y,6.45,.88,INK,radius=True); pill(sl,a,6.34,y+.27,1.25,TEAL if i<3 else LIME); txt(sl,b,7.95,y+.24,4.1,.35,16,WHITE,True)
    if i<3: shape(sl,9.22,y+.89,.035,.24,TEAL)
txt(sl,'Problema e disposição a pagar ainda precisam de entrevistas e piloto. Esta apresentação não os trata como validação concluída.',.65,6.25,11.7,.4,12,AMBER,True)

# 3 — Product journey
sl=base('Uma venda percorre o fluxo do protótipo')
shape(sl,.72,1.72,2.65,4.92,INK,radius=True)
image(sl,ASSETS/'captura-mobile.png',.86,1.84,2.37,4.68)
steps=[('01','Receber','PDV com pagamento misto e fechamento de turno.'),('02','Conferir','Conciliação com divergência e trilha de decisão.'),('03','Entender','Saúde fiscal e simulação de cenários do DAS.'),('04','Compartilhar','Pacote local para o contador com bases identificadas.')]
for i,(n,t,b) in enumerate(steps):
    y=1.88+i*1.08; txt(sl,n,4.35,y,.52,.32,16,TEAL,True); txt(sl,t,5.03,y,2.1,.34,16,WHITE,True); txt(sl,b,7.1,y,5.2,.58,13,MUTED)
txt(sl,'Roteiro automatizado: 13 passos, três passagens completas no Chromium.',4.35,6.35,7.9,.32,12,LIME,True)

# 4 — Fiscal
sl=base('Uma hipótese de valor: tornar o cadastro fiscal visível')
image(sl,ASSETS/'b3-bridge-desktop.png',.65,1.75,7.3,4.9)
card(sl,8.35,1.85,4.35,1.25,'O que a demo mostra','Evidência de compra → revisão explícita → impacto estimado no DAS.',TEAL,13)
card(sl,8.35,3.35,4.35,1.25,'O que não afirma','Economia potencial não é resultado garantido nem apuração oficial.',AMBER,13)
card(sl,8.35,4.85,4.35,1.25,'Como validar','XMLs reais, regras do DF e parecer do contador após a captação.',LIME,13)

# 5 — Close
sl=base('Fechar o mês com números rastreáveis')
image(sl,ASSETS/'pacote-contador.png',.7,2.28,6.6,3.72)
card(sl,7.8,1.85,4.9,1.3,'Pacote local','CSV genérico, diário, balancete, DRE, apoio ao DAS e relação de NFC-e.',TEAL,13)
card(sl,7.8,3.45,4.9,1.3,'Conferência automatizada','ZIP, índice e CRC conferidos; diário e balancete fecham no cenário.',LIME,13)
card(sl,7.8,5.05,4.9,1.3,'Fronteira honesta','Sem integração homologada com software contábil ou SPED.',AMBER,13)

# 6 — Readiness
sl=base('O que já pode ser demonstrado e o que vem depois')
shape(sl,.7,1.8,5.85,4.75,INK,radius=True); shape(sl,6.78,1.8,5.85,4.75,INK,radius=True)
pill(sl,'NO PROTÓTIPO',1.0,2.05,1.55,LIME); pill(sl,'PÓS-CAPTAÇÃO',7.08,2.05,1.8,AMBER)
left=['PDV, turnos e vendas em memória','Conciliação e relatórios com cenário fictício','Simulador DAS e revisão B1→B3','Exportação CSV/ZIP demonstrativa']
right=['Persistência, autenticação e multiusuário real','Integrações de adquirente e marketplace','NFC-e com assinatura, XSD e SEFAZ','Piloto, contador e validação de preço']
for i,v in enumerate(left): txt(sl,'✓',1.08,2.75+i*.78,.3,.3,17,TEAL,True); txt(sl,v,1.48,2.73+i*.78,4.6,.48,14,WHITE)
for i,v in enumerate(right): txt(sl,'→',7.16,2.75+i*.78,.3,.3,17,AMBER,True); txt(sl,v,7.58,2.73+i*.78,4.55,.48,14,WHITE)
txt(sl,'Certificado A1, CSC, credenciamento, piloto e parecer contábil não foram fornecidos; ficam como dependências.',.82,6.76,11.8,.24,11,MUTED)

# 7 — Model hypotheses
sl=base('Modelo comercial: hipóteses para testar')
card(sl,.72,1.85,3.85,2.0,'Quem paga?','Hipótese: cobrança mensal por unidade, com planos conforme operação e módulos.',TEAL,14)
card(sl,4.75,1.85,3.85,2.0,'Por qual valor?','Preço em aberto. Testar faixas e disposição a pagar em entrevistas; não há preço validado.',AMBER,14)
card(sl,8.78,1.85,3.85,2.0,'Como crescer?','Hipótese: expansão por indicação e parceria contábil; canais ainda não medidos.',LIME,14)
shape(sl,.72,4.25,11.9,1.65,INK,radius=True)
txt(sl,'Métricas a validar',1.0,4.52,2.2,.4,15,TEAL,True)
txt(sl,'Receita por loja  ·  ativação  ·  retenção/churn  ·  custo de aquisição  ·  suporte por unidade',3.12,4.49,8.9,.68,15,WHITE,True)
txt(sl,'Não há clientes-piloto, entrevistas, preço, CAC ou churn observados apresentados como fatos.',.78,6.25,11.5,.35,12,AMBER,True)

# 8 — Roadmap
sl=base('Capital para transformar demonstração em produto')
phases=[('1','Validar','Entrevistas, piloto e parecer fiscal-contábil.'),('2','Construir base','Persistência, perfis, backup e observabilidade.'),('3','Integrar','Adquirente, documentos fiscais e contador.'),('4','Operar','Piloto assistido, métricas e suporte.')]
for i,(n,t,b) in enumerate(phases):
    x=.72+i*3.15; shape(sl,x,2.0,2.82,2.7,INK,radius=True); pill(sl,'FASE '+n,x+.23,2.28,.98,TEAL if i<2 else LIME); txt(sl,t,x+.23,2.92,2.35,.45,17,WHITE,True); txt(sl,b,x+.23,3.55,2.35,.85,13,MUTED)
    if i<3: txt(sl,'→',x+2.87,3.0,.28,.4,18,TEAL,True)
shape(sl,.72,5.15,11.9,1.05,INK,radius=True)
txt(sl,'Uso de recursos',1.02,5.45,1.9,.3,14,TEAL,True)
txt(sl,'Equipe × meses + integrações + piloto + operação inicial. Orçamento a preencher com cotações e plano da equipe.',3.05,5.42,9.2,.42,14,WHITE)
txt(sl,'Valores e prazos ainda não foram cotados nem aprovados.',.78,6.45,10,.3,12,AMBER,True)

# 9 — Ask / close
sl=prs.slides.add_slide(blank); sl.background.fill.solid(); sl.background.fill.fore_color.rgb=NAVY
shape(sl,.72,.78,.62,.62,TEAL,kind=MSO_SHAPE.OVAL); txt(sl,'F',.72,.84,.62,.38,23,NAVY,True,align=PP_ALIGN.CENTER)
txt(sl,'FECHÔ ERP',1.52,.95,4,.3,13,WHITE,True)
txt(sl,'Próximo passo:\nvalidar a tese com quem opera.',.72,1.88,7.7,1.5,30,WHITE,True)
txt(sl,'Revisar o fluxo do protótipo, testar a hipótese de valor e definir um piloto com os critérios contábeis e fiscais acordados.',.78,3.9,6.35,1.1,18,MUTED)
pill(sl,'DEMO · DADOS FICTÍCIOS · NÃO É EMISSOR FISCAL',.78,6.3,3.75,AMBER)
shape(sl,8.88,1.13,2.54,5.16,INK,radius=True)
image(sl,ASSETS/'b3-bridge-mobile.png',9.02,1.28,2.26,4.86)
txt(sl,'Fechô ERP · versão demonstrativa 10.17',8.1,6.45,4.3,.28,11,MUTED,align=PP_ALIGN.CENTER)

prs.save(OUT)
print(OUT)
