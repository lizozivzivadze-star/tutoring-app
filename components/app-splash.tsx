"use client";

import { useEffect, useRef, useState } from "react";
import { TVINION_INNER, TVINION_VIEWBOX } from "@/components/tvinion-live";

// აპის გახსნა: ტელეფონის უძრავი splash სურათი → launch.html (sw.js, მეხსიერებიდან) → ეს ეკრანი,
// სანამ დაფა ჩაიტვირთება. ტვინიონი სამივეგან ერთ ადგილას და ზომაზეა, და აქ მოძრაობა
// launch.html-დან გრძელდება (არ იწყება თავიდან).
// HTML-შივეა ჩაწერილი, ამიტომ JavaScript-ს არ ელოდება.

// ადგილი და ზომა უძრავი სურათის მიხედვით:
//   iPhone (public/splash): სიგანის 49.4%, ცენტრი მთელი ეკრანის 45%-ზე
//   Android (public/icons/splash-512.png, 192px): 163px, ცენტრი შუიდან 23px-ით ზემოთ
// svg მასკოტზე ოდნავ განიერია (1904/1814).
// გვერდის განახლებისას (reload) ეკრანი არ ჩანს — მხოლოდ გახსნისას/შესვლისას.
const SETUP = `(function(){var e=document.currentScript.parentElement;try{
var n=performance.getEntriesByType("navigation")[0];
if(n&&n.type==="reload"){e.style.display="none";return}
var p=(sessionStorage.getItem("tvinion-launch")||"").split(":"),t=+p[1]||0;sessionStorage.removeItem("tvinion-launch");
if(!(Date.now()-p[0]<60000))t=0;
if(t)e.style.setProperty("--tv-d",-(t%10000)+"ms");
e.tvStart=performance.now()-t;
var u=navigator.userAgent,h=screen.height;
if(/Android/.test(u)){e.style.setProperty("--tv-w","171px");e.style.setProperty("--tv-y","calc(50% - 23px)")}
else if(/iPhone/.test(u))e.style.setProperty("--tv-y",(innerHeight-h*0.55)+"px")
}catch(x){}})()`;

// iOS/Android პირველ დახატვას მხოლოდ სურათის ან ბევრი ტექსტის გამოჩენაზე იწყებს და svg შეიძლება
// არ ჩათვალოს, ამიტომ თეთრ ფონზე თეთრი 64x64 სურათიც დევს (არ ჩანს)
const PIXELS =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAATUlEQVR42u3PQQ0AAAgEILV/5zOFDzdoQCepz6aeExAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQELi3cqoDfaKuZM4AAAAASUVORK5CYII=";

const HTML =
  `<style>.tv-app *{animation-delay:var(--tv-d,0s)!important}</style>` +
  `<img alt="" src="${PIXELS}" style="position:absolute;left:0;top:0;width:64px;height:64px">` +
  `<svg xmlns="http://www.w3.org/2000/svg" class="tv" viewBox="${TVINION_VIEWBOX}" aria-hidden="true" ` +
  `style="position:absolute;left:50%;top:var(--tv-y,45%);width:var(--tv-w,min(51.9vw,225px));height:auto;overflow:visible;transform:translate(-50%,-50%)">` +
  `${TVINION_INNER}</svg><script>${SETUP}</script>`;

// დაფა მზადაა, მაგრამ ტვინიონი შუა მოძრაობაში არ უნდა გაიჭრას: ჯერ იმ მოძრაობას ამთავრებს,
// რომელშიც არის, და მერე რბილად ქრება. დაფა ამასობაში უკან განაგრძობს ჩატვირთვას.
//   0 - 1.0 წმ: გადახრა და თვალების დახამხამება     1.0 - 1.9 წმ: გახარებული ახტომა
// 1.9 წამის მერე მაშინვე ქრება.
const MOVES_END = [1000, 1900];
const FADE_MS = 250;

export default function AppSplash({ ready, onGone }: { ready: boolean; onGone: () => void }) {
  const ref = useRef<HTMLDivElement & { tvStart?: number }>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const start = ref.current?.tvStart;
    // tvStart არ არის: ეკრანი დამალულია (გვერდის განახლება) ან აპის შიგნიდან გაიხსნა — ლოდინის გარეშე
    if (start === undefined) {
      onGone();
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = performance.now() - start;
    const wait = still ? 0 : (MOVES_END.find((end) => now < end) ?? now) - now;
    const fade = setTimeout(() => setLeaving(true), wait);
    const gone = setTimeout(onGone, wait + FADE_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return (
    <div
      ref={ref}
      suppressHydrationWarning
      style={{ transitionDuration: `${FADE_MS}ms` }}
      className={`tv-app fixed inset-0 z-[90] bg-white overflow-hidden transition-opacity ease-out ${
        leaving ? "opacity-0 pointer-events-none" : ""
      }`}
      dangerouslySetInnerHTML={{ __html: HTML }}
    />
  );
}
