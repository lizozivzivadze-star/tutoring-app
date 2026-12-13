"use client";

import dynamic from "next/dynamic";
import { usePreload } from "@/lib/preload";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { signOut } from "next-auth/react";
const ProfileModal = dynamic(() => import("@/components/profile-modal"));
import ConfirmDialog from "@/components/confirm-dialog";
import UiIcon from "@/components/ui-icon";
import VScrollBox from "@/components/v-scroll-box";
import FeedbackButton from "@/components/feedback-button";
import { SandwichIcon } from "@/components/menu-icons";

// სენდვიჩის მენიუ (M5): პანელი მარჯვნიდან გამოდის, ეკრანის 80%-ზე, მენიუსაც ფარავს.
// მარცხნივ დარჩენილ 20%-ზე დაჭერა ან პანელის მარჯვნივ გასრიალება ხურავს.
// პროფილი / გასვლა / წითელი ღილაკი / feedback — იგივე, რაც ძველ user-menu.tsx-ში.

const SWIPE_CLOSE_DX = 60; // px, მარჯვნივ გასრიალება = დახურვა

function Dummy() {
  // დროებითი 20x20 აიქონი
  return <span aria-hidden="true" className="inline-block w-5 h-5 shrink-0 rounded bg-paper-line" />;
}

export default function SideMenu({
  buttonClassName = "",
  showCancelPending = false,
  cancelEndpoint = "/api/teacher/cancel-pending-tests",
}: {
  buttonClassName?: string;
  showCancelPending?: boolean;
  cancelEndpoint?: string;
}) {
  usePreload(() => import("@/components/profile-modal"));
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [showProfile, setShowProfile] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelResult, setCancelResult] = useState<{ testTitle: string; groupName: string | null; studentName: string | null }[] | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // მომხმარებლის სახელი და გვარი (პირველი ბლოკის სათაური) — ყოველ გახსნაზე ახლდება
  useEffect(() => {
    if (!open) return;
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const p = d?.profile ?? d;
        if (p) setFullName([p.name, p.surname].filter(Boolean).join(" "));
      })
      .catch(() => {});
  }, [open]);

  // გახსნილი პანელის უკან გვერდი არ სქროლავს
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, [open]);

  async function handleCancelPending() {
    setCancelling(true);
    const res = await fetch(cancelEndpoint, { method: "POST" });
    const data = await res.json();
    setCancelling(false);
    setConfirmCancel(false);
    setOpen(false);
    setCancelResult(Array.isArray(data.cancelled) ? data.cancelled : []);
    window.dispatchEvent(new Event("sent-tests-changed"));
  }

  // პანელის პუნქტი: პანელი იხურება და შესაბამისი ფანჯარა იხსნება
  function pick(action: () => void) {
    setOpen(false);
    action();
  }

  const rowBase = "w-full flex items-center gap-3 py-2.5 text-left text-base transition-colors";
  const row = `${rowBase} text-ink hover:text-marker`;
  const heading = "text-sm font-semibold text-ink-soft mb-1";

  return (
    <>
      <button
        type="button"
        aria-label="მენიუ"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={buttonClassName}
      >
        <span className="flex items-center h-[1.5em]">
          <SandwichIcon />
        </span>
      </button>

      {mounted &&
        createPortal(
          <div
            className={`fixed inset-0 z-[60] overflow-hidden ${open ? "" : "pointer-events-none"}`}
            aria-hidden={!open}
            inert={!open}
          >
            {/* მარცხენა 20%: გამუქებული ფონი, დაჭერა ხურავს */}
            <div
              onClick={() => setOpen(false)}
              className={`absolute inset-0 bg-ink/40 transition-opacity duration-300 ${
                open ? "opacity-100" : "opacity-0"
              }`}
            />
            <nav
              onTouchStart={(e) => {
                touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
              }}
              onTouchEnd={(e) => {
                const s = touch.current;
                touch.current = null;
                if (!s) return;
                const dx = e.changedTouches[0].clientX - s.x;
                const dy = e.changedTouches[0].clientY - s.y;
                if (dx > SWIPE_CLOSE_DX && dx > Math.abs(dy) * 1.5) setOpen(false);
              }}
              className={`absolute top-0 right-0 bottom-0 w-[80%] bg-white overflow-y-auto overscroll-contain
                          transition-transform duration-300 ease-out ${open ? "translate-x-0" : "translate-x-full"}`}
              style={{ paddingTop: "calc(env(safe-area-inset-top) + 1.5rem)" }}
            >
              <div className="px-5 pb-8 flex flex-col gap-6">
                <section>
                  <h3 className={heading}>{fullName || "\u00a0"}</h3>
                  <button type="button" onClick={() => pick(() => setShowProfile(true))} className={row}>
                    <UiIcon name="profile" />
                    პროფილი
                  </button>
                  <button type="button" onClick={() => pick(() => setConfirmLogout(true))} className={row}>
                    <UiIcon name="log-out" />
                    გასვლა
                  </button>
                </section>

                <section>
                  <h3 className={heading}>ინსტრუმენტები</h3>
                  {showCancelPending && (
                    <button
                      type="button"
                      onClick={() => pick(() => setConfirmCancel(true))}
                      className={`${rowBase} text-red-600`}
                    >
                      <UiIcon name="red-button" />
                      წითელი ღილაკი
                    </button>
                  )}
                  <button type="button" onClick={() => pick(() => setShowFeedback(true))} className={row}>
                    <UiIcon name="question" />
                    იდეა გაქვთ? გაგვიზიარეთ
                  </button>
                </section>

                <section>
                  <h3 className={heading}>საგანი</h3>
                  <div className="flex items-center gap-3 py-2.5 text-base text-ink">
                    <Dummy />
                    <span className="flex-1">ისტორია</span>
                    <UiIcon name="check" />
                  </div>
                </section>

                <section>
                  <h3 className={heading}>ინფორმაცია</h3>
                  <div className="flex items-center gap-3 py-2.5 text-base text-ink">
                    <Dummy />
                    როგორ გამოვიყენოთ Tvinion
                  </div>
                  <div className="flex items-center gap-3 py-2.5 text-base text-ink">
                    <Dummy />
                    Tvinion-ის შესახებ
                  </div>
                </section>
              </div>
            </nav>
          </div>,
          document.body
        )}

      {showProfile && (
        <ProfileModal onClose={() => setShowProfile(false)} />
      )}

      {showFeedback && (
        <FeedbackButton onClose={() => setShowFeedback(false)} />
      )}

      {confirmCancel && createPortal(
        <>
          <div className="fixed inset-0 z-50 bg-black/40" onClick={() => setConfirmCancel(false)} />
          <div className="fixed inset-0 z-50 flex flex-col px-4 pointer-events-none">
            <div className="flex-1" />
            <div className="pointer-events-auto w-full max-w-sm mx-auto bg-white border border-paper-line rounded-md shadow-sm p-4">
              <p className="text-sm text-ink mb-4 text-center">
                გსურთ გააუქმოთ ყველა გაგზავნილი და ამ მომენტისთვის შეუსრულებელი ტესტი?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmCancel(false)}
                  className="flex-1 rounded-full border-2 border-paper-line text-ink-soft text-sm font-medium py-2"
                >
                  არა
                </button>
                <button
                  onClick={handleCancelPending}
                  disabled={cancelling}
                  className="flex-1 rounded-full bg-gold text-ink text-sm font-medium py-2 disabled:opacity-50"
                >
                  {cancelling ? "..." : "დიახ"}
                </button>
              </div>
            </div>
            <div className="flex-[2]" />
          </div>
        </>,
        document.body
      )}

            {confirmLogout && (
  <ConfirmDialog
message="გსურთ აპლიკაციიდან გასვლა?"
    cancelLabel="არა"
    confirmLabel="დიახ"
    onConfirm={() => signOut({ callbackUrl: "/login" })}
    onCancel={() => setConfirmLogout(false)}
  />
)}

      {cancelResult && createPortal(
        <>
          <div className="fixed inset-0 z-50 bg-black/40" onClick={() => setCancelResult(null)} />
          <div className="fixed inset-0 z-50 flex flex-col px-4 pointer-events-none">
            <div className="flex-1" />
            <div className="pointer-events-auto w-full max-w-sm mx-auto bg-white border border-paper-line rounded-md shadow-sm max-h-[70dvh] flex flex-col overflow-hidden">
              <VScrollBox drag={false} className="p-4 min-h-0">
                <p className="text-sm text-ink mb-3 font-medium text-center">
                  {cancelResult.length === 0
                    ? "გასაუქმებელი ტესტი არ მოიძებნა"
                    : `გაუქმდა ${cancelResult.length} ტესტი:`}
                </p>
                {cancelResult.length > 0 && (
                  <ul className="text-sm text-ink-soft flex flex-col gap-2 mb-3 text-center">
                    {cancelResult.map((r, i) => (
                      <li key={i} className="border-b border-paper-line pb-2">
                        <span className="text-ink font-medium">{r.testTitle}</span>
                        {" — "}
                        {r.studentName
                          ? `${r.studentName} (${r.groupName ?? "—"})`
                          : `ჯგუფი: ${r.groupName ?? "—"}`}
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  onClick={() => setCancelResult(null)}
                  className="w-full rounded-full border-2 border-paper-line text-ink-soft text-sm font-medium py-2"
                >
                  დახურვა
                </button>
              </VScrollBox>
            </div>
            <div className="flex-[2]" />
          </div>
        </>,
        document.body
      )}
    </>
  );
}
