// რომელი თემის „+"-ით გაიხსნა ტესტის დამატების გვერდი. „← უკან" დაბრუნებისას
// ტესტების გვერდი ამ თემას ჩაკეცილს, ეკრანის თავში აჩვენებს.
const KEY = "testerTestsReturnTheme";

export function setReturnTheme(id: string | null) {
  try {
    if (id) sessionStorage.setItem(KEY, id);
    else sessionStorage.removeItem(KEY);
  } catch {}
}

export function takeReturnTheme(): string | null {
  try {
    const id = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return id;
  } catch {
    return null;
  }
}

const HOLD_MS = 700; // ამდენ ხანს ვიცავთ ადგილს: გადასვლისას Next გვერდს თავში აბრუნებს
const GAP_PX = 8;

export function pinThemeToTop(id: string) {
  const until = performance.now() + HOLD_MS;
  const path = window.location.pathname;
  let stopped = false;
  // მომხმარებელი თვითონ თუ სქროლავს, აღარ ვერევით
  const events = ["touchstart", "wheel", "keydown", "mousedown"] as const;
  const stop = () => {
    stopped = true;
    events.forEach((e) => window.removeEventListener(e, stop));
  };
  events.forEach((e) => window.addEventListener(e, stop, { passive: true }));

  const tick = () => {
    if (stopped) return;
    if (performance.now() > until || window.location.pathname !== path) {
      stop();
      return;
    }
    const el = document.querySelector(`[data-theme-card="${CSS.escape(id)}"]`);
    if (el) {
      // ზემოდან რა ფარავს: მენიუ (თუ ჩანს) ან iPhone-ის საათის ზოლი
      const menu = document.querySelector("[data-app-menu]")?.getBoundingClientRect().bottom ?? 0;
      const bar = document.querySelector(".safe-top")?.getBoundingClientRect().bottom ?? 0;
      const delta = el.getBoundingClientRect().top - Math.max(menu, bar, 0) - GAP_PX;
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: "instant" });
    }
    requestAnimationFrame(tick);
  };
  tick();
}
