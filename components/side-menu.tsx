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
// variant: "staff" — მასწავლებელი/ტესტერი (M5), "student" — მოსწავლე (B4).

// მარჯვნივ გაწევა: პანელი თითს მიჰყვება; იხურება, თუ სიგანის 25%-ზე მეტით გაიწია
// ან სწრაფად „გაისროლა"
const CLOSE_RATIO = 0.25;
const FLICK_SPEED = 0.5; // px/ms

function Dummy() {
  // დროებითი 20x20 აიქონი
  return <span aria-hidden="true" className="inline-block w-5 h-5 shrink-0 rounded bg-paper-line" />;
}

export default function SideMenu({
  variant = "staff",
  buttonClassName = "",
  showCancelPending = false,
  cancelEndpoint = "/api/teacher/cancel-pending-tests",
}: {
  variant?: "staff" | "student";
  buttonClassName?: string;
  showCancelPending?: boolean;
  cancelEndpoint?: string;
}) {
  const student = variant === "student";
  usePreload(() => import("@/components/profile-modal"));
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [showProfile, setShowProfile] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelResult, setCancelResult] = useState<{ testTitle: string; groupName: string | null; studentName: string | null }[] | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; t: number; dx: number; axis: "x" | "y" | null } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // ბოლო tab-იდან მარცხნივ swipe-ით გახსნა (use-swipe-tabs.ts): პანელი თითს მიჰყვება,
  // თითის აღებისას ან ბოლომდე იხსნება, ან უკან ბრუნდება
  useEffect(() => {
    function onDrag(e: Event) {
      const nav = navRef.current;
      const bg = backdropRef.current;
      if (!nav || !bg) return;
      const w = nav.offsetWidth || window.innerWidth * 0.8;
      const dx = Math.max(-w, Math.min(0, (e as CustomEvent<number>).detail));
      nav.style.transition = "none";
      nav.style.transform = `translateX(${w + dx}px)`;
      bg.style.transition = "none";
      bg.style.opacity = String(-dx / w);
    }
    function onDragEnd(e: Event) {
      const nav = navRef.current;
      const bg = backdropRef.current;
      // ინლაინ სტილის მოხსნა: პანელი რბილად ბოლომდე გამოდის ან უკან ბრუნდება
      if (nav) {
        nav.style.transition = "";
        nav.style.transform = "";
      }
      if (bg) {
        bg.style.transition = "";
        bg.style.opacity = "";
      }
      if ((e as CustomEvent<boolean>).detail) setOpen(true);
    }
    window.addEventListener("side-menu-drag", onDrag);
    window.addEventListener("side-menu-drag-end", onDragEnd);
    return () => {
      window.removeEventListener("side-menu-drag", onDrag);
      window.removeEventListener("side-menu-drag-end", onDragEnd);
    };
  }, []);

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

  function onDragStart(e: React.TouchEvent) {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    drag.current = { x: t.clientX, y: t.clientY, t: Date.now(), dx: 0, axis: null };
  }

  function onDragMove(e: React.TouchEvent) {
    const d = drag.current;
    const nav = navRef.current;
    if (!d || !nav) return;
    const dx = e.touches[0].clientX - d.x;
    const dy = e.touches[0].clientY - d.y;
    if (!d.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      d.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (d.axis !== "x") return;
    d.dx = Math.max(0, dx);
    nav.style.transition = "none";
    nav.style.transform = `translateX(${d.dx}px)`;
  }

  function onDragEnd() {
    const d = drag.current;
    const nav = navRef.current;
    drag.current = null;
    if (!d || d.axis !== "x" || !nav) return;
    const close =
      d.dx > nav.offsetWidth * CLOSE_RATIO ||
      (d.dx > 30 && d.dx / Math.max(1, Date.now() - d.t) > FLICK_SPEED);
    // ინლაინ სტილის მოხსნა: პანელი რბილად ბრუნდება ადგილზე ან ბოლომდე გადის
    nav.style.transition = "";
    nav.style.transform = "";
    if (close) setOpen(false);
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
            onTouchStart={onDragStart}
            onTouchMove={onDragMove}
            onTouchEnd={onDragEnd}
            onTouchCancel={onDragEnd}
            className={`fixed inset-0 z-[60] overflow-hidden ${open ? "" : "pointer-events-none"}`}
            aria-hidden={!open}
            inert={!open}
          >
            {/* მარცხენა 20%: გამუქებული ფონი, დაჭერა ხურავს */}
            <div
              ref={backdropRef}
              onClick={() => setOpen(false)}
              className={`absolute inset-0 bg-ink/40 touch-none transition-opacity duration-300 ${
                open ? "opacity-100" : "opacity-0"
              }`}
            />
            <nav
              ref={navRef}
              className={`absolute top-0 right-0 bottom-0 w-[80%] bg-white overflow-y-auto overscroll-contain touch-pan-y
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
                    {student ? "მოგვწერეთ" : "იდეა გაქვთ? გაგვიზიარეთ"}
                  </button>
                </section>

                <section>
                  <h3 className={heading}>საგანი</h3>
                  <div className="flex items-center gap-3 py-2.5 text-base text-ink">
                    <Dummy />
                    <span className="flex-1">ისტორია</span>
                    <UiIcon name="check" />
                  </div>
                  {student && (
                    // ჯერჯერობით მხოლოდ ტექსტი — ფუნქციონალი მერე
                    <div className="flex items-center gap-3 py-2.5 text-base text-ink-soft">
                      <UiIcon name="plus" />
                      დაამატე საგანი
                    </div>
                  )}
                </section>

                {!student && (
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
                )}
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
