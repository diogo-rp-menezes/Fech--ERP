import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { TaskWindow } from "./Workspace.js";

export type LookupItem = {
  value: string;
  code?: string;
  label: string;
  detail?: string;
  meta?: string;
  group?: string;
  searchText?: string;
};

export type LookupGroup = {
  key: string;
  label: string;
};

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function LookupModal({
  open,
  title,
  placeholder = "Buscar por código ou nome…",
  items,
  groups,
  defaultGroup = "all",
  selectedValue,
  emptyMessage = "Nenhum registro encontrado.",
  allowClear = false,
  clearLabel = "Limpar seleção",
  onSelect,
  onClose,
}: {
  open: boolean;
  title: string;
  placeholder?: string;
  items: LookupItem[];
  groups?: LookupGroup[];
  defaultGroup?: string;
  selectedValue?: string;
  emptyMessage?: string;
  allowClear?: boolean;
  clearLabel?: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [activeGroup, setActiveGroup] = useState(defaultGroup);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
    const byGroup =
      groups && activeGroup !== "all"
        ? items.filter((item) => item.group === activeGroup)
        : items;
    if (!terms.length) return byGroup;
    const matchItem = (item: LookupItem) => {
      const haystack = normalize(
        `${item.code ?? ""} ${item.label} ${item.detail ?? ""} ${item.meta ?? ""} ${item.searchText ?? ""}`,
      );
      return terms.every((term) => haystack.includes(term));
    };
    const groupMatches = byGroup.filter(matchItem);
    return groupMatches.length > 0 ? groupMatches : items.filter(matchItem);
  }, [items, groups, activeGroup, query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveGroup(defaultGroup);
    const currentIdx = selectedValue
      ? items.findIndex((i) => i.value === selectedValue)
      : -1;
    setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open, items, selectedValue, defaultGroup]);

  useEffect(() => {
    setActiveIndex((prev) =>
      filtered.length === 0 ? 0 : Math.min(prev, filtered.length - 1),
    );
  }, [filtered.length]);

  useEffect(() => {
    if (!open) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-lookup-idx="${activeIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open, filtered.length]);

  if (!open) return null;

  function choose(value: string) {
    onSelect(value);
    onClose();
  }

  return (
    <TaskWindow open title={title} onClose={onClose} compact>
      <div className="lookup-modal">
        <div className="lookup-search-bar">
          <input
            ref={inputRef}
            type="search"
            value={query}
            placeholder={placeholder}
            aria-label={title}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                if (filtered.length)
                  setActiveIndex((i) => (i + 1) % filtered.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                if (filtered.length)
                  setActiveIndex(
                    (i) => (i - 1 + filtered.length) % filtered.length,
                  );
              } else if (e.key === "Enter") {
                e.preventDefault();
                const chosen = filtered[activeIndex];
                if (chosen) choose(chosen.value);
              }
            }}
          />
          {allowClear && (
            <button
              type="button"
              className="secondary small"
              onClick={() => choose("")}
            >
              {clearLabel}
            </button>
          )}
        </div>
        {groups && groups.length > 0 && (
          <div
            className="lookup-groups"
            role="tablist"
            aria-label="Filtrar categoria da consulta"
          >
            {groups.map((g) => (
              <button
                key={g.key}
                type="button"
                role="tab"
                aria-selected={activeGroup === g.key}
                className={`chip ${activeGroup === g.key ? "chip-active" : ""}`}
                onClick={() => {
                  setActiveGroup(g.key);
                  setActiveIndex(0);
                  inputRef.current?.focus();
                }}
              >
                {g.label}
              </button>
            ))}
          </div>
        )}
        <p className="lookup-hint muted">
          Use <kbd>↑</kbd> <kbd>↓</kbd> para navegar, <kbd>Enter</kbd> para
          selecionar e <kbd>Esc</kbd> para fechar.
        </p>
        <div className="lookup-list" role="listbox" ref={listRef}>
          {!filtered.length && <p className="report-empty">{emptyMessage}</p>}
          {filtered.map((item, idx) => {
            const isActive = idx === activeIndex;
            const isSelected = selectedValue === item.value;
            return (
              <button
                key={item.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-lookup-idx={idx}
                className={[
                  "lookup-item",
                  isActive ? "lookup-item-active" : "",
                  isSelected ? "lookup-item-selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => choose(item.value)}
              >
                <span className="lookup-item-main">
                  {item.code && (
                    <span className="product-code lookup-item-code">
                      {item.code}
                    </span>
                  )}
                  <span className="lookup-item-text">
                    <strong>{item.label}</strong>
                    {item.detail && (
                      <span className="lookup-item-detail">{item.detail}</span>
                    )}
                  </span>
                </span>
                {item.meta && (
                  <span className="lookup-item-meta">{item.meta}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </TaskWindow>
  );
}

export function LookupControl({
  title,
  disabled = false,
  onOpen,
  children,
}: {
  title: string;
  disabled?: boolean;
  onOpen: () => void;
  children: ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={wrapRef}
      className="lookup-control"
      data-f2-lookup="true"
      onKeyDown={(e) => {
        if (
          e.key === "F2" &&
          !disabled &&
          !e.ctrlKey &&
          !e.altKey &&
          !e.metaKey
        ) {
          e.preventDefault();
          e.stopPropagation();
          onOpen();
        }
      }}
    >
      <div className="lookup-control-field">{children}</div>
      <button
        type="button"
        className="secondary lookup-trigger"
        disabled={disabled}
        aria-keyshortcuts="F2"
        aria-label="Abrir consulta (F2)"
        title={`Consultar ${title} (F2)`}
        onClick={onOpen}
      >
        <kbd>F2</kbd>
      </button>
    </div>
  );
}
