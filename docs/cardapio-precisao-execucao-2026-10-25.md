# Precisão e continuidade das hipóteses de cardápio

25/10/2026. Recorte do achado minor MENU-01 da revisão independente de cadastros/cardápio, associado a 8.2 e 9.2 do plano de UX.

## Reprodução e mudança

O campo de taxa de adquirência padrão mostrava `1.3719512195121952`. Uma variação de volume de 21% aparecia como `20.999999999999996`. Três testes novos registraram duas falhas de apresentação e um caso de preservação de cálculo já aprovado, antes da correção.

`src/menu-simulator.js` passa a exibir taxa, tributo e variação com até duas casas decimais. O valor completo da hipótese permanece no cenário e no motor de cálculo. Uma descrição junto aos campos, ligada por `aria-describedby`, explica a distinção. O ajuste está na composição da interface: não arredonda as estimativas de origem nem modifica fórmulas, totais, fontes fiscais, snapshots de vendas, aplicação de preço ou regras de horário.

## Evidência do autor

- `tests/menu-presentation.test.cjs`: apresentação padrão e ajuda acessível; preservação da estimativa completa ao editar preço e redesenhar; variação de 21%, volume e estado sem amostra. Os testes usam o HTML montado, sem substituir o módulo em execução.
- Reprodução: 1/3 passou e 2/3 falharam em `menu-presentation-red.txt`. A primeira tentativa posterior terminou com falha fatal de alocação do Node ao executar o arquivo de preços, após dez testes aprovados; o log `menu-presentation-verified.txt` foi preservado e não é tratado como bateria aprovada. O término do build também não havia sido confirmado antes dessa tentativa. Os processos foram confirmados encerrados antes da repetição.
- Repetição posterior ao build confirmado: **26/26**, zero falhas, 12,87 s, código 0, `menu-presentation-directed.txt`. Inclui os três testes novos, sete testes analíticos de cardápio e 16 de operações de preços/horários. Depois disso, a descrição de precisão foi ajustada para nomear apenas os três controles arredondados.
- Build e sintaxe finais passaram. A matriz finita passou **120/120**, de 18:22:20 a 18:23:54 UTC, com hash inicial/final idêntico. Auditorias de 16 casos/147 campos e 44 rotas/94 campos passaram no mesmo HTML. Esses inventários se sobrepõem.
- O primeiro executor geral deixou de estar disponível durante a auditoria de perfis. O Windows informou erro 1455 de paginação ao criar outro processo. O handle 9300 não foi encontrado e a inspeção de processos não encontrou Node de verificação ativo; o log de perfis estava vazio e o JSON ainda pertencia ao HTML anterior. A suíte completa não havia começado. Foi retomada apenas a auditoria de perfis, seguida da suíte, por `resume-menu-verification.py`, com registro de fase/códigos em `menu-verification-resume.json`. Nenhum teste de produto foi alterado ou pulado para resolver as falhas de runtime.
- A verificação retomada terminou com código 0: **664/664 em 51/51 arquivos**, zero falhas/cancelamentos/skips/TODO, `inputsUnchanged=true`. Início 18:27:48 UTC, fim 18:33:36 UTC, 347,80 s. Manifesto e 51 TAPs em `suite-menu-presentation-files/`. Os 50 arquivos de teste anteriores e o harness preservaram seus hashes. As quatro auditorias e o manifesto correspondem ao SHA-256 `93f2f1e970cddb2c9fa9653ead1a70e80c4014592775f566eef5f69b198a64c6`. Este é o estágio anterior ao ajuste de continuidade descrito abaixo.
- O resultado anterior de 120 estados foi preservado em `auditoria-estados-formularios-recovery661.json`; o resultado do estágio MENU-01 está em `auditoria-estados-formularios-menu664.json`.

## Continuidade de edição — achado adicional do autor

Depois da ampla de 664, uma reprodução isolada confirmou que `MENU_SIM.input` chamava a renderização completa: tanto editar Preço com o foco no campo quanto sair para Custo e depois disparar `change` desconectavam os dois controles e levavam o foco a BODY. O cenário era atualizado e as fontes de negócio permaneciam intactas. Evidência `menu-input-continuity-before.json`; não é ensaio de Tab nativo.

Seis testes novos falharam antes da correção (`menu-input-continuity-red.txt`). O controlador agora atualiza somente os resultados e o valor comprometido, além do par volume/variação quando necessário. Campos, seletor de produto, botões e matriz histórica não são recriados por essa edição numérica. Assim, não há uma restauração tardia de foco que substitua o controle seguinte durante o blur.

A bateria dirigida passou **32/32**, zero falhas, 15,53 s, código 0 (`menu-input-continuity-directed.txt`). Inclui os seis casos novos, três de precisão e 23 casos analíticos/operacionais anteriores. Confere foco no campo, saída para o próximo, saída para Aplicar e abertura da revisão, sete hipóteses numéricas, atualização volume/variação e inválido → corrigir, sem mutação das fontes. A confirmação de preço mantém suas guardas anteriores.

A ampla posterior passou **670/670 em 52/52 arquivos**, zero falhas/cancelamentos/skips/TODO, código 0 e `inputsUnchanged=true`. Início 18:41:51 UTC, fim 18:46:39 UTC, 288,42 s. Resultado e 52 TAPs em `suite-menu-input-continuity-files/`; fases/códigos em `menu-input-continuity-files-execution.json` e saída `menu-input-continuity-verification.txt`. Os 51 arquivos de teste anteriores e o harness conservaram seus hashes. As quatro auditorias repetidas também passaram: 120 estados, 16 casos/147 campos, 44 rotas/94 campos e 924 tentativas de perfil/estado. Os inventários de campos têm sobreposição.

HTML verificado: SHA-256 `43cb67a87bebbd46adf4531180d5d2bd6450c807d4b53f0cd6d48efd29c6d061`, igual ao manifesto e às quatro auditorias. Os 664 anteriores pertencem ao estágio anterior.

## Seleção, restauração e retorno de aplicação

Após o término da ampla de 670, `probe-menu-actions.cjs` reproduziu perda de foco em quatro estados restantes: seleção de outro produto, seleção de serviço, Restaurar hipóteses e retorno da aplicação de preço base. Nos dois primeiros, sair do seletor para Preço e disparar `change` desconectava ambos os controles e deixava BODY; no serviço, a ausência do tributo continuava correta. Restaurar e aplicar também terminavam com BODY. Evidência `menu-actions-before.json`, sem erros JavaScript. Os seis testes de edição numérica não aprovavam esses percursos.

A unidade seguinte adicionou dez testes: oito falharam nos pontos de foco e duas proteções já passavam, em `menu-action-continuity-red.txt`. A seleção agora preserva os controles comuns e troca apenas o conteúdo tributário condicional. Abrir a revisão não recria o acionador, permitindo o retorno ao cancelar. Restaurar e aplicar mantêm a renderização completa — incluindo a reavaliação do HH — e depois focam seus botões atuais, somente se a rota permanece a mesma e não há diálogo aberto. Não há mudança de cálculo, preço escolhido, promoção, assinatura, autorização ou atomicidade.

A dirigida passou **42/42**, zero falhas, 19,98 s, processo terminal com código 0 (`menu-action-continuity-directed.txt`). Inclui os dez casos novos e os 32 anteriores. Confere ida e volta mercadoria/serviço, seleção com foco e após blur, restauração com relógio simulado, aplicação base e promoção sob HH, cancelamento, rollback/retry, perda de permissão e chamada antiga em outra rota. A simulação de 18h confirma preço base 20 → efetivo 16 e promoção manual 10 preservando a base 16.

Build e sintaxe passaram. As quatro auditorias repetidas também passaram no novo HTML: 120 estados, 16 casos/147 campos, 44 rotas/94 campos e 924 tentativas de perfil/estado, sem divergências no alcance. Os inventários de campos se sobrepõem.

A ampla posterior terminou com **680/680 em 53/53 arquivos**, zero falhas/cancelamentos/skips/TODO, código 0 e `inputsUnchanged=true`. Início 18:57:36 UTC, fim 19:03:42 UTC, 365,79 s. Manifesto e 53 TAPs em `suite-menu-action-continuity-files/`; fases/códigos em `menu-action-continuity-files-execution.json` e saída `menu-action-continuity-verification.txt`. Os 52 arquivos de teste anteriores e o harness conservaram seus hashes; a única inclusão foi `tests/menu-action-continuity.test.cjs`.

HTML verificado: SHA-256 `57d067290aa30d4c3ca0b8802223cd535247aa3ee1cf41b91a1322e80b0b1d58`, igual ao manifesto e às quatro auditorias. Os 670 anteriores pertencem ao estágio anterior, cujo JSON de estados foi preservado em `auditoria-estados-formularios-menu670.json`. A revisão independente dos quatro estados corrigidos e o ensaio nativo seguem pendentes; os 120 estados de outros formulários não aprovam a página inteira do simulador.

## Validade da revisão — MENU-REVIEW01

A revisão independente no HTML `57d067290aa30d4c3ca0b8802223cd535247aa3ee1cf41b91a1322e80b0b1d58` executou 31 cenários próprios: Fiado 9/9, recuperação dos seis formulários 12/12 e cardápio 9/10. O parecer e a reprodução estão em `formularios-cardapio-revisao-2026-10-25.md`. O caso reprovado guardava o botão real da revisão, abria o detalhe de Fiado sem mudar de rota e acionava o botão antigo desconectado; o preço era aplicado e o diálogo alheio fechava.

Três regressões novas falharam antes da correção (`menu-review-validity-red.txt`): botão antigo real, cópia do diálogo pela função modal e substituição direta do conteúdo com os mesmos IDs. O pedido agora pertence ao nó da revisão visível; abrir outro modal invalida o pedido e a confirmação exige o mesmo nó conectado. A substituição direta também é recusada pela identidade do nó. As ações válidas preservam cálculo, HH, permissões e rollback.

A dirigida passou **45/45**, zero falhas, 22,27 s, código 0 (`menu-review-validity-directed.txt`). Build, sintaxe e quatro auditorias passaram no SHA-256 `6546ca14de5e82db7e56d6e022ac53f506e39b3144a29d25f77f23fca1bfc432`: 120 estados, 16 casos/147 campos, 44 rotas/94 campos e 924 tentativas por perfil/estado. Os inventários de campos se sobrepõem. Fases/códigos em `menu-review-validity-files-execution.json`, explicitamente `audits-only`; esse registro não afirma execução da ampla.

A suíte completa atual terminou em **683/683 testes, 54/54 arquivos**, zero falhas/cancelamentos/skips/TODO, código 0 e `inputsUnchanged=true`. Execução em 26/10, 03:57:34–04:05:28 UTC, 474,82 s. Manifesto e 54 TAPs em `suite-menu-review-validity-files/`; saída em `menu-review-validity-full.txt`. Os 53 arquivos anteriores e o harness conservaram seus hashes; só foi incluído `tests/menu-review-validity.test.cjs`. Os 680/53 anteriores pertencem ao HTML anterior.

O turno anterior do mesmo revisor terminou por limite antes da devolutiva consolidada. Na retomada de 26/10, ele encontrou e confirmou a proveniência dos resultados próprios já gravados em 25/10 às 19:28 UTC: Fiado 9/9, formulários 12/12 e cardápio 12/12, com hash6546… inicial/final igual, `inputsUnchanged=true` e zero erros JS nos 33 casos. O histórico resumido do revisor registra terminais 0; não foi salvo transcript terminal separado. Não houve troca de agente/modelo nem repetição apenas para duplicar os resultados. **O parecer consolidado aprovou o recorte de código/DOM, 33/33, e fechou MENU-REVIEW01 e FID-FORM-FOCUS01 nesse alcance.** Os arquivos `forms-menu-review-*-recheck-results.json` preservam a evidência original; a rodada inicial 30/31 e sua falha permanecem históricas.

## Limites

Esta é uma correção do autor, rechecada por juiz separado em código/DOM. O parecer consolidado está em `formularios-cardapio-revisao-2026-10-25.md`; a aprovação cobre os casos próprios descritos, sem estender a todos os campos ou combinações. O aceite renderizado continua pendente e o parecer visual histórico foi preservado.

O parecer consolidado também rechecou as proteções de Fiado e dos seis formulários após a mudança no wrapper compartilhado de modal. O conjunto final e os gates visuais/ensaio/capturas/pacote continuam abertos. A parada anterior por política de URL foi respeitada, sem canal alternativo ou novas capturas. O plano integral segue aberto.
