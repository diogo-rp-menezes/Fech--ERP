"""Monta o HTML entregue a partir da base preservada e de módulos locais."""
from pathlib import Path
import re

root=Path(__file__).resolve().parent.parent
s=(root/'Fecho_ERP_v10_16.html').read_text(encoding='utf-8')
s=s.replace('v10.16','v10.17')
# Preserve CNPJ alfanumérico nas saídas de texto. O emissor N1 tem guarda explícita.
s=s.replace("cnpj.replace(/\\D/g,'')","cnpj.toUpperCase().replace(/[^A-Z0-9]/g,'')")
s=s.replace('<span>Filial 01 · Brasília · Turno Noite</span>','<span id="filial-info">Filial 01 · DF · Turno Noite</span>')
s=s.replace("function render(){let g='';","function render(){const fi=document.getElementById('filial-info');if(fi&&S.emp)fi.textContent='Filial 01 · '+S.emp.uf+' · Turno Noite';let g='';",1)
s=s.replace('Filial 01 Brasília · Competência','Filial 01 ${esc(S.emp.uf)} · Competência')
s=s.replace('Filial 01 Brasília\\r\\n','Filial 01 ${S.emp.uf}\\r\\n')
modules=['empresa.js','nf-empresa.js']
tail='\n'.join('<script>\n'+(root/'src'/m).read_text(encoding='utf-8')+'\n</script>' for m in modules)
s=s.replace('<script>render();</script>',tail+'\n<script>render();</script>')
(root/'Fecho_ERP_v10_17.html').write_text(s,encoding='utf-8')
print('Fecho_ERP_v10_17.html gerado; módulos: '+', '.join(modules))
