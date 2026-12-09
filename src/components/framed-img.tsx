"use client";

import { useState } from "react";
import { frameOf } from "@/lib/label-image";

/**
 * A stored label photo as the app shows it: only the part its frame marks
 * (the frame is in the photo's name, see frameOf). The photo is stored whole
 * once, so moving the frame later never loses anything. `className` sets the
 * height (e.g. h-56); the width follows the frame's shape. Where the frame
 * reaches past the photo (sheetPad) the background shows: white, like the cut.
 */
export function FramedImg({
  src,
  path,
  alt,
  className = "",
  onLoad,
}: {
  src: string;
  path: string | null;
  alt: string;
  className?: string;
  onLoad?: () => void;
}) {
  const frame = frameOf(path);
  const [ratio, setRatio] = useState<number | null>(null);
  if (!frame) {
    // A plain img: the URL is signed and short-lived, next/image would try to cache it.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} onLoad={onLoad} className={`${className} object-contain`} />;
  }
  const w = frame.right - frame.left;
  const h = frame.bottom - frame.top;
  // The frame's shape is known once the photo's own size is: until then it stays hidden.
  return (
    <div className={`${className} relative overflow-hidden bg-white ${ratio ? "" : "invisible"}`} style={{ aspectRatio: ratio ?? 3 / 4 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        onLoad={(e) => {
          const img = e.currentTarget;
          setRatio((img.naturalWidth * w) / (img.naturalHeight * h));
          onLoad?.();
        }}
        className="absolute max-w-none"
        // The photo's own directions (left is its left), so physical sides.
        style={{ width: `${100000 / w}%`, height: `${100000 / h}%`, left: `${(-frame.left * 100) / w}%`, top: `${(-frame.top * 100) / h}%` }}
      />
    </div>
  );
}
