import type { BrandCreativeCatalogItemView, BrandCreativeFormatId, BrandCreativeProject } from "../types";

export function getProjectSupportedFormats(
  project: BrandCreativeProject | null,
  template: BrandCreativeCatalogItemView | null,
  fallback: BrandCreativeFormatId
): BrandCreativeFormatId[] {
  return project?.templateCapabilities?.supportedFormats || template?.supportedFormats || [fallback];
}
