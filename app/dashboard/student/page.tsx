"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import LoadingBar from "@/components/loading-bar";
import { setStudentPendingCount } from "./student-tabs";
import SentTestsArchive from "@/components/sent-tests-archive";
import { MyStats } from "@/components/stats-block";
import PushOptIn from "@/components/push-opt-in";
import ThemeIcon from "@/components/theme-icon";
import HScrollText from "@/components/h-scroll-text";
import CollapsibleSection from "@/components/collapsible-section";
import ResumeTests from "@/components/resume-tests";

type PendingTest = {
  sentTestId: string;
  title: string;
  themeName: string;
  themeId: string;
  themeIconUpdatedAt: string | null;
  typeLabel: string;
};

export default function StudentDashboard() {
  const [pending, setPending] = useState<PendingTest[] | null>(null);

  const loadPending = useCallback(() => {
    fetch("/api/student/dashboard")
      .then((r) => r.json())
      .then((data) => {
        setPending(data.pending ?? []);
        // აიქონის წითელი წრე = გაუკეთებელი ტესტების რაოდენობა
        const count = (data.pending ?? []).length;
        setStudentPendingCount(count);
        try {
          if (count > 0) navigator.setAppBadge?.(count)?.catch(() => {});
          else navigator.clearAppBadge?.()?.catch(() => {});
        } catch {}
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  return (
      <main className="py-8 flex flex-col gap-8 mx-auto w-[90%]">
        {/* შეწყვეტილი ტესტის გაგრძელება (ტესტი ტელეფონში ინახება) */}
        <ResumeTests pendingIds={pending?.map((t) => t.sentTestId) ?? null} onDone={loadPending} />
        <PushOptIn />
        <div className="-mb-3">
          <MyStats />
        </div>

        {/* ახალი ტესტი: მწვანე სათაური, ქვემოთ მასწავლებლის გამოგზავნილი ტესტები */}
        <section className="flex flex-col gap-3">
          <h2 className="self-start px-4 py-2 rounded-md bg-ledger-soft text-ink font-body font-medium">
            ახალი ტესტი
          </h2>

          {pending === null && <LoadingBar className="py-3" />}

          {pending?.length === 0 && (
            <p className="text-sm text-ink-soft">ახალი ტესტი არ არის.</p>
          )}

          {pending?.map((t) => (
            <Link
              key={t.sentTestId}
              href={`/dashboard/student/take/${t.sentTestId}`}
              className="flex items-center gap-3 min-w-0 text-ink hover:text-marker"
            >
              <ThemeIcon
                themeId={t.themeId}
                iconUpdatedAt={t.themeIconUpdatedAt}
                className="h-[50px] w-[50px]"
              />
              <span className="flex-1 min-w-0">
                <HScrollText className="font-body font-medium">{t.title}</HScrollText>
              </span>
            </Link>
          ))}
        </section>

        {/* გაკეთებული ტესტები: ხაზი + სამკუთხედი, თავიდან ღია */}
        <CollapsibleSection defaultOpen>
          <SentTestsArchive endpoint="/api/student/archive" studentMode />
        </CollapsibleSection>
      </main>
  );
}
