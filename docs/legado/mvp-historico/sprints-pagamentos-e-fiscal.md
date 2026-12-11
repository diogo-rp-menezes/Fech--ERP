# Sprints de pagamento integrado e emissão fiscal

O turno de treinamento passou pelo Playwright em três sessões. A conferência registrou R$ 104,00 em vendas, R$ 88,00 recebidos, R$ 16,00 de fiado e diferença de gaveta zero. Busca, conflito de comanda, repetição de confirmação e retomada também passaram. O ensaio pelo operador continua sendo a referência para descobrir dificuldades de uso.

## Decisões desde a última retomada

- Primeiro pagamento integrado: **PIX Cobrança imediata**, com um provedor. O **C6 Empresas** é a primeira opção porque há conta PJ disponível. O acesso ao produto de recebimento, documentação e cenários de sandbox precisa ser liberado pelo banco. Efí é a alternativa caso o acesso atrase, com cenários de homologação publicados.
- A tentativa PIX tem uma identidade antes de chamar o provedor. A consulta recupera pagamentos quando o operador perde a resposta. Webhook entra depois, como aviso autenticado. O servidor da loja continua sendo o único escritor da venda.
- POS Getnet depende de modelo e modalidade. A impressora integrada é um recurso do terminal, acessível por SDK em modelos Get Smart compatíveis. O Rebatedor permite ensaiar os retornos no emulador. Podemos identificar o modelo mais tarde, antes de agendar testes de impressão e certificação. A primeira sprint independe de aparelho.
- PayGo é o candidato inicial de TEF Windows. Reavaliar SiTef ou outro fornecedor com base na loja, adquirentes e equipamentos. TEF exige recuperar confirmações e desfazimentos que ficaram pendentes.
- Primeiro documento fiscal: **NFC-e modelo 65 no DF, homologação pela SVRS**. O escritório pode habilitar o emitente e revisar o cadastro do produto. A infraestrutura fiscal poderá atender o modelo 55 em outra sprint, com configuração própria de serviço.
- A primeira etapa ocorre sem certificado, credenciamento e credenciais do C6. Ambientes de treinamento, homologação e produção terão identidades, credenciais e resultados separados. O QR de pagamento e o QR fiscal identificam operações diferentes.

## Sprints e critérios de saída

| Sprint | Entrega | Critério de saída |
|---|---|---|
| 1 — Fundação e ensaio local | Contratos de adaptadores e registro persistente de tentativas PIX e trabalhos fiscais. Vincular comanda/versão/valor ou venda e snapshot. Exercitar os fluxos com respostas simuladas em PostgreSQL temporário. | Repetição não abre tentativa nova. Timeout mantém resultado incerto e a consulta recupera a mesma operação. Inconsistências ficam em revisão. Nenhum resultado simulado baixa venda ou vira documento fiscal. |
| 2 — PIX no caixa | Conectar a conta de homologação do C6 à cobrança imediata. Mostrar QR, espera e resultado. Consumir uma confirmação verificada uma vez na transação de fechamento, inclusive dinheiro + PIX. | Teste no provedor com recebimento confirmado, expiração, resultado incerto, queda de internet, pagamento tardio e devolução conciliada. A cobrança nova é bloqueada enquanto a anterior não tiver destino conhecido. |
| 3 — NFC-e DF | Configurar emitente/A1, regras do produto, numeração, leiaute, assinatura e transmissão SVRS. Guardar XML e protocolo e gerar DANFE de homologação. | Uma venda fictícia autorizada e consultável. Rejeição e resposta perdida tratadas, cancelamento exercitado e rotação do A1 ensaiada. Definir contingência com o escritório antes de produção. |
| 4 — Notificações e operação | Webhook autenticado em receptor externo com fila durável e consulta de recuperação. Conferência de recebimentos manuais e integrados. Ajustes pós-fechamento por eventos auditáveis. | Avisos fora de ordem, repetidos ou perdidos convergem para o mesmo resultado. Correção e devolução preservam o fechamento original. |
| 5 — POS e TEF | Escolher um POS integrado ou PayGo Windows conforme o equipamento e a demanda da primeira loja. Validar fluxo com simulador e equipamento compatível. | Valor chega ao terminal correto. Confirmação, pendência, desfazimento, reimpressão e reinício passam no kit de homologação. |

## Contratos e pendências externas

A preparação da Sprint 3 pode começar em paralelo ao PIX, pelos cadastros versionados de emitente, itens, participantes e regras fiscais. A [auditoria dos cadastros e o mapa para o SPED](modelagem-fiscal-sped.md) detalham o recorte DF, as dependências da contabilidade e os critérios para essa etapa.

O primeiro recorte operacional está disponível na aba **Fiscal**, com rascunho, aprovação, vigência e histórico de mercadorias, carga de NCM pela interface e conferência de itens de NF-e de compra. O laboratório foi movido para o ambiente de treinamento. O [roteiro fiscal operacional](fiscal-operacao.md) descreve os caminhos e os limites da entrega. A verificação incluiu 81 testes, build, fluxo fiscal e laboratório no Playwright, além da navegação desktop. A migração 011 foi aplicada à instalação local.

- **PIX.** O adaptador traduz criação e consulta do banco em resultados tipados. O valor fica em centavos. A confirmação exige referência da cobrança, conta configurada, valor e identificador externo verificados. O checkout atual passa a consumir a tentativa apenas na Sprint 2. O primeiro recorte é recebimento de venda, sem autorização de transferências de saída.
- **Fiscal.** A tentativa começa com snapshot da venda. Antes de transmitir de verdade, o motor deve persistir a chave, série, número e XML assinado, consultar pela mesma chave em caso incerto e proteger contra conflito com emissão externa. O trabalho simulado fica separado de `fiscal_documents`. O contador fornece o perfil de emissão e a regra fiscal de um produto. O A1 será provisionado no servidor, com chave protegida, metadados de vigência e rotação. A prova fiscal usa um emitente e um modelo habilitados.
- **C6.** Solicitar sandbox de recebimento imediato, documentação de autenticação, criação e consulta por identificador, como simular confirmação e condições de webhook/devolução. O adaptador real depende do contrato recebido. As chaves e o certificado ficam no ambiente local. [APIs C6 Empresas](https://www.c6bank.com.br/apis-integracao/)
- **DF.** Confirmar credenciamento de homologação do estabelecimento, dados do emitente, certificado A1 e CSC aplicável ao DANFE/QR. Fixar versões de schemas e regras antes da primeira autorização. [Credenciamento no DF](https://mobile.receita.fazenda.df.gov.br/aplicacoes/CartaServicos/servico.cfm?codServico=773&codSubCategoria=218&codTipoPessoa=7) · [Webservices NFC-e do DF](https://www.receita.fazenda.df.gov.br/aplicacoes/CartaServicos/servico.cfm?codCategoriaServico=96&codServico=781&codSubCategoria=218&codTipoPessoa=7)
- **Equipamento.** Identificar modelo Getnet quando estiver disponível. Simular pagamentos antes de comprometer-se com um terminal. A integração com a impressora do POS e a impressão do DANFE no caixa têm testes próprios. [Getnet Rebatedor](https://getstore.getnet.com.br/docs/integracao-pagamento/visao-geral/) · [Homologação PayGo](https://paygodev.readme.io/docs/passo-a-passo-homologa%C3%A7%C3%A3o)

## Entrega da Sprint 1

O ensaio de backend roda em um banco temporário com `pnpm test:integrations` na pasta `mvp`, usando o PostgreSQL local. A simulação cria trabalhos persistentes vinculados à versão da comanda ou à venda fechada, registra o estado antes de chamar o adaptador e recupera o resultado pela mesma identidade. Divergência de valor ou reutilização de identificador externo exige revisão. Uma comanda alterada antes do primeiro envio exige nova cotação.

A simulação fica restrita aos bancos efêmeros de teste. O resultado simulado é armazenado com o trabalho e não integra o livro de vendas nem o arquivo de documentos fiscais. O ensaio de treinamento pelo Playwright continua disponível em `pnpm test:training-browser`.

Verificação desta entrega em 08/11/2026. Build aprovado, 72 testes operacionais passaram e o Playwright concluiu o turno de referência e os exercícios separados de conflito, retomada e confirmação dupla. A migração foi exercitada nos bancos dos ensaios.

A integração externa começa pela validação do contrato e do ambiente efetivamente liberados. A fase C6 precisa de um adaptador HTTP testado com a API recebida. A fase fiscal precisa do serviço de assinatura e validação de leiaute, endpoints e credenciamento reais. Esses componentes terão aceites próprios antes da ativação no caixa.
