"use client";

import Link from "next/link";
import HScrollText from "@/components/h-scroll-text";

// „ტესტების" ტაბი: FlashCards — MCQ ტესტების ასლი (იგივე სათაურები, ნომრები და
// ღია/დახურული მდგომარეობა). mcq-ის დამატება/წაშლა/რედაქტირება ავტომატურად აისახება.
type T = { id: string; title: string; activated: boolean; published: boolean };

export default function FlashCardsSection({
  tests,
  themeIndex,
  startHref,
}: {
  tests: { test: T; testIndex: number }[];
  themeIndex: number;
  startHref: (test: T) => string; // „დაწყება →" (dashboard, FlashCards არჩეულია)
}) {
  return (
    <div className="text-sm">
      <div className="flex items-center bg-paper/50 -ml-0.5 pl-0.5 min-h-7">
        <span className="text-ink-soft">FlashCards:</span>
      </div>
      {tests.length > 0 && (
        <div className="flex flex-col gap-1 mt-1 pl-3">
          {tests.map(({ test, testIndex }) => {
            const open = test.published && test.activated;
            return (
              <div key={test.id} className="flex items-center gap-2 min-h-7">
                <div className={`flex-1 min-w-0 ${open ? "text-ink" : "text-ink-soft/50"}`}>
                  <HScrollText>
                    {open ? (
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
                    {test.title} [{themeIndex + 1}.1.{testIndex + 1}]
                  </HScrollText>
                </div>
                {open ? (
                  <Link
                    href={startHref(test)}
                    className="shrink-0 text-marker font-medium hover:text-marker-hover whitespace-nowrap"
                  >
                    დაწყება →
                  </Link>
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
}
