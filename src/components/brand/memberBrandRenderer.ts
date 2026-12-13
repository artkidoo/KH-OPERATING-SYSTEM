import {
  BrandBusinessMomentView,
  BrandCreativeFormatMeta,
  BrandCreativePaletteVariantId,
  BrandCreativePlan,
  BrandDesignTokenSnapshot,
  MemberBrandCreativeDesignState,
  ProductService,
} from "../../types";
import {
  ArtboardBrandIdentity,
  deriveMemberBrandPalettes,
  NeutralArtboardPalette,
  NeutralArtboardSpec,
} from "../../utils/creativeArtboardEngine";

export function buildMemberArtboardIdentity(
  plan?: Partial<BrandCreativePlan> | null,
  fallbackTokens?: Partial<BrandDesignTokenSnapshot>
): ArtboardBrandIdentity {
  const tokens = plan?.designTokens || fallbackTokens;
  const brandName = (
    plan?.brandProfile?.brandName ||
    tokens?.brandName ||
    "Brand Workspace"
  ).trim();
  const tagline = (plan?.brandProfile?.tagline || tokens?.tagline || "").trim();
  const market = (
    plan?.brandProfile?.geographicMarket ||
    tokens?.geographicMarket ||
    ""
  ).trim();

  return {
    mode: "member_brand",
    brandName,
    tagline,
    logoUrl: tokens?.logoUrl,
    headingFont: tokens?.headingFont,
    bodyFont: tokens?.bodyFont,
    primaryColor: tokens?.primaryColor,
    secondaryColor: tokens?.secondaryColor,
    accentColor: tokens?.accentColor,
    market,
  };
}

export function resolveMemberPalette(
  variant: BrandCreativePaletteVariantId,
  tokens?: Partial<BrandDesignTokenSnapshot>
): NeutralArtboardPalette {
  const all = deriveMemberBrandPalettes(tokens);
  return all[variant] || all.brand_dark;
}

export function resolveMemberFooterContact(
  identity: ArtboardBrandIdentity,
  plan?: Partial<BrandCreativePlan> | null
): { leftText: string; rightText: string } {
  const brandUpper = (identity.brandName || "BRAND").toUpperCase();
  const industry = plan?.brandProfile?.industryLabel || "Brand Studio";
  const market = identity.market || plan?.brandProfile?.geographicMarket || "";

  const leftText = identity.tagline
    ? `${brandUpper} · ${identity.tagline}`
    : `${brandUpper} · ${industry.toUpperCase()}`;
  const rightText = market || industry.toUpperCase();

  return {
    leftText: leftText.slice(0, 68),
    rightText: rightText.slice(0, 36),
  };
}

export function buildMemberSpecStrip(
  plan?: Partial<BrandCreativePlan> | null,
  linkedProduct?: ProductService | null,
  categoryLabel?: string,
  linkedMoment?: BrandBusinessMomentView | null
): Array<{ k: string; v: string }> {
  const brandName = plan?.brandProfile?.brandName || "Brand Edition";
  const market = plan?.brandProfile?.geographicMarket || "Core Market";
  const secondKey = linkedMoment && !linkedProduct ? "MOMENT" : "OFFER";
  const secondValue =
    linkedProduct?.name ||
    linkedMoment?.title ||
    plan?.brandProfile?.industryLabel ||
    categoryLabel ||
    "Brand Release";
  const thirdKey = linkedProduct && linkedMoment ? "MOMENT" : "REGION";
  const thirdValue =
    linkedProduct && linkedMoment ? linkedMoment.title : market;

  return [
    { k: "BRAND", v: brandName.slice(0, 20) },
    { k: secondKey, v: secondValue.slice(0, 22) },
    { k: thirdKey, v: thirdValue.slice(0, 20) },
  ];
}

export function buildMemberArtboardConfig(params: {
  design: MemberBrandCreativeDesignState;
  format: BrandCreativeFormatMeta;
  plan?: Partial<BrandCreativePlan> | null;
  fallbackTokens?: Partial<BrandDesignTokenSnapshot>;
  linkedProduct?: ProductService | null;
  linkedMoment?: BrandBusinessMomentView | null;
}): {
  spec: NeutralArtboardSpec;
  format: BrandCreativeFormatMeta;
  palette: NeutralArtboardPalette;
  identity: ArtboardBrandIdentity;
  allPalettes: Record<BrandCreativePaletteVariantId, NeutralArtboardPalette>;
} {
  const tokens = params.plan?.designTokens || params.fallbackTokens;
  const identity = buildMemberArtboardIdentity(params.plan, fallbackSafeTokens(tokens));
  const allPalettes = deriveMemberBrandPalettes(tokens);
  const palette = allPalettes[params.design.paletteVariant] || allPalettes.brand_dark;
  const footer = resolveMemberFooterContact(identity, params.plan);

  const spec: NeutralArtboardSpec = {
    eyebrow: params.design.eyebrow || `${identity.brandName.toUpperCase()} · CAMPAIGN`,
    headline: params.design.headline || identity.tagline || identity.brandName,
    subheadline: params.design.subheadline || "",
    bodyCopy: params.design.bodyCopy || "",
    ctaLabel: params.design.ctaLabel || "Explore Offer",
    layoutId: params.design.layoutId || "split_showcase",
    illustrationId: params.design.illustrationId || "brand_identity_architecture",
    categoryLabel: params.design.categoryLabel || "CAMPAIGN",
    imageUrl: params.design.imageUrl,
    treatmentIds:
      params.design.treatmentIds && params.design.treatmentIds.length > 0
        ? params.design.treatmentIds
        : ["clean"],
    showLogo: params.design.showLogo !== false,
    showFooter: params.design.showFooterContact !== false,
    footerLeftText: footer.leftText,
    footerRightText: footer.rightText,
    specCells: buildMemberSpecStrip(
      params.plan,
      params.linkedProduct,
      params.design.categoryLabel,
      params.linkedMoment
    ),
  };

  return {
    spec,
    format: params.format,
    palette,
    identity,
    allPalettes,
  };
}

function fallbackSafeTokens(
  tokens?: Partial<BrandDesignTokenSnapshot>
): Partial<BrandDesignTokenSnapshot> {
  return tokens || {};
}
