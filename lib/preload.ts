"use client";

import { useEffect } from "react";

// გვერდის კოდის ნაწილები (ფანჯრები, არქივი...) next/dynamic-ით ცალკე იტვირთება,
// რომ პირველი გახსნა მსუბუქი იყოს. ეს hook მათ ფონზე, მას მერე რაც გვერდი
// გამოჩნდა და ტელეფონი თავისუფალია, წინასწარ ჩამოტვირთავს — ასე
// დაჭერისას ყველაფერი მაშინვე, დაყოვნების გარეშე იხსნება.
export function usePreload(...loaders: (() => Promise<unknown>)[]) {
  useEffect(() => {
    const run = () => loaders.forEach((load) => load().catch(() => {}));
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(run, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(run, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
