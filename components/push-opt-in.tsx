"use client";

import { useEffect, useState } from "react";

type State = "hidden" | "ask" | "denied" | "working";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function subscribe() {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const res = await fetch("/api/push/public-key");
    if (!res.ok) throw new Error("no key");
    const { key } = await res.json();
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    });
  }
  await fetch("/api/student/push-subscription", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
}

// მოსწავლის გვერდის ბლოკი: შეტყობინებების ჩართვა (ერთხელ, ერთი დაჭერით).
// ჩართვის შემდეგ ბლოკი ქრება; უკვე ჩართულზე გამოწერა ჩუმად ახლდება.
export default function PushOptIn() {
  const [state, setState] = useState<State>("hidden");

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      return; // ამ ბრაუზერს/ტელეფონს push არ შეუძლია
    }
    if (Notification.permission === "granted") {
      subscribe().catch(() => {});
    } else if (Notification.permission === "denied") {
      setState("denied");
    } else {
      setState("ask");
    }
  }, []);

  async function enable() {
    setState("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "ask");
        return;
      }
      await subscribe();
      setState("hidden");
    } catch {
      setState("ask");
    }
  }

  if (state === "hidden") return null;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-[#f7de8f] bg-[#fffbe9] px-3 py-3 text-center text-sm text-ink">
      {state === "denied" ? (
        <p>
          შეტყობინებები გამორთულია. ახალი ტესტის შესახებ რომ შეგატყობინოთ,
          ჩართეთ ისინი ტელეფონის პარამეტრებში (Settings → Notifications → Tvinion).
        </p>
      ) : (
        <>
          <p>ჩართე შეტყობინებები, რომ ახალი ტესტი არ გამოგრჩეს</p>
          <button
            type="button"
            onClick={enable}
            disabled={state === "working"}
            className="self-center rounded-full bg-gold px-6 py-2 font-medium text-ink
                       transition-colors hover:bg-gold-hover disabled:opacity-50"
          >
            ჩართვა
          </button>
        </>
      )}
    </div>
  );
}
