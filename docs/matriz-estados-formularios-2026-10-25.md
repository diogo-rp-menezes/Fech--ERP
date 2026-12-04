# Matriz finita de estados dos formulários

Atualizada em 26/10/2026. Evidência para 8.A, 9.2 e 10.2 do plano de UX. O inventário de nomes/abertura não certificava cancelamento, validação ou confirmação. A auditoria atual opera **21 casos modais e duas páginas inline**, distinguindo criação/edição dos três cadastros e abertura/fechamento de turno. A versão original tinha14casos modais; Conciliação acrescentoudois, criação acrescentoutrês e Caixa acrescentoudois. Os resultados antigos conservam seu alcance histórico.

## Método e alcance

`scripts/auditar-estados-formularios-ux.cjs` usa instâncias JSDOM isoladas para cada estado. Os21casos modais têm oito fases: abertura/rascunho puro; cancelar; Escape; reset; carga aceita; recusa de chamada antiga por Painel TV; inválido → corrigir → gravar; gravar → repetir. Nas páginas inline são quatro fases: abertura, inválido/corrigir, permissão e reaplicar valor. São **176 tentativas** (21 × 8 + 2 × 4); as rodadas de120/136/160 abaixo correspondem aos inventários anteriores.

A pureza de abertura é medida depois de navegar; não é uma certificação da pureza de toda navegação. Os casos de Conciliação preparam uma venda/evento por `RECON.demo()` antes dessa medição; a preparação é registrada na linha. Produto 2, cliente 31 e fornecedor 1 são edições de registros existentes. Os três casos novos chamam `Catalog.open` sem ID e preenchem código/documentos exclusivos da fixture. Equipe, reserva e fila também usam criação. Nos fluxos OP/perda/fiado, a repetição testa a confirmação final, sem repetir a cadeia inteira de revisão.

Os parâmetros inline são aplicados ao `change`. Cancelamento, reset e carga de um pedido de gravação são **não aplicáveis** a essas duas páginas; não recebem crédito como estados aprovados. Reaplicar conserva o valor e pode registrar outra auditoria. A recusa por perfil usa uma chamada antiga após alterar o perfil para Painel TV; não mede descoberta do menu por todos os perfis.

O snapshot compara cadastros, empresa, equipe, produção, estoque, reservas, canal, comandas, KDS, turnos, caixa, títulos/comprovantes, razão, auditoria, parâmetros, vendas e histórico. A partir de 26/10 inclui explicitamente `S.CO`, os eventos de Conciliação; as rodadas anteriores não recebiam crédito por comparar essa coleção. Não compara o estado do rascunho como se fosse gravação de negócio. O auditor exige botão de ação nos percursos válidos/correção, conserva erros de processo e confere o hash do HTML antes/depois. Não há repetição automática para esconder uma falha.

## Casos e entradas

| Caso | Entrada auditada | Inválido representativo | Gravação / confirmação |
|---|---|---|---|
| Produto | Editar produto 2; mudar nome | Custo -1 | Salvar cadastro |
| Cliente | Editar cliente 31; mudar nome | Limite -1 | Salvar cadastro |
| Fornecedor | Editar fornecedor 1; mudar nome | Prazo 1,5 dia | Salvar cadastro |
| Novo produto | Criar com código único, preço R$19,90 e custo R$4,25 | Custo -1 | Salvar cadastro |
| Novo cliente | Criar com CPF distinto e limite R$75 | Limite -1 | Salvar cadastro |
| Novo fornecedor | Criar com CNPJ distinto e prazo 15 dias | Prazo 1,5 dia | Salvar cadastro |
| Empresa | Editar razão social | CNPJ `123` | Salvar empresa |
| Equipe | Novo colaborador | Nome vazio | Salvar colaborador |
| Planejar OP | Dois lotes da ficha disponível | Zero lotes | Revisar e confirmar planejamento |
| Ficha | Editar ficha 1; mudar nome | Rendimento zero | Salvar ficha |
| Perda | Insumo 1, quantidade 1, motivo e observação | Quantidade zero | Revisar e confirmar perda |
| Insumo | Editar insumo 1; mudar nome | Saldo vazio | Salvar insumo |
| Reserva | Novo grupo de duas pessoas | Pessoas 1,5 | Salvar grupo |
| Espera | Novo grupo de duas pessoas | Zero pessoas | Salvar grupo |
| Premissas Delivery | Comissão 5% | Comissão -1% | Salvar premissas |
| Movimento Caixa | Suprimento de R$ 1 com motivo | Valor -1 | Registrar movimento |
| Fechar turno | Contagem R$150, fundo R$100 e nota de passagem | Contagem -1 | Conferir contagem e confirmar passagem |
| Abrir turno | Passagem válida preparada antes da medição; fundo R$100 e ciência das comandas | Fundo -1 | Abrir turno |
| Receber fiado | Cliente 30, R$ 1 e observação | Valor -1 | Revisar e confirmar baixa |
| Resolver Conciliação | Venda/evento demonstrativo, ajuste ao pagamento e justificativa | Justificativa curta | Registrar resolução |
| Tarifa Conciliação | Mesmo tipo de contraparte demonstrativa; tarifa R$0,15 e motivo | Tarifa -1 | Conferir tarifa |
| Taxa inline | PIX 1,23% | Taxa 21% | Aplicação ao sair do campo; sem pedido de confirmação |
| Despesa inline | Primeiro valor mensal R$ 123,45 | Valor -1 | Aplicação ao sair do campo; sem pedido de confirmação |

## Rodadas e resultados

A primeira rodada passou **116/120** e encontrou quatro falhas em Fiado: chamadas antigas após cancelar/Escape/reset/carga reabriam a revisão. O JSON inicial foi preservado em `auditoria-estados-formularios-inicial.json`. Uma reprodução separada confirmou que era possível também confirmar a baixa; ver `fiado-formulario-execucao-2026-10-25.md`.

Depois de corrigir a validade do formulário de Fiado e reforçar o método, a segunda rodada passou **120/120**, zero falhas, `inputsUnchanged=true`, no hash `1b7ed176018419c7ecebe3cdeb61e231b7a07dbc8668150e36ef80c31a69a201`. Início 15:02:56 UTC, fim 15:04:01 UTC. Esse é o estágio anterior à correção de foco pós-confirmação.

A reexecução posterior também passou **120/120**, zero falhas, `inputsUnchanged=true`, no hash `5ad0dacca64493c2500d1da8973b86c5083a3813a1b153b60ff5e399e266e36b`. Início 17:50:35 UTC, fim 17:51:43 UTC. Resultado em `auditoria-estados-formularios-verified.txt` e no JSON preservado `auditoria-estados-formularios-fiado640.json`. Esse resultado continua restrito ao método descrito; a rechecagem independente do foco pós-confirmação permanece pendente.

O método inicial foi revisado independentemente por leitura. Os resultados dessas 120 tentativas pertencem ao executor do autor. O revisor de Fiado encontrou um problema adicional de retorno de foco apesar dos 120 verdes, demonstrando o limite dessa matriz: até a rodada das 17:51 UTC, o foco inválido era apenas registrado. Não há pontuação de teclado nativo ou aprovação do foco pós-gravação.

A rodada das **18:07:25–18:08:32 UTC** passou **120/120**, zero falhas, `inputsUnchanged=true`, no hash `22a9d9ed7e14a876cd3fa7405c6eb171480dae554485f4d1de31121065ec0675`. Agora a fase inválido/corrigir exige foco no campo representativo em cada um dos 14 modais. A contagem de fases continua 120; essa asserção adicional não certifica todos os campos. Log `auditoria-estados-formularios-recovery.txt` e JSON preservado `auditoria-estados-formularios-recovery661.json`; o JSON anterior foi preservado em `auditoria-estados-formularios-fiado640.json`. O reforço e os resultados novos são do autor e aguardam revisão independente.

Após o ajuste de apresentação MENU-01, a rodada das **18:22:20–18:23:54 UTC** também passou **120/120**, zero falhas, `inputsUnchanged=true`. Hash `93f2f1e970cddb2c9fa9653ead1a70e80c4014592775f566eef5f69b198a64c6`, log `auditoria-estados-formularios-menu-presentation.txt` e JSON preservado `auditoria-estados-formularios-menu664.json`. O alcance e as pendências independentes são os mesmos.

Depois da continuidade dos campos numéricos de cardápio, a rodada das **18:40:06–18:41:15 UTC** passou **120/120**, zero falhas, `inputsUnchanged=true`, no hash `43cb67a87bebbd46adf4531180d5d2bd6450c807d4b53f0cd6d48efd29c6d061`. Log `auditoria-estados-formularios-menu-input-continuity.txt` e JSON preservado `auditoria-estados-formularios-menu670.json`.

Após corrigir seleção de produto/serviço, restauração e retorno da aplicação, a rodada das **18:55:56–18:57:03 UTC** passou **120/120**, zero falhas, `inputsUnchanged=true`, no hash `57d067290aa30d4c3ca0b8802223cd535247aa3ee1cf41b91a1322e80b0b1d58`. Log `auditoria-estados-formularios-menu-action-continuity.txt` e JSON atual. A página do simulador não foi adicionada aos 16 casos: seus testes separados somam 19 regressões específicas de precisão/continuidade/ações, sem aumentar as 120 fases. As correções são do autor e aguardam revisão independente; ver `cardapio-precisao-execucao-2026-10-25.md`.

Após MENU-REVIEW01, a rodada de **25/10, 19:24:51–19:25:55 UTC** passou **120/120**, zero falhas, `inputsUnchanged=true`, no hash `6546ca14de5e82db7e56d6e022ac53f506e39b3144a29d25f77f23fca1bfc432`. Log `auditoria-estados-formularios-menu-review-validity.txt` e JSON atual; o anterior foi preservado em `auditoria-estados-formularios-menu680.json`. A validade de confirmação do cardápio tem três regressões separadas e não foi acrescentada artificialmente aos 120 estados.

Após FINAL-RECON-FORM01, a rodada de **26/10, 04:15:20–04:16:31 UTC** passou **136/136**, zero falhas, `inputsUnchanged=true`, no hash `279c812f2f2055f75e42e5903398054403aad399d259ec85f02700d9a341daab`. Log `auditoria-estados-formularios-reconciliation-form-state.txt` e JSON atual. A auditoria de abertura passou 18 casos/155 campos, sendo 16 modais e duas páginas. Os quatro JSONs do HTML anterior foram preservados em `auditoria-*-menu683.json`. O novo método e a correção de Conciliação aguardam rechecagem independente; ver `conciliacao-formularios-execucao-2026-10-26.md`.

## Pendências explícitas

A alteração textual de capacidades preservou o método e passou **176/176**, no HTML `264fa9e4604d482bc60b671b5a08097fb2084e694532ceee9fa80833570d1d05`, das 17:36:55.785 às 17:38:30.517 UTC de 26/10. As outras três auditorias e a ampla 787/787 em 60 arquivos também passaram no mesmo hash. Evidências do autor em `capacidades-narrativa-execucao-2026-10-26.md`; o mesmo juiz aprovou sete checagens próprias do recorte textual e conferiu esta matriz por leitura, sem reexecutá-la. Os JSONs anteriores foram preservados com sufixo `discovery787`. Não se ampliou cobertura por alterar rótulos: campos/condicionais, teclado nativo e experiência renderizada continuam no alcance aberto abaixo.

Após a integração estrutural de Equipe/Música, a mesma matriz passou **176/176**, sem alteração de método ou ampliação de casos, no HTML `72225114b6b7d70476a196174414c090c2607172d814409f07d7ea6f24c4ead8`. Horário de 26/10, 07:35:23–07:36:50 UTC; log `auditoria-estados-formularios-complement-discovery.txt` e JSON atual. Quatro JSONs do HTML anterior 3e87… preservados em `auditoria-*-complements781.json`. A ampla passou 787/787 em 60 arquivos; os dez casos próprios de descoberta/integração são um alcance separado, sem inflar os 176 estados ou certificar teclado nativo/visibilidade. Ver execução/revisão de descoberta dos complementos.

A reexecução posterior à correção de CASH-SELECT-IDENTITY01 passou **176/176**, zero falhas, `inputsUnchanged=true`, no HTML `3e879b0f25270f1e6f961bce0d301d986a7089bf6b7fdbba837df6056e21c31a`. Horário de 26/10, 06:30:36–06:33:02 UTC; log `auditoria-estados-formularios-cash-form-state-identity-verified.txt` e JSON atual. O método não foi ampliado: os dois testes de identidade ficam entre as 42 regressões separadas, sem inflar os 176 estados. Os quatro JSONs do HTML 59af… foram preservados em `auditoria-*-cash779.json`. A ampla final passou 781/781 em 59 arquivos. O mesmo juiz aprovou 96 casos próprios e registrou um N/A explícito; leu o método e estes JSONs, sem reexecutar os 176 estados. CASH-SELECT-IDENTITY01 foi encerrado nos dois caminhos reproduzidos. Ver `caixa-formularios-execucao-2026-10-26.md` e revisão independente.

A rodada de **26/10,06:10:06–06:11:58 UTC** passou **176/176**, zero falhas, `inputsUnchanged=true`, no HTML `59afcde0a53b83174df25c1c98ca69f3accd47a2906e9255e358d74955f34c55`. Log `auditoria-estados-formularios-cash-form-state.txt` e JSON atual; quatro JSONs anteriores preservados em `auditoria-*-catalog739.json`. A abertura prepara uma passagem pelas ações públicas antes de medir pureza; o checkbox é preenchido por `checked`. O fechamento repete a confirmação final. Os40testes separados também exercitam prévia/estorno/apuração/evidência e clones, sem inflar os176estados. A ampla e o parecer próprio estão pendentes nesta conferência; ver `caixa-formularios-execucao-2026-10-26.md`.

A rodada de **26/10, 05:32:17–05:34:03 UTC** passou **160/160**, zero falhas, `inputsUnchanged=true`, no HTML `ae8d98f654a85143d5c17d6fe377011d60c2d884a1cab1ddf6dc8aee5b4c6915`. Log `auditoria-estados-formularios-catalog-create-state.txt` e JSON atual. As quatro auditorias anteriores do HTML e33… foram preservadas como `auditoria-*-bases709.json`. Os 30 testes separados de criação incluem carga recusada, identidade do nó, retorno e ajuda temporária; dirigida100/100 e ampla739/739 passaram. O parecer independente aprovou18/18grupos próprios e conferiu o método/JSON por leitura, sem reexecutar os160estados. Ver `cadastros-criacao-execucao-2026-10-26.md` e `cadastros-criacao-revisao-2026-10-26.md`.

As seis lacunas anteriores de Equipe, perda, reserva, fila, premissas Delivery e movimento de Caixa foram reproduzidas e corrigidas pelo autor. Os campos observados agora são `team-name`, `x_q`, `f_pax`, `f_pax`, `delivery-com` e `mvv`, respectivamente. Além da matriz, há21regressões específicas e uma bateria direcionada de162/162; ver `formularios-recuperacao-execucao-2026-10-25.md`. O parecer independente consolidado em26/10 passou12/12casos próprios dos seis representantes no HTML corrigido6546… e conferiu por leitura o método/JSON atual com14registros de foco. A leitura está em `forms-menu-review-method-recheck-results.json`; não é execução independente dos120estados. O foco após todas as gravações e a padronização integral continuam pendentes em9.2.

Os casos acima não cobrem todos os campos, limites, combinações, formulários condicionais ou perfis. Tampouco conferem árvore acessível real, leitor de tela, ordem nativa de Tab, layout, contraste, zoom, toque ou experiência de apresentação. A parada por política de URL foi respeitada. Os critérios globais, revisão final no artefato renderizado, ensaio cronometrado, capturas e pacote final permanecem abertos.
