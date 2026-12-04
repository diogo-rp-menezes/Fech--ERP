# Retomada do Fechô — 08/11/2026

## Diagnóstico

Base operacional implementada e exercitada localmente; MVP ainda depende de instalação e operação observada em loja. A conferência de hoje comparou os 393 arquivos do manifesto de 30/10 com seus hashes e não encontrou diferenças. Snapshot: refs/fecho/baselines/mvp-20261030T155326725Z. Foram inspecionados backlog, requisitos, implantação, fontes de interface/serviços, migrações, CI e registros de testes. Não foram reexecutados testes nem acessado o banco operacional nesta análise. Os 65 testes e jornadas aprovadas são evidências datadas de 30/10, não uma certificação do ambiente de hoje.

Há três frentes distintas: demonstração histórica em src/HTML; aplicação operacional em mvp/; cliente Electron em desktop/. O servidor local permanece autoridade dos dados. O iniciador Windows automatiza o ensaio local, mas não substitui o provisionamento do servidor da loja.

## Entregas acumuladas

- PostgreSQL, sete migrações, autenticação local, perfis, sessões, auditoria, comandos com identidade/versão e eventos.
- Produtos, múltiplas comandas por mesa, envio e acompanhamento KDS, pagamentos mistos externos, caixa, passagem de turno, estoque simples, fiado e conferência diária.
- Importação assistida de produtos/saldos, vínculo de documento fiscal externo, ferramentas de backup lógico e recuperação por WAL.
- Electron e iniciador com detecção de dependências/alterações e diagnóstico de falhas.
- Área fixa com abas preservadas, janelas de tarefas, filtros fixos, criação/edição separadas do recebimento de fiado.
- F2 produtos, F3 lançamento rápido com rascunho/envio, teclado no KDS, F4 busca de comandas, nome avulso na comanda, cadastro compacto e máscaras de telefone/limite.

## Lacunas prioritárias

1. Entrega reproduzível: muitos arquivos operacionais e o workflow continuam fora do histórico normal do Git. O snapshot preserva fontes localmente, mas não prova checkout remoto, execução da CI ou publicação de pacote. Revisar e consolidar o trabalho acumulado antes de acrescentar nova fase grande.
2. Correções financeiras: estorno depende do contexto permitido; fiado já recebido e documentos vinculados têm restrições. Definir e implementar ajustes rastreáveis, preservando fechamento antigo e vinculando restituição, estoque, dívida e documento externo à operação original.
3. Continuidade em instalação real: certificados, endereço estável, inicialização automática, nobreak, cópia separada/externa, alerta ao responsável e restauração em outro equipamento ainda exigem configuração e ensaio.
4. Adequação ao estabelecimento: não há piloto confirmado nos registros. Precisamos de parque, emissor, forma de pagamento, rotina de cozinha/impressão e carga inicial. Não há driver térmico, TEF ou importação de dívidas históricas entregues.
5. Validação operacional: ensaios locais não substituem corte físico de WAN, concorrência em equipamentos distintos, medição de KDS, conferência por operador e dez dias acompanhados.

## Sequência proposta

| Etapa | Entrega concreta | Critério de saída |
|---|---|---|
| A — Retomada e consolidação | Revisão do trabalho pendente, versão candidata identificável, documentação central, reexecução das verificações apropriadas | Checkout limpo reproduz build; resultados ligados à versão; nenhuma falha bloqueadora sem tratamento |
| B — Ensaio de um turno completo | Roteiro com papéis de salão/cozinha/caixa, estoque e fiado; duas sessões/dispositivos; registro de atritos | Abertura → pedidos → preparo → pagamentos → conferência → fechamento; totais reconciliados e defeitos priorizados |
| C — Exceções financeiras | Especificação por cenários e implementação de correções permitidas com autorização e auditoria | Erros reais corrigíveis sem reescrever fechamento, duplicar restituição ou perder vínculo da origem |
| D — Instalação e recuperação | Servidor e terminais preparados, certificados e backups configurados, suporte definido | Reinício automático, operação sem WAN e restauração em outro equipamento medidos |
| E — Entrada em piloto | Dados conferidos, treinamento e dois turnos em modo sombra | Diferenças resolvidas; emissão externa e contingência entendidas pelos operadores |
| F — Aceite | Dez dias acompanhados com ficha diária | Sem venda perdida/duplicada; fechamentos conferidos; nenhum bloqueador crítico; recuperação comprovada |

O levantamento de loja/equipamentos pode ocorrer em paralelo a A–C. D depende desse levantamento. Um ensaio que revele risco de perda/duplicação tem prioridade sobre qualquer melhoria visual. Refinamentos de interface entram por atrito observado no turno, com escopo pequeno e verificável.

## Decisões necessárias para a próxima rodada

- Confirmar se já existe estabelecimento para o piloto; se não, usar um cenário de referência explicitamente identificado como ensaio.
- Identificar operador e responsável de implantação/suporte, equipamentos disponíveis e necessidade de impressão.
- Definir o tratamento de erros após fechamento e fiado recebido com exemplos da rotina; não presumir que editar uma venda antiga é permitido.

Sem prazo fechado ou percentual de conclusão: os aceites físicos e a disponibilidade dos responsáveis ainda não estão definidos. A recomendação imediata é A seguida de B, antes de expandir módulos ou continuar polimento isolado.

## Referências de continuidade

- [Backlog por marcos](mvp-backlog.md)
- [Requisitos e evidências](mvp-requisitos-e-evidencias.md)
- [Implantação e recuperação](mvp-implantacao.md)
- [Última entrega: máscaras de cliente](cadastro-cliente-mascaras-2026-10-30.md)
- [Contrato desktop](adr/022-cliente-electron.md)

Este documento consolida o ponto de retomada de 08/11. Os documentos anteriores mantêm suas datas e resultados históricos.
