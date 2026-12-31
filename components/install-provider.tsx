"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { isStandalone } from "@/lib/install-env";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    // layout.tsx-ის <head>-ში ჩაშენებული სკრიპტი აქ ინახავს ივენთს,
    // React-ის ჩატვირთვამდე რომ არ დაიკარგოს.
    __bip?: BeforeInstallPromptEvent | null;
  }
}

// ნიშანი sw.js-ისთვის, რომ ამ მოწყობილობაზე აპი გამოიყენება: გახსნისას ეგრევე ცოცხალი ტვინიონი ჩანს
function markApp() {
  try {
    localStorage.setItem("tvinion-installed", "1");
  } catch {}
  try {
    caches
      .open("tvinion-app")
      .then((c) => c.put("/__app", new Response("1")))
      .catch(() => {});
  } catch {}
}

type InstallContextValue = {
  canPrompt: boolean;
  installed: boolean;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
};

const InstallContext = createContext<InstallContextValue>({
  canPrompt: false,
  installed: false,
  promptInstall: async () => "unavailable",
});

export function useInstall() {
  return useContext(InstallContext);
}

export default function InstallProvider({ children }: { children: ReactNode }) {
  const [canPrompt, setCanPrompt] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    if (isStandalone()) markApp();
    setCanPrompt(!!window.__bip);

    function onBip(e: Event) {
      e.preventDefault();
      window.__bip = e as BeforeInstallPromptEvent;
      setCanPrompt(true);
    }
    function onInstalled() {
      markApp();
      window.__bip = null;
      setCanPrompt(false);
      setInstalled(true);
    }

    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

const promptInstall = useCallback(async () => {
  const ev = window.__bip;
  if (!ev) return "unavailable" as const;
  // ერთ ივენთზე prompt() მხოლოდ ერთხელ გამოიძახება.
  window.__bip = null;
  setCanPrompt(false);
  try {
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    return outcome;
  } catch {
    return "unavailable" as const;
  }
}, []);

  return (
    <InstallContext.Provider value={{ canPrompt, installed, promptInstall }}>
      {children}
    </InstallContext.Provider>
  );
}
