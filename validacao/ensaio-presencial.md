# Ensaio presencial — aceite D5/D7 para a demonstração

**Estado:** roteiro preparado; execução em equipamento físico ainda pendente. Emulação Chromium não conta como teste de hardware.

Atualização de 26/10: referência de ensaio `Fecho_ERP_v10_17.html`, SHA-256 `264fa9e4604d482bc60b671b5a08097fb2084e694532ceee9fa80833570d1d05`. O roteiro do Modo demonstração mantém 13 passos em três histórias e 510 segundos de orçamento estimado. A ampla 787/787 e as provas funcionais em DOM não preenchem esta ficha nem medem a apresentação. O walkthrough Playwright preservado nesta pasta e as capturas anteriores são históricos, com versão/seletores próprios; não os usar como aceite do arquivo atual.

## Registrar antes de começar

- Data e pessoa que conduziu:
- Equipamento/modelo:
- Sistema e versão do navegador:
- Resolução/orientação e escala do sistema:
- Nome/versão do HTML efetivamente aberto e recarregado:
- Tema e zoom do navegador:
- Perfil usado: Gerente (cenário fictício restaurado)
- Resultado: ☐ aprovado ☐ aprovado com observações ☐ reprovado

Não usar cadastros, documentos ou dados reais de clientes. Restaurar o cenário de demonstração antes do ensaio.

## Verificação de interação e layout

Faça uma passagem em tablet na orientação em que será apresentado e outra no terminal/PDV. Toque/clique nos controles reais; não use apenas captura ou emulação.

- [ ] Navegação e retorno funcionam sem controles cortados; não há rolagem horizontal da página.
- [ ] Controles de turno, seleção de item, pagamento e confirmação podem ser acionados sem erro ou toque acidental.
- [ ] Teclado numérico e campos aceitam valores; F2/F4/F8 não disparam enquanto se digita.
- [ ] Diálogos cabem na tela; tabelas largas rolam dentro do painel.
- [ ] Pagamento registra uma única venda; mercadorias elegíveis têm um único documento local. Fiscal distingue rejeição, contingência local e serviço separado, e só oferece XML armazenado quando existente.
- [ ] Importação de XML fica na prévia até confirmação; divergência bloqueada não altera estoque nem contas a pagar.
- [ ] Simulador do DAS não altera o cadastro ao simular; controles e alertas ficam legíveis.
- [ ] O arquivo do pacote aparece no gerenciador de downloads, pode ser localizado/aberto e corresponde à prévia inspecionada; apresentador explica bases distintas e limitações.
- [ ] Nenhum erro de JavaScript ou bloqueio de tela durante o percurso.

## Passagem do roteiro

Execute os passos abaixo na ordem do **Modo demonstração**. As histórias funcionais automatizadas usam sua própria preparação; elas não certificam esta sequência literal em tela. Antes de cronometrar, restaure o cenário fictício, prepare o equipamento e confirme que a versão correta está aberta. Conte o tempo de fala, navegação e interação das três histórias; registre hesitações e interrupções, em vez de completar os campos com o orçamento estimado.

| Passo | História e ação no roteiro atual | Referência para observar | Orçamento, não medição | Tempo real |
|---|---|---|---:|---|
| 1 | Atendimento — trocar o turno sem fechar comandas | Contar, revisar a passagem, abrir o próximo turno e conferir comandas herdadas | 45 s | |
| 2 | Atendimento — concluir atendimento e receber uma conta | Pedido até entrega; pagamento misto, troco e serviço opcional; venda vinculada ao turno | 45 s | |
| 3 | Atendimento — conferir documento local, XML e DANFE | Chave e valor locais, simulação explícita; serviço separado sem NFS-e | 30 s | |
| 4 | Atendimento — conferir o caixa do turno | Fechamento original, evidências, motivo e efeito do ajuste | 30 s | |
| 5 | Atendimento — tratar divergência de conciliação | Resolução justificada, bruto, tarifa informada e líquido; sem adquirente real | 45 s | |
| 6 | Fiscal/contador — importar XML de compra | Destino, conversão e efeitos revisados antes de confirmar | 45 s | |
| 7 | Fiscal/contador — explicar a estimativa de DAS | Origem da referência e do mês, mercadorias estimadas e serviços fora do cálculo | 45 s | |
| 8 | Fiscal/contador — conferir evidência e registrar decisão | Produto/origem/antes/depois, motivo e declaração; entrada não define tributação de saída | 45 s | |
| 9 | Fiscal/contador — comparar hoje e cenário | Hipótese e potencial separados do cadastro e de valor validado | 45 s | |
| 10 | Fiscal/contador — conferir e baixar pacote | Competência, prévia, inspecionar arquivo, voltar, baixar e localizar o conteúdo conferido | 45 s | |
| 11 | Dono — explicar resultado e próxima ação | Origem diária e relatório compatível; Radar, fontes, destino e retorno; pendências de fechamento | 30 s | |
| 12 | Dono — mostrar o histórico sintético carregado | Quantidade e datas carregadas, sem inventar vendas/documentos individuais | 30 s | |
| 13 | Dono — encerrar com estado atual e alvo | Capacidades locais, premissas, integrações e validações futuras claramente distintas | 30 s | |

O total estimado é 510 s (8 min 30 s). Atendimento estima 195 s, fiscal/contador 225 s e dono 90 s. Esses números não são resultados do ensaio. Se uma recuperação ou dificuldade alterar o percurso, anote o passo e o tempo efetivo.

- Tempo total:
- Tempo por história: atendimento ___; fiscal/contador ___; dono ___
- Horário inicial/final e interrupções:
- Passo(s) com hesitação ou apoio externo:
- Erros/defeitos e passos para reproduzir:
- Evidências (captura sem dados pessoais):
- Pacote baixado: nome ___; local ___; arquivo inspecionado ___; corresponde à prévia? ___
- Repetição do percurso: data/configuração ___; tempo total ___; mesmos resultados? ___

## Critério de aceite

Aprovar quando o apresentador concluir e repetir as três histórias em 7–10 minutos, sem orientação do desenvolvedor, erro de execução, ação duplicada ou controle inacessível nas configurações físicas planejadas. Registrar defeitos e repetir o ensaio depois da correção. Um roteiro preparado ou campo vazio não é resultado aprovado. Este aceite avalia a demonstração; não comprova emissão fiscal, homologação ou validação contábil.
