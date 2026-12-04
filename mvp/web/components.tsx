import type { FormEvent, ReactNode } from "react";
import type { Command } from "../shared/commands.js";
export type Submit = (command: Command) => Promise<boolean | undefined>;
export type FormHandler = (
  action: (data: FormData, form: HTMLFormElement) => Promise<unknown>,
) => (event: FormEvent<HTMLFormElement>) => void;
export const field = (
  label: string,
  name: string,
  type = "text",
  value?: string,
  required = true,
) => (
  <label>
    {label}
    <input
      name={name}
      type={type}
      defaultValue={value}
      required={required}
      step={type === "number" ? "any" : undefined}
    />
  </label>
);
export function Panel({
  title,
  filters,
  toolbar,
  onClose,
  closeLabel = "Fechar",
  children,
}: {
  title: string;
  filters?: ReactNode;
  toolbar?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  children: ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
        {onClose && (
          <button
            type="button"
            className="window-close"
            aria-label={closeLabel}
            title={closeLabel}
            onClick={onClose}
          >
            ×
          </button>
        )}
      </div>
      {filters && <div className="panel-filters">{filters}</div>}
      {toolbar && <div className="panel-toolbar">{toolbar}</div>}
      <div className="panel-body">{children}</div>
    </section>
  );
}
