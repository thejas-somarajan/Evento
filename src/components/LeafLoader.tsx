import clsx from "clsx";
import { useId } from "react";

const LEAF =
  "M53 6C35 6 14 15 11.5 33.5C10.5 42.5 15 49.5 22 51.5C37 54.5 52.5 42 54.5 24C55.3 16.5 54.6 10.5 53 6Z";
const STEM = "M22 51.5C18.5 53.5 16.5 56.5 18.5 60";
const MIDRIB = "M52 8C42 21 31 35 21 51";
const VEINS = [
  "M46 16C40 14.5 33 15 27 18",
  "M41 23C34 21 25 22.5 19 27",
  "M36 30C29 29 21 31.5 15.5 36.5",
  "M31 37C25 37 19 39.5 14 44",
  "M46 16C48 21 48.5 27 47 32",
  "M41 23C43.5 29 43.5 35 41 40.5",
  "M36 30C38 35 37 41 33.5 45.5",
  "M31 37C32 41 30.5 45 27.5 48.5",
];

/** Golden leaf whose outline and veins trace themselves in, then fade and repeat. */
export function LeafLoader({ className = "size-14" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={clsx("leaf-loader overflow-visible", className)}
    >
      <defs>
        <linearGradient id={`${id}-gold`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#a8741a" />
          <stop offset="0.5" stopColor="#d9a63a" />
          <stop offset="1" stopColor="#f6dc8c" />
        </linearGradient>
      </defs>
      <g
        fill="none"
        stroke={`url(#${id}-gold)`}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          className="leaf-loader-trace"
          pathLength={1}
          strokeWidth={2.6}
          d={LEAF}
        />
        <path
          className="leaf-loader-trace"
          pathLength={1}
          strokeWidth={2.6}
          d={STEM}
        />
        <path
          className="leaf-loader-trace"
          pathLength={1}
          strokeWidth={1.8}
          d={MIDRIB}
        />
        {VEINS.map((d) => (
          <path
            key={d}
            className="leaf-loader-trace"
            pathLength={1}
            strokeWidth={1.3}
            d={d}
          />
        ))}
      </g>
    </svg>
  );
}
