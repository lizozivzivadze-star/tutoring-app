"use client";

// მოსწავლის „საპროგნოზო ქულა" (B3) — ჯერჯერობით შეუვსებელია.
// მენიუ (და home-ის წითელი წრე) layout-შია.
export default function StudentScorePage() {
  return (
    <main className="py-8 mx-auto w-[90%] flex flex-col gap-6">
      <h1 className="-mt-1.5 font-body font-medium text-ink-soft text-[17.5px]">საპროგნოზო ქულა</h1>
      <p className="text-ink-soft">—</p>
    </main>
  );
}
