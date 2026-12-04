# Nome na comanda sem cadastro

Implementado em 30/10/2026. A abertura aceita **Nome na comanda (opcional)**. Uma comanda já aberta oferece **Identificar comanda** ou **Editar nome**, em janela compacta identificada por mesa e número. Salvar vazio remove a identificação livre. Aberturas seguintes não herdam esse nome.

O nome identifica somente a comanda. Não cria cadastro nem vincula automaticamente um cliente de mesmo nome. Nome livre e cadastro podem coexistir: o nome livre aparece primeiro nos cartões e na busca; o cliente cadastrado aparece identificado como **Cadastro**. A seleção separada **Cliente cadastrado (para fiado)** continua sob as permissões existentes. Somente o vínculo cadastrado pode sustentar fiado.

A busca F4 aceita tanto o nome livre quanto o nome cadastrado vinculado, sem exigir acentos. Alterar ou apagar o nome livre preserva `customer_id`, limites, dívidas e rascunhos. O cadastro existente reaparece como identificação principal quando se apaga o nome livre.

## Persistência e comandos

- Migração `007-order-guest-name.sql`: `orders.guest_name`, vazio nos registros anteriores, com limite de 120 caracteres.
- `order.open` aceita `guestName` opcional; ausência permanece compatível com envelopes anteriores.
- `order.name` exige comanda aberta e versão esperada. Gerente, caixa e garçom podem identificar; cozinha e contador não podem alterar.
- Alterações passam pela transação, auditoria, eventos e identidade idempotente existentes. Nome livre não altera o vínculo de cliente cadastrado.
- O nome vigente fica também no snapshot da venda (`guestName`), sem reescrever vendas anteriores.

A edição conserva o texto diante de uma alteração remota e bloqueia salvar até o operador conferir a versão atual. Cancelar uma edição alterada exige decidir entre continuar ou descartar. A identificação é compartilhada entre terminais e preservada no banco.

## Verificação

`pnpm verify:local` aprovado nas 13 etapas, incluindo 59 testes de regras/API/banco, jornadas de navegador e financeiro. Electron real reaberto preservou nome e rascunho, com zero clientes criados no ensaio. Restauração em banco separado preservou `guest_name`; revisão visual aprovada sem achados abertos.

Testes de servidor cobrem limite/validação, abertura sem cadastro, reenvio sem duplicação, permissões, duas alterações concorrentes, limpeza do nome, vínculo independente, comanda encerrada, recusa de fiado sem cadastro e snapshot da venda. A atualização do esquema original verifica o valor vazio nos registros existentes e edição pelo papel de banco já provisionado. A restauração lógica verifica preservação do nome.

A jornada `test:order-guest` cobre abertura, nomes nos cartões/F4, edição/remoção, conflito remoto, cancelamento protegido, rascunho após edição/recarregamento, coexistência com cadastro, identificação pelo garçom e nova comanda sem nome herdado. Capturas em 1440/390 px incluem estado inicial, comanda identificada, edição e conflito. A nova jornada está no verificador e CI.

Revisão independente: [parecer](nome-comanda-revisao-2026-10-30.md). Artefatos locais: `mvp/.validation/order-guest-*`. Registro consolidado: `nome-comanda-verificacao-2026-10-30.json`.

Os ensaios usam bancos temporários. A instância do usuário não foi reiniciada nesta entrega. **Iniciar Fecho.cmd** reconstrói a versão alterada, aplica a migração no início do servidor e recarrega o Electron.
