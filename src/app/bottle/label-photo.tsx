"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/provider";
import { ACCEPTED_TYPES, LABEL_BUCKET, cutPath, frameOf, labelPath, makeThumb, originalOf, reencode, type LabelBox } from "@/lib/label-image";
import { createClient } from "@/lib/supabase/client";
import { LabelCrop } from "./label-crop";

/**
 * The wine's label photo on the bottle card: show it, take, replace or delete it.
 * The bucket is private, so the image is shown through a signed URL that
 * expires after an hour (useless if it leaks later).
 */
export function LabelPhoto({
  wineId,
  cellarId,
  path,
  canEdit,
  initialUrl = null,
  thumb: initialThumb = null,
}: {
  wineId: string;
  cellarId: string;
  path: string | null;
  canEdit: boolean;
  /** A signed URL fetched together with the card's data, so there is no extra wait. */
  initialUrl?: string | null;
  /** The small label photo (data: URL), shown until the full one has loaded. */
  thumb?: string | null;
}) {
  const t = useT();
  const [current, setCurrent] = useState(path);
  const [url, setUrl] = useState<string | null>(initialUrl);
  const [thumb, setThumb] = useState(initialThumb);
  // A photo that arrives with the card was decoded before it opened: show it at once, no small photo first.
  const [loaded, setLoaded] = useState(initialUrl !== null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  // The current photo, downloaded for cutting it again by hand (LabelCrop).
  // kind: where the whole photo came from – a copy kept in storage, the web (downloaded again), or none (the photo itself).
  const [editing, setEditing] = useState<{ image: Blob; frame: LabelBox | null; kind: "stored" | "web" | "none"; source?: string } | null>(null);

  useEffect(() => {
    if (!current || url) return;
    let cancelled = false;
    createClient()
      .storage.from(LABEL_BUCKET)
      .createSignedUrl(current, 3600)
      .then(({ data }) => !cancelled && setUrl(data?.signedUrl ?? null));
    return () => {
      cancelled = true;
    };
  }, [current, url]);

  async function startEdit() {
    if (!current) return;
    setBusy(true);
    setError(null);
    const bucket = createClient().storage.from(LABEL_BUCKET);
    // 1. A photo the user took and cut before: its original was kept beside it.
    const kept = await bucket.download(originalOf(current));
    if (kept.data) {
      setEditing({ image: kept.data, frame: frameOf(current), kind: "stored" });
      setBusy(false);
      return;
    }
    // 2. A photo from the web: the server downloads the whole photo again from its source.
    const res = await fetch(`/api/label-original/${wineId}`).catch(() => null);
    if (res?.ok) {
      const f = res.headers.get("X-Label-Frame")?.split(",").map(Number);
      const frame = f?.length === 4 ? { left: f[0], top: f[1], right: f[2], bottom: f[3] } : null;
      const source = decodeURIComponent(res.headers.get("X-Label-Source") ?? "");
      setEditing({ image: await res.blob(), frame, kind: "web", source: source || undefined });
      setBusy(false);
      return;
    }
    // 3. Otherwise the photo itself (it is kept aside when the cut is saved).
    const photo = await bucket.download(current);
    if (photo.data) setEditing({ image: photo.data, frame: null, kind: "none" });
    else setError(t.bottle.photo.failed);
    setBusy(false);
  }

  /**
   * Saves a hand cut, so it can be widened again later: a web photo keeps its
   * source link (nothing else stored); the user's own photo is copied aside
   * once, the first time it is cut. The old cut goes.
   */
  async function saveEdit(cut: Blob, frame: LabelBox) {
    if (!current || !editing) return;
    const supabase = createClient();
    const bucket = supabase.storage.from(LABEL_BUCKET);
    if (editing.kind === "none") {
      const { error: copyError } = await bucket.copy(current, originalOf(current));
      if (copyError) throw copyError;
    }
    const newPath = cutPath(current, frame, Date.now());
    const metadata = editing.kind === "web" && editing.source ? { source: editing.source, frame: [frame.left, frame.top, frame.right, frame.bottom].map(Math.round).join(",") } : undefined;
    const { error: upError } = await bucket.upload(newPath, cut, { contentType: cut.type, ...(metadata ? { metadata } : {}) });
    if (upError) throw upError;
    const newThumb = await makeThumb(cut).catch(() => null);
    const { error: dbError } = await supabase.from("wines").update({ label_image_path: newPath, label_thumb: newThumb }).eq("id", wineId);
    if (dbError) throw dbError;
    await bucket.remove([current]); // the old cut; a kept original stays
    setUrl(null);
    setThumb(null);
    setLoaded(false);
    setCurrent(newPath);
    setEditing(null);
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await reencode(file);
      const supabase = createClient();
      const newPath = labelPath(cellarId, wineId, Date.now(), blob.type);
      const { error: upError } = await supabase.storage
        .from(LABEL_BUCKET)
        .upload(newPath, blob, { contentType: blob.type });
      if (upError) throw upError;
      // The fridge shows this one. If it fails the photo still saves; the
      // home page makes the thumbnail later (LabelThumbBackfill).
      const thumb = await makeThumb(blob).catch(() => null);
      const { error: dbError } = await supabase.from("wines").update({ label_image_path: newPath, label_thumb: thumb }).eq("id", wineId);
      if (dbError) throw dbError;
      if (current) await supabase.storage.from(LABEL_BUCKET).remove([current]); // the old photo is no longer used
      setUrl(null);
      setThumb(null);
      setLoaded(false);
      setCurrent(newPath);
    } catch (e) {
      setError(e instanceof Error && e.message === "type" ? t.bottle.photo.badType : t.bottle.photo.failed);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: dbError } = await supabase.from("wines").update({ label_image_path: null, label_thumb: null }).eq("id", wineId);
      if (dbError) throw dbError;
      // If this fails the file is left unused; the nightly cleanup removes it.
      await supabase.storage.from(LABEL_BUCKET).remove([current]);
      setUrl(null);
      setThumb(null);
      setCurrent(null);
      setAsking(false);
    } catch {
      setError(t.bottle.photo.deleteFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      {current && thumb && !loaded && (
        // The small photo the fridge already has, so the card shows a label at once.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb} alt="" aria-hidden="true" className="h-56 rounded-lg object-contain shadow-sm" />
      )}
      {current && url && (
        // A signed, short-lived URL – next/image would try to cache it, so a plain img.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={t.bottle.photo.alt}
          onLoad={() => setLoaded(true)}
          className={`h-56 rounded-lg object-contain shadow-sm ${thumb && !loaded ? "hidden" : ""}`}
        />
      )}
      {canEdit && !asking && (
        <div className="flex items-baseline gap-4">
          <label className="cursor-pointer text-sm underline underline-offset-2">
            {busy ? t.bottle.photo.uploading : current ? t.bottle.photo.replace : t.bottle.photo.take}
            <input
              type="file"
              accept={ACCEPTED_TYPES.join(",")}
              capture="environment"
              disabled={busy}
              onChange={(e) => upload(e.target.files?.[0])}
              className="sr-only"
            />
          </label>
          {current && (
            <button type="button" disabled={busy} onClick={startEdit} className="text-sm underline underline-offset-2">
              {t.bottle.photo.edit}
            </button>
          )}
          {/* Deleting is rare, so it stays quiet next to "replace"; the red is only in the question. */}
          {current && (
            <button type="button" disabled={busy} onClick={() => setAsking(true)} className="text-xs text-muted">
              {t.bottle.photo.delete}
            </button>
          )}
        </div>
      )}
      {canEdit && current && asking && (
        <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
          <span>{t.bottle.photo.deleteAsk}</span>
          <button type="button" disabled={busy} onClick={remove} className="font-medium text-red-700 underline underline-offset-2 dark:text-red-400">
            {busy ? t.bottle.photo.deleting : t.bottle.photo.deleteYes}
          </button>
          <button type="button" disabled={busy} onClick={() => setAsking(false)} className="underline underline-offset-2">
            {t.bottle.photo.cancel}
          </button>
        </div>
      )}
      {editing && <LabelCrop image={editing.image} initial={editing.frame} onCancel={() => setEditing(null)} onSave={saveEdit} />}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
