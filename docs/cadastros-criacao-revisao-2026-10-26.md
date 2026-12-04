# Criação de cadastros — revisão independente

26/10/2026. Mesmo juiz `/root/acceptance_review`, separado do implementador. Recorte de 8.A, 9.2 e 10.2 do plano: criação de produto, cliente e fornecedor, com regressões restritas de edição e confirmação de exclusão. **Aprovado funcionalmente nos 18 grupos próprios executados**, sem achado importante aberto nesse alcance. Não é aceite visual ou aprovação das 55 linhas do plano.

HTML rechecado: SHA-256 `ae8d98f654a85143d5c17d6fe377011d60c2d884a1cab1ddf6dc8aee5b4c6915`. Hash inicial/final igual, `inputsUnchanged=true`, zero erros JSDOM. Execução própria de 05:52:11.337 a 05:52:20.203 UTC, terminal exit 0, aproximadamente 9,28 s. Não houve Node do autor concorrente; a execução começou depois da liberação explícita, da repetição ampla terminal e da confirmação de recursos disponíveis.

## Método, preparação e fontes

Li `src/catalog-operations.js`, `tests/catalog-operations.test.cjs`, `tests/catalog-create-state.test.cjs`, o auditor de estados e os resultados/relato de execução. A leitura inicial identificou como fronteiras a ausência de vínculo do pedido ao nó, carga recusada revogando rascunho, erro ARIA e retorno após redesenho. O autor reproduziu esses problemas antes de corrigir. Esta revisão não atribui a si o RED do autor: as provas próprias abaixo foram executadas no HTML corrigido, sem reconstruir ou trocar módulo no produto atual.

Script próprio: `catalog-create-review.cjs`; resultado completo: `catalog-create-review-results.json`. Ambos ficam em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`, assim como os demais nomes de evidência citados abaixo. O script abre instâncias isoladas pelo harness existente, usa controladores e campos do HTML, fecha cada instância e registra todas as exceções/erros. Não houve alteração de implementação, build, arquivos de teste ou harness, nem suíte ampla pelo revisor.

Dados fictícios próprios diferem dos testes do autor: produto de R$23,45/custo R$8,36, nome com aspas, `&` e marcação textual; cliente com limite R$92,50 e CPF com dígitos calculados pelo scratch; fornecedor com CNPJ calculado e prazo de 17 dias. Documentos são somente dados diagnósticos locais, não verificação cadastral. A primeira rodada própria passou sem ajuste posterior de fixture ou retry.

O snapshot compara P, FX, CL, FO, SL, HD, AUD, MV, C, FT, IN, CP, FI, FiadoReceipts, CO, LC, cz, MOV, TU, din, recibos de compra e lotes de produção, além da chave adicional de fidelidade quando presente. Não inclui o estado transitório de filtro/foco. Na criação, a comparação remove apenas o registro novo, seu FX quando aplicável e a única nova auditoria; exige igualdade de todas as demais fontes.

## Provas próprias — 18/18

São cinco grupos para cada um dos três cadastros, dois grupos de exclusão e um de permissão do Caixa. Cada grupo pode conter vários cenários finitos; 18 não representa 18 inputs únicos ou cobertura exaustiva.

| Grupo | Resultado observado |
|---|---|
| Criar produto | Pela ação Novo com busca sem resultado, abriu e preencheu sem mudar fontes. Criou apenas produto ID7, FX próprio e uma auditoria; saldo zero, preço R$23,45, custo R$8,36 e NCM informado. Preservou vendas/snapshots, estoque, movimentos, razão, comanda e demais fontes. Repetir Salvar foi recusado. |
| Criar cliente | Criou ID32, dívida/pontos zero e limite R$92,50, além de uma auditoria. Não criou título, recebimento, venda, movimento ou lançamento. Repetição recusada. |
| Criar fornecedor | Criou ID3 com prazo 17 e uma auditoria; não criou compra, conta a pagar, movimentação, transferência ou lançamento. Repetição recusada. |
| Filtro, apresentação textual e retorno dos três | Cada criação conservou a consulta sem resultado e devolveu foco ao botão Novo atual/conectado após renderizar. Limpar mostrou o registro. Aspas, `&` e `<cadastro>` apareceram como texto; nenhum elemento `cadastro` foi criado. |
| Cancelar/Escape, três tipos | O botão real antigo e `Catalog.save()` não gravaram nem reabriram o formulário encerrado. As fontes permaneceram iguais. |
| Substituição, três tipos | Outro diálogo, cópia por `modal` e troca direta de `innerHTML` não reaproveitaram pedido/identidade. As cópias foram **preenchidas novamente com dados válidos** antes de acionar botão antigo/API. Foram recusadas sem mutação nem captura de foco do diálogo atual. |
| Cargas recusadas, três tipos | JSON inválido, shape vazio e cenário com perfil inválido conservaram nó, valores e fontes; depois foi possível salvar a criação válida. A recusa foi medida pelo estado efetivo, sem exigir retorno `false` de carregador legado que pode retornar `undefined`. |
| Reset/carga aceita/base/perfil, três tipos | Reset e recarga válida revogaram criação. Uma alteração posterior legítima em fornecedor e perfil Painel TV também impediram gravação antiga. O snapshot foi tomado depois dessas mudanças para exigir sua preservação, não desfazê-las. |
| Dois erros e ajuda, três tipos | Nome vazio recebeu foco/erro; a ajuda DOM anterior e `aria-invalid=false` foram preservados ao corrigir. Depois custo negativo, limite negativo ou prazo fracionário receberam o foco; a indicação anterior não permaneceu indevidamente no primeiro campo. Corrigir removeu só o vínculo temporário e conservou os demais valores. |
| Rollback/retry, três tipos | Falha injetada somente em `log` recusou gravação, conservou integralmente fontes/rascunho/modal e focou o resumo. Restaurar a auditoria permitiu uma gravação, seguida de recusa da repetição. |
| Edição/aliases, três tipos | Editou os registros existentes 2/31/1 sem criar outro, conservando consulta. Após salvar, foco foi ao Editar atual se o registro continuava no filtro ou ao Novo quando o nome alterado o tirava da seleção. `prod/cli/fo` com prefixo `f` e `saveF` continuaram gravando o registro correto. |
| Exclusão de cliente sem vínculos | Criou cliente diagnóstico, abriu exclusão e verificou Cancelar, clone por modal, troca direta, outro diálogo e base alterada. Botão antigo/API recusados sem fontes novas. Falha de auditoria reverteu exclusão; retry removeu uma vez e focou Novo atual. |
| Exclusão de fornecedor sem vínculos | Mesmas fronteiras do cliente passaram, com remoção única e fontes preservadas nas recusas. Não foi pedido nem testado apagar cadastro com vínculos; essa proteção existente tem regressões separadas. |
| Perfil Caixa | Criou cliente novo com limite zero/somente leitura. Alterar a propriedade do campo para 12 foi recusado sem efeito; restaurar zero permitiu criar. O perfil não abriu produto/fornecedor e não alterou essas fontes. |

As provas de clones não dependem da validação recusar uma cópia vazia: `innerHTML` conserva os atributos originais e não a propriedade `value` alterada. Repor os valores na cópia foi indispensável para verificar a validade do pedido, em vez de obter uma recusa por formulário incompleto. Não se afirma que um usuário clicou nativamente num botão desconectado/oculto; são chamadas DOM explícitas de ação antiga.

## Leitura da correção e do método

`Catalog.open` conserva os dados temporários necessários à construção dos campos, chama o modal e depois atribui o pedido utilizável com nó real, rota, acionador e assinatura da base. `save` exige esse nó/rota/modal visível, permissão e assinatura antes de ler os campos do próprio nó. Abrir outro modal invalida pedido e encaminhamento legado. Encerramento/reset/carga aceita revogam; a carga recusada não revoga só por ter sido tentada. Após renderizar, `returnFocus` procura o controle conectado adequado à lista e ao filtro.

O feedback usa `FormFeedback` para limpar/transferir as marcas temporárias. A confirmação de exclusão também foi adaptada ao wrapper: guarda pedido depois de abrir e vincula a confirmação ao botão real. `atomic` continua preservando as fontes do cadastro; regras de preço, estoque, documentos e acesso não foram redefinidas nesta unidade.

O leitor documental próprio `catalog-create-review-read-evidence.py` conferiu os JSONs salvos, o resultado próprio e o hash atual; saída em `catalog-create-review-read-evidence.json`. Não executa aplicação, auditoria ou suíte. Confirma:

- Matriz atual com **21 casos: 19 casos modais e duas páginas inline, 160/160 fases**, zero falhas e hash inicial/final estável. Os três novos casos chamam criação sem ID; os três casos anteriores de edição continuam presentes. Cada criação tem oito fases e foco inválido obrigatório em `d_k`, `d_l` ou `d_prazo`.
- A abertura pura continua medida depois de navegar/preparar o cenário. Oito fases por modal e quatro por inline continuam sendo um conjunto representativo, não todas as combinações. Permissão por chamada direta de Painel TV não demonstra autenticação ou descoberta.
- O inventário separado de abertura/nomes continua em **18 aberturas/155 campos**, sem issues, e não virou 21 automaticamente. Os outros registros mantêm 44 rotas/94 campos iniciais e 924 tentativas de perfil/estado, vinculados ao mesmo hash. Campos desses inventários se sobrepõem.

## Verificações amplas do autor e incidente de memória

Não executei nem repeti a ampla. A leitura dos dois resumos preservados distingue claramente os resultados:

| Rodada do autor | Resultado registrado |
|---|---|
| `suite-catalog-create-state-files/` | **Falhou**, status `failed`, 58 arquivos terminais, 715/716 resultados TAP, uma falha de processo e `inputsUnchanged=true`; 05:34:36.536→05:43:32.488 UTC. O log de Fidelidade e o relato do autor identificam erro nativo de memória, child 134; não houve seus 24 casos normais nesta rodada. Não é aprovação. |
| `suite-catalog-create-state-verified-files/` | Nova execução integral serial com o mesmo HTML, **739/739 em 58 arquivos**, zero falhas/cancelamentos/skips/TODO, status `passed` e `inputsUnchanged=true`; 05:43:37.684→05:50:13.469 UTC. |

O autor informou mudança externa de disponibilidade de memória e repetição integral com os mesmos parâmetros/arquivos, sem encerrar aplicativos alheios, filtrar teste ou mudar implementação para esconder a falha. A reprodução própria iniciou somente depois do término dessa rodada. Os resumos sustentam as contagens; a leitura deste revisor não é medição independente da RAM naquele instante nem atribuição de uma assertiva de produto ao erro nativo.

A dirigida 100/100 e os RED anteriores pertencem ao autor. Os primeiros RED tiveram correções de fixture/documento e de medição do retorno de carga; o RED final 18/30 incluiu clones válidos. Esses registros permanecem separados da aprovação própria 18/18 no HTML corrigido. A comparação do manifesto informada pelo autor conservou os 57 arquivos anteriores e o harness, acrescentando somente `catalog-create-state.test.cjs`; não se converteu teste novo em resultado histórico retroativo.

## Decisão e limites

Recomendo aceitar funcionalmente esta unidade: a criação dos três cadastros agora tem prova própria dos caminhos descritos, incluindo regressão da adaptação de exclusão. Nenhum achado importante foi reproduzido nesta rodada. Isso reduz a lacuna explícita de criação em 8.A/9.2/10.2, sem certificar todo input, documento válido, perfil, combinação fiscal, identidade numérica extrema, fluxo destrutivo ou retorno do produto inteiro.

O parecer funcional das 55 linhas e os relatórios anteriores permanecem com seus hashes/alcances históricos. Não foram reescritos nem promovidos automaticamente. A matriz de 160 estados continua finita.

Sem GUI, navegador, Playwright, CDP ou canal alternativo após a parada por política de URL. A skill `C:/Users/diogo/.codex/skills/design-ux/SKILL.md` exige juiz separado sobre estado padrão renderizado largo/estreito e trace real. Esta revisão atende independência de código/DOM; não certifica layout, contraste, zoom, toque, teclado nativo, leitor de tela, ensaio cronometrado, download observado, capturas ou pacote final. Esses gates e o objetivo integral continuam abertos. Nenhum Node próprio permanece ativo.
