"use client";

import { useEffect, useRef, useState } from "react";
import { TVINION_INNER, TVINION_VIEWBOX } from "@/components/tvinion-live";

// აპის გახსნა: launch.html (sw.js, მეხსიერებიდან) → ეს ეკრანი, სანამ დაფა ან login გვერდი
// ჩაიტვირთება. მოძრაობა, ადგილი და ზომა launch.html-დან გრძელდება (არ იწყება თავიდან, არ ხტება).
// ტელეფონის საკუთარი უძრავი სურათი ცარიელი თეთრია (public/splash, icons/splash-blank.png).
// HTML-შივეა ჩაწერილი, ამიტომ JavaScript-ს არ ელოდება.

// გვერდის განახლებისას (reload) ეკრანი არ ჩანს — მხოლოდ გახსნისას/შესვლისას.
// data-launch-only (login გვერდი): ჩანს მხოლოდ მაშინ, თუ launch.html-დან მოვედით.
const SETUP = `(function(){var e=document.currentScript.parentElement;try{
var n=performance.getEntriesByType("navigation")[0];
var p=(sessionStorage.getItem("tvinion-launch")||"").split(":"),from=Date.now()-p[0]<60000,t=from&&+p[1]||0;
sessionStorage.removeItem("tvinion-launch");
if(n&&n.type==="reload"||e.hasAttribute("data-launch-only")&&!from){e.style.display="none";return}
if(t)e.style.setProperty("--tv-d",-(t%10000)+"ms");
e.tvStart=performance.now()-t;e.tvSeen=from&&p[4]==="1";
if(from&&+p[3]>0){e.style.setProperty("--tv-y",p[2]+"px");e.style.setProperty("--tv-w",p[3]+"px")}
else if(/iPhone/.test(navigator.userAgent)&&innerWidth<innerHeight){e.style.setProperty("--tv-w","51.9vw");e.style.setProperty("--tv-y",Math.round(screen.height*0.45)+"px")}
}catch(x){}})()`;

// iOS/Android პირველ დახატვას მხოლოდ სურათის ან ბევრი ტექსტის გამოჩენაზე იწყებს და svg შეიძლება
// არ ჩათვალოს, ამიტომ თეთრ ფონზე თეთრი 64x64 სურათიც დევს (არ ჩანს)
const PIXELS =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAATUlEQVR42u3PQQ0AAAgEILV/5zOFDzdoQCepz6aeExAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQELi3cqoDfaKuZM4AAAAASUVORK5CYII=";

const HTML =
  `<style>.tv-app *{animation-delay:var(--tv-d,0s)!important}</style>` +
  `<img alt="" src="${PIXELS}" style="position:absolute;left:0;top:0;width:64px;height:64px">` +
  `<svg xmlns="http://www.w3.org/2000/svg" class="tv" viewBox="${TVINION_VIEWBOX}" aria-hidden="true" ` +
  `style="position:absolute;left:50%;top:var(--tv-y,45%);width:var(--tv-w,min(56vw,260px));height:auto;overflow:visible;transform:translate(-50%,-50%)">` +
  `${TVINION_INNER}</svg><script>${SETUP}</script>`;

// დაფა მზადაა, მაგრამ ტვინიონი შუა მოძრაობაში არ უნდა გაიჭრას: ჯერ იმ მოძრაობას ამთავრებს,
// რომელშიც არის, და მერე რბილად ქრება. დაფა ამასობაში უკან განაგრძობს ჩატვირთვას.
//   0 - 1.0 წმ: გადახრა და თვალების დახამხამება     1.0 - 1.9 წმ: გახარებული ახტომა
// 1.9 წამის მერე მაშინვე ქრება. launch.html-ში ერთი სრული მოძრაობა თუ უკვე ნახა (tvSeen), პირველ
// წამშიც მაშინვე ქრება.
const MOVES_END = [1000, 1900];
const FADE_MS = 250;

export default function AppSplash({
  ready,
  onGone,
  launchOnly = false,
}: {
  ready: boolean;
  onGone: () => void;
  launchOnly?: boolean;
}) {
  const ref = useRef<HTMLDivElement & { tvStart?: number; tvSeen?: boolean }>(null);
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
    const seen = !!ref.current?.tvSeen && now < MOVES_END[0];
    const wait = still || seen ? 0 : (MOVES_END.find((end) => now < end) ?? now) - now;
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
      data-launch-only={launchOnly ? "" : undefined}
      style={{ transitionDuration: `${FADE_MS}ms` }}
      className={`tv-app fixed inset-0 z-[90] bg-white overflow-hidden transition-opacity ease-out ${
        leaving ? "opacity-0 pointer-events-none" : ""
      }`}
      dangerouslySetInnerHTML={{ __html: HTML }}
    />
  );
}
