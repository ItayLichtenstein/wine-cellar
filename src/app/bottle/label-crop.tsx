"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/i18n/provider";
import { cropBlob, moveFrame, type FrameGrip, type LabelBox } from "@/lib/label-image";

/**
 * Cutting a label photo again by hand: the whole photo with a frame the user
 * drags (its corners, or the frame itself) around the label. For a photo an
 * AI cut badly (the bottle's shoulder above the label, a label cut off).
 * The frame is in thousandths of the photo, like the AI's label box. It opens
 * on the uncut original (kept beside the photo), so a cut can also grow.
 */
export function LabelCrop({
  image,
  initial,
  onCancel,
  onSave,
}: {
  /** The whole photo: the uncut original when there is one, so the frame can grow past the current cut. */
  image: Blob;
  /** Where the current cut sits in it; null shows a frame around almost all of it. */
  initial: LabelBox | null;
  onCancel: () => void;
  onSave: (cut: Blob, frame: LabelBox) => Promise<void>;
}) {
  const t = useT();
  const [src] = useState(() => URL.createObjectURL(image));
  const [frame, setFrame] = useState<LabelBox>(initial ?? { left: 30, top: 30, right: 970, bottom: 970 });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ grip: FrameGrip; x: number; y: number; from: LabelBox } | null>(null);

  useEffect(() => () => URL.revokeObjectURL(src), [src]);
  useEffect(() => {
    // Escape closes only the editor, not the bottle card under it (capture runs first).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (!busy) onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [busy, onCancel]);

  function start(grip: FrameGrip, e: React.PointerEvent) {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { grip, x: e.clientX, y: e.clientY, from: frame };
  }
  function move(e: React.PointerEvent) {
    const d = drag.current;
    const box = area.current?.getBoundingClientRect();
    if (!d || !box) return;
    setFrame(moveFrame(d.from, d.grip, ((e.clientX - d.x) / box.width) * 1000, ((e.clientY - d.y) / box.height) * 1000));
  }
  const stop = () => (drag.current = null);

  async function save() {
    setBusy(true);
    setFailed(false);
    try {
      await onSave(await cropBlob(image, frame), frame);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  // Positions are in the photo's own directions (left is the photo's left), so physical, not logical, sides.
  const grip = (g: Exclude<FrameGrip, "move">, x: number, y: number) => (
    <span
      key={g}
      data-grip={g}
      onPointerDown={(e) => start(g, e)}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      className="absolute size-9 -translate-x-1/2 -translate-y-1/2 touch-none"
      style={{ left: `${x / 10}%`, top: `${y / 10}%` }}
    >
      <span className="absolute inset-2 rounded-full border-2 border-white bg-black/40" />
    </span>
  );

  // On the page itself, not inside the bottle card: the card's pull-down gesture
  // must not see these drags, and the card's moving panel would shift "fixed".
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t.bottle.photo.edit} className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-black/90 p-4 text-white">
      <p className="text-center text-sm">{t.bottle.photo.editHint}</p>
      <div ref={area} className="relative overflow-hidden select-none" style={{ touchAction: "none" }}>
        {/* A local copy of the photo (object URL): next/image cannot show it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={t.bottle.photo.alt} draggable={false} className="block max-h-[65dvh] max-w-full object-contain" />
        <div
          data-frame
          onPointerDown={(e) => start("move", e)}
          onPointerMove={move}
          onPointerUp={stop}
          onPointerCancel={stop}
          className="absolute cursor-move border-2 border-white touch-none"
          style={{
            left: `${frame.left / 10}%`,
            top: `${frame.top / 10}%`,
            width: `${(frame.right - frame.left) / 10}%`,
            height: `${(frame.bottom - frame.top) / 10}%`,
            boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.55)",
          }}
        />
        {grip("tl", frame.left, frame.top)}
        {grip("tr", frame.right, frame.top)}
        {grip("bl", frame.left, frame.bottom)}
        {grip("br", frame.right, frame.bottom)}
      </div>
      {failed && (
        <p role="alert" className="text-sm text-red-300">
          {t.bottle.photo.failed}
        </p>
      )}
      <div className="flex items-center gap-6">
        <button type="button" disabled={busy} onClick={save} className="rounded-full bg-white px-5 py-2 text-sm font-medium text-black">
          {busy ? t.bottle.photo.uploading : t.bottle.photo.editSave}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className="rounded-full border border-white/50 px-5 py-2 text-sm">
          {t.bottle.photo.cancel}
        </button>
      </div>
    </div>,
    document.body,
  );
}
