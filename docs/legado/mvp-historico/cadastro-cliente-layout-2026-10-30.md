# Disposição dos campos do cliente

Aplicado em Novo cliente e Editar cadastro em 30/10/2026.

O nome ocupa a largura disponível. Limite tem campo curto, telefone tem largura intermediária e e-mail aproveita o restante da linha. Quando o formulário fica menor, o e-mail passa para a linha seguinte; em espaço estreito, todos os campos ficam empilhados. A decisão acompanha a largura efetiva do formulário, inclusive com zoom.

Observações agora tem três linhas visíveis, admite múltiplas linhas e permite redimensionamento vertical limitado. O detalhe do cliente também preserva essas quebras. A janela usa a altura do conteúdo, limitada pela tela, e mantém Cancelar/Salvar no rodapé enquanto os campos rolam quando necessário. A altura dos controles e a ordem do Tab foram preservadas.

Alteração restrita à interface. Nomes de campos/payloads, permissões, validação de limite, concorrência e regras de cliente/recebimento permanecem no fluxo existente. O rótulo de limite foi encurtado para **Limite (R$)**. Não há migração, dependência ou endpoint novo.

## Verificação

- Build e verificação TypeScript aprovados.
- Jornada existente `test:customers-ui` aprovada e ampliada para capturar os dois formulários em 1440, 600 e 390 px, conferir proporções/linhas, ausência de overflow, ordem de Tab e persistência de telefone, e-mail e observações multilinha.
- Jornadas existentes de feedback/caixa/KDS/recebimentos e área desktop aprovadas.
- Electron real aprovado, incluindo zoom nativo de 200%: viewport efetivo reduziu de 1426×754 para 713×377; diálogo e rodapé permaneceram dentro dele. Captura pelo próprio Electron evita recorte do capturador Playwright com zoom. O restante do conteúdo continua acessível por rolagem.
- Revisão independente `design-ux` aprovada sem achados abertos: [parecer](cadastro-cliente-layout-revisao-2026-10-30.md).

Capturas locais: `mvp/.validation/customer-fields-{create,edit}-{1440,600,390}.png` e `desktop/.validation/customer-fields-zoom-200.png`. Medidas e resultados no registro consolidado `cadastro-cliente-layout-verificacao-2026-10-30.json`.

Os ensaios usaram bancos temporários. A instância do usuário não foi reiniciada nesta entrega; **Iniciar Fecho.cmd** reconstrói/recarrega a versão alterada.
