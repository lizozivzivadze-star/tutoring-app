"use client";

import { useEffect, useState } from "react";
import HScrollText from "@/components/h-scroll-text";

// ჯგუფების ტაბი: „გამეორება და გამოსწორება" — დაჭერით ჩამოიშლება ცხრილი: თითო მოსწავლის
// გასამეორებელი (რენდომ pool) და გამოსასწორებელი (ქრეშ pool) შეკითხვები და გაგზავნის ღილაკი.
type Row = { groupName: string; studentId: string; studentName: string; random: number; crash: number };

export default function RedoTable({ endpoint }: { endpoint: string }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sent, setSent] = useState<string | null>(null); // `${studentId}:${kind}` — „გაიგზავნა"
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    fetch(endpoint, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setRows(d.rows ?? []))
      .catch(() => setError("ცხრილი ვერ ჩაიტვირთა."));
  }, [open, endpoint]);

  async function send(studentId: string, kind: "random" | "crash") {
    setError("");
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, kind }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => null);
      setError(d?.error ?? "ვერ გაიგზავნა.");
      return;
    }
    setSent(`${studentId}:${kind}`);
    setTimeout(() => setSent(null), 2500);
  }

  // რიცხვების ველი ყველა სტრიქონში ერთი სიგანისაა (ყველაზე გრძელი რიცხვის),
  // რომ აიქონები ერთ სვეტში იდგეს
  const widest = (kind: "random" | "crash") =>
    "0".repeat(Math.max(1, ...(rows ?? []).map((r) => String(r[kind]).length)));

  const cell = (r: Row, kind: "random" | "crash") => (
    <span className={`flex items-center gap-1.5 tabular-nums ${kind === "random" ? "justify-center" : "justify-end"}`}>
      <span className="grid text-right">
        <span aria-hidden className="invisible col-start-1 row-start-1">{widest(kind)}</span>
        <span className="col-start-1 row-start-1">
          {sent === `${r.studentId}:${kind}` ? <span className="text-ledger">✓</span> : r[kind]}
        </span>
      </span>
      <button
        type="button"
        aria-label="გაგზავნა"
        disabled={r[kind] === 0}
        onClick={() => send(r.studentId, kind)}
        className="shrink-0 disabled:opacity-30"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/ui/redo-send.png" alt="" className="h-5 w-5" />
      </button>
    </span>
  );

  return (
    <div className="flex flex-col gap-2 mb-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="self-start flex items-baseline gap-1.5 text-sm font-medium text-marker hover:text-marker-hover"
      >
        გამეორება და გამოსწორება
        {/* სამკუთხედის ზედა კიდე „ბ"-ს ზედა კიდეს უტოლდება (SVG — რომ ყველა ტელეფონზე ერთნაირად დაჯდეს) */}
        <svg
          width="10"
          height="9"
          viewBox="0 0 10 9"
          aria-hidden
          className={`relative -top-[3.2px] shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="M0 0h10L5 9z" fill="#9298A0" />
        </svg>
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
      {open &&
        (rows === null ? (
          <p className="text-sm text-ink-soft">იტვირთება...</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-ink-soft">მოსწავლე ჯერ არ არის.</p>
        ) : (
          <div className="grid grid-cols-[repeat(4,auto)] justify-around items-center gap-x-4 gap-y-2 text-sm text-ink">
            <span className="text-ink-soft">👥</span>
            <span className="text-ink-soft text-center">🎓</span>
            <span className="text-ink-soft text-center">გამეორება</span>
            <span className="text-ink-soft text-right">გამოსწორება</span>
            {rows.map((r) => (
              <div key={r.studentId} className="contents">
                <HScrollText className="min-w-0">{r.groupName}</HScrollText>
                <HScrollText className="min-w-0 text-center">{r.studentName}</HScrollText>
                {cell(r, "random")}
                {cell(r, "crash")}
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}
