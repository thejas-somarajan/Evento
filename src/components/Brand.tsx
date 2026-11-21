import clsx from "clsx";

export const Logo = ({ className = "size-9" }: { className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/icon.svg" alt="" className={clsx("shrink-0", className)} />
);

export const Brand = ({ dark, tag }: { dark?: boolean; tag?: boolean }) => (
  <span className="flex items-center gap-2.5">
    <Logo />
    <span className="leading-tight">
      <span
        className={clsx(
          "block text-lg font-extrabold tracking-tight",
          dark ? "text-white" : "text-ink",
        )}
      >
        Evento
      </span>
      {tag && (
        <span
          className={clsx(
            "block text-xs",
            dark ? "text-white/60" : "text-muted",
          )}
        >
          Kaifan Group
        </span>
      )}
    </span>
  </span>
);
