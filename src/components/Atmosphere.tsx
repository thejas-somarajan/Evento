import clsx from "clsx";
import { Sparkles, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function AtmosphereMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={clsx("atmosphere-mark", className)}
    >
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d="M120 118C92 94 90 51 120 12C150 51 148 94 120 118Z"
          fill="currentColor"
          fillOpacity=".35"
          stroke="currentColor"
          strokeWidth="1.5"
          transform={`rotate(${i * 45} 120 120)`}
        />
      ))}
      <path
        d="M120 77C125 106 134 115 163 120C134 125 125 134 120 163C115 134 106 125 77 120C106 115 115 106 120 77Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function CategoryIcon({
  icon: Icon,
  tone,
  className,
}: {
  icon: LucideIcon;
  tone?: "mint" | "violet" | "peach" | "sky";
  className?: string;
}) {
  return (
    <span className={clsx("category-icon", className)} data-category={tone}>
      <Icon size={21} aria-hidden="true" />
    </span>
  );
}

export function PageHero({
  title,
  eyebrow,
  sub,
  action,
  icon: Icon = Sparkles,
  badge,
}: {
  title: string;
  eyebrow?: string;
  sub?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
  badge?: ReactNode;
}) {
  return (
    <section className="page-hero">
      <AtmosphereMark />
      <div className="page-hero-content">
        <span className="hero-badge">
          {badge ?? <Icon size={23} aria-hidden="true" />}
        </span>
        {eyebrow && <p className="hero-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {sub && <p className="hero-subtitle">{sub}</p>}
        {action && <div className="hero-actions">{action}</div>}
      </div>
    </section>
  );
}
