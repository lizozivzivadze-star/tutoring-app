"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import LoadingBar from "@/components/loading-bar";

// FlashCards: mcq ტესტის შეკითხვა-პასუხის წყვილები შემთხვევითი რიგით.
// 10 წამი → (დაჭერა ან დროის ამოწურვა) პასუხი ჩანს → ♥ (ვიცოდი — ბარათი ამ რაუნდიდან გადის)
// ან „შემდეგი" (ბარათი რჩება და ისევ ამოვარდება). ყველა ♥ — რაუნდი დასრულდა.
// 60 წამი უმოქმედობა გახსნილ პასუხზე — ტესტი ითიშება. შუაში გაწყვეტა — პროგრესი იკარგება.
const CARD_SECONDS = 10;
const IDLE_SECONDS = 60;
const RETURN_SECONDS = 30;

type Card = { id: string; question: string; answer: string };
type Stage = "loading" | "error" | "instructions" | "card" | "done";

function timeColor(left: number) {
  const ratio = Math.max(0, Math.min(1, left / CARD_SECONDS));
  const c = (a: number, b: number) => Math.round(a + (b - a) * ratio);
  return `rgb(${c(0xdc, 0x16)}, ${c(0x26, 0xa3)}, ${c(0x26, 0x4a)})`;
}

export default function FlashCardsPage() {
  const { testId } = useParams<{ testId: string }>();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("loading");
  const [theme, setTheme] = useState("");
  const [cards, setCards] = useState<Card[]>([]);
  const [left, setLeft] = useState<string[]>([]); // ჯერ „უცოდინარი" ბარათები
  const [current, setCurrent] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [seconds, setSeconds] = useState(CARD_SECONDS);
  const [idle, setIdle] = useState(IDLE_SECONDS);
  const [returnLeft, setReturnLeft] = useState(RETURN_SECONDS);
  const lastShown = useRef<string | null>(null);

  useEffect(() => {
    fetch(`/api/student/flashcards/${testId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setTheme(d.theme);
        setCards(d.cards);
        setStage(d.cards.length > 0 ? "instructions" : "error");
      })
      .catch(() => setStage("error"));
  }, [testId]);

  // შემდეგი ბარათი შემთხვევით (თუ სხვა დარჩა — არა იგივე ზედიზედ)
  const draw = useCallback((pool: string[]) => {
    const choices = pool.length > 1 ? pool.filter((id) => id !== lastShown.current) : pool;
    const id = choices[Math.floor(Math.random() * choices.length)];
    lastShown.current = id;
    setCurrent(id);
    setRevealed(false);
    setSeconds(CARD_SECONDS);
    setIdle(IDLE_SECONDS);
  }, []);

  function start() {
    const ids = cards.map((c) => c.id);
    setLeft(ids);
    draw(ids);
    setStage("card");
  }

  const finish = useCallback(() => {
    setStage("done");
    // მასწავლებლის გამოგზავნილი FlashCards (?sent=...) — „ახალი ტესტებიდან" ქრება
    const sentTestId = new URLSearchParams(window.location.search).get("sent");
    if (sentTestId) {
      fetch(`/api/student/flashcards/${testId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentTestId }),
      }).catch(() => {});
    }
  }, [testId]);

  function know() {
    const pool = left.filter((id) => id !== current);
    setLeft(pool);
    if (pool.length === 0) finish();
    else draw(pool);
  }

  function nextCard() {
    if (left.length <= 1) {
      finish();
      return;
    }
    draw(left);
  }

  // 10 წამი — დრო თუ გავიდა, პასუხი თავად ჩნდება
  useEffect(() => {
    if (stage !== "card" || revealed) return;
    if (seconds <= 0) {
      setRevealed(true);
      return;
    }
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [stage, revealed, seconds]);

  // გახსნილ პასუხზე 60 წამი უმოქმედობა — ტესტი ითიშება
  useEffect(() => {
    if (stage !== "card" || !revealed) return;
    if (idle <= 0) {
      router.push("/dashboard/student");
      return;
    }
    const t = setTimeout(() => setIdle((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [stage, revealed, idle, router]);

  // დასრულების გვერდი: 30 წამში dashboard-ზე
  useEffect(() => {
    if (stage !== "done") return;
    if (returnLeft <= 0) {
      router.push("/dashboard/student");
      return;
    }
    const t = setTimeout(() => setReturnLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [stage, returnLeft, router]);

  if (stage === "loading") {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <LoadingBar />
      </main>
    );
  }
  if (stage === "error") {
    return (
      <main className="min-h-screen flex items-center justify-center px-6">
        <p className="text-sm text-danger text-center">FlashCards ვერ მოიძებნა.</p>
      </main>
    );
  }

  if (stage === "instructions") {
    const points = [
      `სულ არის ${cards.length} FlashCard. თითოეულისთვის დრო გაქვთ ${CARD_SECONDS} წამი.`,
      "FlashCard-ზე ჩანს 1 შეკითხვა. იცით პასუხი? აწკაპუნებთ ეკრანზე, წამზომი ჩერდება და გამოჩნდება პასუხი.",
      "თუ სწორი აღმოჩნდით და პასუხი იცოდით, აწკაპუნებთ ♥️-ზე, რითაც მონიშნავთ, რომ ეს შეკითხვა იცით და აღარ გამოგიჩნდეთ ამ რაუნდზე.",
      "თუ არასწორად გცოდნიათ, მაშინ გაიაზრეთ (სწავლაა ხომ მიზანი?) და დააწკაპუნეთ ღილაკზე „შემდეგი“. ეს შეკითხვა დარჩება და უკანვე მოგიბრუნდებათ ამავე რაუნდზე.",
      "როგორც კი ♥️-ების რაოდენობა 🔶-ების რაოდენობას გაუტოლდება, ტესტი დასრულდება.",
    ];
    return (
      <main className="min-h-screen flex justify-center pt-12 pb-28">
        <div className="w-[90%]">
          <h1 className="font-display text-lg text-ink border-b border-paper-line pb-2 mb-4 text-center">
            FlashCards ინსტრუქცია
          </h1>
          <div className="text-sm text-ink-soft mb-12 text-center flex flex-col gap-4">
            {points.map((p, i) => (
              <div key={i} className="flex flex-col gap-4">
                {i > 0 && <hr className="mx-auto w-1/4 border-paper-line" />}
                <p>
                  {i + 1}. {p}
                </p>
              </div>
            ))}
          </div>
          <button
            onClick={start}
            className="w-full rounded-full bg-gold text-ink font-medium py-3 hover:bg-gold-hover transition-colors"
          >
            დაწყება
          </button>
        </div>
      </main>
    );
  }

  if (stage === "done") {
    return (
      <main className="min-h-dvh flex justify-center pt-[12dvh]">
        <div className="w-[90%] flex flex-col items-center gap-6 text-center">
          {/* BOOM — კომიქსის „აფეთქების" ბუშტი (სკეჩი FC2) */}
          <div className="boom-pop relative w-72 max-w-full aspect-[300/220]">
            <svg viewBox="0 0 300 220" className="absolute inset-0 w-full h-full text-marker" aria-hidden="true">
              <path
                d="M70,110 C55,70 95,40 140,35 C170,20 200,25 215,45 C245,50 250,80 245,105 C270,125 265,160 240,175 C225,205 180,215 140,200 C110,215 75,205 60,180 L12,166 L64,150 C55,138 60,120 70,110 Z"
                fill="#fff4cc"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinejoin="round"
              />
            </svg>
            <p className="boom-text absolute inset-0 flex items-center justify-center pl-8 pt-2 font-display text-6xl font-extrabold tracking-wider text-marker">
              BOOM
            </p>
          </div>
          <p className="text-ink">თქვენ წარმატებით დახურეთ რაუნდი</p>
          <div className="w-full border-t border-paper-line" />
          <Link href="/dashboard/student" className="text-sm text-marker font-medium">
            დაბრუნება dashboard-ზე
          </Link>
          <p className="text-sm text-ink-soft">↓ {returnLeft}</p>
        </div>
      </main>
    );
  }

  const card = cards.find((c) => c.id === current);
  const known = cards.length - left.length;

  return (
    <main className="min-h-screen py-8">
      <div className="w-[90%] mx-auto flex flex-col gap-4">
        <h1 className="font-display text-lg text-ink">FlashCards</h1>
        <div className="border-[2.5px] border-paper-line rounded-md bg-paper px-4 py-3">
          <p className="text-sm text-ink-soft">თემა: {theme}</p>
        </div>
        <div className="border border-paper-line rounded-md bg-white px-4 py-4">
          <p className="text-ink">{card?.question}</p>
        </div>

        <div className="flex items-stretch gap-3">
          <button
            type="button"
            onClick={() => setRevealed(true)}
            disabled={revealed}
            className="flex-1 min-h-40 border border-paper-line rounded-md bg-white px-4 py-4 flex items-center justify-center text-center"
          >
            {revealed ? (
              <span className="text-ink font-medium">{card?.answer}</span>
            ) : (
              <span className="text-2xl font-medium" style={{ color: timeColor(seconds) }}>
                ↓ {seconds}
              </span>
            )}
          </button>
          <div className="flex flex-col items-center justify-center gap-4 w-14 shrink-0">
            <span className="relative flex h-12 w-12 items-center justify-center">
              <span className="absolute inset-1.5 rotate-45 rounded-sm bg-[#ffb74d]" />
              <span className="relative text-sm font-bold text-ink">{left.length}</span>
            </span>
            <button
              type="button"
              onClick={know}
              disabled={!revealed}
              aria-label="ვიცოდი"
              className="flex flex-col items-center disabled:opacity-40"
            >
              <span className="text-3xl leading-none">♥️</span>
              <span className="text-sm text-ink tabular-nums">{known}</span>
            </button>
          </div>
        </div>

        <button
          onClick={nextCard}
          disabled={!revealed}
          className="self-start rounded-full bg-gold text-ink font-medium px-8 py-2.5 hover:bg-gold-hover transition-colors disabled:opacity-50"
        >
          {left.length <= 1 ? "დასრულება" : "შემდეგი"}
        </button>
      </div>
    </main>
  );
}
