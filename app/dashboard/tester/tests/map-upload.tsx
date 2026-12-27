"use client";

import { useRef, useState } from "react";
import MapViewer from "@/components/map-viewer";

const SEND_AS_IS = 3.5 * 1024 * 1024; // Vercel 4.5MB-ზე დიდ მოთხოვნას არ იღებს
const MAX_SIDE = 1600;

// დიდი ან უცნობი ფორმატის (მაგ. iPhone HEIC) სურათს ბრაუზერი ატვირთვამდე ამზადებს
async function prepareMap(file: File): Promise<Blob> {
  if (file.size <= SEND_AS_IS && /^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("load"));
      el.src = url;
    });
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * k);
    canvas.height = Math.round(img.naturalHeight * k);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob) throw new Error("blob");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// რუკის ანალიზი: რუკის სურათის მიბმა. არჩევისთანავე აიტვირთება, ტესტზე კი Save/Publish-ისას ებმება.
export default function MapUpload({
  mapImageId,
  onChange,
  uploading,
  onUploading,
}: {
  mapImageId: string | null;
  onChange: (id: string) => void;
  uploading: boolean;
  onUploading: (busy: boolean) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");

  async function upload(file: File) {
    setError("");
    onUploading(true);
    try {
      let blob: Blob;
      try {
        blob = await prepareMap(file);
      } catch {
        setError("სურათი ვერ წაიკითხა — სცადეთ სხვა ფაილი (jpg ან png)");
        return;
      }
      const form = new FormData();
      form.append("file", blob, "map");
      const res = await fetch("/api/maps", { method: "POST", body: form }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (!res?.ok || !data?.id) {
        setError(data?.error ?? "რუკა ვერ აიტვირთა");
        return;
      }
      onChange(data.id);
    } finally {
      onUploading(false);
    }
  }

  return (
    <div className="border border-paper-line rounded-sm bg-paper p-3 flex flex-col gap-3">
      <p className="text-sm text-ink-soft text-center">რუკა (jpg, png)</p>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) upload(f);
        }}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="self-center w-[calc((100%-12px)/2)] rounded-full border-2 border-marker text-marker font-medium py-2.5
                   hover:bg-marker hover:text-white transition-colors disabled:opacity-50"
      >
        {uploading ? "იტვირთება..." : "Browse"}
      </button>
      {error && <p className="text-sm text-danger text-center">{error}</p>}
      {mapImageId && (
        <div className="aspect-square w-full border border-paper-line">
          <MapViewer key={mapImageId} mapId={mapImageId} />
        </div>
      )}
    </div>
  );
}
