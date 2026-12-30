"use client";

import UiIcon, { IconImg, LockIcon } from "@/components/ui-icon";
import ThemeIcon from "@/components/theme-icon";
import HScrollText from "@/components/h-scroll-text";
import { TYPES, TYPE_LABELS, TestTemplate } from "@/app/dashboard/teacher/tests/types";

// „გაკეთებული ტესტების" თემების სია — საერთოა მასწავლებლის/ტესტერის popup-ისა (M3)
// და მოსწავლის „ტესტები" გვერდისთვის (B2). ზოლის მარჯვენა ნაწილი:
//   გაკეთებული: ✅ | მცდელობები | ბოლო შედეგი | 🔄
//   გაუკეთებელი, უკვე გაგზავნილი (მხოლოდ მასწავლებლის/ტესტერის popup-ში): „გაგზავნილია"
//   გაუკეთებელი, დაწყება შეიძლება: „დაწყება →"     დანარჩენი: „—"

export type DTTest = {
  id: string;
  type: TestTemplate;
  order: number;
  title: string;
  published: boolean;
  activated: boolean;
};
export type DTTheme = { id: string; name: string; iconUpdatedAt: string | null; tests: DTTest[] };
export type DTStat = { done: number; retaken: boolean; attempts: number; score: number; total: number };

// ვარსკვლავი: none = ნაცრისფერი კანტი, once = ყვითელი, again = ყვითელი იისფერი კანტით
function Star({ state }: { state: "none" | "once" | "again" }) {
  return <IconImg name={`star-${state}`} size={16} />;
}

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export default function DoneTestsList({
  themes,
  stats,
  isVisible,
  hideEmptyThemes = false,
  attemptsLabel,
  canStart,
  isSent,
  onStart,
  onRedo,
  redoDisabled,
  redoLocked,
  canStartFlash,
  onStartFlash,
  expanded,
  onToggle,
  flashId,
}: {
  themes: DTTheme[];
  stats: Record<string, DTStat>;
  isVisible: (test: DTTest) => boolean; // რომელი ტესტები ჩანს სიაში
  hideEmptyThemes?: boolean; // თემა, სადაც არცერთი ტესტი არ ჩანს, არ გამოჩნდეს
  attemptsLabel: (stat: DTStat) => string;
  canStart: (test: DTTest) => boolean;
  isSent?: (test: DTTest) => boolean; // გაგზავნილია, მაგრამ ჯერ არ გაუკეთებია
  onStart: (theme: DTTheme, test: DTTest) => void;
  onRedo: (test: DTTest) => void;
  redoDisabled?: (test: DTTest) => boolean;
  redoLocked?: (test: DTTest) => boolean; // ლიმიტი ამოწურულია — 🔄 ღია ნაცრისფერია
  // FlashCards: MCQ ტესტების ასლი (იგივე სათაურები და ნომრები), „წყაროს ანალიზის" ქვემოთ
  canStartFlash?: (test: DTTest) => boolean;
  onStartFlash?: (theme: DTTheme, test: DTTest) => void;
  expanded: Set<string>;
  onToggle: (themeId: string) => void;
  flashId: string | null;
}) {
  function starState(theme: DTTheme, type: TestTemplate): "none" | "once" | "again" {
    const list = theme.tests
      .filter((t) => t.type === type && isVisible(t))
      .map((t) => stats[t.id])
      .filter((s): s is DTStat => !!s && s.done > 0);
    if (list.some((s) => s.retaken)) return "again";
    return list.length > 0 ? "once" : "none";
  }

  return (
    <div className="flex flex-col gap-3">
      {themes.map((theme, themeIndex) => {
        if (hideEmptyThemes && !theme.tests.some(isVisible)) return null;
        const open = expanded.has(theme.id);
        return (
          <div key={theme.id}>
            <button
              type="button"
              onClick={() => onToggle(theme.id)}
              className="w-full flex items-center gap-2 text-left"
            >
              <ThemeIcon themeId={theme.id} iconUpdatedAt={theme.iconUpdatedAt} className="h-10 w-10" />
              <span className="flex-1 min-w-0">
                <HScrollText className="font-body text-sm font-medium text-ink">
                  {themeIndex + 1}. {theme.name}
                </HScrollText>
              </span>
            </button>

            <div className="flex items-center gap-[3px] h-5 mt-1">
              {TYPES.map((type) => (
                <Star key={type} state={starState(theme, type)} />
              ))}
            </div>

            {open && (
              <div className="mt-2 pl-6 flex flex-col gap-1.5">
                {TYPES.map((type, typeIndex) => {
                  // ნომერი ყველა ტესტში ითვლება („ტესტები" ტაბს რომ დაემთხვეს),
                  // ჩანს მხოლოდ ის, რაც isVisible-ს აკმაყოფილებს
                  const tests = theme.tests
                    .filter((t) => t.type === type)
                    .sort((a, b) => a.order - b.order)
                    .map((test, testIndex) => ({ test, testIndex }))
                    .filter(({ test }) => isVisible(test));
                  if (hideEmptyThemes && tests.length === 0) return null;

                  return (
                    <div key={type} className="text-sm">
                      <div className="flex items-center bg-paper/50 -ml-0.5 pl-0.5 min-h-7">
                        <span className="text-ink-soft">{TYPE_LABELS[type]}:</span>
                      </div>
                      {tests.length > 0 && (
                        <div className="flex flex-col gap-1 mt-1 pl-3">
                          {tests.map(({ test, testIndex }) => {
                            const stat = stats[test.id];
                            const done = !!stat && stat.done > 0;
                            return (
                              <div
                                key={test.id}
                                id={`done-test-${test.id}`}
                                className={`flex items-center gap-2 min-h-7 rounded-sm transition-colors duration-700 ${
                                  flashId === test.id ? "bg-gold/40" : ""
                                }`}
                              >
                                <div className={`flex-1 min-w-0 ${test.activated ? "text-ink" : "text-ink-soft/50"}`}>
                                  <HScrollText>
                                    {test.activated ? (
                                      <span
                                        aria-hidden="true"
                                        className="inline-block w-2.5 h-2.5 rounded-full align-middle mr-1.5 bg-ledger"
                                      />
                                    ) : (
                                      <LockIcon />
                                    )}
                                    {test.title} [{themeIndex + 1}.{typeIndex + 1}.{testIndex + 1}]
                                  </HScrollText>
                                </div>

                                {done ? (
                                  <span className="shrink-0 flex items-center text-ink tabular-nums whitespace-nowrap">
                                    <UiIcon name="check-green" />
                                    {/* ოთხივეს შორის 8px (🔄 ღილაკს გვერდებზე თავისი 2px აქვს) */}
                                    <span className="ml-2">{attemptsLabel(stat)}</span>
                                    <span className="ml-2">
                                      {fmt(stat.score)}/{stat.total}
                                    </span>
                                    <button
                                      type="button"
                                      aria-label="ხელახლა"
                                      disabled={redoDisabled?.(test) ?? false}
                                      onClick={() => onRedo(test)}
                                      className={`icon-btn ml-1.5 -mr-0.5 ${
                                        redoLocked?.(test) ? "opacity-35" : "disabled:opacity-40"
                                      }`}
                                    >
                                      <UiIcon name="refresh" />
                                    </button>
                                  </span>
                                ) : isSent?.(test) ? (
                                  <span className="shrink-0 text-ink-soft whitespace-nowrap">გაგზავნილია</span>
                                ) : canStart(test) ? (
                                  <button
                                    type="button"
                                    onClick={() => onStart(theme, test)}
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
                {onStartFlash && (() => {
                  const fc = theme.tests
                    .filter((t) => t.type === "type1")
                    .sort((a, b) => a.order - b.order)
                    .map((test, testIndex) => ({ test, testIndex }))
                    .filter(({ test }) => isVisible(test));
                  if (hideEmptyThemes && fc.length === 0) return null;
                  return (
                    <div className="text-sm">
                      <div className="flex items-center bg-paper/50 -ml-0.5 pl-0.5 min-h-7">
                        <span className="text-ink-soft">FlashCards:</span>
                      </div>
                      {fc.length > 0 && (
                        <div className="flex flex-col gap-1 mt-1 pl-3">
                          {fc.map(({ test, testIndex }) => (
                            <div key={test.id} className="flex items-center gap-2 min-h-7">
                              <div className={`flex-1 min-w-0 ${test.activated ? "text-ink" : "text-ink-soft/50"}`}>
                                <HScrollText>
                                  {test.title} [{themeIndex + 1}.1.{testIndex + 1}]
                                </HScrollText>
                              </div>
                              {canStartFlash?.(test) ? (
                                <button
                                  type="button"
                                  onClick={() => onStartFlash(theme, test)}
                                  className="shrink-0 text-marker font-medium hover:text-marker-hover whitespace-nowrap"
                                >
                                  დაწყება →
                                </button>
                              ) : (
                                <span className="shrink-0 text-ink-soft pr-2">—</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// „სად გავჩერდით?": თემის გახსნა, ტესტზე ჩამოსქროლვა და წამიერი ყვითელი ნათება
export function scrollToTest(testId: string) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      document
        .getElementById(`done-test-${testId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" })
    )
  );
}
