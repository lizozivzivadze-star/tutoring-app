"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import UiIcon from "@/components/ui-icon";
import ConfirmDialog from "@/components/confirm-dialog";
import Toast from "@/components/toast";
import LoadingBar from "@/components/loading-bar";
import DoneTestsList, { DTStat, DTTest, DTTheme, scrollToTest } from "@/components/done-tests-list";

// „გაკეთებული ტესტები" popup — ჯგუფების ტაბზე tests-done აიქონით იხსნება
// (მასწავლებელი/ტესტერი). აჩვენებს, რომელი ტესტები აქვს გაკეთებული
// ამ მოსწავლეს ან ჯგუფს, თემების მიხედვით.

type Test = DTTest;
type Data = {
  themes: DTTheme[];
  stats: Record<string, DTStat>;
  groupSize: number;
  lastTestId: string | null;
  resendLockedIds?: string[]; // ახლა ვერავის გაეგზავნება — 🔄 ჩაკეტილია
  sentIds?: string[]; // გაგზავნილი, ჯერ გაუკეთებელი ტესტები
};

export default function DoneTestsPopup({
  kind,
  id,
  name,
  base,
  sendEndpoint,
  onClose,
}: {
  kind: "student" | "group";
  id: string;
  name: string; // მოსწავლის ან ჯგუფის სახელი (დადასტურების ფანჯრისთვის)
  base: string; // "/dashboard/teacher" ან "/dashboard/tester"
  sendEndpoint: string; // "/api/send-test" ან "/api/tester/send-test"
  onClose: () => void;
}) {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [flashId, setFlashId] = useState<string | null>(null);
  const [resend, setResend] = useState<Test | null>(null);
  const [toast, setToast] = useState("");
  const [notice, setNotice] = useState("");
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // სიის სქროლი: „დაწყება"-დან „უკან" დაბრუნებისას popup იქვე გრძელდება, სადაც დატოვე
  // (ეკრანი მეხსიერებაშია, მაგრამ დამალვისას ბრაუზერი შიდა სქროლს ნულზე აბრუნებს)
  const listRef = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  useLayoutEffect(() => {
    if (listRef.current && listScroll.current) listRef.current.scrollTop = listScroll.current;
  }, []);

  const load = useCallback(async () => {
    const res = await fetch(`/api/done-tests?${kind}Id=${encodeURIComponent(id)}`);
    const d = await res.json().catch(() => null);
    if (!res.ok || !d) {
      setError(d?.error ?? "მონაცემები ვერ ჩაიტვირთა");
      return;
    }
    setData(d);
  }, [kind, id]);

  useEffect(() => {
    load();
  }, [load]);

  // popup-ის უკან გვერდი არ სქროლავს
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
      clearTimeout(flashTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  function toggle(themeId: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(themeId)) next.delete(themeId);
      else next.add(themeId);
      return next;
    });
  }

  // ბოლოს გაგზავნილი ტესტის თემა (თუ ეს ტესტი ჩამონათვალში ჩანს)
  const lastTheme =
    data?.lastTestId != null
      ? data.themes.find((t) => t.tests.some((x) => x.id === data.lastTestId && x.published))
      : undefined;

  // „სად გავჩერდით?": ბოლოს გაგზავნილ ტესტზე გადასვლა
  function goToLast() {
    if (!data?.lastTestId || !lastTheme) return;
    const testId = data.lastTestId;
    setExpanded((prev) => new Set(prev).add(lastTheme.id));
    setFlashId(testId);
    scrollToTest(testId);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashId(null), 1800);
  }

  // „დაწყება": dashboard-ზე, სადაც თემა, ტესტი და ეს ჯგუფი/მოსწავლე უკვე არჩეულია
  function start(themeId: string, testId: string) {
    router.push(
      `${base}?theme=${encodeURIComponent(themeId)}&test=${encodeURIComponent(testId)}` +
        `&target=${encodeURIComponent(`${kind}:${id}`)}`
    );
  }

  async function doResend(test: Test) {
    setResend(null);
    setNotice("");
    const res = await fetch(sendEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        kind === "student" ? { studentId: id, testId: test.id } : { groupId: id, testId: test.id }
      ),
    });
    if (res.status === 409) {
      setNotice(
        kind === "student"
          ? "ეს ტესტი უკვე გაგზავნილია და ჯერ არ გაუკეთებია."
          : "ეს ტესტი ჯგუფს უკვე გაგზავნილი აქვს და ჯერ არ გაუკეთებიათ."
      );
      return;
    }
    if (!res.ok) {
      const d = await res.json().catch(() => null);
      setNotice(d?.error ?? "გაგზავნა ვერ მოხერხდა.");
      return;
    }
    setToast("ტესტი ხელახლა გაიგზავნა");
    load();
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-sm flex items-center justify-center"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div
        className="bg-white border border-paper-line rounded-md flex flex-col w-[95vw]"
        style={{ height: "calc((100dvh - env(safe-area-inset-top)) * 0.95)" }}
      >
        <div className="shrink-0 px-4 pt-4 pb-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-ink">გაკეთებული ტესტები</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="დახურვა"
              className="icon-btn text-ink-soft hover:text-ink -mr-1"
            >
              <UiIcon name="x" />
            </button>
          </div>
          <button
            type="button"
            onClick={goToLast}
            disabled={!lastTheme}
            className="mt-2 text-sm font-medium text-marker hover:text-marker-hover disabled:text-ink-soft/50"
          >
            სად გავჩერდით?
          </button>
          {notice && <p className="mt-1 text-sm text-danger">{notice}</p>}
        </div>

        <div
          ref={listRef}
          onScroll={(e) => {
            listScroll.current = e.currentTarget.scrollTop;
          }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-4"
        >
          {error ? (
            <p className="text-sm text-danger text-center py-8">{error}</p>
          ) : !data ? (
            <LoadingBar />
          ) : data.themes.length === 0 ? (
            <p className="text-ink-soft text-sm text-center py-8">
              ჯერ არცერთი თემა არ არის დამატებული.
            </p>
          ) : (
            <DoneTestsList
              themes={data.themes}
              stats={data.stats}
              isVisible={(t) => t.published}
              isSent={(t) => !!data.sentIds?.includes(t.id)}
              attemptsLabel={(st) => (kind === "group" ? `${st.done}/${data.groupSize}` : String(st.attempts))}
              canStart={(t) => t.activated}
              onStart={(theme, t) => start(theme.id, t.id)}
              onRedo={(t) => setResend(t)}
              redoDisabled={(t) => !t.activated || !!data.resendLockedIds?.includes(t.id)}
              redoLocked={(t) => !!data.resendLockedIds?.includes(t.id)}
              canStartFlash={(t) => t.activated}
              onStartFlash={(theme, t) => start(theme.id, `fc:${t.id}`)}
              expanded={expanded}
              onToggle={toggle}
              flashId={flashId}
            />
          )}
        </div>
      </div>

      {toast && <Toast message={toast} onClose={() => setToast("")} />}

      {resend && (
        <ConfirmDialog
          message={`„${resend.title}“ ხელახლა გაეგზავნოს: ${name}?`}
          confirmLabel="გაგზავნა"
          onConfirm={() => doResend(resend)}
          onCancel={() => setResend(null)}
        />
      )}
    </div>,
    document.body
  );
}
