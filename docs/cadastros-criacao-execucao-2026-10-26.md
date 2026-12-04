# Criação de cadastros e validade do formulário

26/10/2026. Continuidade de 8.A, 9.2 e 10.2 do plano de UX. A matriz anterior exercitava edição de produto 2, cliente 31 e fornecedor 1, sem certificar criação. A leitura independente inicial apontou fronteiras de validade, carga recusada, feedback e retorno; o autor as reproduziu antes de corrigir.

## Problemas reproduzidos

Os três tipos de cadastro perderam o pedido de gravação depois de uma carga de cenário recusada, embora o diálogo e seus valores continuassem presentes. Salvar um cadastro novo também deixava o foco no corpo da página após redesenhar a lista. O erro de validação substituía `aria-describedby`, eliminando ajuda preexistente, e não removia sua associação temporária durante a correção.

Uma prova adicional substituiu o diálogo, preencheu a cópia novamente com valores válidos e acionou o botão antigo: a gravação indevida foi reproduzida nos três tipos. Copiar somente `innerHTML` não conserva alterações feitas à propriedade `value`; uma prova anterior recusava os campos vazios da cópia e, portanto, não demonstrava a validade do pedido. Essa limitação foi corrigida no teste antes da alteração de produto.

Todos os logs abaixo ficam em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`:

- `catalog-create-state-red.txt`: 12/24. Incluía documentos já existentes e uma expectativa indevida de retorno `false` de `demoLoad`; não é apresentado como 12 defeitos do produto.
- `catalog-create-state-red-verified.txt`: 18/24 após corrigir documentos e medir recusa por fontes/rascunho. Seis falhas reais de carga/foco.
- `catalog-create-feedback-red.txt`: 21/30, incluindo as três falhas de preservação de ajuda; a prova de substituição ainda precisava repor os valores da cópia.
- `catalog-create-state-final-red.txt`: **18/30**, com prova de substituição corrigida; doze falhas nos quatro limites exercitados para produto, cliente e fornecedor. Código terminal 1.

## Correção

`src/catalog-operations.js` vincula o pedido ao nó real do formulário, rota e assinatura da base. O pedido só fica utilizável depois da abertura; outro diálogo revoga o anterior e uma cópia direta do DOM não conserva sua identidade. A adaptação do wrapper também conserva a confirmação de exclusão sem vínculos, vinculada ao botão próprio. Cancelamento, reset e carga aceita invalidam o pedido; carga recusada preserva o diálogo e permite corrigir/gravar.

O feedback usa `FormFeedback` para acrescentar e retirar somente o vínculo temporário com a mensagem, preservando ajuda anterior. Após salvar e redesenhar, o foco retorna ao controle atual da lista; cancelar conserva o acionador conectado. Busca e filtros não são limpos por esse retorno. Normalização, critérios de acesso, transação, preços, estoque e cálculos permanecem nos fluxos existentes.

## Evidência do autor

`tests/catalog-create-state.test.cjs` contém 30 casos: dez por tipo, abrangendo criação única, rascunho puro, inválido/correção, cancelar/Escape, carga recusada, substituição com valores válidos, retorno, obsolescência/perfil, rollback da auditoria, ajuda e reset/carga aceita. São provas DOM, sem pontuação de interação nativa ou layout.

A dirigida passou **100/100**, zero falhas/cancelamentos/skips/TODO, em 68,40 s, código terminal 0 (`catalog-create-directed.txt`). Inclui os 30 casos novos e regressões de cadastro, preços, empresa, recuperação de erros e validade de revisão do cardápio. Build e `node --check src/catalog-operations.js` passaram.

HTML desta rodada: SHA-256 `ae8d98f654a85143d5c17d6fe377011d60c2d884a1cab1ddf6dc8aee5b4c6915`.

Os quatro JSONs anteriores, do HTML e33…/709 testes, foram preservados como `auditoria-*-bases709.json`. O inventário textual de capacidades também foi copiado com esse sufixo, mas conserva seu próprio hash/data anterior: o nome do arquivo não lhe atribui uma execução no HTML e33….

O auditor de estados ganhou três casos de criação: **19 casos modais e duas páginas inline**, oito fases por caso modal e quatro por página, total esperado de 160. Os casos originais foram mantidos. O inventário de nomes/abertura continua sendo outro levantamento; suas contagens de campos não devem ser somadas nem automaticamente ampliadas pelos três casos novos.

As quatro auditorias passaram no mesmo hash: **160/160 estados**, 18 aberturas/155 campos, 44 rotas/94 campos iniciais e 924 tentativas de perfil/estado. A rodada de estados começou em 05:32:17.955 UTC e terminou em 05:34:03.478 UTC, com hash inicial/final igual; nomes, inline e perfis terminaram em seguida, até 05:34:35.707 UTC. Os inventários de campos se sobrepõem. Os 21 casos de estados não equivalem a 21 aberturas no levantamento separado de nomes.

A primeira suíte completa executou os 58 arquivos de 05:34:36.536 a 05:43:32.488 UTC, mas **falhou**: 715/716 resultados TAP, com um processo de Fidelidade encerrado por `FATAL ERROR: Zone Allocation failed - process out of memory` (child exit 134, teste de processo exit 1). Esse processo não chegou a produzir seus 24 casos normais; por isso a contagem dessa rodada não é 739. Todos os 58 arquivos tiveram resultado terminal, `inputsUnchanged=true`; o executor geral terminou com código 1. Resumo e logs estão preservados em `suite-catalog-create-state-files/` e `catalog-create-state-files-execution.json`. Não é suíte aprovada.

O diagnóstico do Windows mostrou 97% de memória física em uso, 935 MB físicos e 249 MB de memória virtual disponíveis naquele instante. Posteriormente, nova leitura mostrou 31% de uso, 23,2 GB físicos e 20,7 GB virtuais disponíveis. Nenhum aplicativo ou processo alheio foi encerrado. Após o executor original terminar, foi iniciada uma nova suíte serial integral, `catalog-create-state-verified-files`, com os mesmos 58 arquivos, parâmetros, harness e HTML. Não houve correção de código entre as rodadas, filtro ou repetição oculta de um caso isolado.

O manifesto confirmou os 57 arquivos anteriores e o harness inalterados; somente `tests/catalog-create-state.test.cjs` foi acrescentado. A nova rodada terminou com **739/739 em 58/58 arquivos**, zero falhas/cancelamentos/skips/TODO, `inputsUnchanged=true`, código terminal 0. Começou em 05:43:37.684 UTC e terminou em 05:50:13.468 UTC, duração 395,78 s. Resumo, manifesto e 58 TAPs em `suite-catalog-create-state-verified-files/`; saída geral em `catalog-create-state-verified-suite.txt`. O hash original dos cinco testes de Delivery continua `dbdad919016fc2599f14fcec16d57d152e14f01d39a3a8b27e90623c4d36509d`.

As quatro auditorias aprovadas não foram repetidas porque o HTML e o método permaneceram iguais. Após confirmar o término e ausência de Node do autor, o mesmo revisor independente foi liberado para suas provas próprias. A memória disponível nessa liberação era de 21 GB físicos/18,5 GB virtuais.

## Revisão independente

O mesmo `/root/acceptance_review` concluiu `cadastros-criacao-revisao-2026-10-26.md`: **18/18 grupos próprios aprovados**, sem achado importante aberto no recorte, zero erros JSDOM e hash inicial/final igual ao ae8…. Execução de 05:52:11.337 a 05:52:20.203 UTC, código terminal 0, cerca de 9,28 s. Não houve ajuste ou retry da fixture própria. Os grupos incluem criação/efeitos dos três tipos, cópias com valores válidos, cancelar/Escape, reset/cargas aceitas e recusadas, base/perfil, ajuda e dois erros sucessivos, rollback, aliases de edição, filtro/retorno, exclusão de cliente/fornecedor sem vínculos e cliente pelo Caixa com limite zero.

O juiz também leu o método e os resultados salvos, distinguindo 160 estados de 18 aberturas e conservando a primeira ampla reprovada por memória. Não executou a suíte do autor. Script/resultados próprios: `catalog-create-review.cjs` e `catalog-create-review-results.json`; leitura documental em `catalog-create-review-read-evidence.json`. Essa aprovação encerra a revisão funcional desta unidade, sem promover aceite de todos os campos, combinações, 55 linhas ou artefato renderizado.

## Limites

A matriz é finita: não cobre todos os campos, perfis, condicionais ou combinações. A inspeção visual permanece sem liberação após a parada de confirmação da URL. Não houve navegador, captura, apresentação cronometrada, ZIP, commit ou push nesta unidade. Os gates renderizados e a entrega integral continuam abertos.
