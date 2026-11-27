import clsx from "clsx";

export const Logo = ({
  className = "size-9",
  alt = "",
}: {
  className?: string;
  alt?: string;
}) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    src="/golden-leaf-logo.png"
    alt={alt}
    width={36}
    height={36}
    className={clsx("shrink-0 object-contain", className)}
  />
);

export const Brand = ({ dark }: { dark?: boolean }) => (
  <span className="flex items-center gap-2.5">
    <Logo />
    <span className="leading-tight">
      <span
        className={clsx(
          "block whitespace-nowrap text-lg font-semibold tracking-tight",
          dark ? "text-white" : "text-ink",
        )}
      >
        Golden Leaf
      </span>
    </span>
  </span>
);
