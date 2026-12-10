import { useEffect, useState } from "react";
import type { FiscalCode } from "../shared/fiscalClassification.js";
import {
  chapterOfNcm,
  formatNcmCode,
  getNcmChapter,
  getNcmSection,
  NCM_CHAPTERS,
  NCM_SECTIONS,
} from "../shared/ncmHierarchy.js";
import { api, formatDateBr } from "./api.js";

type NcmSummary = {
  referenceDate: string | null;
  legalAct: string | null;
  totalEntries: number;
  chapterCounts: Record<string, number>;
};

export function NcmBrowser({
  initialQuery = "",
  autoSearch = false,
  onSelect,
}: {
  initialQuery?: string;
  autoSearch?: boolean;
  onSelect?: (code: string) => void;
}) {
  const [summary, setSummary] = useState<NcmSummary | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [section, setSection] = useState("");
  const [chapter, setChapter] = useState("");
  const [exact, setExact] = useState(false);
  const [results, setResults] = useState<FiscalCode[] | null>(null);
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api<NcmSummary>("fiscal/ncm/summary")
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => {
        // Summary is non-blocking; search still works
      });
    return () => {
      active = false;
    };
  }, []);

  async function runSearch(opts: {
    q?: string;
    section?: string;
    chapter?: string;
    exact?: boolean;
  }) {
    const q = (opts.q ?? query).trim();
    const sec = opts.section ?? section;
    const ch = opts.chapter ?? chapter;
    const ex = opts.exact ?? exact;

    if (q.length < 2 && !sec && !ch) {
      setResults(null);
      setError("");
      return;
    }

    setLoading(true);
    setError("");
    setExpandedCode(null);
    try {
      const qs = new URLSearchParams();
      if (q.length >= 2) qs.set("q", q);
      if (ch) qs.set("chapter", ch);
      else if (sec) qs.set("section", sec);
      if (ex) qs.set("exact", "true");
      qs.set("limit", ch && q.length < 2 ? "200" : "60");
      const data = await api<FiscalCode[]>(`fiscal/ncm?${qs.toString()}`);
      setResults(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Consulta NCM indisponível.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (autoSearch && initialQuery.trim().length >= 2) {
      void runSearch({ q: initialQuery });
    }
  }, []);

  const activeChapter = chapter ? getNcmChapter(chapter) : undefined;
  const activeSection = activeChapter
    ? getNcmSection(activeChapter.section)
    : section
      ? getNcmSection(section)
      : undefined;

  const visibleSections = section
    ? NCM_SECTIONS.filter((s) => s.code === section)
    : NCM_SECTIONS;

  function openChapter(chCode: string) {
    const chObj = getNcmChapter(chCode);
    setChapter(chCode);
    if (chObj) setSection(chObj.section);
    setQuery("");
    void runSearch({ q: "", section: chObj?.section ?? "", chapter: chCode });
  }

  function resetToSummary() {
    setQuery("");
    setChapter("");
    setSection("");
    setExact(false);
    setResults(null);
    setError("");
  }

  return (
    <div className="ncm-browser">
      {/* Faixa de status da tabela */}
      <div className="ncm-status-strip">
        {summary ? (
          summary.totalEntries > 0 ? (
            <span>
              <strong>Tabela Classif carregada</strong>
              {summary.referenceDate && (
                <> · Referência {formatDateBr(summary.referenceDate)}</>
              )}
              {" · "}
              {summary.totalEntries.toLocaleString("pt-BR")} NCMs
            </span>
          ) : (
            <span className="ncm-status-warn">
              Nenhuma tabela NCM carregada ainda. Importe o JSON oficial do
              Classif.
            </span>
          )
        ) : (
          <span className="muted">Carregando sumário da tabela NCM…</span>
        )}
        {results !== null && (
          <button
            type="button"
            className="ncm-link-btn"
            onClick={resetToSummary}
          >
            ← Voltar ao Sumário (Seções I–XXI)
          </button>
        )}
      </div>

      {/* Barra de pesquisa + filtro por Seção + Expressão exata */}
      <div className="ncm-toolbar">
        <div className="ncm-toolbar-main">
          <label className="ncm-field-search">
            <span>Pesquisa (código NCM ou descrição)</span>
            <input
              type="search"
              value={query}
              maxLength={100}
              placeholder="Ex.: 2201, água mineral, cerveja, biscoito…"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void runSearch({ q: query, section, chapter, exact });
                }
              }}
            />
          </label>

          <label className="ncm-field-section">
            <span>Filtrar por Seção</span>
            <select
              value={section}
              onChange={(e) => {
                const nextSec = e.target.value;
                setSection(nextSec);
                setChapter("");
                if (query.trim().length >= 2) {
                  void runSearch({
                    q: query,
                    section: nextSec,
                    chapter: "",
                    exact,
                  });
                } else {
                  setResults(null);
                }
              }}
            >
              <option value="">Todas as seções (I a XXI)</option>
              {NCM_SECTIONS.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.roman} — {s.title.slice(0, 58)}
                  {s.title.length > 58 ? "…" : ""}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            disabled={loading || (query.trim().length < 2 && !section && !chapter)}
            onClick={() => void runSearch({ q: query, section, chapter, exact })}
          >
            {loading ? "Buscando…" : "Buscar"}
          </button>
        </div>

        <div className="ncm-toolbar-sub">
          <label className="ncm-exact-toggle">
            <input
              type="checkbox"
              checked={exact}
              onChange={(e) => {
                const nextExact = e.target.checked;
                setExact(nextExact);
                if (results !== null && query.trim().length >= 2) {
                  void runSearch({
                    q: query,
                    section,
                    chapter,
                    exact: nextExact,
                  });
                }
              }}
            />
            <span>Expressão exata</span>
          </label>
          <span className="ncm-toolbar-hint">
            Dica: sem &ldquo;Expressão exata&rdquo;, a busca ignora acentos,
            plurais e medidas (ex.: 500ml).
          </span>
        </div>
      </div>

      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}

      {/* Breadcrumb quando navegando por Seção/Capítulo ou Resultados */}
      {results !== null && (
        <div className="ncm-breadcrumb-bar">
          <div className="ncm-breadcrumb">
            <button
              type="button"
              className="ncm-crumb-btn"
              onClick={resetToSummary}
            >
              Sumário
            </button>
            {activeSection && (
              <>
                <span className="ncm-crumb-sep">›</span>
                <button
                  type="button"
                  className="ncm-crumb-btn"
                  onClick={() => {
                    setChapter("");
                    if (query.trim().length >= 2) {
                      void runSearch({
                        q: query,
                        section: activeSection.code,
                        chapter: "",
                        exact,
                      });
                    } else {
                      setResults(null);
                    }
                  }}
                >
                  {activeSection.roman}
                </button>
              </>
            )}
            {activeChapter && (
              <>
                <span className="ncm-crumb-sep">›</span>
                <span className="ncm-crumb-current">
                  Capítulo {activeChapter.code} — {activeChapter.title}
                </span>
              </>
            )}
            {query.trim().length >= 2 && (
              <>
                <span className="ncm-crumb-sep">›</span>
                <span className="ncm-crumb-current">
                  Busca: &ldquo;{query.trim()}&rdquo;
                </span>
              </>
            )}
          </div>
          <span className="ncm-result-count">
            {results.length} resultado(s)
          </span>
        </div>
      )}

      {/* Corpo rolável: Sumário OU Lista de NCMs */}
      <div className="ncm-body-scroll">
        {results === null ? (
          <div className="ncm-summary-list">
            {visibleSections.map((sec) => {
              const secChapters = NCM_CHAPTERS.filter(
                (ch) => ch.section === sec.code,
              );
              const secTotal = summary
                ? secChapters.reduce(
                    (acc, ch) => acc + (summary.chapterCounts[ch.code] ?? 0),
                    0,
                  )
                : null;
              return (
                <section className="ncm-section-block" key={sec.code}>
                  <header className="ncm-section-head">
                    <div>
                      <h4>
                        {sec.roman} — {sec.title.toUpperCase()}
                      </h4>
                    </div>
                    {secTotal !== null && (
                      <span className="ncm-section-count">
                        {secTotal.toLocaleString("pt-BR")} NCMs
                      </span>
                    )}
                  </header>
                  <div className="ncm-chapter-list">
                    {secChapters.map((ch) => {
                      const chCount = summary?.chapterCounts[ch.code];
                      return (
                        <button
                          key={ch.code}
                          type="button"
                          className="ncm-chapter-row"
                          onClick={() => openChapter(ch.code)}
                        >
                          <span className="ncm-chapter-code">
                            Capítulo {ch.code}
                          </span>
                          <span className="ncm-chapter-title">{ch.title}</span>
                          {chCount !== undefined && (
                            <span className="ncm-chapter-count">{chCount}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        ) : results.length === 0 ? (
          <div className="ncm-empty-box">
            <p>
              <strong>Nenhum NCM encontrado</strong> para os filtros atuais.
            </p>
            <p className="muted">
              Tente usar menos palavras, desmarcar &ldquo;Expressão exata&rdquo;
              ou navegar pelo Sumário por Seção e Capítulo.
            </p>
            <button
              type="button"
              className="secondary"
              onClick={resetToSummary}
            >
              Abrir Sumário por Seções
            </button>
          </div>
        ) : (
          <div className="ncm-modal-list">
            {results.map((item) => {
              const clean = item.description.replace(/<[^>]+>/g, "").trim();
              const isLong = clean.length > 130;
              const isExpanded = expandedCode === item.code;
              const chCode = chapterOfNcm(item.code);
              const chInfo = getNcmChapter(chCode);
              return (
                <article className="ncm-card" key={item.code}>
                  <div className="ncm-card-head">
                    <div className="ncm-card-id">
                      <strong className="product-code">
                        {formatNcmCode(item.code)}
                      </strong>
                      <span
                        className="ncm-ch-pill"
                        title={chInfo?.title ?? ""}
                      >
                        Cap. {chCode}
                        {chInfo ? ` · Seção ${chInfo.section}` : ""}
                      </span>
                    </div>
                    <div className="ncm-card-actions">
                      {isLong && (
                        <button
                          type="button"
                          className="secondary small"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedCode(isExpanded ? null : item.code)
                          }
                        >
                          {isExpanded ? "Recolher" : "Ver completo"}
                        </button>
                      )}
                      {onSelect ? (
                        <button
                          type="button"
                          className="small"
                          aria-label={`${item.code} · ${clean}`}
                          onClick={() => onSelect(item.code)}
                        >
                          Usar este NCM
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="secondary small"
                          onClick={() => {
                            void navigator.clipboard?.writeText(item.code);
                            setCopiedCode(item.code);
                            setTimeout(() => setCopiedCode(null), 1800);
                          }}
                        >
                          {copiedCode === item.code
                            ? "Copiado!"
                            : "Copiar NCM"}
                        </button>
                      )}
                    </div>
                  </div>
                  <p
                    className={
                      isExpanded || !isLong
                        ? "ncm-desc"
                        : "ncm-desc ncm-desc-clamped"
                    }
                  >
                    {clean}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
