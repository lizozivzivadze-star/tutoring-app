"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import HScrollText from "@/components/h-scroll-text";
import UiIcon from "@/components/ui-icon";

// ჯგუფების ტაბი: „გამეორება და გამოსწორება" — დაჭერით ჩამოიშლება ცხრილი: თითო მოსწავლის
// გასამეორებელი (რენდომ pool) და გამოსასწორებელი (ქრეშ pool) შეკითხვები და გაგზავნის ღილაკი.
type Row = { groupName: string; studentId: string; studentName: string; random: number; crash: number };

// სათაურის ბოლოში ნაცრისფერი სამკუთხედი: ზუსტად ის სიმბოლო და ზომა (.arrow-glyph), რაც პირველი
// გვერდის ჩამოსაშლელებს აქვს. სიმბოლო სხვადასხვა მოწყობილობაზე სხვადასხვა სიმაღლეზე ზის, ამიტომ
// ნახატის კიდეებს პიქსელებით ვზომავთ და მხოლოდ სიმაღლეზე ვწევთ: ზედა კიდე = „ბ"-ს ზედა კიდე.
function TitleTriangle({ open }: { open: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const baseRef = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ top: number; originY: number } | null>(null);

  useLayoutEffect(() => {
    let alive = true;

    // ნახატის ზედა და ქვედა კიდე საბაზო ხაზიდან (px, ზემოთ დადებითი)
    function ink(el: Element, ch: string) {
      const st = getComputedStyle(el);
      const size = parseFloat(st.fontSize);
      const k = 4; // სიზუსტე: 1/4 px
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = Math.ceil(size * 2.5 * k);
      canvas.style.display = "none";
      el.appendChild(canvas); // იგივე ენა/ფონტი, რაც გვერდზე
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      let result: { top: number; bottom: number } | null = null;
      if (ctx) {
        const base = Math.round(size * 1.5 * k);
        ctx.font = `${st.fontWeight} ${size * k}px ${st.fontFamily}`;
        ctx.fillText(ch, size * 0.5 * k, base);
        const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        let first = -1;
        let last = -1;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] > 127) {
              if (first < 0) first = y;
              last = y;
              break;
            }
          }
        }
        if (first >= 0) result = { top: (base - first) / k, bottom: (base - last - 1) / k };
      }
      canvas.remove();
      return result;
    }

    function measure() {
      const el = ref.current;
      const base = baseRef.current;
      if (!alive || !el || !base || !el.parentElement) return;
      const tri = ink(el, "▾");
      const letter = ink(el.parentElement, "ბ");
      if (!tri || !letter) return;
      const baseline = base.offsetTop + base.offsetHeight;
      setPos({ top: tri.top - letter.top, originY: baseline - (tri.top + tri.bottom) / 2 });
    }
    measure();
    document.fonts?.ready.then(measure).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return (
    <span
      ref={ref}
      aria-hidden
      style={pos ? { top: pos.top, transformOrigin: `50% ${pos.originY}px` } : undefined}
      className={`arrow-glyph font-normal relative -my-2 shrink-0 text-[#9298A0] transition-transform ${
        open ? "rotate-180" : ""
      }`}
    >
      ▾<span ref={baseRef} className="inline-block w-0 h-0" />
    </span>
  );
}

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
        <TitleTriangle open={open} />
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
      {open &&
        (rows === null ? (
          <p className="text-sm text-ink-soft">იტვირთება...</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-ink-soft">მოსწავლე ჯერ არ არის.</p>
        ) : (
          <div className="grid grid-cols-[repeat(4,auto)] justify-around items-center gap-x-4 gap-y-2 text-sm text-ink">
            <span className="flex"><UiIcon name="group" /></span>
            <span className="flex justify-center"><UiIcon name="pupil" /></span>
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
