# Cadastro fiscal e conferência de compras

Na operação local, abra **Cadastros → Dados fiscais** na linha de uma mercadoria. O botão seleciona a mercadoria na aba **Fiscal → Produtos fiscais**. Gerente e contador também podem abrir essa aba diretamente. **Editar produto** reúne os dados comerciais e de estoque. Ensaios ficam no atalho de treinamento, aba **Laboratório**.

## Cadastrar e aprovar

1. Em **Carregar tabela NCM**, escolha o arquivo JSON baixado do Classif. O Fechô guarda a data, o ato e a identidade da versão carregada. A pesquisa funciona no servidor local após a carga. [Download oficial do Classif](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/classificacao-fiscal-de-mercadorias/download-ncm-nomenclatura-comum-do-mercosul)
2. Selecione a mercadoria e clique em **Editar dados fiscais**. Confira NCM, GTIN quando houver, situação e código CEST, origem, unidade tributável, fator de conversão e início de vigência. O fator indica quantas unidades tributáveis correspondem a uma unidade comercial.
3. Salve o rascunho. Em **Aprovar cadastro fiscal**, registre a referência da revisão feita pelo responsável. O NCM precisa constar na referência disponível. A situação do CEST e a origem são conferidas pelo responsável fiscal. **Histórico fiscal** conserva versões e responsáveis. Um rascunho posterior preserva o cadastro aprovado em vigor.

O cadastro é de mercadoria. A aplicação de CFOP, CSOSN, CST e IBS/CBS continua dependendo do estabelecimento, da operação, do regime e da data. Os dados e as revisões do laboratório ficam no banco de treinamento.

## Conferir uma compra

1. Em **Cadastros → Identificação da loja**, confira o CNPJ destinatário. O Fechô aceita CNPJ numérico e alfanumérico. [Nota Técnica Conjunta DF-e 2025.001](https://www.nfe.fazenda.gov.br/Portal/exibirArquivo.aspx?conteudo=5ZkvIZt10mQ%3D)
2. Em **Fiscal → Compras fiscais → Importar XML de compra**, escolha o XML processado de uma NF-e normal modelo 55 de produção, com até 500 KB. O Fechô guarda o XML e confere a estrutura básica, a consistência da chave, o ambiente e o destinatário. Uma repetição do mesmo XML abre a nota já registrada.
3. Veja as linhas importadas. Quando há uma única mercadoria ativa com GTIN, NCM, CEST e unidade comercial correspondentes ao cadastro vigente na data da nota, o Fechô a sugere. Use **Só exceções pendentes** para localizar os demais itens.
4. Em **Conferir item**, confirme a associação ou indique que o item fica sem vínculo e informe a justificativa. A conferência registra o responsável, a versão fiscal consultada e as diferenças encontradas. **Revisar novamente** guarda uma nova versão da conferência.

Esta etapa registra a conferência local de compras. O XML segue disponível para validação fiscal posterior. A assinatura e a situação na SEFAZ ainda dependem de verificação externa. Entrada de estoque, contas a pagar, apuração, emissão própria e escrituração continuam em fluxos separados.
