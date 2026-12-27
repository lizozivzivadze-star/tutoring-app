"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import LoadingBar from "@/components/loading-bar";
import MapViewer from "@/components/map-viewer";
import { formatDateTime, formatDuration } from "@/lib/format-time";

type ReviewData = {
  attemptId: string;
  testTitle: string;
  mapImageId: string | null;
  completedAt: string;
  durationSeconds: number | null;
  studentEmail: string;
  studentName: string | null;
  questions: {
    id: string;
    prompt: string;
    correctAnswer: string;
    yourAnswer: string;
  }[];
};

export default function ReviewPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const [data, setData] = useState<ReviewData | null>(null);

  useEffect(() => {
    fetch(`/api/student/attempts/${attemptId}`)
      .then((r) => r.json())
      .then(setData);
  }, [attemptId]);

  if (!data) {
    return (
      <div className="min-h-screen">
        <main className="min-h-screen flex items-center justify-center">
          <LoadingBar />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <main className="py-8">
      <div className="w-[90%] mx-auto">
        <Link
  href="/dashboard/student"
  className="text-sm text-marker font-medium"
>
  ← დაშბორდზე დაბრუნება
</Link>

        <h1 className="font-display text-lg text-ink border-b border-paper-line pb-2 mt-4 mb-4">
          შედეგის განხილვა
        </h1>

<ul className="text-sm text-ink-soft flex flex-col gap-1 mb-6">
  <li>ტესტი: {data.testTitle}</li>
<li>ჩატარების დრო: {formatDateTime(data.completedAt)}</li>
<li>{data.studentName}</li>
<li>ხანგრძლივობა: {formatDuration(data.durationSeconds)}</li>
</ul>

        {data.mapImageId && (
          <div className="aspect-square w-full max-w-lg mx-auto border border-paper-line mb-6">
            <MapViewer mapId={data.mapImageId} />
          </div>
        )}

        <div className="flex flex-col gap-4 border-t border-paper-line pt-4">
          {data.questions.map((q, i) => (
            <div
              key={q.id}
              className={`border-b border-paper-line pb-4 ${
                q.yourAnswer !== q.correctAnswer
                  ? "bg-danger/10 -mx-2 px-2 pt-2 rounded"
                  : ""
              }`}
            >
              <p className="text-ink text-sm mb-2">
                <span className="text-ink-soft">შ{i + 1}.</span> {q.prompt}
              </p>
              <p className="text-sm text-ledger">
                <span className="font-semibold">სწორი პასუხია:</span> {q.correctAnswer}
              </p>
              <p
                className={`text-sm ${
                  q.yourAnswer === q.correctAnswer
                    ? "text-ledger"
                    : "text-danger"
                }`}
              >
                <span className="font-semibold">თქვენი პასუხი:</span> {q.yourAnswer}
              </p>
            </div>
          ))}
        </div>
      </div>
      </main>
    </div>
  );
}
