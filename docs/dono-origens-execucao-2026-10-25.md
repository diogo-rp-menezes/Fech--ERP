# Origens do Painel do Dono e Radar

25/10/2026. Recorte da etapa 4 em validação; plano integral ativo.

O painel oferece uma consulta às vendas detalhadas da data, com receita, CMV, taxas estimadas, gorjeta separada, meios recebidos e fiado por venda. As somas explicam o resultado antes de fixos e DAS. Registros de outras datas ou sem data são contados como exclusões, sem atribuir uma data ao legado. Preço/custo sem snapshot são identificados como referência vigente; consultas trabalham em cópias e não congelam o cenário.

O relatório emitido pelo painel agora usa a mesma base detalhada. VPG e ABC mantêm a opção padrão de sintético mais vendas detalhadas, com seletor explícito de base. Reaplicar o período conserva a escolha; escopo, avisos e CSV declaram a base. O histórico sintético do painel conserva seu total separado e oferece quantidade e intervalo reais dos registros, sem presumir 60 dias depois de carregar outro cenário.

O Radar agrupa fontes da posição atual: documentos locais, cobertura de mercadoria, serviço a encaminhar, eventos ativos de conciliação, estoque bloqueado, desvio de CMV, falta de base de inventário, conferência de caixa, títulos abertos, limite de fiado, Delivery, espera, ofertas, caixa fechado/turno longo, cadastro fiscal e referência de receita. Documentos sintéticos não são inventados. O alerta legal incondicional de ECAD e as promessas de transmissão do legado foram retirados desta fila por não terem fonte operacional demonstrada.

Cada grupo tem registros e códigos consultáveis, total quando comparável e destino para conferir. Abrir a origem e o destino conserva o caminho de volta à fila. Fonte alterada, reset, carga, perfil diferente ou modal substituído invalidam a ação do detalhe. Essas ações de consulta/navegação não resolvem pendências silenciosamente.

## Correções e evidências do recorte

19 testes próprios em `tests/owner-evidence.test.cjs`; dez iniciais, nove vistos vermelhos e um comportamento já preservado. Fixtures iniciais sem campos obrigatórios do histórico foram corrigidas antes de atribuir os RED aos problemas reais. Dois RED adicionais cobriram histórico com quantidade variável e ciclo de vida da ação; retorno e atualização das fontes já passavam. Quatro regressões da revisão cobriram esquema nativo de conciliação, status obsoleto, cobertura fiscal inválida e cliente conhecido do Delivery. A variante de valor com precisão inválida e um aviso de exclusão atribuído indevidamente ao turno receberam RED→GREEN adicionais: a cobertura agora usa a mesma comparação exata do fechamento, e a exclusão declarada respeita a escolha da base.

A conciliação usa referência `n`, meio `m`, `saleId` e `receiptId`, inclusive recebimentos de fiado. O Radar e a guarda de fechamento consultam a classificação atual, sem confiar em `st` armazenado que pode ficar obsoleto. Eventos excluídos continuam fora. Documento cancelado, duplicado ou de valor divergente conserva alerta com venda, documentos e valor da mercadoria; rejeição e contingência têm seus grupos próprios. A identificação do cliente do Delivery usa o campo nativo `c`.

Build e sintaxe passaram; **62/62** direcionados finais em `owner-evidence-final-targeted.txt` (19 origens, 14 painel, 3 relatórios e 26 rateio). A suíte completa anterior aos reforços teve 547 casos, 546 aprovados e uma falha: o teste de virada do rateio alterava a data para 25/10, que passou a coincidir com o dia real. O teste agora fixa explicitamente 24→25; preservadas as asserções e a guarda de produção. Não foi corrigido o produto para satisfazer um relógio de teste incorreto.

A execução seguinte encontrou falhas de ambiente antes dos testes: Node do fnm recebeu `spawn UNKNOWN` e processos filhos encerraram com código 2147483651. As mesmas baterias passaram com Node v24.22.1 fornecido pelo runtime do Codex e concorrência 1. A suíte completa intermediária passou 551/551, zero falhas,264,8s (`suite-owner-evidence-verified.txt`), antes da última correção de precisão/aviso. A execução completa estabilizada passou **552/552**, zero falhas,290,3s (`suite-owner-evidence-final.txt`), com exit0 confirmado no handle97127. Comando: Node do runtime `--test --test-concurrency=1 tests/*.test.cjs`, o mesmo conjunto do script de testes do projeto. Build Python, sintaxe e diffcheck passaram; apenas avisos LF/CRLF. Os cinco testes originais de Delivery conservaram o SHA256 registrado no ledger.

## Decisões e pendências

Ruling: taxas da leitura gerencial continuam estimativas contratuais vigentes, com isso declarado na origem; não representam tarifa efetivamente liquidada. Snapshot de preço/custo é conservado, sem reconstruir histórico inexistente.

Ruling: a fila segue a posição atual do cenário, independente da data diária dos KPIs. Sem uma base inicial de inventário comparável, não se apura um desvio artificial; o caso vai para conferência de contagem. O limiar de CMV usa a mesma regra do módulo CMV. A referência de receita usa o limite já existente do modelo demonstrativo, sem afirmar apuração legal por vigência.

A primeira tentativa de revisão independente parou por limite de uso. Após o horário de liberação, foi retomada: o inventário CUA encontrou Chrome, mas as tentativas documentadas de criar/obter a aba própria expiraram e a navegação respondeu `Debugger unattached`. Não houve inspeção renderizada, captura ou aceite visual; isso não é a antiga mensagem de navegador desativado no Work. Sem tocar nas abas do usuário ou contornar o controle. A revisão independente concluiu o recheck restrito de OWN-CON01/DOC02/cliente Delivery, incluindo quatro casos fiscais com estado integral preservado e zero erros JS. Seus 28/28 testes anteriores são próprios; não lhe atribuir 62 ou 552. Ver `dono-origens-revisao-2026-10-25.md`. O GET do preview local também recusou conexão às04:53; revalidar o servidor quando houver controle de navegador disponível.

Continuam abertos: auditoria renderizada integral dos painéis e suas bases, produção/ficha da etapa 5, jornadas e estados fiscais/financeiros, padrões das 43 rotas/perfis/temas/zoom e as três histórias/capturas/roteiro/pacote final da etapa 10. Nenhum ZIP final, commit agregado ou push nesta unidade.
