"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/i18n/provider";
import { cropBlob, moveFrame, sheetPad, type FrameGrip, type LabelBox } from "@/lib/label-image";

/**
 * Cutting a label photo again by hand: the whole photo with a frame the user
 * drags (its corners, or the frame itself) around the label. For a photo an
 * AI cut badly (the bottle's shoulder above the label, a label cut off).
 * The frame is in thousandths of the photo, like the AI's label box. It opens
 * on the uncut original (kept beside the photo), so a cut can also grow.
 * The photo sits on a white sheet and the frame may reach into it: a tall
 * label framed with white at its sides fills the fridge thumbnail whole.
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
  /** The photo's size, once it has loaded: it sets the white sheet around it. */
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const pad = size ? sheetPad(size.width, size.height) : { x: 100, y: 100 };
  // The sheet's shape: the photo and its white margin on each side.
  const sheet = size ? (size.width * (1000 + 2 * pad.x)) / (size.height * (1000 + 2 * pad.y)) : 3 / 4;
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
    setFrame(moveFrame(d.from, d.grip, ((e.clientX - d.x) / box.width) * 1000, ((e.clientY - d.y) / box.height) * 1000, pad));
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
      {/* The white sheet: the photo in its middle, white around it (sheetPad). */}
      <div
        className={`relative overflow-hidden bg-white select-none ${size ? "" : "invisible"}`}
        style={{ touchAction: "none", aspectRatio: sheet, width: `min(100%, calc(65dvh * ${sheet}))` }}
      >
        <div
          ref={area}
          className="absolute"
          // The photo's own directions, so physical sides.
          style={{
            left: `${(pad.x / (1000 + 2 * pad.x)) * 100}%`,
            right: `${(pad.x / (1000 + 2 * pad.x)) * 100}%`,
            top: `${(pad.y / (1000 + 2 * pad.y)) * 100}%`,
            bottom: `${(pad.y / (1000 + 2 * pad.y)) * 100}%`,
          }}
        >
          {/* A local copy of the photo (object URL): next/image cannot show it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={t.bottle.photo.alt}
            draggable={false}
            onLoad={(e) => setSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
            className="block size-full"
          />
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
              outline: "1px solid rgb(0 0 0 / 0.6)",
            }}
          />
          {grip("tl", frame.left, frame.top)}
          {grip("tr", frame.right, frame.top)}
          {grip("bl", frame.left, frame.bottom)}
          {grip("br", frame.right, frame.bottom)}
        </div>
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
