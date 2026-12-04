# Verificação da primeira entrega operacional — 28/10/2026

Resultados estruturados em `mvp-verificacao-2026-10-28.json`. A aplicação está em `mvp/`, separada do protótipo. O marco de piloto continua aberto conforme `mvp-backlog.md`.

## Evidência executada

| Verificação | Resultado e alcance |
|---|---|
| Demonstração existente | **787/787 testes**, sem falhas, e HTML com o mesmo SHA256 observado no início. Log em `validacao/mvp-regressao-legado.txt`. |
| Build operacional | TypeScript estrito, com verificação de símbolos/parâmetros não usados; frontend Vite e servidor compilados. |
| Regras e PostgreSQL | **21/21 testes**. Transações reais, disputa de versão, reenvio, rollback, fiado com origem, estoque/ficha, acesso, bloqueio de credenciais, snapshot e fechamento imutáveis, importação e revisão fiscal externa. |
| Navegador | Edge, duas sessões isoladas com somente endereço local liberado; pedido → KDS → entrega → recebimento → fechamento. Sem requisições externas, erros de JavaScript ou overflow da página a 390 px. |
| Incerteza de gravação | Resposta interrompida depois de o servidor confirmar o envio; repetição consultou o mesmo comando. Resultado: uma venda, um ticket e estoque correto. |
| Formulários concorrentes | Alterações externas em turno, produto e saldo invalidaram as confirmações antigas; os campos digitados permaneceram disponíveis para revisão. |
| Tempo real | KDS exibiu o lote em **456 ms** na última execução local registrada. Não equivale a medição em hardware da loja. |
| Backup lógico | Dump em formato custom, manifesto SHA256, restauração em banco novo e conferência da comanda/evento. Executado no mesmo host. |
| Imagem Docker | Build Linux final; HTTPS validado por certificado temporário no cliente de teste; cookie Secure/HttpOnly/SameSite Strict, usuário do processo UID 1000 e papel de banco limitado. Reinício do container preservou sessão/comanda e repetição não duplicou efeitos. |
| Dependências de produção | Auditoria sem vulnerabilidades conhecidas na execução registrada. O pacote de arquivos estáticos foi atualizado durante a implementação para corrigir os achados da primeira auditoria. |
| Monitor | Detectou corretamente disco abaixo do limite: **6,3% livre, aproximadamente 63 GB**, na máquina de desenvolvimento. Não foi declarado saudável nem alterado o limite para passar. |

Os logs e capturas reproduzíveis ficam em `mvp/.validation/`, fora do Git. Certificados temporários de ensaio não são instalados como confiança do sistema. O JSON de verificação registra os digests das imagens usadas. A CI foi definida em `.github/workflows/verify.yml`; nenhuma execução remota de GitHub Actions é presumida como concluída.

## Implementação entregue

API autenticada com contratos OpenAPI, servidor local único escritor, seis módulos de comando (acesso, catálogo/estoque, pedidos/KDS, caixa, vendas/fiado e documentos externos), consultas autorizadas e trilha transacional. Frontend cobre as jornadas do recorte, guarda rascunhos/confirmações pendentes e recusa versões antigas. O banco inclui migração com checksum, auditoria/movimentos imutáveis e permissões separadas para execução e administração.

Docker, ferramentas de importação, backup/restauração, monitor, unidades de agendamento e procedimentos de implantação/treinamento estão no repositório. A baseline de fontes tem manifesto SHA256 e pode ser recuperada pela referência Git registrada em `mvp-baseline.json`, preservando a branch e o índice do trabalho existente.

## Aceites não encerrados

Nenhum estabelecimento, equipe, equipamento físico, credencial do emissor ou destino de cópia externa foi fornecido. Permanecem a instalação assistida, confiança dos certificados nos dispositivos, disco de backup separado, medição de pico, restauração física/PITR, conferência financeira/fiscal pelo responsável e dez dias acompanhados.

O recorte bloqueia estorno depois de fechar o turno e de fiado já recebido; não migra dívidas antigas, não imprime em hardware térmico, não integra adquirente e não emite documento fiscal. Esses limites estão descritos no guia para orientar a escolha e a preparação da loja. XMLs com protocolo informado continuam exigindo conferência manual; não recebem validação criptográfica ou consulta à SEFAZ pelo Fechô.
