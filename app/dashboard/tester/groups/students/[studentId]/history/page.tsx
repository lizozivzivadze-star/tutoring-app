"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import SentTestsArchive from "@/components/sent-tests-archive";

type StudentInfo = { name: string | null; surname: string | null };

export default function TesterStudentHistoryPage() {
  const { studentId } = useParams<{ studentId: string }>();
    const router = useRouter();
  const [student, setStudent] = useState<StudentInfo | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    fetch(`/api/tester/students/${studentId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setStudent(data.student))
      .catch(() => setNotFound(true));
  }, [studentId]);

  return (
<main className="min-h-screen py-8">
  <div>
        <button
          type="button"
          onClick={() => {
            if (window.history.length > 1) router.back();
            else router.push("/dashboard/tester/groups");
          }}
          className="text-sm text-marker font-medium"
        >
          ← უკან
        </button>

        {notFound ? (
          <p className="text-sm text-danger text-center py-12">
            მოსწავლე ვერ მოიძებნა.
          </p>
        ) : (
          <>
            <h1 className="font-display text-lg text-ink mt-4 mb-1">
              {student
                ? `${student.name ?? ""} ${student.surname ?? ""}`.trim() ||
                  "მოსწავლე"
                : "..."}
            </h1>
            <p className="text-sm text-ink-soft mb-8">დასრულებული ტესტები</p>

            <SentTestsArchive
              endpoint={`/api/tester/students/${studentId}/history`}
              historyBase={`/dashboard/tester/groups/students/${studentId}/history`}
            />
          </>
        )}
      </div>
    </main>
  );
}