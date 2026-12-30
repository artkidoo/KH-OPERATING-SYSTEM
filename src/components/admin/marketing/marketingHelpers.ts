import type {
  MarketingContentStatus,
  MarketingDesignFamilyId,
  MarketingEditorialFranchise,
  MarketingPlatformFormat,
} from "../../../types";

export const STATUS_LABEL: Record<MarketingContentStatus, string> = {
  idea: "Idea",
  draft: "Draft",
  in_review: "In Review",
  approved: "Approved",
  scheduled: "Scheduled",
  published: "Published",
  archived: "Archived",
};

export const STATUS_DOT_CLASS: Record<MarketingContentStatus, string> = {
  idea: "bg-neutral-400",
  draft: "bg-amber-400",
  in_review: "bg-sky-400",
  approved: "bg-emerald-500",
  scheduled: "bg-[#FF1E1E]",
  published: "bg-emerald-600",
  archived: "bg-neutral-500/60",
};

export const STATUS_TEXT_CLASS: Record<MarketingContentStatus, string> = {
  idea: "text-theme-muted",
  draft: "text-amber-500 dark:text-amber-400",
  in_review: "text-sky-600 dark:text-sky-400",
  approved: "text-emerald-600 dark:text-emerald-400",
  scheduled: "text-[#FF1E1E]",
  published: "text-emerald-700 dark:text-emerald-300",
  archived: "text-theme-muted opacity-70",
};

export const FRANCHISE_SHORT: Record<MarketingEditorialFranchise, string> = {
  monday_wisdom: "Mon · Wisdom",
  tuesday_artist_calling: "Tue · Calling",
  wednesday_inside_keedohub: "Wed · Inside KH",
  thursday_creative_file: "Thu · File",
  friday_spotlight: "Fri · Spotlight",
  weekend_special: "Weekend",
};

export const FAMILY_CODE: Record<MarketingDesignFamilyId, string> = {
  culture_editorial: "Family A · Editorial",
  underground_raw: "Family B · Underground",
  future_technology: "Family C · Tech",
  cinematic_human: "Family D · Cinematic",
  experimental_play: "Family E · Experimental",
};

export const FORMAT_SHORT: Record<MarketingPlatformFormat, string> = {
  fb_feed_1x1: "FB 1:1",
  ig_feed_4x5: "IG 4:5",
  ig_story_9x16: "Story 9:16",
  whatsapp_status_9x16: "WhatsApp 9:16",
  ig_carousel_4x5: "Carousel 4:5",
  general_landscape_16x9: "Wide 16:9",
};

export const ALL_FORMAT_ORDER: MarketingPlatformFormat[] = [
  "fb_feed_1x1",
  "ig_feed_4x5",
  "ig_story_9x16",
  "whatsapp_status_9x16",
  "ig_carousel_4x5",
  "general_landscape_16x9",
];

export const LOCKED_FORMAT_ORDER = ALL_FORMAT_ORDER;

export const OBJECTIVE_LABEL: Record<string, string> = {
  awareness: "Awareness",
  education: "Education",
  engagement: "Engagement",
  community: "Community",
  trust: "Trust",
  product_discovery: "Product Discovery",
  conversion: "Conversion",
};

export function formatShortDate(isoDate?: string): string {
  if (!isoDate) return "Unscheduled";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getMondayOfWeek(ref: Date): Date {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function addDays(ref: Date, delta: number): Date {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  d.setDate(d.getDate() + delta);
  return d;
}
