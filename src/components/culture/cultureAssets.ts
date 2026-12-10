import type { CmsBlogPost, CultureCoverImageKey } from "../../types";
import leadReleaseImg from "../../assets/images/culture_lead_release_1796923955139.jpg";
import creativeAutopsyImg from "../../assets/images/culture_creative_autopsy_1796923955510.jpg";
import nextUpImg from "../../assets/images/culture_next_up_1796923956518.jpg";
import creativeFuturesImg from "../../assets/images/culture_creative_futures_1796923957970.jpg";
import brandArchitectureImg from "../../assets/images/culture_brand_architecture_1796923956882.jpg";

export const CULTURE_COVER_ASSETS: Record<
  CultureCoverImageKey,
  { src: string; label: string; caption: string }
> = {
  lead_release: {
    src: leadReleaseImg,
    label: "Release Studio Monograph",
    caption: "Editorial photography: analogue studio & rollout craft",
  },
  creative_autopsy: {
    src: creativeAutopsyImg,
    label: "The Creative Autopsy",
    caption: "Architectural print typography & sleeve dissection",
  },
  next_up: {
    src: nextUpImg,
    label: "Next Up Feature",
    caption: "Independent artist & creative director portrait",
  },
  creative_futures: {
    src: creativeFuturesImg,
    label: "Creative Futures",
    caption: "Contextual creative systems & lighting study",
  },
  brand_architecture: {
    src: brandArchitectureImg,
    label: "Brand Architecture",
    caption: "Identity manual & executive packaging craft",
  },
};

export function resolveCultureCoverImage(
  article: Pick<CmsBlogPost, "coverImageKey" | "coverImageUrl" | "pillar" | "title"> &
    Partial<Pick<CmsBlogPost, "thumbnailSvg">>
): { src: string; alt: string; key: CultureCoverImageKey } {
  let key: CultureCoverImageKey = "lead_release";
  if (article.coverImageKey && article.coverImageKey in CULTURE_COVER_ASSETS) {
    key = article.coverImageKey;
  } else if (article.pillar === "brand" || article.thumbnailSvg === "brand") {
    key = "brand_architecture";
  } else if (article.pillar === "creative_intelligence" || article.thumbnailSvg === "ai") {
    key = "creative_futures";
  } else if (article.thumbnailSvg === "dsp") {
    key = "next_up";
  }
  const asset = CULTURE_COVER_ASSETS[key];
  return {
    src: article.coverImageUrl || asset.src,
    alt: article.title || asset.caption,
    key,
  };
}
