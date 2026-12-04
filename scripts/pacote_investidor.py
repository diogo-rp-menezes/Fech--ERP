from pathlib import Path
import zipfile
root=Path(__file__).resolve().parent.parent
out=root/'fecho15.zip'
items=[
 ('validacao/kds-aceite.json','validacao/kds-aceite.json'),
 ('docs/kds-ux-2026-10-23.md','docs/kds-ux-2026-10-23.md'),
 ('docs/plano-de-ataque-ux-2026-10-23.md','docs/plano-de-ataque-ux-2026-10-23.md'),
 ('docs/superpowers/plans/kds-execucao-2026-10-23.md','docs/superpowers/plans/kds-execucao-2026-10-23.md'),
 ('validacao/teste-final-kds.txt','validacao/teste-final-kds.txt'),
 ('validacao/kds-tests.txt','validacao/kds-tests.txt'),
 ('validacao/kds-desktop-dark.jpg','validacao/kds-desktop-dark.jpg'),
 ('validacao/kds-mobile-dark.jpg','validacao/kds-mobile-dark.jpg'),
 ('docs/pdv-ux-2026-10-23.md','docs/pdv-ux-2026-10-23.md'),
 ('validacao/teste-final-pdv.txt','validacao/teste-final-pdv.txt'),
 ('validacao/pos-tests.txt','validacao/pos-tests.txt'),
 ('docs/app-cliente-ux-2026-10-23.md','docs/app-cliente-ux-2026-10-23.md'),
 ('validacao/teste-final-cliente.txt','validacao/teste-final-cliente.txt'),
 ('validacao/guest-tests.txt','validacao/guest-tests.txt'),
 ('validacao/caixa-preview/index.html','Fecho_ERP_v10_17.html'),
 ('Fecho_ERP_documentacao_tecnica_atualizada.md','Fecho_ERP_documentacao_tecnica_atualizada.md'),
 ('Fecho_ERP_roteiro_de_refinamento_do_prototipo_para_investidores.md','Fecho_ERP_roteiro_de_refinamento_do_prototipo_para_investidores.md'),
 ('docs/estado-atual-e-alvo.md','docs/estado-atual-e-alvo.md'),
 ('docs/pacote-investidor-hipoteses.md','docs/pacote-investidor-hipoteses.md'),
 ('docs/superpowers/plans/2026-10-21-prototipo-investidores.md','docs/superpowers/plans/2026-10-21-prototipo-investidores.md'),
 ('docs/referencias/Fecho_ERP_documentacao_tecnica_para_desenvolvimento_original.md','docs/referencias/Fecho_ERP_documentacao_tecnica_para_desenvolvimento_original.md'),
 ('material-investidor/Fecho_ERP_pitch_investidor_v1.pptx','material-investidor/Fecho_ERP_pitch_investidor_v1.pptx'),
 ('material-investidor/Fecho_ERP_pitch_investidor_v1.pdf','material-investidor/Fecho_ERP_pitch_investidor_v1.pdf'),
 ('validacao/LEIA-ME-validacao.md','validacao/LEIA-ME-validacao.md'),
 ('revisao-rigorosa-prototipo-v10.17.md','validacao/revisao-rigorosa-prototipo-v10.17.md'),
 ('validacao/teste-final-85.txt','validacao/teste-final-85.txt'),
 ('validacao/walkthrough-demo-resultado.txt','validacao/walkthrough-demo-resultado.txt'),
 ('validacao/ensaio-presencial.md','validacao/ensaio-presencial.md'),
]
for pattern in ['kds-final-*.jpg','kds-trace-*.jpg']:
 for path in sorted((root/'validacao').glob(pattern)):
  name=path.relative_to(root).as_posix()
  items.append((name,name))
for name in ['kds-revisao-visual.md','kds-contraste.json','kds-medidas-renderizadas.json','kds-navegacao-final.json']:
 items.append(('validacao/'+name,'validacao/'+name))

for name in ['docs/caixa-ux-2026-10-23.md','docs/superpowers/plans/caixa-execucao-2026-10-23.md','validacao/caixa-aceite.json','validacao/caixa-entrega-manifesto.json','validacao/caixa-revisao-codigo.md','validacao/caixa-revisao-visual.md','validacao/caixa-medidas-renderizadas.json','validacao/caixa-contraste.json','validacao/caixa-tests.txt','validacao/caixa-build.txt','validacao/teste-final-caixa.txt']:
 items.append((name,name))
for pattern in ['caixa-final-*.jpg','caixa-trace-*.jpg','conferencia-final-*.jpg','conferencia-trace-*.jpg']:
 for path in sorted((root/'validacao').glob(pattern)):
  name=path.relative_to(root).as_posix()
  items.append((name,name))

tmp=out.with_suffix('.tmp.zip')
with zipfile.ZipFile(tmp,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=8) as z:
 for source,name in items:z.write(root/source,arcname=name)
with zipfile.ZipFile(tmp) as z:
 assert z.testzip() is None
 assert set(z.namelist())=={name for _,name in items}
 assert z.getinfo('material-investidor/Fecho_ERP_pitch_investidor_v1.pptx').file_size>100000
tmp.replace(out)
print(f'{out} | {out.stat().st_size} bytes | {len(items)} arquivos | CRC OK')

