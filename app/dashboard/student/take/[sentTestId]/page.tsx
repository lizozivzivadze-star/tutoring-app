"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { MAP_TIME_SECONDS, OPTION_LETTERS, QUESTION_TIME_SECONDS } from "@/lib/test-taking";
import MapTest from "@/components/map-test";
import LoadingBar from "@/components/loading-bar";
import { formatDuration } from "@/lib/format-time";
import { loadProgress, saveProgress, clearProgress, uploadResult, type Progress } from "@/lib/test-progress";

type Option = { id: string; text: string };
type Question = { id: string; prompt: string; options: Option[] };
type TestData = {
  sentTestId: string;
  title: string;
  instruction: string | null;
  timerEnabled: boolean;
  allowBack: boolean;
  type?: string; // "type2" = რუკის ანალიზი (components/map-test.tsx)
  mapImageId?: string | null;
  questions: Question[];
};

type Answer = { questionId: string; selectedOptionId: string | null };

type Stage = "loading" | "instructions" | "question" | "map" | "submitting" | "offline" | "error" | "already-done";

function getTimeColor(secondsLeft: number, totalSeconds: number) {
  const ratio = Math.max(0, Math.min(1, secondsLeft / totalSeconds));
    // წითელი (#dc2626) → მწვანე (--color-ledger: #16a34a)
  const from = { r: 0xdc, g: 0x26, b: 0x26 };
  const to = { r: 0x16, g: 0xa3, b: 0x4a };
  const r = Math.round(from.r + (to.r - from.r) * ratio);
  const g = Math.round(from.g + (to.g - from.g) * ratio);
  const b = Math.round(from.b + (to.b - from.b) * ratio);
  return `rgb(${r}, ${g}, ${b})`;
}

export default function TakeTestPage() {
  const { sentTestId } = useParams<{ sentTestId: string }>();
  const router = useRouter();

  const [stage, setStage] = useState<Stage>("loading");
  const [test, setTest] = useState<TestData | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_TIME_SECONDS);
  const [elapsed, setElapsed] = useState(0);
  const answersRef = useRef<Answer[]>([]);
  const startedAtRef = useRef<number | null>(null);
  const liveRef = useRef<{
  test: TestData | null;
  questionIndex: number;
  selected: string | null;
}>({ test: null, questionIndex: 0, selected: null });

  // შედეგის ატვირთვა. ინტერნეტი თუ არ არის — შედეგი ტელეფონშია შენახული და მერე გაიგზავნება
  const finishUpload = useCallback(
    async (answers: Answer[], durationSeconds: number | null, quiet = false) => {
      if (!quiet) setStage("submitting");
      const r = await uploadResult(sentTestId, answers, durationSeconds);
      if (r.ok) {
        clearProgress(sentTestId);
        router.push(`/dashboard/student/results/${r.attemptId}`);
        return;
      }
      if (r.network) {
        setStage("offline");
        return;
      }
      clearProgress(sentTestId);
      setErrorMessage(r.error ?? "ვერ გაიგზავნა.");
      setStage("error");
    },
    [sentTestId, router]
  );

  const submit = useCallback(
    async (finalAnswers: Answer[]) => {
      setStage("submitting");
      let durationSeconds = startedAtRef.current
        ? Math.round((Date.now() - startedAtRef.current) / 1000)
        : null;
      // ჯერ ტელეფონში ვინახავთ, რომ ინტერნეტის გარეშეც არ დაიკარგოს
      const t = liveRef.current.test ?? loadProgress(sentTestId)?.test;
      if (t?.type === "type2" && t.timerEnabled && durationSeconds !== null) {
        durationSeconds = Math.min(durationSeconds, MAP_TIME_SECONDS);
      }
      // ყოველ შეკითხვაზე ჩანაწერი (გამოტოვებულზე — უპასუხო): სერვერი მხოლოდ სრულ ტესტს იღებს
      const answers: Answer[] = t
        ? t.questions.map((q, i) => finalAnswers[i] ?? { questionId: q.id, selectedOptionId: null })
        : finalAnswers.filter(Boolean);
      if (t) {
        saveProgress({
          v: 1,
          sentTestId,
          test: t,
          answers,
          questionIndex: 0,
          selected: null,
          elapsedMs: 0,
          finished: { answers, durationSeconds },
        });
      }
      await finishUpload(answers, durationSeconds);
    },
    [sentTestId, finishUpload]
  );

  // შეწყვეტილი ტესტის გაგრძელება. წამზომიან ტესტზე — შემდეგი შეკითხვიდან
  // (შეწყვეტილ შეკითხვაზე მონიშნული რჩება), რომ შეწყვეტით დრო არ „მოიგოს".
  function resume(saved: Progress) {
    const t = saved.test;
    if (t.type === "type2") {
      // რუკის ანალიზი: მონიშნული პასუხები და დარჩენილი დრო გრძელდება
      answersRef.current = saved.answers as Answer[];
      startedAtRef.current = Date.now() - saved.elapsedMs;
      liveRef.current = { test: t, questionIndex: 0, selected: null };
      setTest(t);
      setStage("map");
      return;
    }
    const answers: (Answer | null)[] = [...saved.answers];
    let index = saved.questionIndex;
    let sel = saved.selected;
    if (t.timerEnabled) {
      answers[index] = { questionId: t.questions[index].id, selectedOptionId: sel };
      index += 1;
      sel = answers[index]?.selectedOptionId ?? null;
    }
    answersRef.current = answers as Answer[];
    startedAtRef.current = Date.now() - saved.elapsedMs;
    liveRef.current = { test: t, questionIndex: index, selected: sel };
    setTest(t);
    if (index >= t.questions.length) {
      submit(answersRef.current);
      return;
    }
    setQuestionIndex(index);
    setSelected(sel);
    setSecondsLeft(QUESTION_TIME_SECONDS);
    setStage("question");
  }

  useEffect(() => {
    const saved = loadProgress(sentTestId);
    let cancelled = false;
    (async () => {
      let res: Response | null = null;
      try {
        res = await fetch(`/api/student/sent-tests/${sentTestId}`);
      } catch {
        res = null; // ინტერნეტი არ არის
      }
      if (cancelled) return;
      if (res?.status === 409) {
        const data = await res.json().catch(() => null);
        clearProgress(sentTestId);
        if (data?.attemptId) router.replace(`/dashboard/student/results/${data.attemptId}`);
        return;
      }
      // დასრულებული, ჯერ აუტვირთავი შედეგი
      if (saved?.finished) {
        setTest(saved.test);
        finishUpload(saved.finished.answers, saved.finished.durationSeconds);
        return;
      }
      if (!res || !res.ok) {
        if (saved) {
          resume(saved);
          return;
        }
        setErrorMessage(res ? "ტესტი ვერ მოიძებნა." : "ინტერნეტი არ არის. სცადეთ თავიდან.");
        setStage("error");
        return;
      }
      const data: TestData = await res.json();
      if (cancelled) return;
      const same =
        saved &&
        saved.test.questions.length === data.questions.length &&
        saved.test.questions.every((q, i) => q.id === data.questions[i].id);
      if (saved && same) {
        resume({ ...saved, test: { ...saved.test, mapImageId: data.mapImageId } });
        return;
      }
      if (saved) clearProgress(sentTestId); // ტესტი შეიცვალა — თავიდან
      setTest(data);
      setStage("instructions");
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentTestId, router]);

  const confirmAndAdvance = useCallback(() => {
    if (!test) return;
    const question = test.questions[questionIndex];
    const updated = [...answersRef.current];
    updated[questionIndex] = { questionId: question.id, selectedOptionId: selected };
    answersRef.current = updated;

    const nextIndex = questionIndex + 1;
    if (nextIndex >= test.questions.length) {
      submit(answersRef.current);
      return;
    }
    setQuestionIndex(nextIndex);
    setSelected(answersRef.current[nextIndex]?.selectedOptionId ?? null);
    setSecondsLeft(QUESTION_TIME_SECONDS);
  }, [test, questionIndex, selected, submit]);

  const goBack = useCallback(() => {
    if (!test || questionIndex === 0) return;
    const updated = [...answersRef.current];
    updated[questionIndex] = {
      questionId: test.questions[questionIndex].id,
      selectedOptionId: selected,
    };
    answersRef.current = updated;
    const prev = questionIndex - 1;
    setQuestionIndex(prev);
    setSelected(updated[prev]?.selectedOptionId ?? null);
  }, [test, questionIndex, selected]);

  // Countdown for the active question — auto-advances at 0.
  // მხოლოდ მაშინ, როცა წამზომი ჩართულია.
  useEffect(() => {
    if (stage !== "question" || !test?.timerEnabled) return;
    if (secondsLeft <= 0) {
      confirmAndAdvance();
      return;
    }
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, secondsLeft, test]);

  // წამზომი გამორთვისას: ტესტის გავლის საერთო დროის ათვლა.
  useEffect(() => {
    if (stage !== "question" || !test || test.timerEnabled) return;
    const id = setInterval(() => {
      if (startedAtRef.current) {
        setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }
    }, 1000);
    return () => clearInterval(id);
  }, [stage, test]);

  // ყოველთვის ბოლო მდგომარეობა ინახება, რომ შეჩერებისას სწორი პასუხები შევინახოთ.
useEffect(() => {
  liveRef.current = { test, questionIndex, selected };
}, [test, questionIndex, selected]);

  // პროგრესი ტელეფონში: ყოველ მონიშვნაზე, ყოველ გადასვლაზე, 5 წამში ერთხელ და აპის დამალვისას
  const persist = useCallback(() => {
    const { test: t, questionIndex: index, selected: sel } = liveRef.current;
    if (!t || !startedAtRef.current) return;
    saveProgress({
      v: 1,
      sentTestId,
      test: t,
      answers: answersRef.current.map((a) => a ?? null),
      questionIndex: index,
      selected: sel,
      elapsedMs: Date.now() - startedAtRef.current,
    });
  }, [sentTestId]);

  useEffect(() => {
    if (stage === "question") persist();
  }, [stage, questionIndex, selected, persist]);

  useEffect(() => {
    if (stage !== "question") return;
    const id = setInterval(persist, 5000);
    const onHide = () => {
      if (document.visibilityState === "hidden") persist();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", persist);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", persist);
    };
  }, [stage, persist]);

  // ინტერნეტის გარეშე დასრულებული ტესტი: აღდგენისთანავე იგზავნება
  useEffect(() => {
    if (stage !== "offline") return;
    const retry = () => {
      const p = loadProgress(sentTestId);
      if (p?.finished) finishUpload(p.finished.answers, p.finished.durationSeconds, true);
    };
    window.addEventListener("online", retry);
    const id = setInterval(retry, 10000);
    return () => {
      window.removeEventListener("online", retry);
      clearInterval(id);
    };
  }, [stage, sentTestId, finishUpload]);

  // რუკა ინსტრუქციის გვერდზევე იტვირთება, რომ დაწყებისას მაშინვე ჩანდეს
  const mapImageId = test?.mapImageId;
  useEffect(() => {
    if (mapImageId) new Image().src = `/api/maps/${mapImageId}`;
  }, [mapImageId]);

  // ტელეფონის "უკან" ან აპის დახურვა ტესტს აჩერებს და არ ასრულებს: პასუხები ტელეფონშია შენახული
  // (persist) და ტესტი მერე გრძელდება. არქივში მხოლოდ ბოლომდე გაკეთებული ტესტი ხვდება.

  if (stage === "loading" || stage === "already-done") {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <LoadingBar />
      </main>
    );
  }

  if (stage === "error") {
    return (
      <main className="min-h-screen flex items-center justify-center px-6">
        <p className="text-sm text-danger text-center">{errorMessage}</p>
      </main>
    );
  }

  if (!test) return null;

  const isMap = test.type === "type2";

  if (stage === "map") {
    return (
      <MapTest
        test={test}
        startedAt={startedAtRef.current ?? Date.now()}
        initialAnswers={answersRef.current}
        onSubmit={submit}
      />
    );
  }

  if (stage === "instructions") {
    return (
<main className="min-h-screen flex justify-center pt-12 pb-28">
  <div className="w-[90%]">
<h1 className="font-display text-lg text-ink border-b border-paper-line pb-2 mb-4 text-center">
  ინსტრუქცია
</h1>
          <div className="text-sm text-ink-soft mb-12 text-center flex flex-col gap-4">
  {isMap ? (
    <p>ტესტში მოცემულია რუკა და {test.questions.length} შეკითხვა. თავიდანვე ყველა ჩანს</p>
  ) : (
    <p>ტესტში {test.questions.length} შეკითხვაა.</p>
  )}
  <hr className="mx-auto w-1/4 border-paper-line" />
  <p>თითოეულს პასუხის 4 ვარიანტი აქვს, რომელთაგან 1 არის სწორი.</p>
  <hr className="mx-auto w-1/4 border-paper-line" />
  {test.timerEnabled && isMap ? (
    <p>ტესტის გასაკეთებლად გაქვთ {MAP_TIME_SECONDS / 60} წუთი მაქსიმუმ.</p>
  ) : test.timerEnabled ? (
    <p>
      თითო შეკითხვაზე გაქვთ {QUESTION_TIME_SECONDS} წამი სწორი პასუხის
      მოსანიშნად.
    </p>
  ) : (
    <p>შეკითხვებზე პასუხის გაცემისთვის დრო შეზღუდული არ გაქვთ.</p>
  )}
  {isMap && test.instruction && (
    <>
      <hr className="mx-auto w-1/4 border-paper-line" />
      <p className="whitespace-pre-line">{test.instruction}</p>
    </>
  )}
</div>
          <button
            onClick={() => {
              startedAtRef.current = Date.now();
              setStage(isMap ? "map" : "question");
            }}
            className="w-full rounded-full bg-gold text-ink font-medium py-3
                       hover:bg-gold-hover transition-colors"
          >
            დაწყება
          </button>
        </div>
      </main>
    );
  }

  if (stage === "offline") {
    return (
      <main className="min-h-screen flex items-center justify-center px-6">
        <p className="text-sm text-ink-soft text-center">
          ინტერნეტი არ არის. პასუხები შენახულია და შედეგი გაიგზავნება, როგორც კი ინტერნეტი აღდგება.
        </p>
      </main>
    );
  }

  if (stage === "submitting") {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <p className="text-ink-soft text-sm">იგზავნება...</p>
      </main>
    );
  }

  const question = test.questions[questionIndex];

  return (
<main className="min-h-screen py-8">
  <div className="w-[90%] mx-auto">
<div className="border-[2.5px] border-paper-line rounded-md bg-paper px-4 py-3 mb-6">
  <p className="text-sm text-ink-soft mb-1">ტესტი: {test.title}</p>
  <p className="text-sm text-ink-soft">
    შეკითხვა #{questionIndex + 1} - {test.questions.length}
  </p>
</div>

        <div className="border border-paper-line rounded-md bg-white px-4 py-4 mb-4">
          <p className="text-ink">{question.prompt}</p>
        </div>

        <div className="flex flex-col gap-2 mb-6">
          {question.options.map((option, i) => (
            <label
              key={option.id}
              className={`flex items-center gap-3 border rounded-sm px-4 py-3 cursor-pointer transition-colors ${
                selected === option.id
                  ? "border-marker bg-white"
                  : "border-paper-line bg-white hover:border-ink-soft"
              }`}
            >
              <span className="text-ink-soft text-sm w-4">{OPTION_LETTERS[i]}</span>
              <input
                type="radio"
                name="answer"
                checked={selected === option.id}
                onChange={() => setSelected(option.id)}
                className="accent-marker"
              />
              <span className="text-ink text-sm">{option.text}</span>
            </label>
          ))}
        </div>

        <div className="flex items-center justify-between">
<div className="flex items-center gap-2">
  {test.allowBack && !test.timerEnabled && questionIndex > 0 && (
    <button
      onClick={goBack}
      className="rounded-full border-2 border-paper-line text-ink-soft
                 px-5 py-2.5 hover:border-ink-soft transition-colors"
    >
      უკან
    </button>
  )}
  <button
    onClick={confirmAndAdvance}
    className="rounded-full bg-gold text-ink font-medium px-8 py-2.5
               hover:bg-gold-hover transition-colors"
  >
    {questionIndex + 1 >= test.questions.length ? "დასრულება" : "შემდეგი"}
  </button>
</div>
{test.timerEnabled ? (
  <p className="text-sm font-normal" style={{ color: getTimeColor(secondsLeft, QUESTION_TIME_SECONDS) }}>
    {secondsLeft}
  </p>
) : (
  <p className="text-sm text-ink-soft">{formatDuration(elapsed)}</p>
)}
        </div>
      </div>
    </main>
  );
}