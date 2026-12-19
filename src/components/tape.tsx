"use client";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/**
 * The stânjen tape — Răzeș' one memorable element. A wooden measuring tape with 1 % ticks,
 * numbered every 10 %, filled to `value` (0–100) in spruce; optional notch at `threshold`.
 */
export function Tape({
  value,
  threshold,
  label,
  size = "md",
  className,
  showScale = true,
}: {
  value: number;
  threshold?: number;
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  showScale?: boolean;
}) {
  const t = useT();
  const v = Math.max(0, Math.min(100, value));
  const h = size === "lg" ? "1.875rem" : size === "md" ? "1.375rem" : "0.875rem";
  const met = threshold !== undefined && v >= threshold;
  return (
    <div
      className={cn("w-full select-none", className)}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100) / 100}
      aria-label={label ?? t("Procent")}
    >
      <div
        className="relative overflow-hidden rounded-[0.2857rem] border border-[color-mix(in_oklch,var(--tape-tick),transparent_60%)] bg-tape"
        style={{ height: h }}
      >
        <div className="absolute inset-y-0 left-0 bg-brand motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${v}%` }} />
        <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 10" aria-hidden>
          {Array.from({ length: 99 }, (_, i) => {
            const x = i + 1;
            const major = x % 10 === 0;
            const mid = x % 5 === 0;
            const len = major ? 5.5 : mid ? 3.6 : 2.2;
            return (
              <line
                key={x}
                x1={x}
                x2={x}
                y1={0}
                y2={len}
                stroke={x <= v ? "var(--brand-foreground)" : "var(--tape-tick)"}
                strokeOpacity={x <= v ? 0.55 : major ? 0.9 : 0.55}
                strokeWidth={major ? 1.25 : 0.8}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
        {threshold !== undefined && (
          <div className="absolute inset-y-0" style={{ left: `${threshold}%` }}>
            <div className={cn("h-full w-[0.1429rem] -translate-x-1/2", met ? "bg-brand-foreground" : "bg-warning")} />
          </div>
        )}
      </div>
      {showScale && size !== "sm" && (
        <div className="relative mt-1 h-6 text-xs tabular text-muted-foreground">
          {[0, 20, 40, 60, 80, 100].map((x) => (
            <span key={x} className="absolute" style={{ left: `${x}%`, transform: x === 0 ? "none" : x === 100 ? "translateX(-100%)" : "translateX(-50%)" }}>
              {x}%
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
