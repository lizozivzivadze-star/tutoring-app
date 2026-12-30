"use client";

import Link from "next/link";
import HScrollText from "@/components/h-scroll-text";
import { LockIcon } from "@/components/ui-icon";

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
                      <LockIcon />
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
