"use client";

import Link from "next/link";
import { formatDateTime, formatDuration } from "@/lib/format-time";

// რენდომ/ქრეშ ტესტის შედეგის განხილვა — მოსწავლესაც და მასწავლებელსაც (ჩვეულებრივი
// ტესტის განხილვის მსგავსად; თითო შეკითხვის თავზე თემა).
export type DrillData = {
  id: string;
  kind: string;
  title: string;
  completedAt: string | null;
  durationSeconds: number | null;
  score: number | null;
  studentName: string;
  questions: {
    id: string;
    prompt: string;
    theme: string;
    options: { id: string; text: string }[];
    answered: boolean;
    selectedOptionId: string | null;
    correctOptionId: string | null;
  }[];
};

export const drillKindLabel = (kind: string) => (kind === "crash" ? "ქრეშ ტესტი" : "რენდომ ტესტი");

export default function DrillReview({
  data,
  backHref,
  backLabel,
  inset = true,
}: {
  data: DrillData;
  backHref: string;
  backLabel: string;
  inset?: boolean; // false: გვერდს უკვე აქვს დაშორებები (მასწავლებლის/ტესტერის დაფა)
}) {
  const text = (q: DrillData["questions"][number], id: string | null) =>
    q.options.find((o) => o.id === id)?.text ?? "(პასუხის გარეშე)";

  return (
    <main className={inset ? "py-8" : ""}>
      <div className={inset ? "w-[90%] mx-auto" : ""}>
        <Link href={backHref} className="text-sm text-marker font-medium">
          ← {backLabel}
        </Link>

        <h1 className="font-display text-lg text-ink border-b border-paper-line pb-2 mt-4 mb-4">
          შედეგის განხილვა
        </h1>

        <ul className="text-sm text-ink-soft flex flex-col gap-1 mb-6">
          <li>
            {drillKindLabel(data.kind)}: {data.title}
          </li>
          {data.completedAt && <li>ჩატარების დრო: {formatDateTime(data.completedAt)}</li>}
          <li>{data.studentName}</li>
          <li>ხანგრძლივობა: {formatDuration(data.durationSeconds)}</li>
        </ul>

        <div className="flex flex-col gap-4 border-t border-paper-line pt-4">
          {data.questions.map((q, i) => {
            const ok = !!q.selectedOptionId && q.selectedOptionId === q.correctOptionId;
            return (
              <div
                key={q.id}
                className={`border-b border-paper-line pb-4 ${ok ? "" : "bg-danger/10 -mx-2 px-2 pt-2 rounded"}`}
              >
                <p className="text-xs text-ink-soft mb-1">თემა: {q.theme}</p>
                <p className="text-ink text-sm mb-2">
                  <span className="text-ink-soft">შ{i + 1}.</span> {q.prompt}
                </p>
                <p className="text-sm text-ledger">
                  <span className="font-semibold">სწორი პასუხია:</span> {text(q, q.correctOptionId)}
                </p>
                <p className={`text-sm ${ok ? "text-ledger" : "text-danger"}`}>
                  <span className="font-semibold">თქვენი პასუხი:</span> {text(q, q.selectedOptionId)}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
