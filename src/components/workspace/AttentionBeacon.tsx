import React from "react";

export type BeaconTone = "red" | "amber" | "emerald" | "sky";

const TONE_CLASSES: Record<BeaconTone, { ping: string; core: string }> = {
  red: { ping: "bg-[#FF1E1E]", core: "bg-[#FF1E1E]" },
  amber: { ping: "bg-amber-400", core: "bg-amber-400" },
  emerald: { ping: "bg-emerald-400", core: "bg-emerald-400" },
  sky: { ping: "bg-sky-400", core: "bg-sky-400" },
};

/**
 * Subtle animated ping indicator for statuses and actions that need the artist's attention.
 * Automatically disables animation when the user prefers reduced motion.
 */
export function AttentionBeacon({
  tone = "amber",
  size = "sm",
  ping = true,
  className = "",
}: {
  tone?: BeaconTone;
  size?: "xs" | "sm" | "md";
  ping?: boolean;
  className?: string;
}) {
  const palette = TONE_CLASSES[tone];
  const sizeClass =
    size === "xs" ? "h-1.5 w-1.5" : size === "md" ? "h-2.5 w-2.5" : "h-2 w-2";

  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 ${sizeClass} ${className}`}
    >
      {ping && (
        <span
          className={`absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping motion-reduce:animate-none ${palette.ping}`}
        />
      )}
      <span
        className={`relative inline-flex rounded-full ${sizeClass} ${palette.core}`}
      />
    </span>
  );
}
