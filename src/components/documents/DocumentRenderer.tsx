import React from "react";
import {
  BusinessDocumentTemplate,
  DOCUMENT_DESIGN_FAMILIES,
  DocumentDesignFamily,
  DocumentPageFormat,
} from "../../data/businessDocuments";
import { DocumentIdentityContextDto } from "../../services/api";

interface DocumentRendererProps {
  template: BusinessDocumentTemplate;
  values?: Record<string, string>;
  identityContext?: Partial<DocumentIdentityContextDto> | Record<string, any> | null;
  designFamily?: DocumentDesignFamily | string;
  pageFormat?: DocumentPageFormat | string;
  mode?: "thumbnail" | "full";
  watermarked?: boolean;
  documentId?: string;
  approvedAt?: string;
}

export const DocumentRenderer: React.FC<DocumentRendererProps> = ({
  template,
  values = {},
  identityContext,
  designFamily,
  pageFormat,
  mode = "full",
  watermarked = false,
  documentId,
  approvedAt,
}) => {
  const familyId = (designFamily || template.designFamily || "editorial") as DocumentDesignFamily;
  const familyMeta =
    DOCUMENT_DESIGN_FAMILIES.find((f) => f.id === familyId) || DOCUMENT_DESIGN_FAMILIES[0];
  const isDarkSurface = familyId === "expressive";
  const accent =
    (identityContext as any)?.primaryColor && /^#[0-9a-f]{3,8}$/i.test((identityContext as any).primaryColor)
      ? (identityContext as any).primaryColor
      : familyMeta.defaultAccent;
  const displayName = (identityContext as any)?.displayName || "KeedoHub Workspace";
  const tagline = (identityContext as any)?.tagline || template.description;
  const isThumb = mode === "thumbnail";

  const populatedFields = (template.fields || []).slice(0, isThumb ? 3 : 12);

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-black/15 shadow-sm select-none ${
        isThumb ? "p-3.5 text-[10px]" : "p-6 sm:p-8 text-xs"
      }`}
      style={{
        backgroundColor: familyMeta.surfaceTint,
        color: familyMeta.inkColor,
        borderTopWidth: "4px",
        borderTopColor: accent,
      }}
    >
      {watermarked && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
        >
          <span
            className="font-mono font-bold uppercase tracking-[0.28em] -rotate-24 opacity-15"
            style={{
              fontSize: isThumb ? "14px" : "28px",
              color: isDarkSurface ? "#FFFFFF" : "#111827",
            }}
          >
            PREVIEW · WATERMARKED
          </span>
        </div>
      )}

      <div className="relative z-10 space-y-2.5">
        <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-wider opacity-70">
          <span className="truncate">{displayName}</span>
          <span className="shrink-0">{pageFormat || template.pageFormat || "A4"}</span>
        </div>

        <div>
          <h4
            className={`font-bold leading-tight ${isThumb ? "text-xs line-clamp-1" : "text-xl"}`}
            style={{ fontFamily: familyMeta.headingFont }}
          >
            {values.title || values.subject || template.name}
          </h4>
          {!isThumb && (
            <p className="mt-1 opacity-75 text-[11px] leading-relaxed">{tagline}</p>
          )}
        </div>

        <div className={`space-y-2 pt-2 border-t ${isDarkSurface ? "border-white/15" : "border-black/10"}`}>
          {populatedFields.map((field) => {
            const val = values[field.key] || field.placeholder || "";
            return (
              <div key={field.key} className="space-y-0.5">
                <div
                  className="font-mono uppercase tracking-wider font-semibold"
                  style={{ fontSize: isThumb ? "8px" : "10px", color: accent }}
                >
                  {field.label}
                </div>
                <div className={isThumb ? "opacity-75 line-clamp-1" : "opacity-90 whitespace-pre-line leading-relaxed"}>
                  {val || "—"}
                </div>
              </div>
            );
          })}
        </div>

        {!isThumb && (
          <div className={`pt-3 border-t flex items-center justify-between text-[10px] font-mono opacity-65 ${isDarkSurface ? "border-white/15" : "border-black/10"}`}>
            <span>{(identityContext as any)?.email || (identityContext as any)?.website || displayName}</span>
            <span>{documentId ? `Auth ${documentId}${approvedAt ? ` · ${approvedAt.slice(0, 10)}` : ""}` : familyMeta.name}</span>
          </div>
        )}
      </div>
    </div>
  );
};
