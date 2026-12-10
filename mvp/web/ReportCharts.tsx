import { brl } from "./api.js";

export type BarSeriesItem = {
  label: string;
  value: number;
  hint?: string;
  tone?: "primary" | "warn" | "danger" | "muted";
};

const TONE_FILL: Record<NonNullable<BarSeriesItem["tone"]>, string> = {
  primary: "#173d31",
  warn: "#b47b1e",
  danger: "#a63a2b",
  muted: "#7c8f85",
};

export function BarTrendChart({
  title,
  items,
  formatValue = (v) => brl(v),
}: {
  title: string;
  items: BarSeriesItem[];
  formatValue?: (v: number) => string;
}) {
  if (!items.length) return null;
  const shown = items.slice(-18);
  const maxVal = Math.max(...shown.map((i) => i.value), 1);
  const width = 760;
  const height = 210;
  const padLeft = 16;
  const padRight = 16;
  const padTop = 24;
  const padBottom = 38;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const step = innerW / shown.length;
  const barW = Math.min(34, Math.max(10, step * 0.62));

  return (
    <div className="report-chart-box">
      <div className="report-chart-head">
        <strong>{title}</strong>
        <span className="muted">Máximo: {formatValue(maxVal)}</span>
      </div>
      <svg
        className="report-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
      >
        <line
          x1={padLeft}
          y1={padTop + innerH}
          x2={width - padRight}
          y2={padTop + innerH}
          stroke="#dce3d9"
          strokeWidth="1"
        />
        <line
          x1={padLeft}
          y1={padTop + innerH / 2}
          x2={width - padRight}
          y2={padTop + innerH / 2}
          stroke="#e8ede6"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        {shown.map((item, idx) => {
          const h = Math.max(2, (item.value / maxVal) * innerH);
          const x = padLeft + idx * step + (step - barW) / 2;
          const y = padTop + innerH - h;
          const fill = TONE_FILL[item.tone ?? "primary"];
          return (
            <g key={`${item.label}-${idx}`}>
              <rect x={x} y={y} width={barW} height={h} rx="3" fill={fill}>
                <title>
                  {item.label}: {formatValue(item.value)}
                  {item.hint ? ` (${item.hint})` : ""}
                </title>
              </rect>
              {shown.length <= 10 && (
                <text
                  x={x + barW / 2}
                  y={y - 5}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#213a30"
                >
                  {formatValue(item.value)}
                </text>
              )}
              <text
                x={x + barW / 2}
                y={height - 14}
                textAnchor="middle"
                fontSize="9.5"
                fill="#56685f"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export type ParetoItem = {
  label: string;
  value: number;
  cumulativePct: number;
  abcClass: "A" | "B" | "C";
};

export function ParetoAbcChart({
  title,
  items,
}: {
  title: string;
  items: ParetoItem[];
}) {
  if (!items.length) return null;
  const top = items.slice(0, 12);
  const maxVal = Math.max(...top.map((i) => i.value), 1);
  const width = 760;
  const height = 230;
  const padLeft = 18;
  const padRight = 38;
  const padTop = 24;
  const padBottom = 46;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const step = innerW / top.length;
  const barW = Math.min(36, Math.max(12, step * 0.6));

  const classFill: Record<"A" | "B" | "C", string> = {
    A: "#173d31",
    B: "#b47b1e",
    C: "#8c9b92",
  };

  const linePoints = top
    .map((item, idx) => {
      const cx = padLeft + idx * step + step / 2;
      const cy = padTop + innerH - (Math.min(item.cumulativePct, 100) / 100) * innerH;
      return `${cx},${cy}`;
    })
    .join(" ");

  const y80 = padTop + innerH - 0.8 * innerH;

  return (
    <div className="report-chart-box">
      <div className="report-chart-head">
        <strong>{title}</strong>
        <span className="muted">
          Top {top.length} itens · Linha tracejada = 80% acumulado (Classe A)
        </span>
      </div>
      <svg
        className="report-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
      >
        <line
          x1={padLeft}
          y1={y80}
          x2={width - padRight}
          y2={y80}
          stroke="#b47b1e"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        <text x={width - padRight + 4} y={y80 + 3} fontSize="9" fill="#b47b1e">
          80%
        </text>
        <line
          x1={padLeft}
          y1={padTop + innerH}
          x2={width - padRight}
          y2={padTop + innerH}
          stroke="#dce3d9"
          strokeWidth="1"
        />
        {top.map((item, idx) => {
          const h = Math.max(2, (item.value / maxVal) * innerH);
          const x = padLeft + idx * step + (step - barW) / 2;
          const y = padTop + innerH - h;
          const shortLabel =
            item.label.length > 10 ? `${item.label.slice(0, 9)}…` : item.label;
          return (
            <g key={`${item.label}-${idx}`}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx="3"
                fill={classFill[item.abcClass]}
              >
                <title>
                  {item.label} (Classe {item.abcClass}): {brl(item.value)} · Acum.{" "}
                  {item.cumulativePct.toFixed(1)}%
                </title>
              </rect>
              <text
                x={x + barW / 2}
                y={height - 16}
                textAnchor="middle"
                fontSize="9"
                fill="#56685f"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
        <polyline
          fill="none"
          stroke="#a63a2b"
          strokeWidth="2"
          points={linePoints}
        />
        {top.map((item, idx) => {
          const cx = padLeft + idx * step + step / 2;
          const cy =
            padTop + innerH - (Math.min(item.cumulativePct, 100) / 100) * innerH;
          return (
            <circle key={`pt-${idx}`} cx={cx} cy={cy} r="3" fill="#a63a2b">
              <title>Acumulado: {item.cumulativePct.toFixed(1)}%</title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}

export function HorizontalDistributionChart({
  title,
  items,
  formatValue = (v) => brl(v),
}: {
  title: string;
  items: BarSeriesItem[];
  formatValue?: (v: number) => string;
}) {
  const total = items.reduce((s, i) => s + Math.max(0, i.value), 0);
  if (total <= 0) return null;
  const maxVal = Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="report-chart-box">
      <div className="report-chart-head">
        <strong>{title}</strong>
        <span className="muted">Total: {formatValue(total)}</span>
      </div>
      <div className="report-hbar-list">
        {items.map((item, idx) => {
          const pct = Math.round((item.value / maxVal) * 100);
          const share = Math.round((item.value / total) * 1000) / 10;
          const fill = TONE_FILL[item.tone ?? "primary"];
          return (
            <div className="report-hbar-row" key={`${item.label}-${idx}`}>
              <div className="report-hbar-meta">
                <span>{item.label}</span>
                <strong>
                  {formatValue(item.value)}{" "}
                  <span className="muted">({share.toFixed(1)}%)</span>
                </strong>
              </div>
              <svg
                className="report-hbar-svg"
                viewBox="0 0 100 8"
                preserveAspectRatio="none"
                role="img"
                aria-label={`${item.label}: ${formatValue(item.value)}`}
              >
                <rect x="0" y="0" width="100" height="8" rx="4" fill="#e8ede6" />
                <rect
                  x="0"
                  y="0"
                  width={Math.max(item.value > 0 ? 2 : 0, pct)}
                  height="8"
                  rx="4"
                  fill={fill}
                />
              </svg>
            </div>
          );
        })}
      </div>
    </div>
  );
}
