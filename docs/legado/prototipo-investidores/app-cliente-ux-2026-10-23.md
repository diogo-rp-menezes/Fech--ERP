# App do Cliente — revisão e implementação de UX

Data: 23/10/2026. Arquivo de demonstração: `Fecho_ERP_v10_17.html`.

## Diagnóstico

A sensação de incompletude tinha causas específicas: a área principal era um telefone fixo de 340 × 680 px, ao lado de QR e controles do ERP. O primeiro acesso era uma câmera ilustrativa, sem acesso imediato ao cardápio. Produtos tinham apenas nome e preço; a sacola não permitia editar itens; as observações se perdiam ao trocar de aba. O cliente não conseguia entender bem o que já havia enviado, o que estava preparando e o que ainda precisava revisar.

A auditoria independente reproduziu também problemas de comportamento: novo lote herdava o status do primeiro lote do mesmo produto, PIX podia ser aprovado offline, repetição de pagamento causava erro e a confirmação dizia que um cupom havia sido enviado por e-mail sem existir envio.

## Referências consultadas

- [Toast — experiência do cliente no Mobile Order & Pay](https://support.toasttab.com/en/article/Guest-Experience-for-Toast-Mobile-Order-Pay): navegação do cardápio, inclusão de novos pedidos e consulta/pagamento de uma conta contínua. A aplicação ao Fechô é uma decisão de UX; não é uma cópia de toda a solução Toast.
- [Toast — menus digitais e pagamentos móveis](https://support.toasttab.com/en/article/Setting-up-mobile-payments-and-digital-menus): identidade do restaurante, descrição dos itens e opções, confirmação e estados sem conta aberta.
- [Square — pedido por QR](https://squareup.com/us/en/online-ordering/qr-code-ordering): jornada de mesa vinculada a cardápio, pedido e atendimento.
- [W3C — WCAG 2.2](https://www.w3.org/TR/WCAG22/): critérios para nomes acessíveis, feedback, foco, contraste e tamanho de alvos. Foram adotados botões de quantidade de 44 px; isso não constitui uma declaração de conformidade WCAG integral.

Não foram inventados avaliação por estrelas, popularidade, tempo real de entrega, benefícios de fidelidade ou fotografias de pratos. As ilustrações são vetoriais e decorativas; composição, preços, promoções e informações de ficha vêm do cenário.

## Resultado implementado

| Etapa | Comportamento atual |
| --- | --- |
| Recepção | Identidade do estabelecimento e mesa; catálogo visível antes da confirmação, sem login obrigatório nem câmera fictícia. A mesa é confirmada antes do envio. |
| Exploração | Busca sem distinguir acentos, categorias do cadastro, descrição/composição, preços promocionais reais do cenário e indisponibilidade. Filtros próprios do app, independentes do PDV. |
| Escolha | Detalhe do item com quantidade, observação opcional, preparo de referência quando cadastrado e informação de alergênicos somente quando há ficha. A equipe continua sendo o canal para confirmar restrições. |
| Sacola | Quantidade, remoção, edição da observação individual e observação do pedido. Rascunho mantido ao navegar e após falha. Nenhuma baixa de estoque antes do envio. |
| Envio | Confirmação explícita, validação do estoque total entre personalizações e comanda própria deste atendimento. Alterações de produto, cozinha, comanda e consumo de insumos são desfeitas juntas se a operação falhar. |
| Acompanhamento | Lotes identificados por ID, com estados por item e etapas recebidas do KDS. Desaparecimento sem evento conhecido é apresentado como atualização pendente; não significa pedido pronto ou entregue. |
| Atendimento | Chamado e pedido de conta com estado persistente e sem duplicação de registros. Chamados não são declarados enviados durante desconexão. |
| Conta | Subtotal, desconto, serviço opcional e total da mesma conta central do ERP. Divisão por pessoas serve para conferência; não promete pagamento parcial. |
| Pagamento | PIX explicitamente demonstrativo; confirmação vinculada à comanda e ao total. Cancelar revoga a confirmação. Mudança da conta exige nova revisão; offline e caixa entre turnos bloqueiam aprovação. Repetição não duplica venda. |
| Encerramento | Comprovante com meios efetivamente registrados, sem alegar e-mail enviado. Encerramento pelo caixa e transferência são estados distintos; uma nova comanda não reutiliza comprovante antigo. |
| Fidelidade | Identificação pela equipe, sem consulta pública por CPF nem exposição de dívida, contato ou pontos de um cadastro arbitrário. Navegar e pedir não exigem CPF. |

## Apresentação e acessibilidade

O cardápio passa a ocupar a área principal. Em larguras maiores, a sacola aparece ao lado; em larguras menores, há navegação inferior e ação contextual de revisão da sacola. Os controles de QR e avanço de cozinha ficam em um painel de demonstração fechado por padrão, fora da área do cliente.

A identidade usa verde escuro, fundo claro quente, hierarquia editorial e ilustrações locais. A paleta do app é isolada do tema operacional do ERP. Botões são nativos, nomes de ações de quantidade incluem o produto, navegação anuncia a página selecionada e mensagens usam status/alerta. Atualizações da sacola restauram foco por ID; a divisão da conta mantém o painel e o foco do campo abertos.

Os pares principais de cor foram conferidos por cálculo: texto principal/fundo 11,34:1; texto secundário/fundo 4,79:1; branco/botão principal 7,82:1; texto de erro/fundo 6,27:1. Não se inferiu conformidade de todos os estados apenas com esses números.

## Verificação e limites da evidência

- `npm run build`: HTML autocontido regenerado, com CSS e módulo integrados.
- `node --test tests/guest-app.test.cjs`: 22 testes da jornada, incluindo regressões de segunda comanda, preço/total confirmado, cancelamento, rollback, offline, observações, foco, consumo compartilhado de insumos e envio original do PDV.
- `npm test`: 107 testes passaram, incluindo smoke de todas as telas e o pacote B6.
- Revisão independente por leitura e execução em JSDOM; os achados identificados foram corrigidos e receberam regressões.

**Limitação visual desta execução:** o navegador recusou o protocolo `file://` por política de segurança. Não houve contorno da restrição. Não foi possível confirmar a composição renderizada, o overflow, zoom ou comportamento touch em navegador nesta rodada. Os breakpoints, semântica, contraste de cores e jornada foram verificados pelo código/DOM; a inspeção visual em desktop e celular permanece pendente. Capturas e ensaios de navegador anteriores ao redesenho não validam esta tela nova.

Este continua sendo o protótipo local com dados fictícios. Autorização de sessão por mesa, persistência, sincronização entre dispositivos, PIX real e validação fiscal são trabalhos da versão de produção. As verificações locais evitam inconsistências demonstrativas, mas não substituem controles no servidor.

## Arquivos de desenvolvimento

- `src/guest-app.js`: estado, composição de telas e ações do cliente.
- `src/guest-app.css`: apresentação isolada e adaptação de largura.
- `scripts/build.py`: integração autocontida e extração de `PX.consumeSale` para uso comum no PDV/app.
- `tests/guest-app.test.cjs`: regressões de jornada e integração.
