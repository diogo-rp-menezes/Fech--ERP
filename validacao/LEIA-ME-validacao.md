# B6 — validação da v10.16

Executada em 21/10/2026, com os dados fictícios iniciais do HTML.

- Navegador do Codex por servidor HTTP local: 42 telas com conteúdo e sem erros de execução capturados. Registro em navegacao.json.
- Download ZIP pela interface: CRC, índice, UTF-8/BOM, valores, diário e balancete conferidos por Python zipfile/csv, independente do gerador JavaScript.
- Outubro: 13 arquivos, débitos e créditos de R$ 41.747,13; DAS com segregação de R$ 5.440,41. Setembro: 9 arquivos, débitos e créditos de R$ 85.000,00; sem apuração gerencial/fiscal histórica.
- Testado acesso pelo perfil Contador, mudança de competência e prévia. Captura final em pacote-contador.png.
- Revisão local do código: exportação não contabiliza eventos; contas sintéticas não são somadas em duplicidade; estornos preservam trilha; exportação fiscal reutiliza xTax; não há geração de chave ou XML na exportação; avisos documentam bases distintas; URLs Blob são liberadas após o download.
- O teste em Node verifica o código PK embutido no HTML, reutilizando sal e dre originais com cenários controlados. Cobre saldos anteriores, filtro mensal, bases históricas, idempotência do gerador, estornos, desbalanceamento, contas fora do plano, razão vazio, perfis e CSV seguro. Usa relógio fixo para repetibilidade.
- ZIP com nome e conteúdo Unicode conferido separadamente.

Para repetir a validação dos artefatos salvos, na raiz do projeto:

```text
node validacao/teste-b6.cjs
python validacao/conferir-zips.py
```

Limites da validação: sem importação em software contábil ou Excel, sem validação fiscal oficial, sem teste de NFC-e real. A abertura direta com protocolo file foi bloqueada pela política do navegador do Codex; a interface e o download foram verificados pelo servidor HTTP local. O HTML mantém a geração do ZIP local, sem bibliotecas externas. A fonte web é opcional e depende de rede.
