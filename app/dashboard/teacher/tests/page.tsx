"use client";

import { useEffect, useState, useCallback } from "react";
import { ThemeRecord } from "./types";
import ThemeCard from "./theme-card";
import LoadingBar from "@/components/loading-bar";

// მასწავლებლის „ტესტები" ტაბი — მხოლოდ სანახავად (დაგეგმვისთვის).
// ტესტერის ჩამონათვალის ასლია, ოღონდ დამატების, რედაქტირების და
// წაშლის გარეშე. ჩანს მხოლოდ გამოქვეყნებული ტესტები.
export default function TeacherTestsTab() {
  const [themes, setThemes] = useState<ThemeRecord[] | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    const res = await fetch("/api/themes");
    const data = await res.json();
    setThemes(data.themes ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (!themes) {
    return <LoadingBar />;
  }

  // სათაურის ხაზი: ამ საგანში (გამოქვეყნებული ტესტები და მათი შეკითხვები)
  const publishedTests = themes.flatMap((t) => t.tests).filter((t) => t.published);
  const questionCount = publishedTests.reduce((n, t) => n + (t.publishedQuestionCount ?? 0), 0);
  const counter = `${questionCount} შეკითხვა ${themes.length} თემის ${publishedTests.length} ტესტში`;


  return (
    <div>
      <div className="flex flex-col gap-2.5">
        <p className="flex -mt-1.5 mb-2">
          <span className="font-body font-medium text-ink-soft text-[17.5px]">{counter}</span>
        </p>

        {themes.length === 0 && (
          <p className="text-ink-soft text-sm text-center py-8">
            ჯერ არცერთი თემა არ არის დამატებული.
          </p>
        )}

        {themes.map((theme, i) => (
          <ThemeCard
            key={theme.id}
            theme={theme}
            themeIndex={i}
            expanded={expandedIds.has(theme.id)}
            onToggleExpand={() => toggleExpand(theme.id)}
          />
        ))}
      </div>
    </div>
  );
}
