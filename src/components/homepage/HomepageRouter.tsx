import React, { useEffect, useState } from "react";
import {
  ActiveTab,
  HomepageVariantConfig,
  HomepageVariantId,
  PublicHomepageBundle,
} from "../../types";
import { api } from "../../services/api";
import { HeroStudioOS } from "../HeroStudioOS";
import { HomepageSkeleton } from "../skeletons/ModuleSkeletons";
import { lazyWithRetry } from "../../utils/lazyWithRetry";

const HomepageCinematicInfrastructure = lazyWithRetry(() =>
  import("./HomepageCinematicInfrastructure").then((m) => ({
    default: m.HomepageCinematicInfrastructure,
  }))
);

const HomepageExperimentalCulture = lazyWithRetry(() =>
  import("./HomepageExperimentalCulture").then((m) => ({
    default: m.HomepageExperimentalCulture,
  }))
);

export interface HomepageRouterProps {
  setActiveTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist" | "brand") => void;
  openSignup: (identity: "artist" | "brand", destination?: "membership") => void;
  previewVariantId?: HomepageVariantId;
  previewConfigOverride?: HomepageVariantConfig;
  previewBundle?: PublicHomepageBundle | null;
}

const HOMEPAGE_CACHE_KEY = "kh_public_homepage_v2";

function readCachedHomepage(): PublicHomepageBundle | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(HOMEPAGE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts?: number; data?: PublicHomepageBundle };
    if (!parsed?.data || Date.now() - Number(parsed.ts || 0) > 10 * 60 * 1000) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCachedHomepage(data: PublicHomepageBundle): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(HOMEPAGE_CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // storage unavailable
  }
}

export const HomepageRouter: React.FC<HomepageRouterProps> = ({
  setActiveTab,
  openBriefModal,
  openSignup,
  previewVariantId,
  previewConfigOverride,
  previewBundle,
}) => {
  const initialCached = !previewBundle ? readCachedHomepage() : null;
  const [bundle, setBundle] = useState<PublicHomepageBundle | null>(
    previewBundle ?? initialCached ?? null
  );
  const [loading, setLoading] = useState<boolean>(!previewBundle && !initialCached);

  useEffect(() => {
    if (previewBundle) {
      setBundle(previewBundle);
      setLoading(false);
      return;
    }

    let active = true;

    const loadHomepage = (showLoader: boolean) => {
      if (showLoader) setLoading(true);
      api.publicContent
        .getHomepage()
        .then((res) => {
          if (!active) return;
          setBundle(res);
          writeCachedHomepage(res);
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setLoading(false);
        });
    };

    loadHomepage(!bundle);

    const onUpdated = () => {
      loadHomepage(false);
    };
    window.addEventListener("keedohub:homepage-updated", onUpdated);

    return () => {
      active = false;
      window.removeEventListener("keedohub:homepage-updated", onUpdated);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewBundle]);

  if (!previewBundle && loading && !bundle) {
    return <HomepageSkeleton />;
  }

  const effectiveVariantId: HomepageVariantId =
    previewVariantId || bundle?.activeVariantId || "studio_os_classic";

  const effectiveConfig: HomepageVariantConfig | undefined =
    previewConfigOverride || bundle?.variantConfig;

  const sharedContent = bundle?.sharedContent;

  if (effectiveVariantId === "cinematic_infrastructure" && effectiveConfig) {
    return (
      <React.Suspense fallback={<HomepageSkeleton />}>
        <HomepageCinematicInfrastructure
          variantConfig={effectiveConfig}
          sharedContent={sharedContent}
          setActiveTab={setActiveTab}
          openBriefModal={openBriefModal}
          openSignup={openSignup}
        />
      </React.Suspense>
    );
  }

  if (effectiveVariantId === "experimental_culture" && effectiveConfig) {
    return (
      <React.Suspense fallback={<HomepageSkeleton />}>
        <HomepageExperimentalCulture
          variantConfig={effectiveConfig}
          sharedContent={sharedContent}
          setActiveTab={setActiveTab}
          openBriefModal={openBriefModal}
          openSignup={openSignup}
        />
      </React.Suspense>
    );
  }

  return (
    <HeroStudioOS
      variantConfig={effectiveConfig}
      sharedContent={sharedContent}
      setActiveTab={setActiveTab}
      openBriefModal={openBriefModal}
      openSignup={openSignup}
    />
  );
};
