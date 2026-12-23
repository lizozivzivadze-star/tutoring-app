"use client";

import { useRef, useState } from "react";
import Modal from "@/components/modal";

// ფაილი: თითო სტრიქონზე თითო თემა. ცარიელი სტრიქონები იგნორდება, დასაწყისში
// ჩაწერილი ნომერი („1. " ან „1) ") იშლება — ნომერს აპი თვითონ უწერს.
function parseThemeList(raw: string): string[] {
  return raw
    .replace(/^\uFEFF/, "")
    .split(/\r\n?|\n/)
    .map((l) => l.trim().replace(/^\d+\s*[.)]\s+/, "").trim())
    .filter(Boolean);
}

// თემების სიის ატვირთვა ფაილიდან („+ სია"): Browse → Populate → Save
export default function AddThemeListModal({
  startNumber,
  onClose,
  onCreated,
}: {
  startNumber: number; // რა ნომრიდან გაგრძელდება სია
  onClose: () => void;
  onCreated: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handlePopulate() {
    if (!file) return;
    setError("");
    setNames([]);
    let text: string;
    try {
      text = await file.text();
    } catch {
      setError("ფაილის წაკითხვა ვერ მოხერხდა, აირჩიეთ ხელახლა");
      return;
    }
    if (text.includes("\uFFFD")) {
      setError("ფაილის ტექსტი ვერ წაიკითხა — შეინახეთ txt ფაილი UTF-8 ფორმატში");
      return;
    }
    const list = parseThemeList(text);
    if (list.length === 0) {
      setError("ფაილში თემები ვერ მოიძებნა");
      return;
    }
    setNames(list);
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    const res = await fetch("/api/themes/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ names }),
    }).catch(() => null);
    if (!res || !res.ok) {
      const data = await res?.json().catch(() => null);
      setError(data?.error ?? "ვერ დაემატა");
      setSaving(false);
      return;
    }
    onCreated();
  }

  return (
    <Modal title="თემების სიის დამატება" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-soft">
          .txt ფაილი, თითო სტრიქონზე თითო თემა
        </p>
        <input
          ref={fileRef}
          type="file"
          accept=".txt,text/plain"
          className="hidden"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setNames([]);
            setError("");
            e.target.value = "";
          }}
        />
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={saving}
            className="flex-1 rounded-full border-2 border-marker text-marker font-medium py-2.5
                       hover:bg-marker hover:text-white transition-colors disabled:opacity-50"
          >
            Browse
          </button>
          <button
            type="button"
            onClick={handlePopulate}
            disabled={!file || saving}
            className="flex-1 rounded-full bg-gold text-ink font-medium py-2.5
                       hover:bg-gold-hover transition-colors disabled:opacity-50"
          >
            Populate
          </button>
        </div>
        {file && <p className="text-xs text-ink-soft text-center truncate">{file.name}</p>}

        {names.length > 0 && (
          <>
            <p className="text-sm text-ledger text-center">ჩაიტვირთა {names.length} თემა</p>
            <ul
              className="max-h-[35dvh] overflow-y-auto overscroll-contain border border-paper-line
                         rounded-sm bg-paper px-3 py-2 flex flex-col gap-1.5 text-sm text-ink"
            >
              {names.map((n, i) => (
                <li key={i}>
                  {startNumber + i}. {n}
                </li>
              ))}
            </ul>
          </>
        )}

        {error && <p className="text-sm text-danger text-center">{error}</p>}
        <button
          type="button"
          onClick={handleSave}
          disabled={names.length === 0 || saving}
          className="rounded-full bg-gold text-ink font-medium py-2.5
                     hover:bg-gold-hover transition-colors disabled:opacity-50"
        >
          {saving ? "ინახება..." : "Save"}
        </button>
      </div>
    </Modal>
  );
}
