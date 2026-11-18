"use client";

import clsx from "clsx";
import { Check, ChevronDown } from "lucide-react";
import { Children, isValidElement, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

export interface SelectProps {
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}

type Option = { value: string; label: string; disabled: boolean };
type Group = { label?: string; options: Option[] };
type OptionProps = { value?: string; children?: ReactNode; disabled?: boolean; label?: string };

function optionText(children: ReactNode): string {
  return Children.toArray(children).map((child) =>
    typeof child === "string" || typeof child === "number" ? String(child) : ""
  ).join("");
}

function readOptions(children: ReactNode) {
  const groups: Group[] = [];
  const addOption = (props: OptionProps, group: Group, disabled = false) => {
    const text = optionText(props.children);
    group.options.push({ value: props.value ?? text, label: props.label ?? text, disabled: disabled || !!props.disabled });
  };
  Children.forEach(children, (child) => {
    if (!isValidElement<OptionProps>(child)) return;
    if (child.type === "option") {
      let group = groups.at(-1);
      if (!group || group.label !== undefined) {
        group = { options: [] };
        groups.push(group);
      }
      addOption(child.props, group);
    }
    if (child.type === "optgroup") {
      const group: Group = { label: child.props.label, options: [] };
      Children.forEach(child.props.children, (option) => {
        if (isValidElement<OptionProps>(option) && option.type === "option") addOption(option.props, group, child.props.disabled);
      });
      groups.push(group);
    }
  });
  return groups;
}

export function Select({
  value, onValueChange, children, className, disabled, required, id: triggerId,
  "aria-label": ariaLabel, "aria-labelledby": labelledBy, "aria-describedby": describedBy,
}: SelectProps) {
  const id = useId();
  const listId = `${id}-list`;
  const errorId = `${id}-error`;
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef({ text: "", time: 0 });
  const [popupHost, setPopupHost] = useState<HTMLElement | null>(null);
  const [active, setActive] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, width: 0, maxHeight: 0, above: false });
  const groups = useMemo(() => readOptions(children), [children]);
  const options = useMemo(() => groups.flatMap((group) => group.options), [groups]);
  const enabled = options.filter((option) => !option.disabled && (!required || option.value !== ""));
  const selected = options.find((option) => option.value === value);
  const invalidSelection = invalid && required && !selected?.value;
  const focused = enabled.find((option) => option.value === active);
  const optionId = (option: Option) => `${id}-option-${options.indexOf(option)}`;
  const open = !!popupHost && !disabled;

  function place() {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const margin = 8;
    const gap = 5;
    const viewportHeight = document.documentElement.clientHeight;
    const viewportWidth = document.documentElement.clientWidth;
    const roomBelow = viewportHeight - rect.bottom - margin - gap;
    const roomAbove = rect.top - margin - gap;
    const above = roomBelow < 240 && roomAbove > roomBelow;
    setPosition({
      left: Math.max(margin, Math.min(rect.left, viewportWidth - margin - rect.width)),
      top: above ? rect.top - gap : rect.bottom + gap,
      width: Math.min(rect.width, viewportWidth - margin * 2),
      maxHeight: Math.max(0, Math.min(310, above ? roomAbove : roomBelow)),
      above,
    });
  }

  function reveal(next = enabled.find((option) => option.value === value) ?? enabled[0]) {
    if (!trigger.current || disabled) return;
    trigger.current.focus({ preventScroll: true });
    search.current = { text: "", time: 0 };
    place();
    setActive(next?.value);
    setPopupHost(trigger.current.closest<HTMLElement>('[role="dialog"]') ?? document.body);
  }

  function choose(option: Option) {
    if (option.disabled || (required && !option.value)) return;
    setPopupHost(null);
    setInvalid(false);
    onValueChange(option.value);
    trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !trigger.current?.contains(event.target) && !list.current?.contains(event.target)) {
        setPopupHost(null);
      }
    };
    const handleScroll = (event: Event) => {
      if (!(event.target instanceof Node) || !list.current?.contains(event.target)) place();
    };
    document.addEventListener("pointerdown", handlePointer);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open]);

  useEffect(() => {
    const option = open && list.current?.querySelector<HTMLElement>('[data-active="true"]');
    if (!option || !list.current) return;
    const container = list.current.getBoundingClientRect();
    const rect = option.getBoundingClientRect();
    if (rect.top < container.top) list.current.scrollTop -= container.top - rect.top;
    if (rect.bottom > container.bottom) list.current.scrollTop += rect.bottom - container.bottom;
  }, [active, open]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setPopupHost(null);
      trigger.current?.focus({ preventScroll: true });
      return;
    }
    if (event.key === "Tab") {
      setPopupHost(null);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) reveal();
      else if (focused) choose(focused);
      return;
    }
    const current = focused ? enabled.indexOf(focused) : -1;
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const last = enabled.length - 1;
      const index = event.key === "Home" ? 0 : event.key === "End" ? last
        : event.key === "ArrowDown" ? Math.min(last, current + 1) : Math.max(0, current - 1);
      if (open) setActive(enabled[index]?.value);
      else if (event.key === "Home" || event.key === "End") reveal(enabled[index]);
      else reveal();
      return;
    }
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
    const char = event.key.toLocaleLowerCase();
    const now = Date.now();
    const previous = now - search.current.time < 650 ? search.current.text : "";
    const prefix = previous === char ? char : previous + char;
    const start = previous && previous !== char ? Math.max(0, current) : current + 1;
    const ordered = [...enabled.slice(start), ...enabled.slice(0, start)];
    const match = ordered.find((option) => option.label.toLocaleLowerCase().startsWith(prefix));
    if (!open) reveal(match);
    search.current = { text: prefix, time: now };
    if (open && match) setActive(match.value);
    event.preventDefault();
  }

  return (
    <span className={clsx("relative block min-w-0", className?.includes("w-auto") ? "w-auto" : "w-full", className)}>
      <button ref={trigger} id={triggerId} type="button" role="combobox" disabled={disabled}
        aria-label={ariaLabel} aria-labelledby={labelledBy} aria-describedby={[describedBy, invalidSelection && errorId].filter(Boolean).join(" ") || undefined}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open && focused ? optionId(focused) : undefined}
        aria-required={required} aria-invalid={invalidSelection || undefined}
        className={clsx("flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border bg-card px-3 py-1.5 text-left text-base transition-colors hover:border-brand/40 disabled:cursor-not-allowed disabled:bg-paper disabled:text-faint",
          invalidSelection ? "border-danger" : open ? "border-brand ring-2 ring-brand/20" : "border-line")}
        onClick={() => open ? setPopupHost(null) : reveal()} onKeyDown={onKeyDown}
        onBlur={(event) => { if (event.relatedTarget) setPopupHost(null); }}>
        <span className="min-w-0 truncate">{selected?.label || "Choose an option"}</span>
        <ChevronDown size={17} aria-hidden="true" className={clsx("shrink-0 text-brand transition-transform", open && "rotate-180")} />
      </button>
      <select hidden aria-hidden="true" tabIndex={-1} value={selected?.value ?? ""} required={required} disabled={disabled}
        onChange={(event) => onValueChange(event.currentTarget.value)} onInvalid={(event) => {
          event.preventDefault();
          setInvalid(true);
          const firstInvalid = event.currentTarget.form?.querySelector("input:invalid, select:invalid, textarea:invalid");
          if (firstInvalid === event.currentTarget) trigger.current?.focus();
        }}>
        {!options.some((option) => option.value === "") && <option value="" />}
        {children}
      </select>
      {invalidSelection && <span id={errorId} className="mt-1 block text-xs text-danger" role="alert">Choose an option.</span>}
      {open && createPortal(
        <div ref={list} id={listId} role="listbox" aria-label={ariaLabel} aria-labelledby={labelledBy}
          className="fixed z-[70] overflow-y-auto overscroll-contain rounded-xl border border-line bg-card p-1 shadow-lg"
          style={{ left: position.left, top: position.top, width: position.width, maxHeight: position.maxHeight,
            transform: position.above ? "translateY(-100%)" : undefined }}>
          {groups.map((group, index) => (
            <div key={index} role={group.label ? "group" : undefined} aria-label={group.label}>
              {group.label && <div aria-hidden="true" className="px-3 pb-1 pt-2 text-xs font-bold text-muted">{group.label}</div>}
              {group.options.map((option) => {
                const unavailable = option.disabled || (required && !option.value);
                return (
                  <div key={option.value} id={optionId(option)} role="option" aria-selected={value === option.value}
                    aria-disabled={unavailable || undefined} data-active={focused === option}
                    className={clsx("flex min-h-11 items-center gap-2 rounded-lg px-3 py-1.5 text-sm",
                      unavailable ? "cursor-default text-faint" : "cursor-pointer hover:bg-paper",
                      focused === option && "bg-brand-soft font-semibold text-brand")}
                    onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}>
                    <span className="min-w-0 flex-1 break-words">{option.label}</span>
                    {value === option.value && <Check size={17} aria-hidden="true" className="shrink-0 text-brand" />}
                  </div>
                );
              })}
            </div>
          ))}
        </div>, popupHost,
      )}
    </span>
  );
}
