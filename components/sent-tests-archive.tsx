"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { revealOnOpen } from "@/lib/reveal-on-open";
import HScrollText from "@/components/h-scroll-text";
import Link from "next/link";
import { formatMinSec } from "@/lib/format-time";
import UiIcon from "@/components/ui-icon";
import ConfirmDialog from "@/components/confirm-dialog";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";

type Row = {
  eventKey: string;
  sentAt: string;
  testId: string;
  testTitle: string;
  groupId: string | null;
  groupName: string;
  groupOrder: number;
  studentId: string;
  studentName: string;
  studentOrder: number;
  score: number;
  total: number;
  attemptId: string;
  durationSeconds: number | null;
  href: string;
  // მასწავლებლის/ტესტერის არქივში: მცდელობების რაოდენობა (1 + ხელახლა გაკეთებები)
  attempts?: number;
  // მხოლოდ მოსწავლის არქივში: ხელახლა გაკეთებისთვის
  sentTestId?: string;
  canRetake?: boolean;
};

const PAGE = 10;
const RETURN_KEY = "archiveReturn";
const RETURN_MAX_AGE = 60 * 60 * 1000; // 1 საათი

function ymd(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ქრონოლოგიური ცხრილი: თარიღი | ჯგუფი | მოსწავლე | ტესტი | დრო | შედეგი
// მობილური: თარიღი, დრო და შედეგი თავიანთი მნიშვნელობის სიგანისაა (max-content),
// დარჩენილ სივრცეს ჯგუფი, მოსწავლე და ტესტი თანაბრად იყოფს.
// დესკტოპი (md+): ჯგუფი და მოსწავლე თავიანთი ტექსტის სიგანისაა, ტესტი იღებს დანარჩენს.
const chronoCols = (studentMode: boolean, retake = studentMode) =>
  studentMode
    ? `max-content minmax(0,1fr) minmax(0,1fr) max-content max-content${retake ? " max-content" : ""}`
    : "max-content minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) max-content max-content max-content";

const chronoColsDesktop = (studentMode: boolean, retake = studentMode) =>
  studentMode
    ? `max-content minmax(0,150fr) minmax(0,366fr) minmax(max-content,42fr) minmax(max-content,42fr)${retake ? " max-content" : ""}`
    : "max-content minmax(0,150fr) minmax(0,150fr) minmax(0,216fr) minmax(max-content,42fr) max-content minmax(max-content,42fr)";
    
function ChronoHeader({ studentMode, retake = studentMode }: { studentMode: boolean; retake?: boolean }) {
  return (
    <div className="col-span-full grid grid-cols-subgrid items-center gap-x-2 sm:gap-x-6 border border-transparent px-2 font-body text-ink-soft">
      <span className="text-left">🗓️</span>
      <span className="min-w-0 text-center">👥</span>
      {!studentMode && (
        <span className="min-w-0 text-center">🎓</span>
      )}
      <span className="min-w-0 text-center">📝</span>
      <span className="text-center">⏱️</span>
      {!studentMode && (
        <div className="flex justify-center">
          <UiIcon name="refresh" />
        </div>
      )}
      <div className="flex justify-end">
        <UiIcon name="results" />
      </div>
      {retake && (
        <div className="flex justify-end">
          <UiIcon name="refresh" />
        </div>
      )}
    </div>
  );
}

function ChronoRow({
  row,
  studentMode,
  retake = studentMode,
  onRetake,
}: {
  row: Row;
  studentMode: boolean;
  retake?: boolean;
  onRetake?: (row: Row) => void;
}) {
  return (
    <div className="col-span-full grid grid-cols-subgrid items-center gap-x-2 sm:gap-x-6 px-2 py-[7px] font-body text-[14px] text-ink">
      <div className="grid md:hidden">
        <span className="invisible col-start-1 row-start-1 whitespace-nowrap pl-2">{ymd(row.sentAt).slice(5)}</span>
        <HScrollText startAtEnd fadePx={8} className="col-start-1 row-start-1 w-0 min-w-full text-ink-soft">{ymd(row.sentAt)}</HScrollText>
      </div>
      <span className="hidden md:inline whitespace-nowrap text-ink-soft">{ymd(row.sentAt)}</span>
      <HScrollText className="min-w-0 text-center">{row.groupName}</HScrollText>
      {!studentMode && <HScrollText className="min-w-0 sm:text-center">{row.studentName}</HScrollText>}
      <HScrollText className="min-w-0 sm:text-center">{row.testTitle}</HScrollText>
      <span className="whitespace-nowrap sm:text-center">{formatMinSec(row.durationSeconds)}</span>
      {!studentMode && <span className="text-center">{row.attempts ?? 1}</span>}
      <Link
        href={row.href}
        className="whitespace-nowrap text-marker underline underline-offset-2 text-right"
      >
        {row.score}/{row.total}
      </Link>
      {retake && (
        <button
          type="button"
          onClick={() => onRetake?.(row)}
          aria-label="ტესტის ხელახლა გაკეთება"
          className="flex justify-end"
        >
          <UiIcon name="refresh" />
        </button>
      )}
    </div>
  );
}

export default function SentTestsArchive({
  endpoint,
  studentMode = false,
  historyBase,
}: {
  endpoint: string;
  studentMode?: boolean;
  // მასწავლებელი/ტესტერი უყურებს ერთი მოსწავლის შედეგებს: მოსწავლის ხედი,
  // ხელახლა გაკეთების (🔄) სვეტის გარეშე. შედეგის ბმული = `${historyBase}/${attemptId}`
  historyBase?: string;
}) {
  // „დაიწყე ტესტი" ტაბის არქივი (მასწავლებელი/ტესტერი): ღილაკის მაგივრად სათაური,
  // ყოველთვის ღიაა და ქრონოლოგიური ხედით იწყება
  const teacherHome = !studentMode && !historyBase;
  const layoutStudent = studentMode || !!historyBase;
  const [open, setOpen] = useState(!studentMode);
  const router = useRouter();
  const [retakeRow, setRetakeRow] = useState<Row | null>(null);
  const [retakeError, setRetakeError] = useState("");
  const [limitOpen, setLimitOpen] = useState(false);

  async function confirmRetake() {
    const row = retakeRow;
    setRetakeRow(null);
    if (!row?.sentTestId) return;
    setRetakeError("");
    try {
      const res = await fetch("/api/student/retake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentTestId: row.sentTestId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setRetakeError(data?.error ?? "ტესტის ხელახლა დაწყება ვერ მოხერხდა.");
        return;
      }
      router.push(`/dashboard/student/take/${row.sentTestId}`);
    } catch {
      setRetakeError("ტესტის ხელახლა დაწყება ვერ მოხერხდა.");
    }
  }
    const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!studentMode || !open || !wrapRef.current) return; // მხოლოდ მოსწავლის ღილაკით გახსნისას
    return revealOnOpen(wrapRef.current, "auto");
  }, [open]);
  const [view, setView] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [shown, setShown] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(PAGE);
  const restoreScrollRef = useRef<number | null>(null);
  const base = endpoint.includes("/tester/")
    ? "/dashboard/tester/groups/students"
    : "/dashboard/teacher/groups/students";

  async function loadRows(silent = false): Promise<boolean> {
    if (!silent) {
      setLoading(true);
      setError("");
    }
    try {
      const res = await fetch(endpoint, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setRows(
        (data.rows ?? []).map((r: Omit<Row, "href">) => ({
          ...r,
          href: historyBase
            ? `${historyBase}/${r.attemptId}`
            : studentMode
            ? `/dashboard/student/results/${r.attemptId}/review`
            : `${base}/${r.studentId}/history/${r.attemptId}`,
        }))
      );
      if (!silent) setLoading(false);
      return true;
    } catch {
      if (!silent) {
        setError("სიის ჩატვირთვა ვერ მოხერხდა.");
        setLoading(false);
      }
      return false;
    }
  }

  // არქივი ნაჩვენებია → ფონზე ახლდება, რომ ახალი შედეგი სწრაფად გამოჩნდეს
  useEffect(() => {
    if (!open || !shown) return;
    const refresh = () => {
      if (document.visibilityState === "visible") loadRows(true);
    };
    const timer = setInterval(refresh, 3000); // 3 წამი
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [open, shown, endpoint]);

  // ბოლო არჩეული რეჟიმი — რომ სწრაფი გადართვისას ძველი ჩატვირთვა არ ჩაერიოს
  const viewRef = useRef("");

  function changeView(v: string) {
    setView(v);
    viewRef.current = v;
    setShown(false);
    setSelectedId("");
    setError("");
    setVisible(PAGE);
    // ყველა რეჟიმში მონაცემები ეგრევე იტვირთება; ქრონოლოგიურში ანგარიში ეგრევე ჩანს,
    // დანარჩენში — მას მერე, რაც სიიდან რამეს მონიშნავენ
    loadRows().then((ok) => {
      if (ok && v === "chronological" && viewRef.current === v) setShown(true);
    });
  }


  // შედეგის გვერდზე გადასვლისას ვინახავთ არქივის მდგომარეობას
  function saveReturn(e: React.MouseEvent) {
    if (!teacherHome) return;
    if (!(e.target as HTMLElement).closest("a")) return;
    try {
      sessionStorage.setItem(
        RETURN_KEY,
        JSON.stringify({
          view,
          selectedId,
          visible,
          shown,
          scrollY: window.scrollY,
          savedAt: Date.now(),
        })
      );
    } catch {}
  }

  // უკან დაბრუნებისას მდგომარეობას ვაბრუნებთ (ერთჯერადად).
  // თუ აღსადგენი არაფერია, ღია არქივი ქრონოლოგიური ხედით იწყება.
  const restoredRef = useRef(false);
  useEffect(() => {
    if (historyBase) return; // მოსწავლის შედეგების გვერდს აღდგენა არ სჭირდება
    try {
      const raw = sessionStorage.getItem(RETURN_KEY);
      if (!raw) return;
      sessionStorage.removeItem(RETURN_KEY);
      const s = JSON.parse(raw);
      if (studentMode || Date.now() - s.savedAt > RETURN_MAX_AGE) {
        window.dispatchEvent(new Event("archive-restored"));
        return;
      }
      restoredRef.current = true;
      setOpen(true);
      setView(s.view);
      viewRef.current = s.view;
      setSelectedId(s.selectedId);
      setVisible(s.visible);
      restoreScrollRef.current = s.scrollY;
      loadRows(true).then((ok) => {
        if (ok) setShown(true);
        else window.dispatchEvent(new Event("archive-restored"));
      });
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!studentMode && !restoredRef.current) changeView("chronological");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

   useEffect(() => {
    if (restoreScrollRef.current == null || !shown || !rows) return;
    const y = restoreScrollRef.current;
    restoreScrollRef.current = null;
    requestAnimationFrame(() => {
      window.scrollTo({ top: y, behavior: "instant" });
      window.dispatchEvent(new Event("archive-restored"));
    });
  }, [shown, rows]);
  const list = useMemo(() => {
    if (!rows || !shown) return [];
    return rows.map((r) => ({
      key: `${r.eventKey}:${r.studentId}`,
      node: <ChronoRow row={r} studentMode={layoutStudent} retake={studentMode} onRetake={(r) => (r.canRetake ? setRetakeRow(r) : setLimitOpen(true))} />,
    }));
  }, [rows, shown, studentMode, layoutStudent]);

  const results = shown && (
    <>
      {list.length === 0 && !error && (
        <p className="text-sm text-ink-soft text-center">
          {historyBase
            ? "ჯერ არაფერი აქვს გაკეთებული."
            : studentMode
            ? "ჯერ არაფერი გაქვთ გაკეთებული."
            : "ჩატარებული ტესტები ჯერ არ არის"}
        </p>
      )}

      {list.length > 0 && (
          <div
            className="grid w-full gap-y-[3px] [grid-template-columns:var(--cols)] sm:[grid-template-columns:var(--cols-md)]"
            style={
              {
                "--cols": chronoCols(layoutStudent, studentMode),
                "--cols-md": chronoColsDesktop(layoutStudent, studentMode),
              } as React.CSSProperties
            }
          >
            <ChronoHeader studentMode={layoutStudent} retake={studentMode} />
            {list.slice(0, visible).map((item) => (
              <Fragment key={item.key}>{item.node}</Fragment>
            ))}
          </div>
      )}

      {list.length > visible && (
        <button
          type="button"
          onClick={() => setVisible((v) => v + PAGE)}
          className="text-sm text-marker font-medium hover:text-marker-hover py-1"
        >
          - ნახეთ მეტი (+{Math.min(PAGE, list.length - visible)}) -
        </button>
      )}
    </>
  );

  return (
    <div
      ref={wrapRef}
      onClickCapture={saveReturn}
      className="w-full flex flex-col gap-2"
    >
      {studentMode && (
        <button
          type="button"
          onClick={() => {
            if (!open && !view) changeView("chronological");
            setOpen((v) => !v);
          }}
          aria-expanded={open}
          className="w-full rounded-md border-2 border-marker text-marker font-body
                     font-medium py-2.5 transition-colors hover:bg-paper"
        >
          გაკეთებული ტესტების არქივი
        </button>
      )}
      {teacherHome && (
        <h2 className="w-full text-center text-marker font-body font-medium py-2.5">
          ყველა გაკეთებული ტესტი
        </h2>
      )}

      {open && (
        <div className="flex flex-col gap-3">
          {loading && (
            <p className="text-sm text-ink-soft text-center">იტვირთება...</p>
          )}
          {error && <p className="text-sm text-danger text-center">{error}</p>}
          {retakeError && (
            <p className="text-sm text-danger text-center">{retakeError}</p>
          )}

          {results}
        </div>
      )}

      {limitOpen &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setLimitOpen(false);
            }}
            className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 px-6"
          >
            <div className="bg-white rounded-md border border-paper-line px-6 py-6 w-full max-w-xs">
              <p className="text-ink text-center mb-6">
                ამ ტესტის ხელახლა გაკეთების ლიმიტი ამოიწურა.
              </p>
              <button
                type="button"
                onClick={() => setLimitOpen(false)}
                className="w-full rounded-full bg-gold text-ink py-2 text-sm
                           font-medium hover:bg-gold-hover transition-colors"
              >
                გასაგებია
              </button>
            </div>
          </div>,
          document.body
        )}

      {retakeRow && (
        <ConfirmDialog
          message="თქვენ ეს ტესტი უკვე გაკეთებული გაქვთ. გსურთ ხელახლა გააკეთოთ? გაფრთხილება: ტესტის დაწყებისთანავე ძველი შედეგი წაიშლება"
          cancelLabel="არა"
          confirmLabel="დიახ"
          onCancel={() => setRetakeRow(null)}
          onConfirm={confirmRetake}
        />
      )}
    </div>
  );
}