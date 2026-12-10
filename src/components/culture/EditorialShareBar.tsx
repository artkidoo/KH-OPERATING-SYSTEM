import React, { useMemo, useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";

interface EditorialShareBarProps {
  slug: string;
  title: string;
  subtitle?: string;
}

export const EditorialShareBar: React.FC<EditorialShareBarProps> = ({
  slug,
  title,
  subtitle,
}) => {
  const [copied, setCopied] = useState(false);

  const canonicalUrl = useMemo(() => {
    const path = `/journal/${encodeURIComponent(slug)}`;
    if (typeof window === "undefined") return `https://keedohub.com.ng${path}`;
    return `${window.location.origin}${path}`;
  }, [slug]);

  const canNativeShare =
    typeof navigator !== "undefined" && typeof (navigator as any).share === "function";

  const handleCopy = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(canonicalUrl);
      } else if (typeof document !== "undefined") {
        const input = document.createElement("input");
        input.value = canonicalUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await (navigator as any).share({
        title,
        text: subtitle || title,
        url: canonicalUrl,
      });
    } catch {
      // user cancelled native share sheet
    }
  };

  const encodedUrl = encodeURIComponent(canonicalUrl);
  const encodedText = encodeURIComponent(`${title} — KH / CULTURE`);

  const shareLinks = [
    {
      label: "WhatsApp",
      href: `https://wa.me/?text=${encodeURIComponent(`${title} — ${canonicalUrl}`)}`,
    },
    {
      label: "X",
      href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
    },
    {
      label: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    },
    {
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    },
  ];

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Share this editorial feature"
    >
      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--bento-subtle)] mr-1">
        Share
      </span>

      {canNativeShare && (
        <button
          type="button"
          onClick={handleNativeShare}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer transition-colors"
        >
          <Share2 className="w-3 h-3" />
          <span>Share</span>
        </button>
      )}

      <button
        type="button"
        onClick={handleCopy}
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
          copied
            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
            : "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)]"
        }`}
      >
        {copied ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
        <span>{copied ? "Link Copied" : "Copy Link"}</span>
      </button>

      {shareLinks.map((item) => (
        <a
          key={item.label}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors"
        >
          {item.label}
        </a>
      ))}
    </div>
  );
};
