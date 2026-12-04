# Correções do primeiro ensaio — execução

Objetivo: `C:\Users\diogo\.codex\attachments\dcc81979-4aa6-4187-842a-e74fd6817e23\goal-objective.md`.

## Contrato e tarefas

- [x] Carga de ensaio repetível com revenda, fracionados, ingredientes/ficha e roteiro.
- [x] Várias comandas por mesa, identidade independente no salão/KDS e recebimento isolado; repetição da mesma confirmação continua idempotente.
- [x] Fechamento separa contado, retido e recolhido; abertura sugere fundo herdado, exige conferência e registra diferença sem reescrever fechamento anterior.
- [x] Modal de recebimento com composição financeira e proteção de rascunhos, conflitos e respostas incertas.
- [x] Clientes: busca, edição, limite, inativação e histórico protegido.
- [x] Catálogo: matriz de regras do MVP, classificação, roteamento e estoque mínimo.
- [x] Jornada completa com múltiplas comandas, misto, fiado, estoque e passagem; revisão final.

Decisão: trabalhar no checkout atual `codex/prototipo-investidores`, preservando alterações anteriores e a aplicação ainda não rastreada. Não criar checkout que perderia as fontes operacionais locais. Não aplicar migrações ou cargas ao banco do usuário durante os testes; usar bancos temporários.

Decisão: identidade visual operacional aprovada permanece; protótipo é referência de regras do recorte MVP. A passagem de fundo exige registro financeiro explícito: texto de observação não define saldo.

Processo: Superpowers receiving-code-review e test-driven-development. Registrar falhas de regressão antes das mudanças e evidências após cada etapa. O objetivo permanece aberto até todas as tarefas acima estarem implementadas e verificadas.

## Evidências da execução

Regressões observadas antes das mudanças: segunda comanda recusada; fundo150 ignorado; retenção maior que contado aceita; carga/edição de cliente inexistentes; pagamento disponível com rascunho; insumo vendido; serviço com ficha consumindo ingrediente; reabrir cliente mantinha campos sujos com versão nova; resumo do modal fora do viewport estreito.

Após correções: `pnpm verify:local --with-pitr` aprovado com35 testes, jornada anterior, `test:feedback`, restauração lógica e PITR de21 tabelas. Migração real001→versão atual preserva comanda e acesso do papel previamente provisionado. Revisão independente aprovou após as duas correções adicionais. A última rodada também reproduz perda da resposta ao identificar cliente e prova tratamento do erro e consulta idempotente, sem rejeição de promessa sem tratamento. Legado787/787 aprovado e hash do HTML preservado. Resultados finais de Electron/imagem registrados no documento de entrega.

Roteiro, resultados esperados e limites do catálogo: `mvp-correcao-ensaio-2026-10-29.md`. Escopo técnico implementado no ambiente local; nenhum aceite físico do piloto é inferido desses testes.
