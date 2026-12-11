# Busca de comandas abertas

Implementado em 30/10/2026. Busca fixa no Salão e nome do cliente nos cartões, com o mesmo acesso por clique e teclado.

| Entrada/tecla | Comportamento |
|---|---|
| F4 | Foca a busca e seleciona o texto existente |
| Nome ou parte do nome | Ignora caixa/acentos e aceita palavras em outra ordem |
| `7` | Comanda #7 primeiro, seguida pelas comandas da Mesa 7 |
| `#7` | Somente comanda #7, aceitando zeros à esquerda |
| `mesa 7` | Todas as comandas abertas daquela mesa |
| ↑ / ↓ | Destaca resultado sem trocar a comanda em atendimento |
| Enter | Abre o resultado destacado e foca o lançamento rápido |
| Escape | Cancela a busca e restaura a origem sem trocar comanda |

Resultados mostram número da comanda, mesa, nome vinculado e total dos itens. Homônimos e múltiplas comandas do mesmo cliente continuam separados. Comandas encerradas não aparecem. Não há nome livre novo ou obrigação de cadastrar cliente: sem vínculo, o cartão informa **Sem cliente identificado**.

O campo permanece fixo; os resultados rolam no painel. A busca não cria comandas nem envia itens. Escolher pela busca desarma o Enter de envio rápido anterior, inclusive ao escolher a mesma comanda; manter Enter pressionado não dispara envio ao transferir foco. Rascunhos por usuário/comanda são preservados. O campo de abertura de mesa e a posição anterior da lista também são mantidos ao cancelar.

F4 só atua no Salão visível e fica suspenso com uma janela aberta. Alt+F4 e outros modificadores continuam fora desse atalho. No acesso por nome, o servidor fornece apenas `customer_name` junto à comanda para os operadores do Salão; o garçom não recebe cadastro, contato, limite ou dívida do cliente. Não há migração de banco.

Uma abertura remota preserva o destaque por identidade. Se o resultado destacado sair da busca por encerramento ou mudança de dados, não se destaca outro silenciosamente: Enter não abre nada até nova escolha. Após seleção, a lista normal volta e os nomes aparecem nos cartões.

## Verificação

`pnpm verify:local` aprovado nas 12 etapas, incluindo build, 54 testes, jornadas de salão/clientes/desktop/lançamento/KDS/busca, financeiro e recuperação lógica. Electron real também aprovado com F4 → #1 → Enter → foco no lançamento, além de persistência, KDS por teclado e isolamento.

Regras de busca testadas independentemente do DOM; API real verifica nome operacional sem cadastro financeiro e ausência após encerramento. A nova jornada `test:order-search` cobre teclado, clique, números ambíguos, nomes repetidos, busca sem resultados, campo fixo, foco, preservação de rascunho e de campo de abertura, bloqueio em janela/aba inativa e atualizações de outro terminal. Capturas em 1440/390 px incluem estado inicial, resultados, vazio e rascunho após escolha. Verificador e CI incluem a jornada.

Revisão independente aprovada em [parecer](busca-comandas-revisao-2026-10-30.md). Evidências locais em `mvp/.validation/order-search-*`; resultados consolidados em `busca-comandas-verificacao-2026-10-30.json`.

Uma corrida no ensaio de pagamento foi tornada determinística: o servidor pode confirmar e retirar a comanda antes do clique para fechar a janela. O teste passou a controlar o envio até concluir a saída e então confirmar no servidor/perder a resposta/conferir com a mesma identidade. As regras financeiras e o código do recebimento não foram alterados.

Os testes usam bancos temporários; a instância do usuário não foi reiniciada. **Iniciar Fecho.cmd** reconstrói/recarrega a aplicação atualizada.
