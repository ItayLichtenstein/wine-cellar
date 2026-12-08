"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/provider";
import { ACCEPTED_TYPES, LABEL_BUCKET, frameOf, framedPath, labelPath, makeThumb, reencode, type LabelBox } from "@/lib/label-image";
import { FramedImg } from "@/components/framed-img";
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
  const [editing, setEditing] = useState<Blob | null>(null);
  // A photo just chosen or taken, framed before it is saved.
  const [fresh, setFresh] = useState<Blob | null>(null);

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
    // The whole stored photo: the frame can move anywhere in it, also wider than now.
    const { data } = await createClient().storage.from(LABEL_BUCKET).download(current);
    setBusy(false);
    if (data) setEditing(data);
    else setError(t.bottle.photo.failed);
  }

  /**
   * Saves a new frame: the same photo under a name with the new frame (a copy
   * inside storage, nothing uploaded), and a fridge thumbnail of the framed part.
   */
  async function saveEdit(cut: Blob, frame: LabelBox) {
    if (!current) return;
    const supabase = createClient();
    const bucket = supabase.storage.from(LABEL_BUCKET);
    const newPath = framedPath(current, frame);
    if (newPath === current) return setEditing(null);
    const { error: copyError } = await bucket.copy(current, newPath);
    if (copyError) throw copyError;
    const newThumb = await makeThumb(cut).catch(() => null);
    const { error: dbError } = await supabase.from("wines").update({ label_image_path: newPath, label_thumb: newThumb }).eq("id", wineId);
    if (dbError) throw dbError;
    await bucket.remove([current]);
    setUrl(null);
    setThumb(null);
    setLoaded(false);
    setCurrent(newPath);
    setEditing(null);
  }

  /**
   * A new photo opens in the frame editor before anything is saved, so the
   * user picks the label at once (their request, 4 Dec 2026). The whole photo
   * is then uploaded once, with the frame in its name: no copy, no second file.
   */
  async function choose(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      setFresh(await reencode(file));
    } catch (e) {
      setError(e instanceof Error && e.message === "type" ? t.bottle.photo.badType : t.bottle.photo.failed);
    } finally {
      setBusy(false);
    }
  }

  /** Saves the new photo with the chosen frame (LabelCrop's onSave: throws, and the editor shows the error). */
  async function upload(blob: Blob, cut: Blob, frame: LabelBox) {
    const supabase = createClient();
    const newPath = framedPath(labelPath(cellarId, wineId, Date.now(), blob.type), frame);
    const { error: upError } = await supabase.storage.from(LABEL_BUCKET).upload(newPath, blob, { contentType: blob.type });
    if (upError) throw upError;
    // The fridge shows this one. If it fails the photo still saves; the
    // home page makes the thumbnail later (LabelThumbBackfill).
    const thumb = await makeThumb(cut).catch(() => null);
    const { error: dbError } = await supabase.from("wines").update({ label_image_path: newPath, label_thumb: thumb }).eq("id", wineId);
    if (dbError) throw dbError;
    if (current) await supabase.storage.from(LABEL_BUCKET).remove([current]); // the old photo is no longer used
    setUrl(null);
    setThumb(null);
    setLoaded(false);
    setCurrent(newPath);
    setFresh(null);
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
        <FramedImg
          src={url}
          path={current}
          alt={t.bottle.photo.alt}
          onLoad={() => setLoaded(true)}
          className={`h-56 rounded-lg shadow-sm ${thumb && !loaded ? "hidden" : ""}`}
        />
      )}
      {canEdit && !asking && (
        // Quiet buttons, not underlined links: these act on the photo, they go nowhere.
        <div className="flex flex-wrap items-center justify-center">
          <label className="flex min-h-11 cursor-pointer items-center rounded-full px-2 text-sm font-medium text-accent hover:bg-accent/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
            {busy ? t.bottle.photo.uploading : current ? t.bottle.photo.replace : t.bottle.photo.take}
            <input
              type="file"
              accept={ACCEPTED_TYPES.join(",")}
              capture="environment"
              disabled={busy}
              onChange={(e) => {
                choose(e.target.files?.[0]);
                e.target.value = ""; // the same file can be chosen again after a cancel
              }}
              className="sr-only"
            />
          </label>
          {current && (
            <button type="button" disabled={busy} onClick={startEdit} className="flex min-h-11 items-center rounded-full px-2 text-sm font-medium text-accent hover:bg-accent/10 disabled:opacity-60">
              {t.bottle.photo.edit}
            </button>
          )}
          {/* Deleting is rare, so it stays quiet next to "replace"; the red is only in the question. */}
          {current && (
            <button type="button" disabled={busy} onClick={() => setAsking(true)} className="flex min-h-11 items-center rounded-full px-2 text-xs text-muted hover:bg-surface">
              {t.bottle.photo.delete}
            </button>
          )}
        </div>
      )}
      {canEdit && current && asking && (
        <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
          <span>{t.bottle.photo.deleteAsk}</span>
          <button type="button" disabled={busy} onClick={remove} className="rounded-full bg-danger px-3 py-1 font-medium text-on-danger disabled:opacity-60">
            {busy ? t.bottle.photo.deleting : t.bottle.photo.deleteYes}
          </button>
          <button type="button" disabled={busy} onClick={() => setAsking(false)} className="rounded-full border border-muted/40 px-3 py-1">
            {t.bottle.photo.cancel}
          </button>
        </div>
      )}
      {fresh && <LabelCrop image={fresh} initial={null} onCancel={() => setFresh(null)} onSave={(cut, frame) => upload(fresh, cut, frame)} />}
      {editing && current && <LabelCrop image={editing} initial={frameOf(current)} onCancel={() => setEditing(null)} onSave={saveEdit} />}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
