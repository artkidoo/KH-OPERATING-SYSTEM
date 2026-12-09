import React from "react";
import {
  BrandRoomBrandKit,
  BrandRoomContactTreatmentId,
  BrandRoomFormatMeta,
  BrandRoomIllustrationId,
  BrandRoomLayoutId,
  BrandRoomPaletteMeta,
} from "../../types";
import {
  ArtboardBrandIdentity,
  downloadArtboardJpeg,
  downloadArtboardPdf,
  downloadArtboardPng,
  downloadArtboardSvg,
  NeutralArtboard,
  NeutralArtboardSpec,
  renderArtboardToCanvas,
  wrapArtboardTextLines,
  buildNeutralArtboardSvgMarkup,
} from "../../utils/creativeArtboardEngine";

export interface BrandRoomRenderSpec {
  eyebrow: string;
  headline: string;
  subheadline: string;
  bodyCopy: string;
  ctaLabel: string;
  layoutId: BrandRoomLayoutId;
  illustrationId?: BrandRoomIllustrationId;
  contactTreatment?: BrandRoomContactTreatmentId;
  categoryLabel?: string;
}

const DEFAULT_KEEDO_IDENTITY = (brandKit?: BrandRoomBrandKit): ArtboardBrandIdentity => ({
  mode: "keedohub_brand_room",
  brandName: brandKit?.brandName || "KEEDOHUB",
  tagline: brandKit?.tagline || "Creative Infrastructure for Artists & Businesses",
  logoUrl: brandKit?.customLogoUrl,
  website: brandKit?.websiteUrl || "https://keedohub.com.ng",
  market: brandKit?.location || "Lagos, Nigeria",
  keedoBrandKit: brandKit,
});

function toNeutralSpec(spec: BrandRoomRenderSpec): NeutralArtboardSpec {
  return {
    eyebrow: spec.eyebrow,
    headline: spec.headline,
    subheadline: spec.subheadline,
    bodyCopy: spec.bodyCopy,
    ctaLabel: spec.ctaLabel,
    layoutId: spec.layoutId,
    illustrationId: spec.illustrationId,
    contactTreatment: spec.contactTreatment,
    categoryLabel: spec.categoryLabel,
    treatmentIds: ["clean"],
    showLogo: true,
    showFooter: spec.contactTreatment !== "none",
  };
}

export function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  return wrapArtboardTextLines(text, maxCharsPerLine, maxLines);
}

export const BrandRoomArtboard: React.FC<{
  spec: BrandRoomRenderSpec;
  format: BrandRoomFormatMeta;
  palette: BrandRoomPaletteMeta;
  brandKit?: BrandRoomBrandKit;
  showGuides?: boolean;
  className?: string;
}> = ({ spec, format, palette, brandKit, showGuides = false, className = "" }) => {
  return (
    <NeutralArtboard
      spec={toNeutralSpec(spec)}
      format={format}
      palette={palette}
      identity={DEFAULT_KEEDO_IDENTITY(brandKit)}
      showGuides={showGuides}
      className={className}
    />
  );
};

export function buildBrandRoomSvgMarkup(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta,
  brandKit?: BrandRoomBrandKit
): string {
  return buildNeutralArtboardSvgMarkup(
    toNeutralSpec(spec),
    format,
    palette,
    DEFAULT_KEEDO_IDENTITY(brandKit)
  );
}

export async function renderBrandRoomToCanvas(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta,
  brandKit?: BrandRoomBrandKit
): Promise<HTMLCanvasElement> {
  return renderArtboardToCanvas(
    toNeutralSpec(spec),
    format,
    palette,
    DEFAULT_KEEDO_IDENTITY(brandKit)
  );
}

export async function downloadBrandRoomPng(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta,
  title: string,
  brandKit?: BrandRoomBrandKit
) {
  return downloadArtboardPng(
    toNeutralSpec(spec),
    format,
    palette,
    title,
    DEFAULT_KEEDO_IDENTITY(brandKit)
  );
}

export async function downloadBrandRoomJpeg(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta,
  title: string,
  brandKit?: BrandRoomBrandKit
) {
  return downloadArtboardJpeg(
    toNeutralSpec(spec),
    format,
    palette,
    title,
    DEFAULT_KEEDO_IDENTITY(brandKit)
  );
}

export function downloadBrandRoomSvg(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta,
  title: string,
  brandKit?: BrandRoomBrandKit
) {
  return downloadArtboardSvg(
    toNeutralSpec(spec),
    format,
    palette,
    title,
    DEFAULT_KEEDO_IDENTITY(brandKit)
  );
}

export async function downloadBrandRoomPdf(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta,
  title: string,
  brandKit?: BrandRoomBrandKit
) {
  return downloadArtboardPdf(
    toNeutralSpec(spec),
    format,
    palette,
    title,
    DEFAULT_KEEDO_IDENTITY(brandKit)
  );
}
