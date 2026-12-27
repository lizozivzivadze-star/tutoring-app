"use client";

// ტესტის შენახვა ტელეფონში (localStorage), ინტერნეტისგან დამოუკიდებლად.
// • ყოველი პასუხი მაშინვე ინახება — ტესტი შეწყდა (აპი დაიხურა, ტელეფონი გამოირთო),
//   dashboard-ზე გაგრძელება შემოგვთავაზება;
// • დასრულებული ტესტის შედეგი ჯერ აქ ინახება და სერვერზე მერე იგზავნება —
//   ინტერნეტი თუ არ არის, ელოდება და აღდგენისას თავად აიტვირთება.
// სწორი პასუხები აქ არ არის (სერვერი არ აგზავნის) — ქულა სერვერზე ითვლება.

export type SavedAnswer = { questionId: string; selectedOptionId: string | null };
export type SavedTest = {
  sentTestId: string;
  title: string;
  instruction: string | null;
  timerEnabled: boolean;
  allowBack: boolean;
  type?: string; // "type2" = რუკის ანალიზი
  mapImageId?: string | null;
  questions: { id: string; prompt: string; options: { id: string; text: string }[] }[];
};
export type Progress = {
  v: 1;
  sentTestId: string;
  test: SavedTest;
  answers: (SavedAnswer | null)[]; // შეკითხვის ნომრის მიხედვით
  questionIndex: number; // სად გაჩერდა
  selected: string | null; // მიმდინარე შეკითხვაზე მონიშნული („შემდეგი" ჯერ არ დაუჭერია)
  elapsedMs: number; // ტესტზე რეალურად გატარებული დრო
  finished?: { answers: SavedAnswer[]; durationSeconds: number | null }; // დასრულდა, ატვირთვას ელოდება
};

const PREFIX = "tvinion:test:";

export function loadProgress(sentTestId: string): Progress | null {
  try {
    const raw = localStorage.getItem(PREFIX + sentTestId);
    const p = raw ? (JSON.parse(raw) as Progress) : null;
    return p && p.v === 1 ? p : null;
  } catch {
    return null;
  }
}

export function saveProgress(p: Progress) {
  try {
    localStorage.setItem(PREFIX + p.sentTestId, JSON.stringify(p));
  } catch {}
}

export function clearProgress(sentTestId: string) {
  try {
    localStorage.removeItem(PREFIX + sentTestId);
  } catch {}
}

export function allProgress(): Progress[] {
  const list: Progress[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      const p = loadProgress(key.slice(PREFIX.length));
      if (p) list.push(p);
    }
  } catch {}
  return list;
}

// შენახული პასუხები + მიმდინარე შეკითხვაზე მონიშნული
export function answersOf(p: Progress): SavedAnswer[] {
  const answers = [...p.answers];
  const q = p.test.questions[p.questionIndex];
  if (q) answers[p.questionIndex] = { questionId: q.id, selectedOptionId: p.selected };
  return answers.filter((a): a is SavedAnswer => !!a);
}

// შედეგის ატვირთვა. network: true — ინტერნეტი არ არის (შედეგი ინახება და მერე გაიგზავნება)
export async function uploadResult(
  sentTestId: string,
  answers: SavedAnswer[],
  durationSeconds: number | null
): Promise<{ ok: true; attemptId: string } | { ok: false; network: boolean; error?: string }> {
  let res: Response;
  try {
    res = await fetch("/api/student/attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sentTestId, answers, durationSeconds }),
    });
  } catch {
    return { ok: false, network: true };
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data?.attempt?.id) return { ok: true, attemptId: data.attempt.id };
  // სერვერთან მისვლა ვერ მოხერხდა (არა ჩვენი შეცდომა) — მერე ვცდით
  if (res.status >= 500 || res.status === 401) return { ok: false, network: true };
  return { ok: false, network: false, error: data?.error };
}
