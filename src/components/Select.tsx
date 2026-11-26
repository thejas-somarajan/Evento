"use client";

import clsx from "clsx";
import { Check, ChevronDown } from "lucide-react";
import {
  Children,
  Fragment,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { FieldContext } from "./FieldContext";

type Option = { value: string; label: string; disabled: boolean };
type SelectProps = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  "multiple" | "size" | "value" | "defaultValue"
> & {
  value?: string | number;
  defaultValue?: string | number;
};

function text(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number")
        return String(child);
      return isValidElement<{ children?: ReactNode }>(child)
        ? text(child.props.children)
        : "";
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function readOptions(children: ReactNode, inheritedDisabled = false): Option[] {
  const options: Option[] = [];
  Children.forEach(children, (child) => {
    if (
      !isValidElement<{
        children?: ReactNode;
        value?: string | number;
        label?: string;
        disabled?: boolean;
      }>(child)
    )
      return;
    if (child.type === "option") {
      const label = child.props.label ?? text(child.props.children);
      options.push({
        value: String(child.props.value ?? label),
        label,
        disabled: inheritedDisabled || !!child.props.disabled,
      });
    } else if (child.type === Fragment || child.type === "optgroup") {
      options.push(
        ...readOptions(
          child.props.children,
          inheritedDisabled || !!child.props.disabled,
        ),
      );
    }
  });
  return options;
}

/** The visible control is custom; a hidden select preserves browser form semantics. */
export function Select({
  children,
  value,
  defaultValue,
  onChange,
  onInvalid,
  disabled,
  required,
  className,
  id,
  autoFocus,
  style,
  ...props
}: SelectProps) {
  const field = useContext(FieldContext);
  const uid = useId();
  const triggerId = id || `${uid}-select`;
  const listId = `${uid}-options`;
  const errorId = `${uid}-error`;
  const options = useMemo(() => readOptions(children), [children]);
  const [internal, setInternal] = useState(() =>
    String(
      defaultValue ??
        options.find((option) => !option.disabled)?.value ??
        options[0]?.value ??
        "",
    ),
  );
  const selectedValue = value === undefined ? internal : String(value);
  const selectedIndex = options.findIndex(
    (option) => option.value === selectedValue,
  );
  const selected = options[selectedIndex];
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [invalid, setInvalid] = useState(false);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const placed = position !== null;
  const trigger = useRef<HTMLButtonElement>(null);
  const native = useRef<HTMLSelectElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLSpanElement>(null);
  const search = useRef("");
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const enabled = options.flatMap((option, index) =>
    option.disabled ? [] : [index],
  );
  const labelId =
    props["aria-labelledby"] ||
    (!props["aria-label"] ? field?.labelId : undefined);

  useLayoutEffect(() => {
    if (
      value === undefined &&
      native.current &&
      native.current.value !== internal
    )
      setInternal(native.current.value);
    if (native.current?.validity.valid) setInvalid(false);
  }, [children, value, internal]);

  useEffect(() => {
    const select = native.current;
    const form = select?.form;
    if (!select || !form) return;
    const reset = () =>
      queueMicrotask(() => {
        if (value === undefined) setInternal(select.value);
        else select.value = String(value);
        setInvalid(false);
        setOpen(false);
      });
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [value]);

  useEffect(() => () => clearTimeout(searchTimer.current), []);
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const button = trigger.current;
      if (!button || button.matches(":disabled")) {
        setOpen(false);
        return;
      }
      const rect = button.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop || 0;
      const viewportLeft = viewport?.offsetLeft || 0;
      const height = viewport?.height || window.innerHeight;
      const width = viewport?.width || window.innerWidth;
      if (rect.bottom < viewportTop || rect.top > viewportTop + height) {
        setOpen(false);
        return;
      }
      const below = viewportTop + height - rect.bottom - 18;
      const above = rect.top - viewportTop - 18;
      const down =
        below >= Math.min(options.length * 44 + 12, 180) || below >= above;
      const menuWidth = Math.min(Math.max(rect.width, 180), width - 24);
      setPosition({
        position: "fixed",
        left: Math.max(
          viewportLeft + 12,
          Math.min(rect.left, viewportLeft + width - menuWidth - 12),
        ),
        width: menuWidth,
        maxHeight: Math.max(44, Math.min(320, down ? below : above)),
        ...(down
          ? { top: rect.bottom + 6 }
          : { bottom: window.innerHeight - rect.top + 6 }),
      });
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !container.current?.contains(target) &&
        !menu.current?.contains(target)
      )
        setOpen(false);
    };
    const close = () => setOpen(false);
    place();
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("blur", close);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("blur", close);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    if (!options[active] || options[active].disabled) {
      const current = options.findIndex(
        (option) => option.value === selectedValue && !option.disabled,
      );
      setActive(current >= 0 ? current : (enabled[0] ?? -1));
      return;
    }
    document
      .getElementById(`${listId}-${active}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [open, active, options, selectedValue, listId, placed]);

  function show(index?: number) {
    if (trigger.current?.matches(":disabled")) return;
    const current = options.findIndex(
      (option) => option.value === selectedValue && !option.disabled,
    );
    setActive(index ?? (current >= 0 ? current : (enabled[0] ?? -1)));
    setOpen(true);
  }

  function choose(index: number, focus = true) {
    const option = options[index];
    const select = native.current;
    if (!option || option.disabled || !select || select.matches(":disabled"))
      return;
    if (option.value !== selectedValue) {
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    setOpen(false);
    setInvalid(false);
    search.current = "";
    if (focus) trigger.current?.focus({ preventScroll: true });
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const key = event.key;
    if (key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      search.current = "";
      return;
    }
    if (key === "Tab") {
      if (open) {
        if (active >= 0) choose(active, false);
        setOpen(false);
      }
      return;
    }
    if (
      ["ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp"].includes(
        key,
      )
    ) {
      event.preventDefault();
      if (event.altKey && key === "ArrowUp" && open) {
        choose(active);
        return;
      }
      if (key === "Home") show(enabled[0]);
      else if (key === "End") show(enabled.at(-1));
      else if (!open) show();
      else {
        const step =
          key === "PageDown"
            ? 10
            : key === "PageUp"
              ? -10
              : key === "ArrowDown"
                ? 1
                : -1;
        const next = Math.min(
          enabled.length - 1,
          Math.max(0, enabled.indexOf(active) + step),
        );
        setActive(enabled[next] ?? -1);
      }
      return;
    }
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (open) choose(active);
      else show();
      return;
    }
    if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      clearTimeout(searchTimer.current);
      search.current += key.toLocaleLowerCase();
      const letters = Array.from(search.current);
      const query = letters.every((letter) => letter === letters[0])
        ? letters[0]
        : search.current;
      const start = query.length === 1 ? active + 1 : 0;
      const ordered = [
        ...options.map((_, index) => index).slice(start),
        ...options.map((_, index) => index).slice(0, start),
      ];
      const match = ordered.find(
        (index) =>
          !options[index].disabled &&
          options[index].label.toLocaleLowerCase().startsWith(query),
      );
      if (match !== undefined) show(match);
      searchTimer.current = setTimeout(() => {
        search.current = "";
      }, 700);
    }
  }

  return (
    <span ref={container} className="block min-w-0">
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={
          open && active >= 0 ? `${listId}-${active}` : undefined
        }
        aria-label={props["aria-label"]}
        aria-labelledby={labelId}
        aria-describedby={
          [
            props["aria-describedby"] || field?.hintId,
            invalid ? errorId : undefined,
          ]
            .filter(Boolean)
            .join(" ") || undefined
        }
        aria-required={required || undefined}
        aria-invalid={invalid || props["aria-invalid"] || undefined}
        disabled={disabled}
        autoFocus={autoFocus}
        title={selected?.label}
        style={style}
        onKeyDown={keyDown}
        onClick={(event) => {
          event.preventDefault();
          if (open) setOpen(false);
          else show();
        }}
        className={clsx(
          "ui-input flex w-full items-center justify-between gap-3 border bg-white px-4 py-2 text-left text-base text-ink outline-none transition-colors hover:border-brand/40 focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:bg-paper disabled:text-faint",
          invalid
            ? "border-danger"
            : open
              ? "border-brand ring-2 ring-brand/15"
              : "border-control-line",
          className,
        )}
      >
        <span
          className={clsx(
            "min-w-0 truncate",
            !selected || selected.disabled ? "text-muted" : "",
          )}
        >
          {selected?.label || "Choose…"}
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={clsx(
            "shrink-0 text-muted transition-transform motion-reduce:transition-none",
            open && "rotate-180 text-brand",
          )}
        />
      </button>
      <select
        {...props}
        ref={native}
        id={`${triggerId}-native`}
        hidden
        aria-hidden="true"
        aria-label={undefined}
        aria-labelledby={undefined}
        aria-describedby={undefined}
        tabIndex={-1}
        disabled={disabled}
        required={required}
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        onChange={(event) => {
          if (value === undefined) setInternal(event.currentTarget.value);
          setInvalid(false);
          onChange?.(event);
        }}
        onInvalid={(event) => {
          event.preventDefault();
          setInvalid(true);
          setOpen(false);
          if (
            event.currentTarget.form?.querySelector(
              "input:invalid, select:invalid, textarea:invalid",
            ) === event.currentTarget
          )
            queueMicrotask(() => trigger.current?.focus());
          onInvalid?.(event);
        }}
      >
        {children}
      </select>
      {invalid && (
        <span id={errorId} className="mt-1 block text-xs text-danger">
          Choose an option to continue.
        </span>
      )}
      {open &&
        position &&
        createPortal(
          <div
            ref={menu}
            id={listId}
            role="listbox"
            aria-label={
              props["aria-label"] ? `${props["aria-label"]} options` : undefined
            }
            aria-labelledby={
              props["aria-label"] ? undefined : labelId || triggerId
            }
            style={position}
            className="z-[80] overflow-y-auto overscroll-contain rounded-3xl border border-line bg-white p-2 shadow-xl"
          >
            {options.map((option, index) => (
              <div
                key={`${option.value}-${index}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === selectedIndex}
                aria-disabled={option.disabled || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onPointerMove={(event) => {
                  if (event.pointerType !== "touch" && !option.disabled)
                    setActive(index);
                }}
                onClick={(event) => {
                  event.preventDefault();
                  choose(index);
                }}
                className={clsx(
                  "flex min-h-11 select-none items-center gap-2 rounded-xl px-4 py-3 text-sm",
                  option.disabled
                    ? "cursor-not-allowed text-faint"
                    : index === selectedIndex
                      ? "cursor-pointer bg-ink font-medium text-white"
                      : "cursor-pointer text-ink",
                  active === index &&
                    index !== selectedIndex &&
                    !option.disabled &&
                    "bg-brand-soft/70 ring-1 ring-inset ring-brand/20",
                )}
              >
                <span className="min-w-0 flex-1 break-words">
                  {option.label}
                </span>
                {index === selectedIndex && !option.disabled && (
                  <Check
                    size={17}
                    className="shrink-0 text-current"
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
            {!enabled.length && (
              <p className="px-3 py-3 text-sm text-muted">
                No options available.
              </p>
            )}
          </div>,
          document.body,
        )}
    </span>
  );
}
