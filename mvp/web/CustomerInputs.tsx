import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  caretAfterDigits,
  formatCustomerLimit,
  formatCustomerPhone,
  parseCustomerLimit,
  parseCustomerPhone,
  phoneDigits,
} from "../shared/customer-input.js";
const message = (action: () => unknown) => {
  try {
    action();
    return "";
  } catch (error) {
    return error instanceof Error
      ? error.message
      : "Confira o valor informado.";
  }
};
export function CustomerPhoneInput({
  label,
  initialValue,
}: {
  label: string;
  initialValue: string;
}) {
  const id = useId(),
    input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(() => formatCustomerPhone(initialValue)),
    [touched, setTouched] = useState(false);
  const cursor = useRef<{ start: number; end: number } | null>(null),
    revision = useRef(0);
  const error = message(() => parseCustomerPhone(value));
  function commit(raw: string, start: number, end = start) {
    const formatted = formatCustomerPhone(raw);
    const removed = phoneDigits(raw).length - phoneDigits(formatted).length;
    const position = (offset: number) =>
      formatted === raw
        ? offset
        : caretAfterDigits(
            formatted,
            Math.max(0, phoneDigits(raw.slice(0, offset)).length - removed),
          );
    cursor.current = { start: position(start), end: position(end) };
    setValue(formatted);
    const token = ++revision.current;
    // Também restaura o cursor quando só a pontuação mudou e o estado é idêntico.
    // Finaliza antes da próxima interação (Ctrl+A, clique ou nova seleção).
    // Um animation frame poderia sobrescrever uma seleção mais recente.
    queueMicrotask(() => {
      if (
        token === revision.current &&
        document.activeElement === input.current &&
        cursor.current
      )
        input.current?.setSelectionRange(
          cursor.current.start,
          cursor.current.end,
        );
    });
  }
  useLayoutEffect(() => {
    input.current?.setCustomValidity(error);
    if (document.activeElement === input.current && cursor.current)
      input.current?.setSelectionRange(
        cursor.current.start,
        cursor.current.end,
      );
  }, [value, error]);
  useEffect(() => {
    const element = input.current;
    const deleting = (event: InputEvent) => {
      const start = element?.selectionStart,
        end = element?.selectionEnd;
      if (
        !element ||
        start == null ||
        end !== start ||
        !["deleteContentBackward", "deleteContentForward"].includes(
          event.inputType,
        )
      )
        return;
      const backward = event.inputType === "deleteContentBackward";
      let index = backward ? start - 1 : start;
      if (
        index < 0 ||
        index >= element.value.length ||
        /\d/.test(element.value[index])
      )
        return;
      while (
        index >= 0 &&
        index < element.value.length &&
        !/\d/.test(element.value[index])
      )
        index += backward ? -1 : 1;
      if (index < 0 || index >= element.value.length) return;
      event.preventDefault();
      const raw =
        element.value.slice(0, index) + element.value.slice(index + 1);
      // Encaminha a edição pelo mesmo onChange de uma tecla normal, incluindo
      // a proteção de descarte da janela e a restauração do cursor.
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(element, raw);
      element.setSelectionRange(
        backward ? index : start,
        backward ? index : start,
      );
      element.dispatchEvent(new Event("input", { bubbles: true }));
    };
    element?.addEventListener("beforeinput", deleting);
    return () => element?.removeEventListener("beforeinput", deleting);
  }, []);
  return (
    <div className="customer-field-phone customer-masked-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        ref={input}
        name="phone"
        type="tel"
        autoComplete="tel-national"
        value={value}
        placeholder="(61) 98149-0156"
        aria-invalid={touched && !!error}
        aria-describedby={touched && error ? `${id}-error` : undefined}
        onChange={(event) =>
          commit(
            event.target.value,
            event.target.selectionStart ?? event.target.value.length,
            event.target.selectionEnd ?? event.target.value.length,
          )
        }
        onBlur={() => {
          setTouched(true);
          cursor.current = null;
          revision.current++;
        }}
        onInvalid={() => setTouched(true)}
      />
      {touched && error && (
        <p className="customer-field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function CustomerLimitInput({
  initialCents,
  readOnly,
}: {
  initialCents: number;
  readOnly: boolean;
}) {
  const id = useId(),
    input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(() => formatCustomerLimit(initialCents)),
    [touched, setTouched] = useState(false);
  const error = message(() => parseCustomerLimit(value));
  useLayoutEffect(() => {
    input.current?.setCustomValidity(error);
  }, [error]);
  return (
    <div className="customer-field-limit customer-masked-field">
      <label htmlFor={id}>Limite (R$)</label>
      <input
        id={id}
        ref={input}
        name="limit"
        inputMode="decimal"
        value={value}
        readOnly={readOnly}
        required
        aria-invalid={touched && !!error}
        aria-describedby={touched && error ? `${id}-error` : undefined}
        onChange={(event) => setValue(event.target.value)}
        onInvalid={() => setTouched(true)}
        onBlur={() => {
          setTouched(true);
          try {
            setValue(formatCustomerLimit(parseCustomerLimit(value)));
          } catch {
            /* Mantém o valor digitado. */
          }
        }}
      />
      {touched && error && (
        <p className="customer-field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
