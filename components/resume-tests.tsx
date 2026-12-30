"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import HScrollText from "@/components/h-scroll-text";
import {
  allProgress,
  answersOf,
  clearProgress,
  uploadResult,
  type Progress,
} from "@/lib/test-progress";

// მოსწავლის dashboard: შეწყვეტილი ტესტის გაგრძელების შეთავაზება
// („გაგრძელება" — იქიდან, სადაც გაჩერდა; „გათიშვა" — შენახული სესია იშლება და შეთავაზება
// აღარ ბრუნდება. თვითონ ტესტი „ახალ ტესტებში" რჩება და თავიდან იწყება).
// ასევე ჩუმად აგზავნის ინტერნეტის გარეშე დასრულებულ, ჯერ აუტვირთავ შედეგებს.
export default function ResumeTests({
  pendingIds,
  onDone,
}: {
  pendingIds: string[] | null; // მოსწავლის გაუკეთებელი ტესტები (sentTestId)
  onDone: () => void; // შედეგი აიტვირთა — სიები განახლდეს
}) {
  const [items, setItems] = useState<Progress[]>([]);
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
    setItems(open.filter((p) => pending.has(p.sentTestId)));
  }, [key]);

  // „გათიშვა": შენახული პასუხები ტელეფონიდან იშლება, ამიტომ რესტარტის მერეც აღარ ამოდის
  function discard(id: string) {
    clearProgress(id);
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
            className="rounded-md border border-[#f7de8f] bg-[#fffbe9] px-2 py-4 text-sm text-ink"
          >
            <p className="text-center">გავაგრძელოთ შეწყვეტილი ტესტი?</p>
            <HScrollText className="text-center">
              „{p.test.title}“ ({answered}/{p.test.questions.length})
            </HScrollText>
            <div className="mt-3 mx-auto grid w-full max-w-sm grid-cols-2 gap-3">
              <Link
                href={`/dashboard/student/take/${p.sentTestId}`}
                className="rounded-full border-2 border-gold bg-gold py-1.5 text-center font-medium hover:border-gold-hover hover:bg-gold-hover transition-colors"
              >
                გაგრძელება
              </Link>
              <button
                type="button"
                onClick={() => discard(p.sentTestId)}
                className="rounded-full border-2 border-paper-line bg-white py-1.5 text-center font-medium text-ink-soft hover:text-ink transition-colors"
              >
                გათიშვა
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
