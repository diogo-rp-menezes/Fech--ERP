# Revisão visual final — KDS/TV

23/10/2026. Avaliação independente por `/root/kds_visual_final`, que não implementou a tela, sobre capturas do navegador integrado real. Escopo: etapas 1 e 2 do plano de UX; protótipo para investidores.

O primeiro exame encontrou um problema importante no celular: a fila começava perto de y=735 em 390×844 e o primeiro item/ação não aparecia. A correção recolheu ações administrativas em **Opções** e origem/ordem em **Filtros**, mantendo praça, busca e estados visíveis. A nova captura mostra mesa, comanda, item, tempo e **Iniciar preparo** na primeira tela (botão y=788–832). O filtro ativo permanece identificado mesmo recolhido. Metadados aumentaram; cores secundárias e de atraso foram ajustadas por tema.

| Heurística | Parecer final e evidência | Severidade remanescente |
| --- | --- | --- |
| Visibilidade do estado | Colunas, contagens, relógios e entrega coerentes no trace. | Nenhuma importante |
| Correspondência com a operação | Mesa, comanda, ticket/lote, quantidade e notas distinguem o envio. | Nenhuma |
| Controle e liberdade | Cancelar confirmação mantém pronto; histórico permite correção com motivo. | Nenhuma |
| Consistência | Identidade da comanda 446 e lote APP-446-1 preservada entre App, KDS e PDV. | Nenhuma |
| Prevenção de erros | Confirmação explicita destino, item e efeito; botão/foco legíveis. | Nenhuma |
| Reconhecimento | Praça, busca e estados acessíveis; controles secundários explícitos. | Nenhuma importante |
| Eficiência | CTA inicial visível no celular; tablet conserva abas e fila com rolagem local. | Nenhuma importante |
| Minimalismo | Fila tem prioridade; TV mostra mesas e prontidão parcial sem notas/preços. | Nenhuma importante |
| Recuperação | Erro junto ao motivo; histórico e formulário explicam retorno a Pronto. | Nenhuma |
| Ajuda contextual | Orientações curtas junto às decisões e explicação dos tempos sob demanda. | Nenhuma |

Parecer independente final: **aprovado para demonstração a investidores; nenhum blocker ou major nas evidências finais**. Refinamento menor registrado: o feedback da última ação pode persistir durante outra busca e acrescentar uma linha ao layout. Não impede operar a fila.

Capturas finais: `kds-final-desktop-dark.jpg`, `kds-final-desktop-light.jpg`, `kds-final-mobile-dark.jpg`, `kds-final-mobile-light.jpg`, `kds-final-tablet-light.jpg`, `kds-final-reflow-320.jpg`, `kds-final-tv-desktop.jpg`, `kds-final-tv-mobile.jpg`, `kds-final-confirm-mobile.jpg`, `kds-final-prazos.jpg`.

Interação efetivamente executada pelo implementador no navegador: iniciar → pronto → cancelar confirmação → confirmar → histórico → erro de motivo vazio → corrigir com motivo. Pedido novo no App com nota do item e do envio chegou como ticket 12/lote APP-446-1/comanda 446; após entrega, App mostrou Entregue e PDV mostrou 1 entregue. Imagens `kds-trace-*.jpg` registram o percurso. Os tempos próximos de zero nesse trace decorrem de execução acelerada de teste.

Teclado: Enter inicia e mantém foco na aba visível quando o cartão muda de coluna; Enter abre confirmação; Shift+Tab/Tab ciclam entre as duas ações do diálogo; Escape fecha sem entregar. A revisão independente verificou a aparência e o foco nas imagens; a execução dos atalhos foi verificada pelo implementador.

`kds-contraste.json` registra pares de texto operacional medidos dos estilos computados: mínimo **5,53:1**, máximo **13,35:1**. `kds-medidas-renderizadas.json` registra ausência de overflow global nos recortes medidos e botões visíveis do KDS com mínimo 44 px de altura. A fila possui rolagem horizontal local intencional.

Limites: ampliação de página 2× via `Emulation.setPageScaleFactor` foi observada separadamente do reflow a 320 px; não equivale ao teste completo de zoom do navegador nem a auditoria WCAG integral. A API de tela cheia foi acionada no navegador integrado, mas não houve confirmação de `fullscreenElement`; o modo público que ocupa a área da página foi verificado. Equipamentos físicos, leitura à distância e sincronização entre dispositivos continuam fora desta entrega. Nenhum desses ensaios foi declarado realizado.
