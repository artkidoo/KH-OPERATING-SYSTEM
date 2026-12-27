/**
 * Shared prompt-injection defense utilities for KeedoHub server-side AI modules.
 * Isolates untrusted artist, user, editorial, or external text inside explicit XML-style
 * boundaries and neutralizes tag-breakout attempts and control characters.
 */

export function sanitizeUntrustedPromptText(
  raw: unknown,
  maxLength = 1500
): string {
  const str = String(raw ?? "")
    // Strip ASCII control characters except tab/newline
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    // Neutralize any XML/delimiter close tags that attempt to escape data blocks
    .replace(/<\/?\s*(artist_context|untrusted_source|editorial_input|system_instruction|prompt|context|user_data)\b[^>]*>/gi, "[redacted_tag]")
    .trim();
  if (str.length <= maxLength) return str;
  return `${str.slice(0, maxLength - 3)}...`;
}

export function wrapUntrustedPromptBlock(
  tagName: "artist_context" | "untrusted_source" | "editorial_input",
  payload: Record<string, unknown> | string
): string {
  const serialized =
    typeof payload === "string"
      ? sanitizeUntrustedPromptText(payload, 4000)
      : JSON.stringify(payload, (_k, v) =>
          typeof v === "string" ? sanitizeUntrustedPromptText(v, 1000) : v
        );
  return `<${tagName}>\n${serialized}\n</${tagName}>`;
}
