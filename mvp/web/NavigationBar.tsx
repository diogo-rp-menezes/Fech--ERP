import { useEffect, useMemo, useRef, useState } from "react";
import type { NavGroup, NavItem } from "./navigation.js";

function normalize(text: string): string {
  return text
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function DomainTabs({
  groups,
  activeGroupId,
  onSelectGroup,
  onOpenPalette,
}: {
  groups: readonly NavGroup[];
  activeGroupId: string;
  onSelectGroup: (group: NavGroup) => void;
  onOpenPalette: () => void;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  return (
    <div className="workspace-tabs-bar">
      <nav
        role="tablist"
        aria-label="Áreas principais"
        className="workspace-tabs"
      >
        {groups.map((group, index) => {
          const isActive = group.id === activeGroupId;
          const singleItem = group.items.length === 1 ? group.items[0] : null;
          return (
            <button
              key={group.id}
              ref={(el) => {
                refs.current[group.id] = el;
              }}
              role="tab"
              id={singleItem ? `tab-${singleItem.id}` : `group-${group.id}`}
              aria-controls={singleItem ? `view-${singleItem.id}` : undefined}
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              className={isActive ? "active" : ""}
              onClick={() => onSelectGroup(group)}
              onKeyDown={(e) => {
                const next =
                  e.key === "ArrowRight"
                    ? (index + 1) % groups.length
                    : e.key === "ArrowLeft"
                      ? (index - 1 + groups.length) % groups.length
                      : e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? groups.length - 1
                          : -1;
                if (next >= 0) {
                  e.preventDefault();
                  onSelectGroup(groups[next]);
                  refs.current[groups[next].id]?.focus();
                }
              }}
            >
              <span>{group.label}</span>
              {group.items.length > 1 && (
                <span className="domain-tab-count" aria-hidden="true">
                  {group.items.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      <button
        type="button"
        className="quick-jump-trigger"
        onClick={onOpenPalette}
        title="Acesso rápido a qualquer tela (Ctrl+K)"
      >
        <span>Ir para…</span>
        <kbd>Ctrl+K</kbd>
      </button>
    </div>
  );
}

export function SubmoduleTabs({
  group,
  currentPage,
  onSelectPage,
}: {
  group: NavGroup;
  currentPage: string;
  onSelectPage: (pageId: string) => void;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const items = group.items;

  return (
    <nav
      role="tablist"
      aria-label={`Submódulos de ${group.label}`}
      className="submodule-tabs"
    >
      {items.map((item, index) => {
        const isActive = item.id === currentPage;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-controls={`view-${item.id}`}
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            className={isActive ? "subtab active" : "subtab"}
            onClick={() => onSelectPage(item.id)}
            onKeyDown={(e) => {
              const next =
                e.key === "ArrowRight"
                  ? (index + 1) % items.length
                  : e.key === "ArrowLeft"
                    ? (index - 1 + items.length) % items.length
                    : e.key === "Home"
                      ? 0
                      : e.key === "End"
                        ? items.length - 1
                        : -1;
              if (next >= 0) {
                e.preventDefault();
                onSelectPage(items[next].id);
                refs.current[items[next].id]?.focus();
              }
            }}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}

export function CommandPalette({
  open,
  groups,
  currentPage,
  onSelect,
  onClose,
}: {
  open: boolean;
  groups: readonly NavGroup[];
  currentPage: string;
  onSelect: (pageId: string) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);

  const flatItems = useMemo(() => {
    const list: Array<{ groupLabel: string; item: NavItem }> = [];
    for (const g of groups) {
      for (const item of g.items) {
        list.push({ groupLabel: g.label, item });
      }
    }
    return list;
  }, [groups]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return flatItems;
    return flatItems.filter(({ groupLabel, item }) => {
      const hay = normalize(
        `${groupLabel} ${item.label} ${item.title} ${item.keywords.join(" ")}`,
      );
      return hay.includes(q);
    });
  }, [flatItems, query]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setQuery("");
      setCursor(0);
      if (!dialog.open) dialog.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="command-palette"
      aria-label="Navegação rápida"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="command-palette-head">
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ir para tela ou módulo… (ex.: pagar, nf-e, produção, equipe)"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setCursor((c) =>
                filtered.length ? (c + 1) % filtered.length : 0,
              );
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setCursor((c) =>
                filtered.length
                  ? (c - 1 + filtered.length) % filtered.length
                  : 0,
              );
            } else if (e.key === "Enter" && filtered[cursor]) {
              e.preventDefault();
              onSelect(filtered[cursor].item.id);
              onClose();
            } else if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            }
          }}
        />
        <kbd>ESC</kbd>
      </div>
      <div className="command-palette-list" role="listbox">
        {!filtered.length && (
          <p className="empty" style={{ padding: "14px 16px" }}>
            Nenhum módulo encontrado para “{query}”.
          </p>
        )}
        {filtered.map(({ groupLabel, item }, idx) => {
          const isCurrent = item.id === currentPage;
          const isFocused = idx === cursor;
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={isFocused}
              className={`command-palette-item${isFocused ? " is-focused" : ""}`}
              onMouseEnter={() => setCursor(idx)}
              onClick={() => {
                onSelect(item.id);
                onClose();
              }}
            >
              <div>
                <strong>{item.label}</strong>
                <span className="muted"> · {item.title}</span>
              </div>
              <span className="command-palette-meta">
                {groupLabel}
                {isCurrent ? " · atual" : ""}
              </span>
            </button>
          );
        })}
      </div>
    </dialog>
  );
}
