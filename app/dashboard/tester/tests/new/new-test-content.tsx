"use client";

import { setReturnTheme } from "../return-theme";
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import TestForm from "../test-form";
import { QuestionDraft, TestTemplate } from "../types";
import LoadingBar from "@/components/loading-bar";

function toApiQuestions(questions: QuestionDraft[]) {
  return questions.map((q) => ({
    prompt: q.prompt,
    options: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })),
  }));
}

type FormValues = {
  themeId: string;
  title: string;
  instruction: string;
  questions: QuestionDraft[];
  published: boolean;
};

export default function NewTestContent() {
  const params = useSearchParams();
  const themeId = params.get("themeId") ?? "";
  const typeParam = params.get("type");
  const [type, setType] = useState<TestTemplate>(
    (typeParam ?? "type1") as TestTemplate
  );

  // Once the first Save creates the row, we keep its id here and
  // switch to PATCH — otherwise every subsequent Save would create
  // another test instead of updating the draft in progress.
  const [savedTestId, setSavedTestId] = useState<string | null>(null);

  // Admin-edited default instruction (Settings.defaultTestInstruction).
  // Only prefills a brand-new test's instruction field — the teacher
  // can freely overwrite it right there, same field, no separate UI.
  // Starts as null (not yet loaded) so TestForm isn't mounted with a
  // premature empty default before the fetch resolves.
  const [defaultInstruction, setDefaultInstruction] = useState<string | null>(
    null
  );

  // აქედან თემების გვერდზე თუ არ ბრუნდება (სხვა ტაბზე გადავიდა), თემის დამახსოვრება უქმდება
  useEffect(
    () => () => {
      if (window.location.pathname !== "/dashboard/tester/tests") setReturnTheme(null);
    },
    []
  );

  useEffect(() => {
    fetch("/api/settings/texts")
      .then((r) => r.json())
      .then((data) => setDefaultInstruction(data.defaultTestInstruction ?? ""))
      .catch(() => setDefaultInstruction(""));
  }, []);

async function persist(
  values: FormValues,
  options?: { republish?: boolean; activated?: boolean }
): Promise<{ id: string } | { error: string }> {
    if (!values.themeId) return { error: "აირჩიე თემა" };
  const res = savedTestId
    ? await fetch(`/api/tests/${savedTestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          themeId: values.themeId,
          title: values.title,
          instruction: values.instruction,
          published: values.published,
          questions: toApiQuestions(values.questions),
          republish: options?.republish ?? false,
          ...(typeof options?.activated === "boolean" && {
            activated: options.activated,
          }),
        }),
      })
      : await fetch(`/api/themes/${values.themeId}/tests`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type,
            title: values.title,
            instruction: values.instruction,
            published: values.published,
            questions: toApiQuestions(values.questions),
          }),
        });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return { error: data?.error ?? "ვერ შეინახა" };
    }

    setSavedTestId(data.test.id);
    return { id: data.test.id as string };
  }

  // Save: keeps the current (possibly unfinished) state, stays on
  // this screen — no navigation.
  async function handleSave(values: FormValues) {
    const result = await persist(values);
    if ("error" in result) return result.error;
  }

  // Publish: marks it published, stays on this screen.
  async function handlePublish(values: FormValues) {
  const result = await persist(
    { ...values, published: true },
    { republish: true }
  );
  if ("error" in result) return result.error;
}
  // Deactivate: ტესტს ინახავს გამორთულად, იმავე ეკრანზე რჩება.
  async function handleDeactivate(values: FormValues) {
    const result = await persist(values, { activated: false });
    if ("error" in result) return result.error;
  }

  // Activate: ტესტს ერთდროულად აქვეყნებს და ააქტიურებს, იმავე ეკრანზე რჩება.
  async function handleActivate(values: FormValues) {
    const result = await persist(
      { ...values, published: true },
      { republish: true }
    );
    if ("error" in result) return result.error;

    const res = await fetch(`/api/tests/${result.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        themeId: values.themeId,
        title: values.title,
        instruction: values.instruction,
        published: true,
        activated: true,
                republish: true,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      return data?.error ?? "ვერ გააქტიურდა";
    }
  }


  return (
    <div>
      <Link
        href="/dashboard/tester/tests"
        className="text-sm text-marker font-medium"
      >
        ← უკან
      </Link>
      <h1 className="font-display text-xl font-medium text-ink mt-3 mb-5 pb-2 border-b border-paper-line">
        ახალი ტესტის დამატება
      </h1>

      {defaultInstruction === null ? (
        <LoadingBar />
      ) : (
        <>
          <TestForm
            initialThemeId={themeId}
            type={type}
            onTypeChange={!typeParam && !savedTestId ? setType : undefined}
            onSave={handleSave}
            onPublish={handlePublish}
            onActivate={handleActivate}
            onDeactivate={handleDeactivate}
          />
          {/* იგივე „უკან" Save-ის ქვემოთაც, რომ ზემოთ სქროლვა არ დაგჭირდეს */}
          <Link
            href="/dashboard/tester/tests"
            className="inline-block mt-3 py-2 text-sm text-marker font-medium"
          >
            ← უკან
          </Link>
        </>
      )}
    </div>
  );
}