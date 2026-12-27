"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import MapViewer from "@/components/map-viewer";
import { MAP_TIME_SECONDS, OPTION_LETTERS } from "@/lib/test-taking";
import { saveProgress, type SavedAnswer, type SavedTest } from "@/lib/test-progress";

const MAP_MAX_SCREEN = 0.55; // რუკა ეკრანის სიმაღლის ამ ნაწილზე მეტს არ იკავებს
const TAP_MOVE = 6; // px — სახელურზე: ამაზე ნაკლები მოძრაობა უბრალო დაჭერაა

function clock(seconds: number) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(seconds / 60))}:${p(seconds % 60)}`;
}

// მწვანე → წითელი, როგორც mcq ტესტის წამზომი
function clockColor(left: number) {
  const ratio = Math.max(0, Math.min(1, left / MAP_TIME_SECONDS));
  const c = (a: number, b: number) => Math.round(a + (b - a) * ratio);
  return `rgb(${c(0xdc, 0x16)}, ${c(0x26, 0xa3)}, ${c(0x26, 0x4a)})`;
}

// რუკის ანალიზი: ერთი გვერდი. ზემოთ მიმაგრებული რუკა, რომელიც სახელურით იკეცება (ჟალუზივით),
// ქვემოთ ყველა შეკითხვა. შეკითხვები რუკის პანელის ქვეშ იმალება სქროლისას.
export default function MapTest({
  test,
  startedAt,
  initialAnswers,
  onSubmit,
}: {
  test: SavedTest;
  startedAt: number; // ms; შეწყვეტილზე უკვე გატარებული დრო გამოკლებულია
  initialAnswers: (SavedAnswer | null)[];
  onSubmit: (answers: SavedAnswer[]) => void;
}) {
  const { questions } = test;
  const [selected, setSelected] = useState<(string | null)[]>(() =>
    questions.map((q) => initialAnswers.find((a) => a?.questionId === q.id)?.selectedOptionId ?? null)
  );
  const selectedRef = useRef(selected);
  const sent = useRef(false);
  const [elapsed, setElapsed] = useState(() => Math.floor((Date.now() - startedAt) / 1000));

  // --- პასუხები და შენახვა ტელეფონში ---
  const persist = useCallback(() => {
    if (sent.current) return;
    saveProgress({
      v: 1,
      sentTestId: test.sentTestId,
      test,
      answers: questions.map((q, i) =>
        selectedRef.current[i] ? { questionId: q.id, selectedOptionId: selectedRef.current[i] } : null
      ),
      questionIndex: questions.length, // „მიმდინარე შეკითხვა" აქ არ არის
      selected: null,
      elapsedMs: Date.now() - startedAt,
    });
  }, [test, questions, startedAt]);

  function choose(index: number, optionId: string) {
    const next = selectedRef.current.map((s, i) => (i === index ? optionId : s));
    selectedRef.current = next;
    setSelected(next);
    if (missing === index) setMissing(null);
    persist();
  }

  useEffect(() => {
    persist();
    const id = setInterval(persist, 5000);
    const onHide = () => {
      if (document.visibilityState === "hidden") persist();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", persist);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", persist);
    };
  }, [persist]);

  // --- დასრულება ---
  const send = useCallback(() => {
    if (sent.current) return;
    sent.current = true;
    onSubmit(questions.map((q, i) => ({ questionId: q.id, selectedOptionId: selectedRef.current[i] })));
  }, [questions, onSubmit]);

  // საათი; 00:00-ზე ტესტი იმ მდგომარეობაში სრულდება, რაც არის
  useEffect(() => {
    const tick = () => {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      setElapsed(s);
      if (test.timerEnabled && s >= MAP_TIME_SECONDS) send();
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [startedAt, test.timerEnabled, send]);

  // --- რუკის პანელი ---
  const panelRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(0); // გაშლილი რუკის სიმაღლე
  const [open, setOpen] = useState(true);
  const [dragH, setDragH] = useState<number | null>(null); // სახელურის თრევისას
  const drag = useRef<{ y: number; h: number; moved: boolean; now: number } | null>(null);
  const height = dragH ?? (open ? full : 0);

  useLayoutEffect(() => {
    const measure = () =>
      setFull(
        Math.round(Math.min(document.documentElement.clientWidth, window.innerHeight * MAP_MAX_SCREEN))
      );
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  function handleDown(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, h: height, moved: false, now: height };
  }
  function handleMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dy) < TAP_MOVE) return;
    d.moved = true;
    d.now = Math.max(0, Math.min(full, d.h + dy));
    setDragH(d.now);
  }
  function handleUp() {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setDragH(null);
    if (!d.moved) setOpen(d.h < full / 2);
    // სიმაღლის 1/5-ით გაწევა საკმარისია, დანარჩენს თვითონ ასრულებს
    else setOpen(d.now > d.h ? d.now > full * 0.2 : d.now > full * 0.8);
  }

  // --- „წარდგენა": გამოტოვებულზე გადახტომა ---
  const questionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [missing, setMissing] = useState<number | null>(null);
  const [jump, setJump] = useState(0);

  function handleSubmit() {
    const first = selectedRef.current.findIndex((s) => !s);
    if (first === -1) {
      send();
      return;
    }
    setMissing(first);
    setJump((n) => n + 1);
  }

  useLayoutEffect(() => {
    if (jump === 0 || missing === null) return;
    const el = questionRefs.current[missing];
    const panel = panelRef.current;
    if (!el || !panel) return;
    const rect = el.getBoundingClientRect();
    const bottom = panel.getBoundingClientRect().bottom;
    // გაშლილი რუკის ქვემოთ შეკითხვა პასუხებიანად თუ არ ეტევა, რუკა იკეცება
    if (rect.height > window.innerHeight - bottom - 12) setOpen(false);
    window.scrollTo({ top: rect.top + window.scrollY - bottom - 12, behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump]);

  const left = Math.max(0, MAP_TIME_SECONDS - elapsed);

  return (
    // overflow-anchor: რუკის აკეცვისას შეკითხვები მასთან ერთად ადის
    <main className="min-h-screen pb-10" style={{ overflowAnchor: "none" }}>
      <div
        ref={panelRef}
        className="sticky z-20 bg-white"
        style={{ top: "env(safe-area-inset-top)" }}
      >
        <div
          className="relative overflow-hidden border-b border-paper-edge"
          style={{ height, transition: dragH === null ? "height 280ms ease-out" : "none" }}
        >
          {/* ქვედა კიდეზეა მიბმული: აკეცვისას რუკა ზემოთ მიდის */}
          <div className="absolute inset-x-0 bottom-0" style={{ height: full }}>
            {test.mapImageId && <MapViewer mapId={test.mapImageId} />}
          </div>
        </div>
        {/* სახელური. დასაჭერი არე ხაზზე დიდია; ფონი ხაზის ქვემოთ 2px-ზე მთავრდება */}
        <button
          type="button"
          aria-label={open ? "რუკის აკეცვა" : "რუკის ჩამოშლა"}
          aria-expanded={open}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          onClick={(e) => {
            if (e.detail === 0) setOpen((v) => !v); // კლავიატურა
          }}
          className="relative block w-full pt-2 pb-0.5 cursor-grab touch-none
                     after:absolute after:inset-x-1/4 after:-top-3 after:-bottom-2.5 after:content-['']"
        >
          <span className="mx-auto block h-[5px] w-[34%] rounded-full bg-ink" />
        </button>
      </div>

      <div className="w-[90%] mx-auto pt-5">
        <div className="border-[2.5px] border-paper-line rounded-md bg-paper px-4 py-3 mb-6">
          <p className="text-sm text-ink-soft">ტესტი: {test.title}</p>
        </div>

        {questions.map((q, i) => (
          <div
            key={q.id}
            ref={(el) => {
              questionRefs.current[i] = el;
            }}
            className="mb-8"
          >
            {missing === i && (
              <p role="alert" className="text-sm text-danger mb-2">
                გთხოვთ მონიშნეთ ყველა პასუხი
              </p>
            )}
            <div className="flex border border-paper-line rounded-md bg-white mb-3">
              <span className="shrink-0 border-r border-paper-line px-3 py-4 text-ink-soft">#{i + 1}</span>
              <p className="px-3 py-4 text-ink">{q.prompt}</p>
            </div>
            <div className="flex flex-col gap-2">
              {q.options.map((o, oi) => (
                <label
                  key={o.id}
                  className={`flex items-center gap-3 border rounded-sm px-4 py-3 cursor-pointer transition-colors bg-white ${
                    selected[i] === o.id ? "border-marker" : "border-paper-line hover:border-ink-soft"
                  }`}
                >
                  <span className="text-ink-soft text-sm w-4">{OPTION_LETTERS[oi]}</span>
                  <input
                    type="radio"
                    name={`answer-${q.id}`}
                    checked={selected[i] === o.id}
                    onChange={() => choose(i, o.id)}
                    className="accent-marker"
                  />
                  <span className="text-ink text-sm">{o.text}</span>
                </label>
              ))}
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={handleSubmit}
          className="rounded-full bg-gold text-ink font-medium px-8 py-2.5 hover:bg-gold-hover transition-colors"
        >
          წარდგენა
        </button>
      </div>

      {/* საათი ყოველთვის ჩანს ეკრანის ქვედა მარჯვენა კუთხეში */}
      <div
        role="timer"
        className="fixed right-[5%] z-30 rounded-full border border-paper-line bg-white px-3 py-1
                   text-sm tabular-nums shadow-sm pointer-events-none"
        style={{
          bottom: "calc(env(safe-area-inset-bottom) + 14px)",
          color: test.timerEnabled ? clockColor(left) : undefined,
        }}
      >
        {clock(test.timerEnabled ? left : elapsed)}
      </div>
    </main>
  );
}
