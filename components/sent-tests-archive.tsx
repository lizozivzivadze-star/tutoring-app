"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { revealOnOpen } from "@/lib/reveal-on-open";
import DropdownSelect from "@/components/dropdown-select";
import HScrollText from "@/components/h-scroll-text";
import Link from "next/link";
import { formatDuration, formatMinSec } from "@/lib/format-time";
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
  // მხოლოდ მოსწავლის არქივში: ხელახლა გაკეთებისთვის
  sentTestId?: string;
  canRetake?: boolean;
};

type StudentLine = {
  id: string;
  name: string;
  order: number;
  score: number;
  total: number;
  href: string;
  durationSeconds: number | null;
};
type GroupLine = { id: string; name: string; order: number; students: StudentLine[] };
type TestBlock = { key: string; sentAt: string; title: string; groups: GroupLine[] };
type EventBlock = { key: string; sentAt: string; title: string; students: StudentLine[] };

const PAGE = 10;
const RETURN_KEY = "archiveReturn";
const RETURN_MAX_AGE = 60 * 60 * 1000; // 1 საათი

const VIEWS = [
  { value: "chronological", label: "ქრონოლოგიური" },
  { value: "by-group", label: "ჯგუფების მიხედვით" },
  { value: "by-student", label: "მოსწავლეების მიხედვით" },
  { value: "by-result", label: "შედეგების მიხედვით" },
];

// 100% -> 1% (სქროლის ცხრილისთვის)
const PERCENTS = Array.from({ length: 100 }, (_, i) => ({
  id: String(100 - i),
  title: `${100 - i}%`,
}));

function ymd(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const fmt = (n: number) => String(Number(n.toFixed(1)));

const byOrderThenName = (
  a: { order: number; name: string },
  c: { order: number; name: string }
) => a.order - c.order || a.name.localeCompare(c.name);

function toStudent(r: Row): StudentLine {
  return {
    id: r.studentId,
    name: r.studentName,
    order: r.studentOrder,
    score: r.score,
    total: r.total,
    href: r.href,
    durationSeconds: r.durationSeconds,
  };
}

// ტესტი -> ჯგუფები -> მოსწავლეები (ქრონოლოგიური და „ტესტების მიხედვით")
function buildBlocks(rows: Row[]): TestBlock[] {
  const blocks = new Map<string, TestBlock>();
  for (const r of rows) {
    let b = blocks.get(r.eventKey);
    if (!b) {
      b = { key: r.eventKey, sentAt: r.sentAt, title: r.testTitle, groups: [] };
      blocks.set(r.eventKey, b);
    }
    const gKey = r.groupId ?? "none";
    let g = b.groups.find((x) => x.id === gKey);
    if (!g) {
      g = { id: gKey, name: r.groupName, order: r.groupOrder, students: [] };
      b.groups.push(g);
    }
    g.students.push(toStudent(r));
  }
  const list = Array.from(blocks.values());
  list.forEach((b) => {
    b.groups.sort(byOrderThenName);
    b.groups.forEach((g) => g.students.sort(byOrderThenName));
  });
  return list;
}

// ტესტი -> მოსწავლეები (ერთი ჯგუფისთვის, „ჯგუფების მიხედვით")
function buildEventBlocks(rows: Row[]): EventBlock[] {
  const blocks = new Map<string, EventBlock>();
  for (const r of rows) {
    let b = blocks.get(r.eventKey);
    if (!b) {
      b = { key: r.eventKey, sentAt: r.sentAt, title: r.testTitle, students: [] };
      blocks.set(r.eventKey, b);
    }
    b.students.push(toStudent(r));
  }
  const list = Array.from(blocks.values());
  list.forEach((b) => b.students.sort(byOrderThenName));
  return list;
}

function StudentRows({ students }: { students: StudentLine[] }) {
  return (
    <>
      {students.map((s) => (
        <div
          key={s.id}
          className="ml-6 flex items-center gap-2 px-2 py-[3px] text-[14px] text-ink-soft"
        >
          <HScrollText className="flex-1 min-w-0">{s.name}</HScrollText>
          <span className="text-paper-line">|</span>
          <Link
            href={s.href}
            className="shrink-0 text-marker underline underline-offset-2"
          >
            {s.score}/{s.total}
          </Link>
          <span className="text-paper-line">|</span>
          <span className="shrink-0">{formatDuration(s.durationSeconds)}</span>
        </div>
      ))}
    </>
  );
}

function TestFrame({ block }: { block: TestBlock }) {
  return (
    <div className="py-2 flex flex-col gap-1.5">
      <div className="flex items-center gap-2 border border-ink-soft/40 rounded-sm bg-paper px-2 py-[7px] text-[14px] font-medium text-ink">
        <span className="shrink-0 text-ink-soft">{ymd(block.sentAt)}</span>
        <span className="text-paper-line">|</span>
        <HScrollText className="flex-1 min-w-0">{block.title}</HScrollText>
      </div>

      {block.groups.map((g) => {
        const total = g.students[0]?.total ?? 0;
        const avg = g.students.reduce((sum, s) => sum + s.score, 0) / g.students.length;
        return (
          <div key={g.id} className="flex flex-col gap-1">
            <div className="ml-3 flex items-center gap-2 border border-paper-line rounded-sm px-2 py-[5px] text-[14px] text-ink">
              <HScrollText className="flex-1 min-w-0">{g.name}</HScrollText>
              <span className="text-paper-line">|</span>
              <span className="shrink-0 font-medium">
                {fmt(avg)}/{total}
              </span>
            </div>
            <StudentRows students={g.students} />
          </div>
        );
      })}
    </div>
  );
}

// „ჯგუფების მიხედვით": თარიღი | ტესტი | საშუალო, ქვემოთ მოსწავლეები
function EventFrame({ block }: { block: EventBlock }) {
  const total = block.students[0]?.total ?? 0;
  const avg = block.students.reduce((sum, s) => sum + s.score, 0) / block.students.length;
  return (
    <div className="py-2 flex flex-col gap-1.5">
      <div className="flex items-center gap-2 border border-ink-soft/40 rounded-sm bg-paper px-2 py-[7px] text-[14px] font-medium text-ink">
        <span className="shrink-0 text-ink-soft">{ymd(block.sentAt)}</span>
        <span className="text-paper-line">|</span>
        <HScrollText className="flex-1 min-w-0">{block.title}</HScrollText>
        <span className="text-paper-line">|</span>
        <span className="shrink-0">
          {fmt(avg)}/{total}
        </span>
      </div>
      <StudentRows students={block.students} />
    </div>
  );
}
// „მოსწავლეების მიხედვით": თითო ტესტი ცალკე ჩარჩოში, 3 ხაზად
function StudentFrame({ row }: { row: Row }) {
  return (
    <div className="px-3 py-2 flex flex-col gap-1.5 text-[14px] text-ink">
      <span className="text-ink-soft">{ymd(row.sentAt)}</span>
      <HScrollText className="min-w-0 font-medium">{row.testTitle}</HScrollText>
      <div className="flex items-center gap-2">
        <Link
          href={row.href}
          className="text-marker underline underline-offset-2"
        >
          {row.score}/{row.total}
        </Link>
        <span className="text-paper-line">|</span>
        <span>{formatDuration(row.durationSeconds)}</span>
      </div>
    </div>
  );
}

const pctOf = (r: Row) => (r.total > 0 ? Math.round((r.score / r.total) * 100) : 0);

// ქრონოლოგიური ცხრილი: თარიღი | ჯგუფი | მოსწავლე | ტესტი | დრო | შედეგი
// მობილური: თარიღი, დრო და შედეგი თავიანთი მნიშვნელობის სიგანისაა (max-content),
// დარჩენილ სივრცეს ჯგუფი, მოსწავლე და ტესტი თანაბრად იყოფს.
// დესკტოპი (md+): ჯგუფი და მოსწავლე თავიანთი ტექსტის სიგანისაა, ტესტი იღებს დანარჩენს.
const chronoCols = (studentMode: boolean, retake = studentMode) =>
  studentMode
    ? `max-content minmax(0,1fr) minmax(0,1fr) max-content max-content${retake ? " max-content" : ""}`
    : "max-content minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) max-content max-content";

const chronoColsDesktop = (studentMode: boolean, retake = studentMode) =>
  studentMode
    ? `max-content minmax(0,150fr) minmax(0,366fr) minmax(max-content,42fr) minmax(max-content,42fr)${retake ? " max-content" : ""}`
    : "max-content minmax(0,150fr) minmax(0,150fr) minmax(0,216fr) minmax(max-content,42fr) minmax(max-content,42fr)";
    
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
      <HScrollText className="min-w-0 sm:text-center">{row.groupName}</HScrollText>
      {!studentMode && <HScrollText className="min-w-0 sm:text-center">{row.studentName}</HScrollText>}
      <HScrollText className="min-w-0 sm:text-center">{row.testTitle}</HScrollText>
      <span className="whitespace-nowrap sm:text-center">{formatMinSec(row.durationSeconds)}</span>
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

// „შედეგების მიხედვით": მოსწავლე / ტესტი / თარიღი / შედეგი, 4 ხაზად
function ResultFrame({ row }: { row: Row }) {
  return (
    <div className="px-3 py-2 flex flex-col gap-1.5 text-[14px] text-ink">
      <HScrollText className="min-w-0 font-medium">{row.studentName}</HScrollText>
      <HScrollText className="min-w-0">{row.testTitle}</HScrollText>
      <span className="text-ink-soft">{ymd(row.sentAt)}</span>
      <div className="flex items-center gap-2">
        <Link
          href={row.href}
          className="text-marker underline underline-offset-2"
        >
          {row.score}/{row.total} ({pctOf(row)}%)
        </Link>
        <span className="text-paper-line">|</span>
        <span>{formatDuration(row.durationSeconds)}</span>
      </div>
    </div>
  );
}

const THUMB = 20; // სქროლის კუბიკის ზომა, px

// ჩარჩო: ზევით ფიქსირებული სათაური, ქვემოთ 3 ხაზი შიდა სქროლით,
// მარჯვნივ ზოლი კუბიკით, რომელიც აჩვენებს სქროლის პოზიციას
// და რომლის გადაადგილებითაც სიის დასქროლვა შეიძლება.
function ScrollPicker({
  title,
  items,
  value,
  onChange,
  emptyText,
}: {
  title: string;
  items: { id: string; title: string }[];
  value: string;
  onChange: (id: string) => void;
  emptyText: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startY: number; startScroll: number } | null>(null);
  const [pos, setPos] = useState(0); // 0..1

  function update() {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    setPos(max > 1 ? el.scrollTop / max : 0);
  }

  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items]);

  function onThumbDown(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startScroll: el.scrollTop };
  }

  function onThumbMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    const track = trackRef.current;
    if (!el || !track || !drag.current) return;
    const travel = track.clientHeight - THUMB;
    const max = el.scrollHeight - el.clientHeight;
    if (travel <= 0 || max <= 0) return;
    el.scrollTop =
      drag.current.startScroll + ((e.clientY - drag.current.startY) / travel) * max;
  }

  function onThumbUp() {
    drag.current = null;
  }

  return (
    <div className="border border-paper-line rounded-md bg-white overflow-hidden">
      <div className="px-3 py-2 text-sm font-medium text-center text-ink bg-paper border-b border-paper-line">
        {title}
      </div>
      <div className="flex">
        <div
          ref={ref}
          onScroll={update}
          className="h-[7.5rem] flex-1 min-w-0 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {items.length === 0 ? (
            <p className="px-3 py-3 text-sm text-center text-ink-soft">{emptyText}</p>
          ) : (
            items.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange(t.id)}
                className={`w-full h-10 px-3 flex items-center text-left text-sm
                            border-b border-paper-line last:border-b-0 ${
                              t.id === value
                                ? "bg-paper text-marker font-medium"
                                : "text-ink hover:bg-paper"
                            }`}
              >
                <HScrollText className="w-full text-center">{t.title}</HScrollText>
              </button>
            ))
          )}
        </div>

        <div
          ref={trackRef}
          className="relative w-6 shrink-0 border-l border-paper-line bg-paper"
        >
          <div
            onPointerDown={onThumbDown}
            onPointerMove={onThumbMove}
            onPointerUp={onThumbUp}
            onPointerCancel={onThumbUp}
            style={{
              top: `calc((100% - ${THUMB}px) * ${pos})`,
              width: THUMB,
              height: THUMB,
            }}
            className="absolute left-0.5 rounded-sm bg-marker shadow cursor-grab
                       active:cursor-grabbing touch-none"
          />
        </div>
      </div>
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
    const timer = setInterval(refresh, 100);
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

  function pick(id: string) {
    setSelectedId(id);
    setShown(true);
    setVisible(PAGE);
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
        if (ok) setShown(s.shown);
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
  const tests = useMemo(() => {
    const seen = new Map<string, string>();
    (rows ?? []).forEach((r) => {
      if (!seen.has(r.testId)) seen.set(r.testId, r.testTitle);
    });
    return Array.from(seen, ([id, title]) => ({ id, title }));
  }, [rows]);

  const groups = useMemo(() => {
    const seen = new Map<string, { name: string; order: number }>();
    (rows ?? []).forEach((r) => {
      const id = r.groupId ?? "none";
      if (!seen.has(id)) seen.set(id, { name: r.groupName, order: r.groupOrder });
    });
    return Array.from(seen, ([id, g]) => ({ id, title: g.name, order: g.order }))
      .sort((a, c) => a.order - c.order || a.title.localeCompare(c.title))
      .map(({ id, title }) => ({ id, title }));
  }, [rows]);

    const students = useMemo(() => {
    const seen = new Map<string, { name: string; gOrder: number; sOrder: number }>();
    (rows ?? []).forEach((r) => {
      if (!seen.has(r.studentId)) {
        seen.set(r.studentId, {
          name: r.studentName,
          gOrder: r.groupOrder,
          sOrder: r.studentOrder,
        });
      }
    });
    return Array.from(seen, ([id, s]) => ({ id, title: s.name, ...s }))
      .sort(
        (a, c) =>
          a.gOrder - c.gOrder || a.sOrder - c.sOrder || a.title.localeCompare(c.title)
      )
      .map(({ id, title }) => ({ id, title }));
  }, [rows]);

  const list = useMemo(() => {
    if (!rows || !shown) return [];
        if (view === "chronological") {
      return rows.map((r) => ({
        key: `${r.eventKey}:${r.studentId}`,
        node: <ChronoRow row={r} studentMode={layoutStudent} retake={studentMode} onRetake={(r) => (r.canRetake ? setRetakeRow(r) : setLimitOpen(true))} />,
      }));
    }
    if (view === "by-result") {
      return rows
        .filter((r) => pctOf(r) === Number(selectedId))
        .map((r) => ({
          key: `${r.eventKey}:${r.studentId}`,
          node: <ResultFrame row={r} />,
        }));
    }
    if (view === "by-student") {
      return rows
        .filter((r) => r.studentId === selectedId)
        .map((r) => ({
          key: `${r.eventKey}:${r.studentId}`,
          node: <StudentFrame row={r} />,
        }));
    }
    if (view === "by-group") {
      return buildEventBlocks(
        rows.filter((r) => (r.groupId ?? "none") === selectedId)
      ).map((b) => ({ key: b.key, node: <EventFrame block={b} /> }));
    }
    return buildBlocks(
      view === "by-test" ? rows.filter((r) => r.testId === selectedId) : rows
    ).map((b) => ({ key: b.key, node: <TestFrame block={b} /> }));
  }, [rows, shown, view, selectedId, studentMode, layoutStudent]);

  const results = shown && (
    <>
      {list.length === 0 && !error && (
        <p className="text-sm text-ink-soft text-center">
          {view === "by-result"
            ? "ამ შედეგით ტესტი არავის აქვს ჩატარებული"
            : historyBase
            ? "ჯერ არაფერი აქვს გაკეთებული."
            : studentMode
            ? "ჯერ არაფერი გაქვთ გაკეთებული."
            : "ჩატარებული ტესტები ჯერ არ არის"}
        </p>
      )}

      {view === "chronological" ? (
        list.length > 0 && (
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
        )
      ) : (
        list.slice(0, visible).map((item) => (
          <div key={item.key}>{item.node}</div>
        ))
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
          {teacherHome && (
            <DropdownSelect
              value={view}
              onChange={changeView}
              options={VIEWS}
              placeholder="აირჩიე გამოჩენის პრინციპი"
              flipArrow
              centered
              borderClassName="border-marker/50"
            />
          )}

          {loading && (
            <p className="text-sm text-ink-soft text-center">იტვირთება...</p>
          )}
          {error && <p className="text-sm text-danger text-center">{error}</p>}
          {retakeError && (
            <p className="text-sm text-danger text-center">{retakeError}</p>
          )}

          {view === "by-test" && (
            <ScrollPicker
              title="მონიშნეთ ტესტი"
              items={tests}
              value={selectedId}
              onChange={pick}
              emptyText="ჩატარებული ტესტები ჯერ არ არის"
            />
          )}

          {view === "by-group" && (
            <ScrollPicker
              title="მონიშნეთ ჯგუფი"
              items={groups}
              value={selectedId}
              onChange={pick}
              emptyText="ჩატარებული ტესტები ჯერ არ არის"
            />
          )}

          {view === "by-student" && (
            <ScrollPicker
              title="მონიშნეთ მოსწავლე"
              items={students}
              value={selectedId}
              onChange={pick}
              emptyText="ჩატარებული ტესტები ჯერ არ არის"
            />
          )}

          {view === "by-result" && (
            <ScrollPicker
              title="მონიშნეთ შედეგი"
              items={PERCENTS}
              value={selectedId}
              onChange={pick}
              emptyText=""
            />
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