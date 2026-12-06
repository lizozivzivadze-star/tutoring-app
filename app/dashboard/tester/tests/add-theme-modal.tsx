"use client";

import { useRef, useState, FormEvent } from "react";
import Modal from "@/components/modal";
import ThemeIcon from "@/components/theme-icon";

// ატვირთვამდე სურათს ტელეფონი/ბრაუზერი თვითონ ამზადებს: კვადრატად ჭრის
// (ცენტრიდან) და მაქს. 200×200 სურათად ინახავს. ასე iPhone-ის დიდი ფაილებიც
// (Vercel 4.5MB-ზე დიდს არ იღებს) და HEIC ფორმატიც უპრობლემოდ აიტვირთება.
const MAX_SIDE = 200;
async function prepareIcon(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("load"));
      el.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const out = Math.min(side, MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.drawImage(
      img,
      (img.naturalWidth - side) / 2,
      (img.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      out,
      out
    );
    const blob = await new Promise<Blob | null>((resolve) =>
      // WebP თუ ბრაუზერს შეუძლია (Android/Chrome), თორემ PNG (ზოგი iPhone);
      // სერვერი ორივე შემთხვევაში WebP-ად გადააკეთებს
      canvas.toBlob(resolve, "image/webp", 0.9)
    );
    if (!blob) throw new Error("blob");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const inputClass =
  "w-full border border-paper-line rounded-sm px-3 py-2.5 font-body text-ink " +
  "focus:outline-none focus:ring-2 focus:ring-marker/40 focus:border-marker";

// თემის დამატება (theme არ არის) ან არსებული თემის რედაქტირება (theme არის):
// სახელი + icon. Save ორივეს ინახავს.
export default function AddThemeModal({
  theme,
  onClose,
  onCreated,
}: {
  theme?: { id: string; name: string; iconUpdatedAt?: string | null };
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState(theme?.name ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // ახალი თემა უკვე შეიქმნა, მაგრამ icon ვერ აიტვირთა — ხელახლა Save
  // მხოლოდ icon-ს ცდის (თემა მეორედ აღარ იქმნება)
  const [createdId, setCreatedId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    let themeId = theme?.id ?? createdId ?? undefined;

    if ((!theme && !createdId) || (theme && name.trim() !== theme.name)) {
      const res = await fetch(theme ? `/api/themes/${theme.id}` : "/api/themes", {
        method: theme ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? (theme ? "ვერ განახლდა" : "ვერ დაემატა"));
        setSaving(false);
        return;
      }
      themeId = data?.theme?.id ?? themeId;
      if (!theme && themeId) setCreatedId(themeId);
    }

    if (file && themeId) {
      let blob: Blob;
      try {
        blob = await prepareIcon(file);
      } catch {
        setError("სურათი ვერ წაიკითხა — სცადეთ სხვა ფაილი (jpg ან png)");
        setSaving(false);
        return;
      }
      const form = new FormData();
      form.append("file", blob, blob.type === "image/webp" ? "icon.webp" : "icon.png");
      const res = await fetch(`/api/themes/${themeId}/icon`, {
        method: "POST",
        body: form,
      }).catch(() => null);
      if (!res || !res.ok) {
        const data = await res?.json().catch(() => null);
        setError(
          `${data?.error ?? "icon ვერ აიტვირთა"}${res ? ` (${res.status})` : ""}` +
            (!theme ? " — თემა შეინახა, სცადეთ Save ხელახლა" : "")
        );
        setSaving(false);
        return;
      }
    }

    onCreated();
  }

  return (
    <Modal title={theme ? "თემის რედაქტირება" : "თემის დამატება"}
      // თემა უკვე შეიქმნა (icon-ის გარეშე) → დახურვისას სია მაინც განახლდეს
      onClose={createdId ? onCreated : onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label className="block text-sm text-ink-soft mb-2">
            თემის დასახელება
          </label>
          <input
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) =>
              e.currentTarget.scrollIntoView({ behavior: "smooth", block: "center" })
            }
            className={inputClass}
          />
        </div>

        <div>
          <label className="block text-sm text-ink-soft mb-2">icon</label>
          <div className="flex items-center gap-3">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview}
                alt=""
                className="h-12 w-12 shrink-0 rounded-full border border-paper-line object-cover"
              />
            ) : (
              <ThemeIcon
                themeId={theme?.id ?? ""}
                iconUpdatedAt={theme?.iconUpdatedAt}
                className="h-12 w-12"
              />
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                setPreview(f ? URL.createObjectURL(f) : null);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-full border-2 border-marker text-marker font-medium
                         px-5 py-2 hover:bg-marker hover:text-white transition-colors"
            >
              Browse
            </button>
            {file && (
              <span className="min-w-0 truncate text-xs text-ink-soft">{file.name}</span>
            )}
          </div>
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-gold text-ink font-medium py-2.5
                     hover:bg-gold-hover transition-colors disabled:opacity-50"
        >
          {saving ? "ინახება..." : "Save"}
        </button>
      </form>
    </Modal>
  );
}
