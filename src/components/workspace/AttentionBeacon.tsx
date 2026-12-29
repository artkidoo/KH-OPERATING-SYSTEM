import React from "react";

export type BeaconTone = "red" | "amber" | "emerald" | "sky";

const TONE_CLASSES: Record<BeaconTone, { ping: string; core: string; glow: string }> = {
  red: {
    ping: "bg-[#FF1E1E]",
    core: "bg-[#FF1E1E]",
    glow: "shadow-[0_0_8px_rgba(255,30,30,0.85)]",
  },
  amber: {
    ping: "bg-amber-400",
    core: "bg-amber-400",
    glow: "shadow-[0_0_8px_rgba(251,191,36,0.85)]",
  },
  emerald: {
    ping: "bg-emerald-400",
    core: "bg-emerald-400",
    glow: "shadow-[0_0_8px_rgba(52,211,153,0.85)]",
  },
  sky: {
    ping: "bg-sky-400",
    core: "bg-sky-400",
    glow: "shadow-[0_0_8px_rgba(56,189,248,0.85)]",
  },
};

/**
 * High-clarity blinking indicator for critical artist tasks, blockers, and pending approvals.
 * Automatically disables animation when the user prefers reduced motion.
 */
export function AttentionBeacon({
  tone = "amber",
  size = "sm",
  ping = true,
  title,
  className = "",
}: {
  tone?: BeaconTone;
  size?: "xs" | "sm" | "md";
  ping?: boolean;
  title?: string;
  className?: string;
}) {
  const palette = TONE_CLASSES[tone];
  const sizeClass =
    size === "xs" ? "h-2 w-2" : size === "md" ? "h-3 w-3" : "h-2.5 w-2.5";

  return (
    <span
      aria-hidden={title ? undefined : true}
      title={title}
      className={`relative inline-flex items-center justify-center shrink-0 overflow-visible ${sizeClass} ${className}`}
    >
      {ping && (
        <span
          className={`pointer-events-none absolute inset-0 rounded-full kh-beacon-halo motion-reduce:animate-none ${palette.ping}`}
        />
      )}
      <span
        className={`relative z-10 inline-flex rounded-full ${sizeClass} ${palette.core} ${palette.glow} ${
          ping ? "kh-beacon-core motion-reduce:animate-none" : ""
        }`}
      />
    </span>
  );
}
