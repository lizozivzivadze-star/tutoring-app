"use client";

import { useEffect, useState } from "react";
import HideOnScroll from "@/components/hide-on-scroll";
import StudentTabs from "../student-tabs";

// მოსწავლის „საპროგნოზო ქულა" (B3) — ჯერჯერობით შეუვსებელია.
export default function StudentScorePage() {
  const [pendingCount, setPendingCount] = useState(0);

  // home-ის წითელი წრისთვის: გაუკეთებელი ტესტების რაოდენობა
  useEffect(() => {
    fetch("/api/student/dashboard")
      .then((r) => r.json())
      .then((d) => setPendingCount((d.pending ?? []).length))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen">
      <HideOnScroll>
        <div data-app-menu>
          <StudentTabs pendingCount={pendingCount} />
        </div>
      </HideOnScroll>

      <main className="py-8 mx-auto w-[90%] flex flex-col gap-6">
        <h1 className="-mt-1.5 font-body font-medium text-ink-soft text-[17.5px]">საპროგნოზო ქულა</h1>
        <p className="text-ink-soft">—</p>
      </main>
    </div>
  );
}
