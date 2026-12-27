"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import LoadingBar from "@/components/loading-bar";
import ConfirmDialog from "@/components/confirm-dialog";
import DoneTestsList, { DTStat, DTTest, DTTheme, scrollToTest } from "@/components/done-tests-list";
import { setStudentDrills, setStudentPendingCount } from "../student-tabs";

// მოსწავლის „ტესტები" გვერდი (B2): ტესტების იგივე სია, რაც მასწავლებელს აქვს (დახურულების გარეშე) —
// რა აქვს გაკეთებული (რა შედეგით) და რა არა. „დაწყება →" ტესტს პირდაპირ იწყებს (ინსტრუქციის გვერდი).

type Theme = DTTheme & { tests: (DTTest & { publishedQuestionCount: number })[] };
type Info = { pendingSentTestId: string | null; redoSentTestId: string | null; canRetake: boolean };
type Data = {
  themes: Theme[];
  stats: Record<string, DTStat>;
  info: Record<string, Info>;
  lastDoneTestId: string | null;
  pendingCount: number;
};

export default function StudentTestsPage() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  // რენდომ/ქრეშ pool-ები და ღია ტესტები
  const [drills, setDrills] = useState<{
    pools: { random: number; crash: number };
    drills: { random: { id: string; count: number } | null; crash: { id: string; count: number } | null };
  } | null>(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [flashId, setFlashId] = useState<string | null>(null);
  const [retakeTest, setRetakeTest] = useState<DTTest | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);
  const [retakeError, setRetakeError] = useState("");
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(async () => {
    const res = await fetch("/api/student/tests", { cache: "no-store" });
    const d = await res.json().catch(() => null);
    if (!res.ok || !d) {
      setError(d?.error ?? "მონაცემები ვერ ჩაიტვირთა");
      return;
    }
    setData(d);
    setStudentPendingCount(d.pendingCount ?? 0);
    fetch("/api/student/drills")
      .then((r) => (r.ok ? r.json() : null))
      .then((x) => {
        if (x) setDrills(x);
        setStudentDrills(x?.drills ?? null);
      })
      .catch(() => setStudentDrills(null));
  }, []);

  useEffect(() => {
    load();
    return () => clearTimeout(flashTimer.current);
  }, [load]);

  // ჩანს ყველა ღია ტესტი; დახურული — მხოლოდ თუ უკვე გამოგზავნილი/გაკეთებული აქვს
  const visible = (t: DTTest) => t.published && (t.activated || !!data?.info[t.id]);

  // „დაწყება →": გამოგზავნილი გაუკეთებელი თუ არის — ის, თუ არა — მოსწავლე თვითონ იწყებს
  const [starting, setStarting] = useState(false);
  async function startTest(test: DTTest) {
    const pending = data?.info[test.id]?.pendingSentTestId;
    if (pending) {
      router.push(`/dashboard/student/take/${pending}`);
      return;
    }
    if (starting) return;
    setStarting(true);
    setRetakeError("");
    try {
      const res = await fetch("/api/student/self-start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testId: test.id }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok || !d?.sentTestId) {
        setRetakeError(d?.error ?? "ტესტი ვერ დაიწყო.");
        return;
      }
      router.push(`/dashboard/student/take/${d.sentTestId}`);
    } catch {
      setRetakeError("ტესტი ვერ დაიწყო.");
    } finally {
      setStarting(false);
    }
  }

  function toggle(themeId: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(themeId)) next.delete(themeId);
      else next.add(themeId);
      return next;
    });
  }

  // „ბოლოს რომელი ტესტი გავაკეთე?": ბოლოს გაკეთებულ ტესტზე გადასვლა
  const lastTheme =
    data?.lastDoneTestId != null
      ? data.themes.find((t) => t.tests.some((x) => x.id === data.lastDoneTestId))
      : undefined;
  function goToLast() {
    if (!data?.lastDoneTestId || !lastTheme) return;
    const testId = data.lastDoneTestId;
    setExpanded((prev) => new Set(prev).add(lastTheme.id));
    setFlashId(testId);
    scrollToTest(testId);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashId(null), 1800);
  }

  // 🔄: ორჯერ გაკეთებული ჩაკეტილია (მასწავლებლის ახალი გამოგზავნილი მთავარ გვერდზე ჩანს);
  // გამოგზავნილი, ჯერ გაუკეთებელი ასლი თუ არის — პირდაპირ ის; თუ არა — ხელახლა გაკეთება
  // (იგივე წესით, რაც არქივში: ლიმიტი და დადასტურება)
  function redo(test: DTTest) {
    const info = data?.info[test.id];
    if (!info) return;
    if (!info.canRetake) {
      setLimitOpen(true);
      return;
    }
    if (info.pendingSentTestId) {
      router.push(`/dashboard/student/take/${info.pendingSentTestId}`);
      return;
    }
    setRetakeTest(test);
  }

  async function confirmRetake() {
    const sentTestId = retakeTest ? data?.info[retakeTest.id]?.redoSentTestId : null;
    setRetakeTest(null);
    if (!sentTestId) return;
    setRetakeError("");
    try {
      const res = await fetch("/api/student/retake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentTestId }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        setRetakeError(d?.error ?? "ტესტის ხელახლა დაწყება ვერ მოხერხდა.");
        return;
      }
      router.push(`/dashboard/student/take/${sentTestId}`);
    } catch {
      setRetakeError("ტესტის ხელახლა დაწყება ვერ მოხერხდა.");
    }
  }

  // სათაურის ხაზი: სიაში ნაჩვენები ტესტები
  const shownTests = data ? data.themes.flatMap((t) => t.tests).filter(visible) : [];
  const shownThemes = data ? data.themes.filter((t) => t.tests.some(visible)) : [];
  const questionCount = shownTests.reduce((n, t) => n + (t.publishedQuestionCount ?? 0), 0);

  return (
    <>
      <main className="py-8 mx-auto w-[90%]">
        {error ? (
          <p className="text-sm text-danger text-center py-8">{error}</p>
        ) : !data ? (
          <LoadingBar />
        ) : (
          <div className="flex flex-col gap-3">
            <p className="flex -mt-1.5">
              <span className="font-body font-medium text-ink-soft text-[17.5px]">
                {questionCount} შეკითხვა {shownThemes.length} თემის {shownTests.length} ტესტში
              </span>
            </p>
            <button
              type="button"
              onClick={goToLast}
              disabled={!lastTheme}
              className="self-start mb-2 text-sm font-medium text-marker hover:text-marker-hover disabled:text-ink-soft/50"
            >
              ბოლოს რომელი ტესტი გავაკეთე?
            </button>
            {/* რენდომ (გამეორება) და ქრეშ (შეცდომების გამოსწორება) pool-ები */}
            {drills &&
              (["random", "crash"] as const).map((kind) => {
                const d = drills.drills[kind];
                return (
                  <p key={kind} className="text-sm text-ink-soft">
                    {/* pool-ში რამდენი შეკითხვაა და ტესტში რამდენი გადადის (მაქს. 15) */}
                    {kind === "random" ? "რენდომ" : "ქრეშ"} pool-ში ({drills.pools[kind]} შ)
                    {d ? ": " : ""}
                    {d ? (
                      <Link href={`/dashboard/student/drill/${d.id}`} className="inline-block font-medium text-marker hover:text-marker-hover">
                        ტესტის დაწყება ({d.count} შ) →
                      </Link>
                    ) : null}
                  </p>
                );
              })}
            {retakeError && <p className="text-sm text-danger">{retakeError}</p>}

            {shownTests.length === 0 ? (
              <p className="text-ink-soft text-sm text-center py-8">
                ტესტები ჯერ არ არის.
              </p>
            ) : (
              <DoneTestsList
                themes={data.themes}
                stats={data.stats}
                isVisible={visible}
                hideEmptyThemes
                attemptsLabel={(st) => String(st.attempts)}
                canStart={(t) =>
                  t.type === "type1" || t.type === "type2" ? t.activated || !!data.info[t.id]?.pendingSentTestId : !!data.info[t.id]?.pendingSentTestId
                }
                onStart={(_theme, t) => startTest(t)}
                onRedo={redo}
                redoLocked={(t) => data.info[t.id]?.canRetake === false}
                canStartFlash={(t) => t.activated}
                onStartFlash={(_theme, t) => router.push(`/dashboard/student/flashcards/${t.id}`)}
                expanded={expanded}
                onToggle={toggle}
                flashId={flashId}
              />
            )}
          </div>
        )}
      </main>

      {limitOpen &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setLimitOpen(false);
            }}
            className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 px-6"
          >
            <div className="bg-white rounded-md border border-paper-line px-6 py-6 w-full max-w-xs">
              <p className="text-ink text-center mb-6">ამ ტესტის ხელახლა გაკეთების ლიმიტი ამოიწურა.</p>
              <button
                type="button"
                onClick={() => setLimitOpen(false)}
                className="w-full rounded-full bg-gold text-ink py-2 text-sm font-medium hover:bg-gold-hover transition-colors"
              >
                გასაგებია
              </button>
            </div>
          </div>,
          document.body
        )}

      {retakeTest && (
        <ConfirmDialog
          message="თქვენ ეს ტესტი უკვე გაკეთებული გაქვთ. გსურთ ხელახლა გააკეთოთ? გაფრთხილება: ტესტის დაწყებისთანავე ძველი შედეგი წაიშლება"
          cancelLabel="არა"
          confirmLabel="დიახ"
          onCancel={() => setRetakeTest(null)}
          onConfirm={confirmRetake}
        />
      )}
    </>
  );
}
