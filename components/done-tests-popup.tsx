"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import UiIcon from "@/components/ui-icon";
import ThemeIcon from "@/components/theme-icon";
import HScrollText from "@/components/h-scroll-text";
import ConfirmDialog from "@/components/confirm-dialog";
import Toast from "@/components/toast";
import LoadingBar from "@/components/loading-bar";
import { TYPES, TYPE_LABELS, TestTemplate } from "@/app/dashboard/teacher/tests/types";

// „გაკეთებული ტესტები" popup — ჯგუფების ტაბზე tests-done აიქონით იხსნება
// (მასწავლებელი/ტესტერი). აჩვენებს, რომელი ტესტები აქვს გაკეთებული
// ამ მოსწავლეს ან ჯგუფს, თემების მიხედვით.

type Test = {
  id: string;
  type: TestTemplate;
  order: number;
  title: string;
  published: boolean;
  activated: boolean;
};
type Theme = { id: string; name: string; iconUpdatedAt: string | null; tests: Test[] };
type Stat = { done: number; retaken: boolean; attempts: number; score: number; total: number };
type Data = {
  themes: Theme[];
  stats: Record<string, Stat>;
  groupSize: number;
  lastTestId: string | null;
};

// ვარსკვლავი: none = ნაცრისფერი კანტი, once = ყვითელი, again = ყვითელი წითელი კანტით
const STAR_POINTS =
  "10,1.2 12.53,7.12 18.94,7.7 14.09,11.93 15.53,18.2 10,14.9 4.47,18.2 5.91,11.93 1.06,7.7 7.47,7.12";
function Star({ state }: { state: "none" | "once" | "again" }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" className="block shrink-0">
      <polygon
        points={STAR_POINTS}
        strokeLinejoin="round"
        fill={state === "none" ? "none" : "#FFD12A"}
        stroke={state === "none" ? "#9298A0" : state === "again" ? "#E01F25" : "#FFD12A"}
        strokeWidth={state === "again" ? 1.5 : 1.2}
      />
    </svg>
  );
}

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export default function DoneTestsPopup({
  kind,
  id,
  name,
  base,
  sendEndpoint,
  onClose,
}: {
  kind: "student" | "group";
  id: string;
  name: string; // მოსწავლის ან ჯგუფის სახელი (დადასტურების ფანჯრისთვის)
  base: string; // "/dashboard/teacher" ან "/dashboard/tester"
  sendEndpoint: string; // "/api/send-test" ან "/api/tester/send-test"
  onClose: () => void;
}) {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [flashId, setFlashId] = useState<string | null>(null);
  const [resend, setResend] = useState<Test | null>(null);
  const [toast, setToast] = useState("");
  const [notice, setNotice] = useState("");
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(async () => {
    const res = await fetch(`/api/done-tests?${kind}Id=${encodeURIComponent(id)}`);
    const d = await res.json().catch(() => null);
    if (!res.ok || !d) {
      setError(d?.error ?? "მონაცემები ვერ ჩაიტვირთა");
      return;
    }
    setData(d);
  }, [kind, id]);

  useEffect(() => {
    load();
  }, [load]);

  // popup-ის უკან გვერდი არ სქროლავს
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
      clearTimeout(flashTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  function toggle(themeId: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(themeId)) next.delete(themeId);
      else next.add(themeId);
      return next;
    });
  }

  // ბოლოს გაგზავნილი ტესტის თემა (თუ ეს ტესტი ჩამონათვალში ჩანს)
  const lastTheme =
    data?.lastTestId != null
      ? data.themes.find((t) => t.tests.some((x) => x.id === data.lastTestId && x.published))
      : undefined;

  // „სად გავჩერდით?": ბოლოს გაგზავნილ ტესტზე გადასვლა
  function goToLast() {
    if (!data?.lastTestId || !lastTheme) return;
    const testId = data.lastTestId;
    setExpanded((prev) => new Set(prev).add(lastTheme.id));
    setFlashId(testId);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document
          .getElementById(`done-test-${testId}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" })
      )
    );
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashId(null), 1800);
  }

  function starState(theme: Theme, type: TestTemplate): "none" | "once" | "again" {
    const stats = theme.tests
      .filter((t) => t.type === type && t.published)
      .map((t) => data?.stats[t.id])
      .filter((s): s is Stat => !!s && s.done > 0);
    if (stats.some((s) => s.retaken)) return "again";
    return stats.length > 0 ? "once" : "none";
  }

  // „დაწყება": dashboard-ზე, სადაც თემა და ტესტი უკვე არჩეულია
  function start(themeId: string, testId: string) {
    router.push(`${base}?theme=${encodeURIComponent(themeId)}&test=${encodeURIComponent(testId)}`);
  }

  async function doResend(test: Test) {
    setResend(null);
    setNotice("");
    const res = await fetch(sendEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        kind === "student" ? { studentId: id, testId: test.id } : { groupId: id, testId: test.id }
      ),
    });
    if (res.status === 409) {
      setNotice(
        kind === "student"
          ? "ეს ტესტი უკვე გაგზავნილია და ჯერ არ გაუკეთებია."
          : "ეს ტესტი ჯგუფს უკვე გაგზავნილი აქვს და ჯერ არ გაუკეთებიათ."
      );
      return;
    }
    if (!res.ok) {
      const d = await res.json().catch(() => null);
      setNotice(d?.error ?? "გაგზავნა ვერ მოხერხდა.");
      return;
    }
    setToast("ტესტი ხელახლა გაიგზავნა");
    load();
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div
        className="bg-white border border-paper-line rounded-md flex flex-col w-[98vw]"
        style={{ height: "calc((100dvh - env(safe-area-inset-top)) * 0.98)" }}
      >
        <div className="shrink-0 px-4 pt-4 pb-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-ink">გაკეთებული ტესტები</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="დახურვა"
              className="icon-btn text-ink-soft hover:text-ink -mr-1"
            >
              <UiIcon name="x" />
            </button>
          </div>
          <button
            type="button"
            onClick={goToLast}
            disabled={!lastTheme}
            className="mt-1 text-sm font-medium text-marker hover:text-marker-hover disabled:text-ink-soft/50"
          >
            სად გავჩერდით?
          </button>
          {notice && <p className="mt-1 text-sm text-danger">{notice}</p>}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-4">
          {error ? (
            <p className="text-sm text-danger text-center py-8">{error}</p>
          ) : !data ? (
            <LoadingBar />
          ) : data.themes.length === 0 ? (
            <p className="text-ink-soft text-sm text-center py-8">
              ჯერ არცერთი თემა არ არის დამატებული.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {data.themes.map((theme, themeIndex) => {
                const open = expanded.has(theme.id);
                return (
                  <div key={theme.id}>
                    <button
                      type="button"
                      onClick={() => toggle(theme.id)}
                      className="w-full flex items-center gap-2 text-left"
                    >
                      <ThemeIcon
                        themeId={theme.id}
                        iconUpdatedAt={theme.iconUpdatedAt}
                        className="h-10 w-10"
                      />
                      <span className="flex-1 min-w-0">
                        <HScrollText className="font-body text-sm font-medium text-ink">
                          {themeIndex + 1}. {theme.name}
                        </HScrollText>
                      </span>
                    </button>

                    <div className="flex gap-0.5 mt-1">
                      {TYPES.map((type) => (
                        <Star key={type} state={starState(theme, type)} />
                      ))}
                    </div>

                    {open && (
                      <div className="mt-2 pl-6 flex flex-col gap-1.5">
                        {TYPES.map((type, typeIndex) => {
                          // ნომერი ყველა ტესტში ითვლება („ტესტები" ტაბს რომ დაემთხვეს),
                          // ჩანს მხოლოდ გამოქვეყნებული
                          const tests = theme.tests
                            .filter((t) => t.type === type)
                            .sort((a, b) => a.order - b.order)
                            .map((test, testIndex) => ({ test, testIndex }))
                            .filter(({ test }) => test.published);

                          return (
                            <div key={type} className="text-sm">
                              <div className="flex items-center bg-paper/50 -ml-0.5 pl-0.5 min-h-7">
                                <span className="text-ink-soft">{TYPE_LABELS[type]}:</span>
                              </div>
                              {tests.length > 0 && (
                                <div className="flex flex-col gap-1 mt-1 pl-3">
                                  {tests.map(({ test, testIndex }) => {
                                    const stat = data.stats[test.id];
                                    const done = !!stat && stat.done > 0;
                                    return (
                                      <div
                                        key={test.id}
                                        id={`done-test-${test.id}`}
                                        className={`flex items-center gap-2 min-h-7 rounded-sm transition-colors duration-700 ${
                                          flashId === test.id ? "bg-gold/40" : ""
                                        }`}
                                      >
                                        <div
                                          className={`flex-1 min-w-0 ${
                                            test.activated ? "text-ink" : "text-ink-soft/50"
                                          }`}
                                        >
                                          <HScrollText>
                                            {test.activated ? (
                                              <span
                                                aria-hidden="true"
                                                className="inline-block w-2.5 h-2.5 rounded-full align-middle mr-1.5 bg-ledger"
                                              />
                                            ) : (
                                              <svg
                                                width="12"
                                                height="14"
                                                viewBox="0 0 12 14"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="1.4"
                                                aria-hidden="true"
                                                className="inline-block align-[-1px] mr-1"
                                              >
                                                <rect x="1" y="6" width="10" height="7" rx="1.5" />
                                                <path d="M3.5 6V4a2.5 2.5 0 0 1 5 0v2" />
                                              </svg>
                                            )}
                                            {test.title} [{themeIndex + 1}.{typeIndex + 1}.{testIndex + 1}]
                                          </HScrollText>
                                        </div>

                                        {done ? (
                                          <span className="shrink-0 flex items-center gap-1.5 text-ink tabular-nums">
                                            <UiIcon name="check-green" />
                                            <span className={`${kind === "group" ? "w-11" : "w-6"} text-center`}>
                                              {kind === "group"
                                                ? `${stat.done}/${data.groupSize}`
                                                : stat.attempts}
                                            </span>
                                            <span className="w-12 text-right">
                                              {fmt(stat.score)}/{stat.total}
                                            </span>
                                            <button
                                              type="button"
                                              aria-label="ხელახლა გაგზავნა"
                                              disabled={!test.activated}
                                              onClick={() => setResend(test)}
                                              className="icon-btn text-ink-soft hover:text-marker disabled:opacity-40"
                                            >
                                              <UiIcon name="refresh" />
                                            </button>
                                          </span>
                                        ) : test.activated ? (
                                          <button
                                            type="button"
                                            onClick={() => start(theme.id, test.id)}
                                            className="shrink-0 text-marker font-medium hover:text-marker-hover whitespace-nowrap"
                                          >
                                            დაწყება →
                                          </button>
                                        ) : (
                                          <span className="shrink-0 text-ink-soft pr-2">—</span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {toast && <Toast message={toast} onClose={() => setToast("")} />}

      {resend && (
        <ConfirmDialog
          message={`„${resend.title}“ ხელახლა გაეგზავნოს: ${name}?`}
          confirmLabel="გაგზავნა"
          onConfirm={() => doResend(resend)}
          onCancel={() => setResend(null)}
        />
      )}
    </div>,
    document.body
  );
}
