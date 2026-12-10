import React, { useEffect, useState } from "react";
import { ArrowUpRight, Sparkles, X } from "lucide-react";
import { api } from "../../services/api";
import type {
  NativePromotionAudience,
  NativePromotionCampaign,
  NativePromotionPlacement,
} from "../../types";

const VISITOR_STORAGE_KEY = "keedohub_culture_visitor_key";
const DISMISSED_STORAGE_KEY = "keedohub_promo_dismissed_ids";

export function getCultureVisitorKey(): string {
  if (typeof window === "undefined") return "server";
  try {
    let key = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (!key) {
      key = `vis_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      window.localStorage.setItem(VISITOR_STORAGE_KEY, key);
    }
    return key;
  } catch {
    return "anon_browser";
  }
}

function getLocalDismissedIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DISMISSED_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalDismissedId(campaignId: string) {
  if (typeof window === "undefined") return;
  try {
    const current = new Set(getLocalDismissedIds());
    current.add(campaignId);
    window.localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify([...current]));
  } catch {
    // ignore storage limits
  }
}

interface NativePromotionSlotProps {
  placement: NativePromotionPlacement;
  audience?: NativePromotionAudience;
  workspaceId?: string;
  identityTrack?: "artist" | "brand" | "public";
  surfacePath?: string;
  preloadedCampaign?: NativePromotionCampaign | null;
  compact?: boolean;
  onNavigateTab?: (tab: any, section?: string) => void;
  onNavigateSection?: (section: string) => void;
  onOpenAuth?: (mode: "login" | "signup", defaultIdentity?: "artist" | "brand") => void;
}

export const NativePromotionSlot: React.FC<NativePromotionSlotProps> = ({
  placement,
  audience = "all",
  workspaceId,
  identityTrack = "public",
  surfacePath = "/",
  preloadedCampaign,
  compact = false,
  onNavigateTab,
  onNavigateSection,
  onOpenAuth,
}) => {
  const [campaign, setCampaign] = useState<NativePromotionCampaign | null>(preloadedCampaign || null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    const visitorKey = getCultureVisitorKey();
    const localDismissed = getLocalDismissedIds();

    if (preloadedCampaign) {
      if (localDismissed.includes(preloadedCampaign.id)) {
        setCampaign(null);
      } else {
        setCampaign(preloadedCampaign);
      }
      return;
    }

    api.publicContent
      .getEligiblePromotions({
        placement,
        audience,
        visitorKey,
        limit: 1,
      })
      .then((res) => {
        if (!active) return;
        const first = (res.promotions || []).find((p) => !localDismissed.includes(p.id)) || null;
        setCampaign(first);
      })
      .catch(() => {
        if (active) setCampaign(null);
      });

    return () => {
      active = false;
    };
  }, [placement, audience, preloadedCampaign]);

  useEffect(() => {
    if (!campaign || dismissed || typeof window === "undefined") return;
    const visitorKey = getCultureVisitorKey();
    const dayKey = new Date().toISOString().slice(0, 10);
    const dedupStorageKey = `keedohub_promo_imp_${campaign.id}_${dayKey}`;
    try {
      if (window.localStorage.getItem(dedupStorageKey)) return;
      window.localStorage.setItem(dedupStorageKey, "1");
    } catch {
      // continue best-effort
    }

    api.publicContent
      .recordPromotionEvent({
        campaignId: campaign.id,
        placement,
        eventType: "impression",
        visitorKey,
        workspaceId,
        identityTrack,
        surfacePath,
      })
      .catch(() => {
        // non-blocking telemetry
      });
  }, [campaign?.id, dismissed, placement, workspaceId, identityTrack, surfacePath]);

  if (!campaign || dismissed) return null;

  const handleDismiss = async () => {
    setDismissed(true);
    saveLocalDismissedId(campaign.id);
    const visitorKey = getCultureVisitorKey();
    try {
      await api.publicContent.recordPromotionEvent({
        campaignId: campaign.id,
        placement,
        eventType: "dismiss",
        visitorKey,
        workspaceId,
        identityTrack,
        surfacePath,
      });
    } catch {
      // ignore
    }
  };

  const handleAction = async () => {
    const visitorKey = getCultureVisitorKey();
    try {
      await api.publicContent.recordPromotionEvent({
        campaignId: campaign.id,
        placement,
        eventType: "click",
        visitorKey,
        workspaceId,
        identityTrack,
        surfacePath,
      });
    } catch {
      // ignore
    }

    if (campaign.ctaTargetType === "signup_artist" || campaign.ctaTargetType === "signup_brand") {
      const targetIdentity = campaign.ctaTargetType === "signup_brand" ? "brand" : "artist";
      api.publicContent
        .recordPromotionEvent({
          campaignId: campaign.id,
          placement,
          eventType: "signup",
          visitorKey,
          workspaceId,
          identityTrack: targetIdentity,
          surfacePath,
        })
        .catch(() => {});
      if (onOpenAuth) {
        onOpenAuth("signup", targetIdentity);
      } else if (onNavigateTab) {
        onNavigateTab(targetIdentity === "brand" ? "for-businesses" : "for-artists");
      }
      return;
    }

    if (campaign.ctaTargetType === "membership") {
      api.publicContent
        .recordPromotionEvent({
          campaignId: campaign.id,
          placement,
          eventType: "workspace_action",
          visitorKey,
          workspaceId,
          identityTrack,
          surfacePath,
        })
        .catch(() => {});
      if (onNavigateSection) {
        onNavigateSection("membership");
      } else if (onNavigateTab) {
        onNavigateTab("membership");
      }
      return;
    }

    if (campaign.ctaTargetType === "workspace_tab") {
      api.publicContent
        .recordPromotionEvent({
          campaignId: campaign.id,
          placement,
          eventType: "workspace_action",
          visitorKey,
          workspaceId,
          identityTrack,
          surfacePath,
        })
        .catch(() => {});
      const target = campaign.ctaTargetValue || "creative-department";
      if (onNavigateSection) {
        onNavigateSection(target);
      } else if (onNavigateTab) {
        onNavigateTab("command-center", target);
      }
      return;
    }

    if (campaign.ctaTargetType === "external_safe" && campaign.ctaTargetValue) {
      if (campaign.ctaTargetValue.startsWith("/")) {
        if (onNavigateTab) {
          onNavigateTab(campaign.ctaTargetValue.replace(/^\//, ""));
        }
      } else if (/^https?:\/\//i.test(campaign.ctaTargetValue)) {
        const anchor = document.createElement("a");
        anchor.href = campaign.ctaTargetValue;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.click();
      }
    }
  };

  return (
    <aside
      aria-label={`${campaign.disclosureLabel || "KeedoHub Feature"}: ${campaign.headline}`}
      className={`relative border border-[var(--accent-border)] bg-[var(--bento-card)] ${
        compact ? "rounded-xl p-4" : "rounded-2xl p-5 sm:p-6"
      } text-left transition-colors`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.16em]">
            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--accent-pill-text)]">
              <Sparkles className="w-3 h-3" />
              {campaign.disclosureLabel || "KeedoHub Feature"}
            </span>
            <span className="text-[var(--bento-subtle)]">·</span>
            <span className="text-[var(--bento-muted)]">{campaign.eyebrow}</span>
          </div>

          <h4
            className={`font-['Space_Grotesk'] font-bold text-[var(--bento-text)] leading-snug ${
              compact ? "text-sm sm:text-base" : "text-base sm:text-xl"
            }`}
          >
            {campaign.headline}
          </h4>

          {campaign.description && (
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
              {campaign.description}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss promotion"
          title="Dismiss this recommendation"
          className="p-1.5 rounded-lg border border-[var(--bento-border)] text-[var(--bento-subtle)] hover:text-[var(--bento-text)] hover:border-[var(--bento-muted)] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-4 pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
          First-Party KeedoHub Ecosystem
        </span>
        <button
          type="button"
          onClick={handleAction}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs tracking-wide hover:opacity-95 transition-opacity cursor-pointer"
        >
          <span>{campaign.ctaLabel}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
};
