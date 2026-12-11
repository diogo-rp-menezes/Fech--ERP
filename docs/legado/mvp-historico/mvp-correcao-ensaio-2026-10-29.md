# Correções após o primeiro ensaio — 29/10/2026

Escopo: executar a entrega descrita em `C:\Users\diogo\.codex\attachments\dcc81979-4aa6-4187-842a-e74fd6817e23\goal-objective.md`, mantendo a identidade visual operacional. Este documento complementa a revisão inicial, que registrava as correções como ainda não implementadas.

## Entrega e conferência de requisitos

| Requisito | Implementação | Evidência |
|---|---|---|
| Produtos e roteiro para testar | Cadastros → Produtos para ensaio; confirmação explícita do gerente; quatro produtos identificados, estoque e ficha. Nova confirmação reutiliza a carga sem repor saldo | Teste `carga explícita…`; carga acionada pela interface no ensaio `test:feedback` |
| Várias comandas por mesa | Migração 002, número próprio por comanda, agrupamento por mesa, abertura adicional, cliente independente, identificação no KDS. Repetir a mesma abertura não duplica; intenções distintas são permitidas | Testes de idempotência e `pagar comanda A…`; interface com duas comandas e recebimento individual |
| Fundo do próximo turno | Migração 003; contado = retido + recolhido. Próxima abertura mostra retido, exige conferência e registra origem, diferença e motivo. Passagem antiga é recusada. Fechamento anterior permanece imutável | Testes 500/150/350, abertura divergente, limite de retenção e passagem obsoleta; interface fecha 184,20, retém150 e sugere150 na abertura seguinte |
| Recebimento em modal | Identificação e composição financeira sempre visíveis, campos roláveis, falta/troco, misto, referências independentes para cartão e PIX, confirmação externa, cliente e limite. Diálogo nativo mantém foco, Escape retorna à comanda | `test:feedback`: troco10, total44,20, versão concorrente, Escape e reabertura; largura390 sem overflow e total dentro do viewport |
| Rascunhos e confirmação incerta | Recebimento bloqueado com rascunho local; verificação adicional antes do envio. Alteração em outra janela do mesmo perfil atualiza o rascunho. Resposta incerta mantém comando e permite voltar para consulta idempotente | `test:feedback`: bloqueio, remoção explícita, perda da resposta de pagamento após commit e consulta sem nova venda |
| Gestão de clientes | Migração004; nome, telefone, e-mail, observações, busca, edição com versão, limite, inativação e identificação na comanda. Sem apagar histórico financeiro. Dívida/comanda aberta bloqueiam inativação. Gerente concede/altera limite e situação | Testes de versão, cliente inativo, limite abaixo da dívida, quitação e histórico preservado; edição e busca pela interface, incluindo conflito e recarga dos campos |
| Catálogo do recorte MVP | Migração005; revenda, preparado, insumo e serviço; mínimo, encaminhamento cozinha/balcão/sem produção. Preparado exige ficha; insumo não é vendido; serviço não gera consumo/preparo. Fichas e histórico restringem conversões incompatíveis | Teste de lotes por estação, consumo de ficha e estoque mínimo; regressão de serviço mantendo ficha, carga e controles operacionais na interface |
| Jornada integrada | Duas comandas na mesa1; envio de água e porção; lotes separados no KDS; misto com desconto/serviço, fiado e baixa parcial; estoque, caixa e passagem conferidos | `scripts/feedback-browser.ts`, resultados em `.validation/feedback-browser-result.json` |
| Migração e continuidade | Migrações novas sem alterar001; atualização de banco no esquema original preserva comanda e acesso do papel previamente provisionado; restauração lógica e PITR | `tests/upgrade-feedback.test.ts`, verificação completa e resultados de recuperação |

## Atualizar e usar no computador de desenvolvimento

Pare o servidor antigo com Ctrl+C. Na pasta `mvp`, mantenha a conexão administrativa de desenvolvimento e execute:

```powershell
$env:DATABASE_URL = 'postgres://fecho:fecho-development-only@127.0.0.1:55432/fecho'
pnpm db:migrate
pnpm build
pnpm dev
```

Recarregue a operação no menu Exibir do Electron. Não é necessário reinstalar o cliente Electron: a interface vem do servidor local. Não houve carga automática nem aplicação de migração ao banco do usuário durante o desenvolvimento; o ensaio usa bancos temporários.

Fechamentos anteriores não registravam fundo retido numericamente. A migração mantém esse valor como **não registrado**; não interpreta uma nota textual como saldo. Na primeira abertura após um desses fechamentos, informe o fundo contado e justifique a origem. Nos próximos fechamentos, use o novo campo **Fundo que fica para o próximo turno**; daí em diante esse valor aparece automaticamente na abertura seguinte.

## Roteiro manual com a carga de ensaio

1. Entre como gerente; em Cadastros, marque a confirmação e clique em Carregar produtos de ensaio. Pode executar novamente sem repor o que já foi consumido.
2. Abra o caixa com150 reais. Cadastre um cliente com limite50.
3. Abra duas comandas na mesa1. Na primeira, envie duas águas de6 reais e uma porção de30 reais. A água segue para balcão; a porção para cozinha. Uma porção consome0,250KG do ingrediente.
4. No KDS de outro terminal, confira mesa, comanda, estação e itens. Inicie preparo, marque pronto e confirme entrega pelo salão.
5. No modal, aplique desconto2 e serviço10% sobre subtotal42. Total44,20. Registre dinheiro20, cartão10 com referência de ensaio e fiado14,20 para o cliente. Confirmação externa é manual; o teste não aciona maquininha.
6. A segunda comanda deve permanecer aberta e utilizável. Na gestão, confira venda44,20, serviço4,20 e pagamentos. No fiado, receba4,20 em dinheiro: dívida remanescente10. Sem outras operações, a gaveta terá174,20.
7. Feche contando174,20, retenha150 e confira recolhimento24,20. A próxima abertura deve trazer150 para conferência; uma contagem diferente exige motivo. A segunda comanda continua aberta.
8. Na primeira execução da carga: água passa24→22UN; ingrediente5→4,750KG; produto por peso permanece10KG. Em repetições, confira o saldo de partida, pois a carga não repõe estoque.

O ensaio automatizado inclui ainda uma venda prévia de10 reais na segunda comanda, por isso seu fechamento final é184,20. Essa diferença é intencional e não altera os resultados esperados do roteiro manual acima.

## Matriz do catálogo e limites

Implementados no recorte atual: CRUD com inativação, busca por nome, unidades UN/KG/L, tipo operacional, destino, mínimo, entrada/contagem/perda, custo médio e snapshots, ficha simples sem aninhamento e proteção de vínculos. A carga permite experimentar revenda, ingrediente, preparo e fracionado.

Ainda não corresponde ao catálogo completo do protótipo: código/EAN, categorias, promoções por horário, complementos/variantes e parametrização fiscal própria não foram migrados nesta entrega. Produção por lotes e compras avançadas permanecem posteriores no plano do MVP. O cadastro de cliente atual não implementa CRM, fidelidade ou o conjunto completo de documentos/endereço do protótipo.

Rascunhos continuam locais por usuário/perfil; o bloqueio de recebimento protege o rascunho deste contexto, não coordena rascunhos privados de operadores em outros dispositivos. Os registros enviados continuam autoritativos no servidor. A coordenação financeira de comandos que selecionam implicitamente o turno atual permanece na matriz geral de pendências, fora desta correção de passagem.

## Revisão e verificação

Aplicados Superpowers receiving-code-review, test-driven-development, requesting-code-review e verification-before-completion. A revisão independente encontrou dois problemas, reproduzidos com regressões antes da correção: conversão de preparado com ficha para serviço mantendo consumo; reabertura de cliente com campos sujos e versão renovada. Ambos corrigidos e reconferidos pelo revisor.

Comandos: `pnpm verify:local --with-pitr` inclui build, suíte PostgreSQL, jornada anterior, novo ensaio, recuperação lógica e PITR. `desktop/pnpm test:electron` verifica conexão, isolamento, sessão, rascunho, pedido e KDS no Electron real. Resultados locais ficam em `.validation/`; não são aceites físicos do estabelecimento nem dez dias de piloto.

Rodada completa final de29/10/2026: build,35/35 testes, ambos os ensaios de navegador, restauração e PITR aprovados (`mvp/.validation/check-results.json`,06:25:23 UTC). Legado787/787 aprovado (`validacao/mvp-regressao-legado-2026-10-29.txt`); HTML preservou SHA256 `264fa9e4604d482bc60b671b5a08097fb2084e694532ceee9fa80833570d1d05`. Revisão independente reconferiu as duas correções e não apontou bloqueador remanescente nesses pontos.

Electron final aprovado às06:27:02 UTC. Imagem de implantação aprovada às06:27:18 UTC, com HTTPS, UID1000, papel SQL restrito e reinício sem duplicação; imagem `sha256:d4787afb4c49461f9404c18a0333766f378217082d46806ff4df4dbf4e24b885`. [Registro consolidado das verificações](mvp-correcao-ensaio-verificacao-2026-10-29.json). As verificações técnicas desta entrega estão encerradas; o uso no estabelecimento continua sujeito aos aceites do plano geral.
