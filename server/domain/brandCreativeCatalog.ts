export function normalizeBrandCreativeCollectionInput(input: any, email?: any, existing?: any) {
  return { ...(existing || {}), ...(input || {}) };
}

export function normalizeBrandCreativeTemplateInput(input: any, email?: any, existing?: any) {
  return { ...(existing || {}), ...(input || {}) };
}

export function getBrandCreativeCatalogMetadata() {
  return { total: 0 };
}

export function isCreativeCollectionAvailable(_collection: unknown) {
  return false;
}

export function buildMemberCatalogView(...args: any[]) {
  return {
    collections: [],
    templates: [],
    eyebrow: "Catalog",
    headline: "Releases",
    subheadline: "DSP",
    bodyCopy: "Catalog",
    ctaLabel: "View",
  };
}

export function getBrandCreativeFormatById(...args: any[]) { return null; }
export function hydrateTemplateCopyWithBrandPlan(...args: any[]) {
  return {
    eyebrow: "Catalog",
    headline: "Releases",
    subheadline: "DSP",
    bodyCopy: "Catalog",
    ctaLabel: "View",
  };
}

export const BRAND_CREATIVE_FORMATS = [];
export const DEFAULT_BRAND_CREATIVE_COLLECTIONS = [];
export const DEFAULT_BRAND_CREATIVE_TEMPLATES = [];
export const VALID_FORMAT_IDS = new Set();
export const VALID_TEMPLATE_STATUSES = new Set();
export const VALID_TREATMENT_IDS = new Set();
