import React, { useEffect, useRef, useState } from "react";
import { ImageOff } from "lucide-react";

export interface SmartLazyImageProps {
  src: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  rootMargin?: string;
  placeholderClassName?: string;
  fallback?: React.ReactNode;
  style?: React.CSSProperties;
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
  onError?: () => void;
}

/**
 * Data-saving image component:
 * - Defers off-screen downloads via IntersectionObserver + native loading="lazy".
 * - Uses async decoding to avoid blocking mobile main thread.
 * - Renders a lightweight shimmer placeholder to prevent layout shift.
 */
export const SmartLazyImage: React.FC<SmartLazyImageProps> = ({
  src,
  alt,
  className = "w-full h-full object-cover",
  width,
  height,
  priority = false,
  rootMargin = "240px",
  placeholderClassName = "bg-[#141418]",
  fallback,
  style,
  referrerPolicy = "no-referrer",
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(priority);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  useEffect(() => {
    if (priority || inView) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [priority, inView, rootMargin]);

  if (!src || failed) {
    return (
      <div
        ref={containerRef}
        className={`w-full h-full flex items-center justify-center ${placeholderClassName} text-zinc-500`}
        role="img"
        aria-label={alt}
      >
        {fallback || <ImageOff className="w-5 h-5" />}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative w-full h-full overflow-hidden ${placeholderClassName}`}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-white/[0.04] animate-pulse motion-reduce:animate-none"
        />
      )}
      {inView && (
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy={referrerPolicy}
          style={style}
          onLoad={() => setLoaded(true)}
          onError={() => {
            setFailed(true);
            onError?.();
          }}
          className={`${className} transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
};
