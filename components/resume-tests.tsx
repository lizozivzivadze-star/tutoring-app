"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import UiIcon from "@/components/ui-icon";
import {
  allProgress,
  answersOf,
  clearProgress,
  uploadResult,
  type Progress,
} from "@/lib/test-progress";

// მოსწავლის dashboard: შეწყვეტილი ტესტის გაგრძელების შეთავაზება
// („გაგრძელება" — იქიდან, სადაც გაჩერდა; ✕ — შეთავაზება იხურება, ტესტი დაუსრულებელი რჩება).
// ასევე ჩუმად აგზავნის ინტერნეტის გარეშე დასრულებულ, ჯერ აუტვირთავ შედეგებს.
export default function ResumeTests({
  pendingIds,
  onDone,
}: {
  pendingIds: string[] | null; // მოსწავლის გაუკეთებელი ტესტები (sentTestId)
  onDone: () => void; // შედეგი აიტვირთა — სიები განახლდეს
}) {
  const [items, setItems] = useState<Progress[]>([]);
  const dismissed = useRef(new Set<string>());
  const key = pendingIds ? pendingIds.join(",") : null;

  // ინტერნეტის გარეშე დასრულებული ტესტები
  useEffect(() => {
    const finished = allProgress().filter((p) => p.finished);
    if (finished.length === 0) return;
    let uploaded = false;
    Promise.all(
      finished.map(async (p) => {
        const r = await uploadResult(p.sentTestId, p.finished!.answers, p.finished!.durationSeconds);
        if (r.ok || !r.network) {
          clearProgress(p.sentTestId);
          uploaded = true;
        }
      })
    ).then(() => {
      if (uploaded) onDone();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // შეწყვეტილი ტესტები: მხოლოდ ის, რაც ჯერ კიდევ გასაკეთებელია (დანარჩენი იშლება)
  useEffect(() => {
    if (key === null) return;
    const pending = new Set(key ? key.split(",") : []);
    const open = allProgress().filter((p) => !p.finished);
    open.filter((p) => !pending.has(p.sentTestId)).forEach((p) => clearProgress(p.sentTestId));
    setItems(open.filter((p) => pending.has(p.sentTestId) && !dismissed.current.has(p.sentTestId)));
  }, [key]);

  // ✕ მხოლოდ შეთავაზებას ხურავს: ტესტი არ სრულდება, „ახალ ტესტებში" რჩება და იქიდანაც გრძელდება
  function dismiss(id: string) {
    dismissed.current.add(id);
    setItems((list) => list.filter((x) => x.sentTestId !== id));
  }

  if (items.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      {items.map((p) => {
        const answered = answersOf(p).filter((a) => a.selectedOptionId).length;
        return (
          <div
            key={p.sentTestId}
            className="flex items-center gap-3 rounded-md border border-[#f7de8f] bg-[#fffbe9] px-3 py-3 text-sm text-ink"
          >
            <p className="flex-1 min-w-0">
              შეწყვეტილი ტესტი: „{p.test.title}“ ({answered}/{p.test.questions.length}). გავაგრძელოთ?
            </p>
            <Link
              href={`/dashboard/student/take/${p.sentTestId}`}
              className="shrink-0 rounded-full bg-gold px-4 py-1.5 font-medium hover:bg-gold-hover transition-colors"
            >
              გაგრძელება
            </Link>
            <button
              type="button"
              aria-label="დახურვა"
              onClick={() => dismiss(p.sentTestId)}
              className="icon-btn shrink-0 text-ink-soft hover:text-ink"
            >
              <UiIcon name="x" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
