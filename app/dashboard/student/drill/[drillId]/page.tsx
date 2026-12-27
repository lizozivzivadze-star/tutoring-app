"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import LoadingBar from "@/components/loading-bar";
import DrillReview, { type DrillData } from "@/components/drill-review";

// რენდომ (გამეორება) და ქრეშ (შეცდომების გამოსწორება) ტესტი.
// mcq-სგან განსხვავება: თითო შეკითხვის თავზე თემა; მონიშვნისთანავე სწორი პასუხი მწვანდება,
// არასწორები წითლდება, მონიშნულს იისფერი კანტი აქვს (სწორს — გარედან ოქროსფერიც); უკან დაბრუნება არ შეიძლება;
// ეკრანიდან გასვლისას ტესტი ითიშება, მაგრამ არ სრულდება: პასუხები შენახულია და dashboard-იდან
// იქიდან გრძელდება, სადაც გაჩერდა. არქივსა და რიცხვებში მხოლოდ ბოლომდე დასრულებული ტესტი ხვდება.
const SECONDS = 30;
const RETURN_SECONDS = 60;

// სად გაჩერდა და რამდენი დრო გაატარა (ტელეფონში)
const KEY = (id: string) => `tvinion:drill:${id}`;
// set — შეკითხვების ნაკრები: დაუწყებელი ტესტი შეიძლება თავიდან აიწყოს, მაშინ ადგილი აღარ ვარგა
function loadPos(id: string, set: string): { index: number; ms: number } {
  try {
    const p = JSON.parse(localStorage.getItem(KEY(id)) ?? "null");
    // იგივე ნაკრები, ან ბოლოში შეკითხვები დაემატა (pool გაიზარდა)
    if (!p?.set || (p.set !== set && !set.startsWith(p.set + ","))) return { index: 0, ms: 0 };
    return { index: Number(p?.index) || 0, ms: Number(p?.ms) || 0 };
  } catch {
    return { index: 0, ms: 0 };
  }
}
function savePos(id: string, set: string, index: number, ms: number) {
  try {
    localStorage.setItem(KEY(id), JSON.stringify({ set, index, ms }));
  } catch {}
}

type Stage = "loading" | "review" | "instructions" | "question" | "finishing" | "finished" | "error";
type Result = { correct: number; total: number; poolLeft: number };

function timeColor(left: number) {
  const ratio = Math.max(0, Math.min(1, left / SECONDS));
  const from = { r: 0xdc, g: 0x26, b: 0x26 };
  const to = { r: 0x16, g: 0xa3, b: 0x4a };
  const c = (a: number, b: number) => Math.round(a + (b - a) * ratio);
  return `rgb(${c(from.r, to.r)}, ${c(from.g, to.g)}, ${c(from.b, to.b)})`;
}

export default function DrillPage() {
  const { drillId } = useParams<{ drillId: string }>();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("loading");
  const [data, setData] = useState<DrillData | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [correctId, setCorrectId] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(SECONDS);
  const [result, setResult] = useState<Result | null>(null);
  const [returnLeft, setReturnLeft] = useState(RETURN_SECONDS);
  const startedAt = useRef<number | null>(null);
  const finishing = useRef(false);
  const qSet = useRef("");
  const spent = useRef(0); // ტესტზე გატარებული დრო (ms), შეწყვეტების გარეშე
  const [hidden, setHidden] = useState(false); // აპი უკანა პლანზეა — დრო ჩერდება

  useEffect(() => {
    fetch(`/api/drills/${drillId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: DrillData) => {
        setData(d);
        if (d.completedAt) {
          setStage("review");
          return;
        }
        // შეწყვეტილი ტესტი იქიდან გრძელდება, სადაც გაჩერდა (ნაპასუხები აღარ მეორდება)
        const pos = loadPos(drillId, d.questions.map((q) => q.id).join());
        const lastAnswered = d.questions.reduce((m, q, i) => (q.answered ? i : m), -1);
        qSet.current = d.questions.map((q) => q.id).join();
        spent.current = pos.ms;
        setIndex(Math.min(d.questions.length, Math.max(pos.index, lastAnswered + 1)));
        setStage("instructions");
      })
      .catch(() => setStage("error"));
  }, [drillId]);

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    setStage("finishing");
    if (startedAt.current) spent.current += Date.now() - startedAt.current;
    startedAt.current = null;
    const durationSeconds = spent.current > 0 ? Math.round(spent.current / 1000) : null;
    // ინტერნეტი თუ არ არის: დასრულება შემდეგ გახსნაზე განმეორდება
    savePos(drillId, qSet.current, Number.MAX_SAFE_INTEGER, spent.current);
    try {
      const res = await fetch(`/api/drills/${drillId}/finish`, {
        method: "POST",
        body: JSON.stringify({ durationSeconds, done: true }),
      });
      if (!res.ok) throw new Error();
      setResult(await res.json());
      try {
        localStorage.removeItem(KEY(drillId));
      } catch {}
    } catch {
      setResult(null);
    }
    setStage("finished");
  }, [drillId]);

  const next = useCallback(() => {
    if (!data) return;
    const n = index + 1;
    if (n >= data.questions.length) {
      finish();
      return;
    }
    setIndex(n);
    setSelected(null);
    setCorrectId(null);
    setAnswered(false);
    setSecondsLeft(SECONDS);
  }, [data, index, finish]);

  async function choose(optionId: string) {
    if (answered || !data) return;
    setSelected(optionId);
    setAnswered(true);
    try {
      const res = await fetch(`/api/drills/${drillId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: data.questions[index].id, selectedOptionId: optionId }),
      });
      const d = await res.json();
      setCorrectId(d.correctOptionId ?? null);
    } catch {}
  }

  // 30 წამი თითო შეკითხვაზე; პასუხის შემდეგ ჩერდება; დრო თუ გავიდა — შემდეგი
  useEffect(() => {
    if (stage !== "question" || answered || hidden) return;
    if (secondsLeft <= 0) {
      next();
      return;
    }
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [stage, answered, hidden, secondsLeft, next]);

  // ადგილის დამახსოვრება: ყოველ შეკითხვაზე და პასუხზე
  const place = answered ? index + 1 : index;
  useEffect(() => {
    if (stage !== "question") return;
    const now = () => spent.current + (startedAt.current ? Date.now() - startedAt.current : 0);
    savePos(drillId, qSet.current, place, now());
    const onVisibility = () => {
      const away = document.visibilityState === "hidden";
      if (away) {
        spent.current = now();
        startedAt.current = null;
        savePos(drillId, qSet.current, place, spent.current);
        router.replace("/dashboard/student"); // გავიდა ეკრანიდან — ტესტი ითიშება
      } else if (!startedAt.current) {
        startedAt.current = Date.now();
      }
      setHidden(away);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (!finishing.current) savePos(drillId, qSet.current, place, now());
    };
  }, [stage, drillId, place, router]);

  // დასრულების გვერდი: 60 წამში dashboard-ზე ბრუნდება
  useEffect(() => {
    if (stage !== "finished") return;
    if (returnLeft <= 0) {
      router.push("/dashboard/student");
      return;
    }
    const t = setTimeout(() => setReturnLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [stage, returnLeft, router]);

  if (stage === "loading" || stage === "finishing") {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <LoadingBar />
      </main>
    );
  }
  if (stage === "error" || !data) {
    return (
      <main className="min-h-screen flex items-center justify-center px-6">
        <p className="text-sm text-danger text-center">ტესტი ვერ მოიძებნა.</p>
      </main>
    );
  }
  if (stage === "review") {
    return <DrillReview data={data} backHref="/dashboard/student" backLabel="დაშბორდზე დაბრუნება" />;
  }

  const word = data.kind === "crash" ? "ქრეშ" : "რენდომ";
  const total = data.questions.length;

  if (stage === "instructions") {
    return (
      <main className="min-h-screen flex justify-center pt-12 pb-28">
        <div className="w-[90%]">
          <h1 className="font-display text-lg text-ink border-b border-paper-line pb-2 mb-4 text-center">
            {word} T ინსტრუქცია
          </h1>
          <div className="text-sm text-ink-soft mb-12 text-center flex flex-col gap-4">
            <p>წინ {total} შემთხვევითი წესით შერჩეული შეკითხვაა. თემები არეულია.</p>
            <hr className="mx-auto w-1/4 border-paper-line" />
            <p>თითოეულს 4 პასუხის ვარიანტი აქვს, საიდანაც 1 სწორია.</p>
            <hr className="mx-auto w-1/4 border-paper-line" />
            <p>მონიშვნისთანავე სწორი პასუხი გამწვანდება, არასწორები კი გაწითლდება.</p>
            <hr className="mx-auto w-1/4 border-paper-line" />
            <p>თითო შეკითხვაზე {SECONDS} წამი გაქვთ.</p>
          </div>
          <button
            onClick={() => {
              startedAt.current = Date.now();
              if (index >= total) finish();
              else setStage("question");
            }}
            className="w-full rounded-full bg-gold text-ink font-medium py-3 hover:bg-gold-hover transition-colors"
          >
            {index > 0 ? "გაგრძელება" : "დაწყება"}
          </button>
        </div>
      </main>
    );
  }

  if (stage === "finished") {
    return (
      <main className="min-h-screen flex justify-center pt-12 pb-28">
        <div className="w-[90%] text-sm text-ink-soft text-center flex flex-col gap-4">
          <p>თქვენ სწორად უპასუხეთ {result?.correct ?? 0} შეკითხვას.</p>
          <hr className="mx-auto w-1/4 border-paper-line" />
          <p>
            {word} pool-ში კიდევ {result?.poolLeft ?? 0} შეკითხვაა.
          </p>
          <hr className="mx-auto w-1/4 border-paper-line" />
          <p>ავაწყოთ კიდევ ერთი განმეორების ტესტი?</p>
          <hr className="mx-auto w-1/4 border-paper-line" />
          <p>თუ შეცდომების გასწორების ტესტი აგიწყოთ?</p>
          <hr className="mx-auto w-1/4 border-paper-line" />
          <Link href="/dashboard/student" className="text-marker font-medium">
            dashboard-ზე დაბრუნება
          </Link>
          <p className="text-ink-soft">↓ {returnLeft}</p>
        </div>
      </main>
    );
  }

  const q = data.questions[index];
  const won = answered && !!correctId && selected === correctId;

  return (
    <main className="min-h-screen py-8">
      <div className="w-[90%] mx-auto">
        <div className="border-[2.5px] border-paper-line rounded-md bg-paper px-4 py-3 mb-6">
          <p className="text-sm text-ink-soft mb-1">თემა: {q.theme}</p>
          <p className="text-sm text-ink-soft">
            შეკითხვა #{index + 1} - {total}
          </p>
        </div>

        <div className="border border-paper-line rounded-md bg-white px-4 py-4 mb-4">
          <p className="text-ink">{q.prompt}</p>
        </div>

        <div className="flex flex-col gap-2 mb-6">
          {q.options.map((o, i) => {
            const bg = !answered || !correctId ? "bg-white" : o.id === correctId ? "bg-[#cdeccd]" : "bg-[#f9d3cf]";
            // გაცემული პასუხი — იისფერი კანტი; თუ სწორია, გარედან ოქროსფერიც
            const border =
              answered && o.id === selected
                ? `border-[3px] border-marker ${o.id === correctId ? "ring-[3px] ring-gold" : ""}`
                : "border border-paper-line";
            return (
              <button
                key={o.id}
                type="button"
                disabled={answered}
                onClick={() => choose(o.id)}
                className={`flex items-center gap-3 rounded-sm px-4 py-3 text-left transition-colors ${bg} ${border}`}
              >
                <span className="text-ink-soft text-sm w-4">{i + 1}</span>
                <span className="text-ink text-sm">{o.text}</span>
              </button>
            );
          })}
        </div>

        {won && <p className="drill-cheer text-center text-lg font-medium text-ledger mb-4">🎉 ყოჩაღ! 🎉</p>}

        <div className="flex items-center justify-between">
          <button
            onClick={next}
            className="rounded-full bg-gold text-ink font-medium px-8 py-2.5 hover:bg-gold-hover transition-colors"
          >
            {index + 1 >= total ? "დასრულება" : "შემდეგი"}
          </button>
          {!answered && (
            <p className="text-sm font-normal" style={{ color: timeColor(secondsLeft) }}>
              {secondsLeft}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
