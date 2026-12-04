# Evidências de validação do protótipo

## Histórico B6 — versão 10.16

A validação original do pacote do contador está preservada em `navegacao.json`, `pacote-contador.png` e nos arquivos ZIP de exemplo desta pasta. Ela percorreu 42 telas no navegador da época e conferiu CRC, índice, UTF-8, CSV, diário e balancete. Esses números descrevem a versão 10.16, não o build atual.

## Validação atual — v10.17

Executada em 21/10/2026 sobre o HTML final gerado de `Fecho_ERP_v10_16.html` mais módulos locais:

- `node --test tests/*.test.cjs`: 74 testes aprovados, incluindo geração do ZIP B6 pelo build atual e conferência de conteúdo, índice, CRC e valores do apoio ao DAS.
- `node validacao/walkthrough-demo.cjs`: três passagens completas dos 13 passos no Chromium; venda/NFC-e, conciliação, XML de compra, cenário fiscal, simulador DAS e ZIP executados sem erro de página/console.
- Saída registrada em `validacao/walkthrough-demo-resultado.txt`.
- O pitch foi exportado pelo Microsoft PowerPoint para PDF e PNG (9 slides); slides 2 e 7 foram inspecionados em tamanho integral após revisão de quebra/overflow. Capturas em `validacao/pitch-renderizado/`.
- `python scripts/validar_pitch.py`: 9 slides; proporção das 5 imagens preservada; caixas dentro da página; CRC do PPTX válido. A inspeção renderizada complementa esse teste geométrico.
- Navegação por 44 telas em Chromium desktop e celular; emulações touch para tablet retrato (768×1024) e PDV paisagem (1024×768), sem alvo interativo abaixo de 40 px e sem overflow horizontal da página.
- As capturas de layout e do fluxo B1→B3 estão nesta pasta. Dispositivo físico e ensaio conduzido por apresentador/investidor ainda não foram feitos.
- O checklist reproduzível para executar esse aceite quando houver hardware está em `validacao/ensaio-presencial.md`; sua existência não substitui o ensaio.
- B6 atual: `node --test tests/b6-package.test.cjs` gera um ZIP do HTML v10.17 corrente e confere os 13 membros, o índice, o CRC e o apoio ao DAS contra Tributos. `validacao/teste-b6.cjs` e `validacao/conferir-zips.py` são verificações históricas/estáticas de amostras, não substituem o teste integrado atual.

## Limites

NFC-e N1 é XML ilustrativo local, com chave de acesso de 44 dígitos/DV calculado. Não tem assinatura XMLDSig, validação XSD, transmissão nem autorização da SEFAZ e não possui validade fiscal. A importação B1 bloqueia divergências sem componentes suportados para revisão manual. Certificado A1, CSC, credenciamento, piloto real e parecer contábil ainda dependem da etapa posterior à captação.

Para repetir os testes principais, na raiz do projeto:

```text
node --test tests/*.test.cjs
node validacao/walkthrough-demo.cjs
python validacao/conferir-zips.py
```


## Atualização do App do Cliente — 23/10/2026

A tela foi redesenhada e a jornada revista. `teste-final-cliente.txt` registra 107/107 testes; `guest-tests.txt` registra os 22 cenários específicos de cliente. Relatório de decisões e fontes em `docs/app-cliente-ux-2026-10-23.md`. O navegador bloqueou `file://`, por isso as capturas e os ensaios Chromium anteriores são históricos e **não comprovam o visual da nova tela**. Não houve contorno da restrição. A revisão nova foi feita pelo código e DOM/JSDOM; composição visual, zoom e toque devem ser inspecionados quando houver acesso autorizado à página.

## Atualização do PDV — 23/10/2026

`pos-tests.txt` registra os 25 cenários específicos; `teste-final-pdv.txt` registra 132/132 testes aprovados na suíte completa após o redesenho. Decisões, fontes, auditoria independente e limites em `docs/pdv-ux-2026-10-23.md`. Os novos fluxos foram avaliados por código e DOM/JSDOM. A restrição do navegador a arquivos locais continua; capturas históricas de PDV não representam esta versão. Conferência visual em navegador real e equipamento de PDV permanece pendente.

## Cozinha/KDS e TV — 23/10/2026

Relatório em `docs/kds-ux-2026-10-23.md`; 37 regressões específicas em `kds-tests.txt` e **169/169** testes na suíte completa em `teste-final-kds.txt`. Inspeção final concluída no navegador integrado em prévia local autorizada: desktop/celular nos dois temas, tablet, reflow estreito, TV e confirmação/correção. Revisão independente das dez heurísticas e limites em `kds-revisao-visual.md`; usar capturas `kds-final-*` e trace `kds-trace-*`. As duas capturas sem “final” no nome são históricas.

Pacote final KDS: `fecho14.zip`; HTML conferido por SHA256 e conteúdo do ZIP. Contraste operacional amostrado e dimensões reais em `kds-contraste.json` e `kds-medidas-renderizadas.json`. Ampliação 2× de página não equivale à auditoria completa de zoom/WCAG. Tela cheia por API não foi confirmada no navegador integrado; modo público da TV foi verificado. Equipamentos físicos e leitura à distância continuam fora deste aceite do protótipo.

## Caixa e Conferência — etapa 3, 23/10/2026

`caixa-tests.txt` registra 30 testes específicos. `teste-final-caixa.txt` é a execução completa mais recente deste lote, com contagem e resultado no final do próprio log. Testes das frentes posteriores são regressão complementar e não comprovam sua conclusão visual.

Renders finais: `caixa-final-*` e `conferencia-final-*`. Traces `caixa-trace-*` e `conferencia-trace-*` percorrem passagem, abertura, correção, cancelamento, estorno e apuração. `caixa-revisao-visual.md` contém a avaliação independente das 10 heurísticas e a reavaliação das correções. `caixa-medidas-renderizadas.json` e `caixa-contraste.json` registram as medições amostradas. Controles medidos >=44 px; conteúdo principal sem overflow em1366/768/390/320. Barras próprias do menu/rodapé são contexto compartilhado.

Teclado observado: Enter ativa filtro mantendo foco visível; Tab avança; F8 abre caixa e preserva123,45 em contagem; Escape fecha. Não equivale a auditoria com leitor de tela ou em equipamento físico. `caixa-aceite.json` vincula requisitos e provas; `caixa-entrega-manifesto.json` identifica o HTML e as fontes. Documentação: `docs/caixa-ux-2026-10-23.md`. O pacote desta rodada é `fecho15.zip`; o `fecho14.zip` e o instantâneo KDS histórico permanecem preservados.

Verificação final do candidato congelado: **290/290 na suíte completa**, incluindo os **30 testes específicos** de Caixa. HTML e log identificados por SHA-256 no manifesto; a contagem é deste candidato, não de alterações posteriores no checkout.
