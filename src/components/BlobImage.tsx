"use client";

import { useEffect, useState } from "react";

/** an <img> for a picture that only exists in this browser */
export function BlobImage({
  blob,
  alt,
  className,
  pixelated,
}: {
  blob: Blob;
  alt: string;
  className?: string;
  pixelated?: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  if (!url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      className={className}
      style={pixelated ? { imageRendering: "pixelated" } : undefined}
    />
  );
}
