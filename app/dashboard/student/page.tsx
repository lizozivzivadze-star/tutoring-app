"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import LoadingBar from "@/components/loading-bar";
import { setStudentDrills, setStudentPendingCount } from "./student-tabs";
import SentTestsArchive from "@/components/sent-tests-archive";
import { MyStats } from "@/components/stats-block";
import PushOptIn from "@/components/push-opt-in";
import ThemeIcon from "@/components/theme-icon";
import HScrollText from "@/components/h-scroll-text";
import CollapsibleSection from "@/components/collapsible-section";
import ResumeTests from "@/components/resume-tests";

type DrillInfo = { id: string; count: number; title: string } | null;
type Drills = { pools: { random: number; crash: number }; drills: { random: DrillInfo; crash: DrillInfo } };

// რენდომ/ქრეშ ტესტების ბლოკები (ახალი ტესტის შემდეგ). icon-ები ცალკე ფაილებია — მერე შეიცვლება
const DRILL_BLOCKS = [
  { kind: "random" as const, label: "რენდომ ტესტი", color: "bg-[#ffcc99]", icon: "/icons/random-test.svg" },
  { kind: "crash" as const, label: "ქრეშ ტესტი", color: "bg-[#ff8a80]", icon: "/icons/crash-test.svg" },
];

type PendingTest = {
  sentTestId: string;
  href?: string;
  title: string;
  themeName: string;
  themeId: string;
  themeIconUpdatedAt: string | null;
  typeLabel: string;
};

export default function StudentDashboard() {
  const [pending, setPending] = useState<PendingTest[] | null>(null);
  const [drills, setDrills] = useState<Drills | null>(null);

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
    fetch("/api/student/drills")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setDrills(d);
        setStudentDrills(d?.drills ?? null);
      })
      .catch(() => setStudentDrills(null));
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
              href={t.href ?? `/dashboard/student/take/${t.sentTestId}`}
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

        {/* რენდომ და ქრეშ ტესტები (mcq შეკითხვებიდან ავტომატურად აწყობილი) */}
        {DRILL_BLOCKS.map((b) => {
          const d = drills?.drills[b.kind];
          if (!d) return null;
          return (
            <section key={b.kind} className="flex flex-col gap-3">
              <h2 className={`self-start px-4 py-2 rounded-md ${b.color} text-ink font-body font-medium`}>{b.label}</h2>
              <Link
                href={`/dashboard/student/drill/${d.id}`}
                className="flex items-center gap-3 min-w-0 text-ink hover:text-marker"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.icon} alt="" className="h-[50px] w-[50px] shrink-0 rounded-full" />
                <span className="flex-1 min-w-0">
                  <HScrollText className="font-body font-medium">{d.title}</HScrollText>
                </span>
              </Link>
            </section>
          );
        })}

        {/* გაკეთებული ტესტები: ხაზი + სამკუთხედი, თავიდან ღია */}
        <CollapsibleSection defaultOpen>
          <SentTestsArchive endpoint="/api/student/archive" studentMode />
        </CollapsibleSection>
      </main>
  );
}
