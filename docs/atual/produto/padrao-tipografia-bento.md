# Padrão de Tipografia e Densidade — Fechô ERP (Hub Bento + Modais)

Este documento oficializa a escala tipográfica e a densidade visual validadas no piloto da aba **Entradas**, adotadas como padrão para todos os dashboards Bento e controles de filtro do Fechô ERP.

## 1. Diretriz Estética
- **Conceito:** *Utilitário Operacional Compacto* — máxima legibilidade com baixo consumo de altura vertical no topo das abas, liberando espaço nobre da tela para as listas operacionais e abrindo fluxos complexos em modais dedicados (*Hub-and-Spoke*).
- **Números:** uso obrigatório de `font-variant-numeric: tabular-nums` em KPIs, datas (`dd/mm/aaaa`), valores monetários e quantidades.

## 2. Escala Tipográfica Oficial (CSS Tokens em `mvp/web/tokens.css`)

| Token | Valor | Uso |
| :--- | :--- | :--- |
| `--font-body` | `13px` (`line-height: 1.45`) | Texto base global de painéis, tabelas, listas e modais |
| `--font-eyebrow` | `10px` (`700`, `uppercase`, `letter-spacing: 0.06em`) | Rótulo de seção acima dos títulos nos cards Bento (`.bento-eyebrow`) |
| `--font-card-title` | `16px` (`line-height: 1.2`) | Título principal de cards Bento e painéis (`h2`, `.bento-card h2`, `.panel > h2`) |
| `--font-section-title` | `14px` (`line-height: 1.3`) | Subtítulos internos (`h3`) |
| `--font-card-body` | `12.5px` (`line-height: 1.35`) | Textos auxiliares, descrições e `.muted` |
| `--font-kpi-label` | `10px` (`600`, `uppercase`, `line-height: 1.2`) | Rótulo dos mini-cards de métricas (`.catalog-mini-stat span`) |
| `--font-kpi-value` | `18px` (`line-height: 1.15`, `tabular-nums`) | Valor numérico de destaque nos KPIs (`.catalog-mini-stat strong`, `.bento-stat-value`) |
| `--font-label` | `11.5px` | Labels de campos de busca, formulários e período |
| `--font-control` | `12.5px` | Inputs, selects e caixas de filtro (`min-height: 34px`) |
| `--font-button` | `13px` | Botões globais (`min-height: 34px`; `.small` em `30px` / `12px`) |
| `--font-chip` | `12px` | Chips de filtro e alternância de status |

## 3. Densidade e Espaçamento dos Cards Bento
- **Padding do card (`.bento-card`):** `12px 14px` (antes `20px 22px`)
- **Raio de borda:** `12px`
- **Gap interno do card:** `6px`
- **Gap entre cards do topo Bento:** `12px`
- **Altura de controles nos cards:**
  - Inputs (`text`, `date`, `search`) e botão `F2`: `32px`
  - Botões de ação principais (`.bento-hero-actions button`): `min-height: 34px`, padding `6px 12px`, fonte `13px`
  - Chips de filtro (`.chip`): `min-height: 28px`, padding `3px 10px`
  - Mini-cards de KPI (`.catalog-mini-stat`): padding `6px 8px`, `border-radius: 8px`

## 4. Regras de Estabilidade Visual
- **Altura fixa sem saltos:** atalhos secundários (ex.: `Hoje · Limpar`) devem ficar alinhados na mesma linha do `.bento-eyebrow` (`.entries-filter-head`), nunca adicionando linhas extras dinâmicas abaixo dos inputs.
- **Formato de datas:** sempre exibir datas ao operador no padrão brasileiro **`dd/mm/aaaa`** e disponibilizar seletor nativo de calendário (`<input type="date">`) onde houver seleção de data ou período.
- **Exceções:** telas de operação em tempo real de altíssima velocidade (**Salão** e **Cozinha**) mantêm sua própria ergonomia de toque/balcão.
