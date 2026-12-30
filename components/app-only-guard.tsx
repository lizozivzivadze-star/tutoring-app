"use client";

import { Suspense, useEffect, useLayoutEffect, useState } from "react";
import AppSplash from "@/components/app-splash";
import { isStandalone } from "@/lib/install-env";

// დაფა უკვე დახატულია — გახსნის ეკრანს შეუძლია გაქრეს
function Ready({ onReady }: { onReady: () => void }) {
  useLayoutEffect(() => {
    onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

// შემდეგი გახსნისთვის: რომელი დაფა გაიხსნას (launch.html) და ნიშანი, რომ აქ აპი გამოიყენება (sw.js)
function rememberForLaunch() {
  try {
    const home = window.location.pathname.match(/^\/dashboard\/(teacher|student|tester|admin)(?=\/|$)/);
    if (home) localStorage.setItem("tvinion-home", home[0]);
    caches
      .open("tvinion-app")
      .then((c) => c.put("/__app", new Response("1")))
      .catch(() => {});
  } catch {}
}

// დაფები მხოლოდ აპიდან (ეკრანის ხატულიდან) იხსნება — ტელეფონზეც და
// კომპიუტერზეც. ბრაუზერში გახსნილ დაფას აპის დაყენების გვერდზე
// (/login) ვაგდებთ. ეს საჭიროა, რადგან კომპიუტერზე (Chrome/Edge)
// დაყენებული აპი და ბრაუზერი ერთსა და იმავე cookie-ს იზიარებენ: აპში
// შესვლის შემდეგ ბრაუზერიც "შესულია" და ლოგინის გვერდს გვერდს უვლის.
export default function AppOnlyGuard({ children }: { children: React.ReactNode }) {
  const [allowed, setAllowed] = useState(false);
  const [ready, setReady] = useState(false);
  const [splash, setSplash] = useState(true);

  useEffect(() => {
    if (isStandalone()) {
      setAllowed(true);
      rememberForLaunch();
    } else window.location.replace("/login");
  }, []);

  // შემოწმებამდე და დაფის ჩატვირთვამდე ჩანს მხოლოდ ცოცხალი ტვინიონი (app-splash.tsx),
  // რომ ბრაუზერში დაფა წამითაც არ გამოჩნდეს
  return (
    <>
      {splash && <AppSplash ready={ready} onGone={() => setSplash(false)} />}
      {allowed && (
        <Suspense fallback={null}>
          {children}
          <Ready onReady={() => setReady(true)} />
        </Suspense>
      )}
    </>
  );
}
