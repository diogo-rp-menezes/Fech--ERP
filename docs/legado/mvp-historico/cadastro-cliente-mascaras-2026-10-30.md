# Máscaras de telefone e limite do cliente

Implementado em 30/10/2026 em **Novo cliente** e **Editar cadastro**, após aprovação do usuário.

Telefone opcional com DDD: dez dígitos aparecem como `(61) 3222-1234`, onze como `(61) 98149-0156`. A máscara acompanha a digitação e aceita colagem com ou sem pontuação. Um telefone nacional completo colado com `+55` é normalizado. Conteúdo com dígitos excedentes ou letras permanece visível para correção; não há corte silencioso. Telefone incompleto impede salvar e recebe mensagem junto ao campo. A API continua recebendo somente os dígitos.

Lista e detalhe mostram o mesmo telefone formatado. A busca aceita tanto os dígitos quanto a pontuação, inclusive trechos do número, preservando a busca por nome/e-mail.

Limite usa apresentação brasileira, com vírgula decimal e ponto de milhar. A digitação permanece livre de deslocamento automático de centavos: **`100` representa R$ 100,00**. Ao sair do campo, um valor válido é apresentado com duas casas. Aceita `100.50`, `100,50` e colagem `R$ 1.234,56`. Ponto seguido de três dígitos representa agrupamento brasileiro (`1.234` = R$ 1.234,00). Formatos inválidos, valores negativos, mais de duas casas decimais após a vírgula e valores acima do limite da API não são arredondados nem salvos. O texto fica disponível para correção.

Os erros têm associação acessível com o campo e não substituem seus rótulos. Nome, e-mail e observações mantêm o comportamento anterior; e-mail usa a validação existente. Permissões de gerente/caixa e conferência de cadastro desatualizado continuam no fluxo existente. Não há dependência, endpoint ou migração novo. O parser de dinheiro das outras operações não foi alterado.

## Verificação desta entrega

- Build/TypeScript aprovados; suíte operacional **65/65** (inclui seis testes novos de formatação, normalização, cursor, busca e centavos exatos).
- Jornada de clientes em Chromium: criação e edição, telefone fixo/celular, colagem real pela área de transferência, Ctrl+A, Backspace/Delete sobre pontuação, substituição no meio do campo, excesso preservado, erros e correção, descarte protegido, busca com/sem pontuação e persistência dos valores canônicos.
- Criação pela interface: telefone `6132221234` e limite digitado `100`, persistidos como `6132221234` e `10000` centavos. Edição: telefone `11988887777` e limite `1.234,56`, persistidos como `11988887777` e `123456` centavos.
- Uma repetição encontrou restauração tardia do cursor após colagem; a restauração foi movida para antes do próximo evento de usuário. Duas execuções completas da jornada passaram depois dessa correção.
- Jornadas de feedback e área desktop aprovadas: conflito, rascunhos, recebimentos, caixa, KDS, repetição de pagamento, abas, foco e descarte.
- Electron real aprovado na versão final, incluindo telefone/limite formatados, zoom nativo de 200%, rodapé acessível, sessão/rascunho recuperados e isolamento do cliente.
- Capturas de criação/edição em 1440, 600 e 390 px; estados inválidos e corrigidos em 1440/390. Parecer independente: [revisão das máscaras](cadastro-cliente-mascaras-revisao-2026-10-30.md). Registro consolidado: [verificação](cadastro-cliente-mascaras-verificacao-2026-10-30.json).

Os testes usaram bancos temporários. Não houve alteração dos dados da instância do usuário nem reinício dessa instância. Reabrir por **Iniciar Fecho.cmd** reconstrói e carrega a versão atual. A aprovação desta interface não equivale a aceite do piloto físico.
