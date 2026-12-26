import React from "react";

export type DspPlatformId =
  | "spotify"
  | "apple_music"
  | "youtube_music"
  | "youtube_shorts"
  | "tiktok"
  | "instagram"
  | "deezer"
  | "tidal"
  | "audiomack"
  | "amazon_music";

export interface DspPlatformMeta {
  id: DspPlatformId;
  label: string;
  shortLabel: string;
  brandColor: string;
}

export const DSP_PLATFORM_CATALOG: Record<DspPlatformId, DspPlatformMeta> = {
  spotify: {
    id: "spotify",
    label: "Spotify",
    shortLabel: "Spotify",
    brandColor: "#1DB954",
  },
  apple_music: {
    id: "apple_music",
    label: "Apple Music",
    shortLabel: "Apple Music",
    brandColor: "#FA243C",
  },
  youtube_music: {
    id: "youtube_music",
    label: "YouTube",
    shortLabel: "YouTube",
    brandColor: "#FF0033",
  },
  youtube_shorts: {
    id: "youtube_shorts",
    label: "YT Shorts",
    shortLabel: "YT Shorts",
    brandColor: "#FF0033",
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok",
    shortLabel: "TikTok",
    brandColor: "#25F4EE",
  },
  instagram: {
    id: "instagram",
    label: "Instagram",
    shortLabel: "Instagram",
    brandColor: "#E4405F",
  },
  deezer: {
    id: "deezer",
    label: "Deezer",
    shortLabel: "Deezer",
    brandColor: "#A238FF",
  },
  tidal: {
    id: "tidal",
    label: "Tidal",
    shortLabel: "Tidal",
    brandColor: "#FFFFFF",
  },
  audiomack: {
    id: "audiomack",
    label: "Audiomack",
    shortLabel: "Audiomack",
    brandColor: "#FFA200",
  },
  amazon_music: {
    id: "amazon_music",
    label: "Amazon Music",
    shortLabel: "Amazon",
    brandColor: "#00A8E1",
  },
};

export const STREAMING_DSP_CHOICES: DspPlatformId[] = [
  "spotify",
  "apple_music",
  "youtube_music",
  "deezer",
  "tidal",
  "audiomack",
  "amazon_music",
];

export const SOCIAL_REEL_PLATFORMS: DspPlatformId[] = [
  "tiktok",
  "instagram",
  "youtube_shorts",
];

export function DspPlatformIcon({
  platform,
  className = "w-3.5 h-3.5",
  monochrome = false,
}: {
  platform: DspPlatformId;
  className?: string;
  monochrome?: boolean;
}) {
  const color = monochrome ? "currentColor" : DSP_PLATFORM_CATALOG[platform].brandColor;

  switch (platform) {
    case "spotify":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10.5" fill={monochrome ? "currentColor" : "#1DB954"} />
          <path
            d="M7.2 9.4c3.4-1 7.2-.7 10.1.9M7.9 12.6c2.8-.8 6-.5 8.4.8M8.6 15.6c2.2-.6 4.7-.4 6.6.6"
            fill="none"
            stroke={monochrome ? "#0B0B0E" : "#08080A"}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );
    case "apple_music":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect
            x="2"
            y="2"
            width="20"
            height="20"
            rx="5"
            fill={monochrome ? "currentColor" : "#FA243C"}
          />
          <path
            d="M16 7.4v7.6a2.1 2.1 0 1 1-1.5-2V9.3l-4.5.9v5.9a2.1 2.1 0 1 1-1.5-2V8.6c0-.6.4-1.1 1-1.2l5.6-1.1c.5-.1.9.3.9 1.1Z"
            fill={monochrome ? "#0B0B0E" : "#FFFFFF"}
          />
        </svg>
      );
    case "youtube_music":
    case "youtube_shorts":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect
            x="2"
            y="4.5"
            width="20"
            height="15"
            rx="4.2"
            fill={monochrome ? "currentColor" : "#FF0033"}
          />
          <polygon
            points="10,8.7 16,12 10,15.3"
            fill={monochrome ? "#0B0B0E" : "#FFFFFF"}
          />
        </svg>
      );
    case "tiktok":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M15.8 3.5c.7 1.9 2.1 3.2 4 3.5v2.9a6.8 6.8 0 0 1-4-1.3v5.9a5.2 5.2 0 1 1-5.2-5.2c.4 0 .8 0 1.1.1v3a2.4 2.4 0 1 0 1.3 2.1V3.5h2.8Z"
            fill={monochrome ? "currentColor" : "#FFFFFF"}
          />
          {!monochrome && (
            <path
              d="M14.7 3.5v10.9a2.4 2.4 0 1 1-2.4-2.4"
              fill="none"
              stroke="#25F4EE"
              strokeWidth="1.2"
              opacity="0.85"
            />
          )}
        </svg>
      );
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="5.2"
            fill="none"
            stroke={color}
            strokeWidth="2"
          />
          <circle cx="12" cy="12" r="4" fill="none" stroke={color} strokeWidth="2" />
          <circle cx="17.2" cy="6.8" r="1.2" fill={color} />
        </svg>
      );
    case "deezer":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <g fill={color}>
            <rect x="3" y="16" width="3.4" height="2.6" rx="0.6" />
            <rect x="7.6" y="16" width="3.4" height="2.6" rx="0.6" />
            <rect x="7.6" y="12.4" width="3.4" height="2.6" rx="0.6" />
            <rect x="12.2" y="16" width="3.4" height="2.6" rx="0.6" />
            <rect x="12.2" y="12.4" width="3.4" height="2.6" rx="0.6" />
            <rect x="12.2" y="8.8" width="3.4" height="2.6" rx="0.6" />
            <rect x="16.8" y="16" width="3.4" height="2.6" rx="0.6" />
            <rect x="16.8" y="12.4" width="3.4" height="2.6" rx="0.6" />
            <rect x="16.8" y="8.8" width="3.4" height="2.6" rx="0.6" />
            <rect x="16.8" y="5.2" width="3.4" height="2.6" rx="0.6" />
          </g>
        </svg>
      );
    case "tidal":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <g fill={color}>
            <polygon points="6,7.5 9,10.5 6,13.5 3,10.5" />
            <polygon points="12,7.5 15,10.5 12,13.5 9,10.5" />
            <polygon points="18,7.5 21,10.5 18,13.5 15,10.5" />
            <polygon points="12,13.5 15,16.5 12,19.5 9,16.5" />
          </g>
        </svg>
      );
    case "audiomack":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M3 14.5h1.8l1.4-4.5 1.8 6.5 2.1-9.5 2 10.5 2-8.2 1.8 5.2 1.5-2.6 1.6 2.6H21"
            fill="none"
            stroke={color}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "amazon_music":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect
            x="2.5"
            y="3.5"
            width="19"
            height="17"
            rx="4"
            fill="none"
            stroke={color}
            strokeWidth="1.8"
          />
          <path
            d="M7 14.2c3.2 2.2 6.8 2.2 10 0M15.4 13.6l2-.2-.5 2"
            fill="none"
            stroke={color}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

export function DspPlatformStrip({
  platforms,
  variant = "inline",
  monochrome = false,
  accentColor = "#FF1E1E",
  compact = false,
}: {
  platforms: DspPlatformId[];
  variant?: "inline" | "tiles" | "minimal";
  monochrome?: boolean;
  accentColor?: string;
  compact?: boolean;
}) {
  if (!platforms.length) return null;

  if (variant === "tiles") {
    return (
      <div className={`grid ${platforms.length <= 2 ? "grid-cols-2" : "grid-cols-2"} gap-1.5 w-full`}>
        {platforms.slice(0, 4).map((p) => {
          const meta = DSP_PLATFORM_CATALOG[p];
          return (
            <div
              key={p}
              className={`flex items-center justify-center gap-1.5 rounded-full border bg-black/55 backdrop-blur-sm ${
                compact ? "px-1.5 py-0.5 text-[7.5px]" : "px-2.5 py-1 text-[9.5px]"
              } font-semibold text-white/95 whitespace-nowrap`}
              style={{ borderColor: `${accentColor}66` }}
            >
              <DspPlatformIcon
                platform={p}
                monochrome={monochrome}
                className={compact ? "w-2.5 h-2.5 shrink-0" : "w-3.5 h-3.5 shrink-0"}
              />
              <span className="truncate">{meta.shortLabel}</span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-center ${
        compact ? "gap-x-2 gap-y-1" : "gap-x-3 gap-y-1.5"
      }`}
    >
      {platforms.slice(0, 4).map((p) => {
        const meta = DSP_PLATFORM_CATALOG[p];
        return (
          <span
            key={p}
            className={`inline-flex items-center gap-1 font-semibold text-white/90 whitespace-nowrap ${
              compact ? "text-[7.5px]" : "text-[9.5px]"
            }`}
          >
            <DspPlatformIcon
              platform={p}
              monochrome={monochrome}
              className={compact ? "w-2.5 h-2.5 shrink-0" : "w-3.5 h-3.5 shrink-0"}
            />
            <span>{meta.shortLabel}</span>
          </span>
        );
      })}
    </div>
  );
}
