import { TVINION_INNER, TVINION_VIEWBOX } from "@/components/tvinion-live";

// აპის გახსნა: ტელეფონი ჯერ თავის უძრავ splash სურათს აჩვენებს, მერე ეს ეკრანი ჩნდება —
// ტვინიონი იმავე ადგილას და ზომაზე, ოღონდ ცოცხალი — სანამ დაფა ჩაიტვირთება.
// HTML-შივეა ჩაწერილი, ამიტომ JavaScript-ს არ ელოდება.

// ადგილი და ზომა უძრავი სურათის მიხედვით:
//   iPhone (public/splash): სიგანის 49.4%, ცენტრი მთელი ეკრანის 45%-ზე
//   Android (public/icons/splash-512.png, 192px): 163px, ცენტრი შუიდან 23px-ით ზემოთ
// svg მასკოტზე ოდნავ განიერია (1904/1814).
// გვერდის განახლებისას (reload) ეკრანი არ ჩანს — მხოლოდ გახსნისას/შესვლისას.
const SETUP = `(function(){var e=document.currentScript.parentElement;try{
var n=performance.getEntriesByType("navigation")[0];
if(n&&n.type==="reload"){e.style.display="none";return}
var u=navigator.userAgent,h=screen.height;
if(/Android/.test(u)){e.style.setProperty("--tv-w","171px");e.style.setProperty("--tv-y","calc(50% - 23px)")}
else if(/iPhone/.test(u))e.style.setProperty("--tv-y",(innerHeight-h*0.55)+"px")
}catch(x){}})()`;

const HTML =
  `<svg xmlns="http://www.w3.org/2000/svg" class="tv" viewBox="${TVINION_VIEWBOX}" aria-hidden="true" ` +
  `style="position:absolute;left:50%;top:var(--tv-y,45%);width:var(--tv-w,min(51.9vw,225px));height:auto;overflow:visible;transform:translate(-50%,-50%)">` +
  `${TVINION_INNER}</svg><script>${SETUP}</script>`;

export default function AppSplash() {
  return (
    <div
      suppressHydrationWarning
      className="fixed inset-0 z-[90] bg-white overflow-hidden"
      dangerouslySetInnerHTML={{ __html: HTML }}
    />
  );
}
