"use client";

import { setReturnTheme } from "../return-theme";
import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import TestForm from "../test-form";
import { QuestionDraft, TestDetail, TYPE_LABELS } from "../types";
import ConfirmDialog from "@/components/confirm-dialog";
import LoadingBar from "@/components/loading-bar";
import MapViewer from "@/components/map-viewer";
import UiIcon from "@/components/ui-icon";

function toDrafts(test: TestDetail): QuestionDraft[] {
  return test.questions.map((q) => ({
    id: q.id,
    clientId: q.id,
    prompt: q.prompt,
    options: q.options.map((o) => ({
      id: o.id,
      clientId: o.id,
      text: o.text,
      isCorrect: o.isCorrect,
    })),
  }));
}

function toApiQuestions(questions: QuestionDraft[]) {
  return questions.map((q) => ({
    prompt: q.prompt,
    options: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })),
  }));
}

export default function TestDetailPage() {
  const { testId: routeTestId } = useParams<{ testId: string }>();
  // გაკეთებული ტესტის რედაქტირებისას ახალი ვერსია იქმნება ახალი id-ით —
  // რედაქტირების ეკრანი იგივე რჩება, მხოლოდ id და მისამართი იცვლება
  const [testId, setTestId] = useState(routeTestId);
  const router = useRouter();
  const [test, setTest] = useState<TestDetail | null>(null);
  const [editing, setEditing] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/tests/${testId}`);
    if (!res.ok) {
      setNotFound(true);
      return;
    }
    const data = await res.json();
    setTest(data.test);
  }, [testId]);

  useEffect(() => {
    load();
  }, [load]);

  // აქედან თემების გვერდზე თუ არ ბრუნდება (სხვა ტაბზე გადავიდა), თემის დამახსოვრება უქმდება
  useEffect(
    () => () => {
      if (window.location.pathname !== "/dashboard/tester/tests") setReturnTheme(null);
    },
    []
  );

  // ახალი ტესტის Activate-ის შემდეგ აქ პირდაპირ რედაქტირების რეჟიმში ვხვდებით (?edit=1)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("edit") === "1") {
      setEditing(true);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  // Save: persists the current (possibly unfinished) state but stays
  // on the edit screen — it must never kick the teacher out to the
  // read-only view. Publish is the only action that exits editing,
  // since publishing is the "this is done, manage it" action (mirrors
  // the new-test flow's handleSave vs handlePublish split).
  async function save(
    values: {
      themeId: string;
      title: string;
      instruction: string;
      mapImageId: string | null;
      questions: QuestionDraft[];
      published: boolean;
    },
    options?: { exitEditing?: boolean; republish?: boolean; activate?: boolean; deactivate?: boolean }
  ) {
    const res = await fetch(`/api/tests/${testId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        themeId: values.themeId,
        title: values.title,
        instruction: values.instruction,
        mapImageId: values.mapImageId,
        published: values.published,
        republish: options?.republish ?? false,
        ...(options?.activate
          ? { activated: true }
          : options?.deactivate
          ? { activated: false }
          : {}),
        // შედეგიან ტესტზე სერვერი ახალ ვერსიას ქმნის, ძველი შედეგები არ იცვლება
        questions: toApiQuestions(values.questions),
      }),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return data?.error ?? "ვერ განახლდა";
    }

    setTest(data.test);
    if (data.test.id !== testId) {
      setTestId(data.test.id);
      window.history.replaceState(null, "", `/dashboard/tester/tests/${data.test.id}`);
    }
    if (options?.exitEditing) {
      setEditing(false);
    }
  }

  async function handleDelete() {
    const res = await fetch(`/api/tests/${testId}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setDeleteError(data?.error ?? "ვერ წაიშალა");
      setConfirmingDelete(false);
      return;
    }
    router.push("/dashboard/tester/tests");
  }

  if (notFound) {
    return (
      <p className="text-sm text-danger text-center py-12">
        ტესტი ვერ მოიძებნა.{" "}
        <Link href="/dashboard/tester/tests" className="text-marker font-medium">
          უკან
        </Link>
      </p>
    );
  }

  if (!test) {
    return (
      <LoadingBar />
    );
  }

  const snapshot = test.published ? test.publishedSnapshot : null;
  const display: {
    title: string;
    instruction: string | null;
    mapImageId?: string | null;
    questions: {
      id?: string;
      prompt: string;
      options: { id?: string; text: string; isCorrect: boolean }[];
    }[];
  } = snapshot ?? {
    title: test.title,
    instruction: test.instruction,
    mapImageId: test.mapImageId,
    questions: test.questions,
  };
  const hasUnpublishedEdits =
    test.published &&
    !!test.publishedAt &&
    new Date(test.updatedAt) > new Date(test.publishedAt);

return (
  <div>
    {editing && (
      <p className="text-sm text-marker font-medium bg-paper border border-marker rounded-md px-3 py-2 mb-3">
        თქვენ იმყოფებით რედაქტირების რეჟიმში
      </p>
    )}
    {/* „← უკან": ტესტის ნახვისას მხოლოდ ზემოთ, რედაქტირებისას მხოლოდ ქვემოთ (Save-ის ქვეშ) */}
    {!editing && (
      <div className="flex items-center justify-between mb-3">
        <Link
          href="/dashboard/tester/tests"
          className="text-sm text-marker font-medium"
        >
          ← უკან
        </Link>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setEditing(true)}
            className="icon-btn text-ink-soft hover:text-marker"
          >
            <UiIcon name="edit" />
          </button>
          <button
            onClick={() => setConfirmingDelete(true)}
            className="icon-btn text-ink-soft hover:text-marker-hover"
          >
            <UiIcon name="x" />
          </button>
        </div>
      </div>
    )}

      {editing ? (
        <TestForm
          initialThemeId={test.themeId}
          type={test.type}
          initialTitle={test.title}
          initialInstruction={test.instruction ?? ""}
          initialMapImageId={test.mapImageId}
          initialPublished={test.published}
          initialActivated={test.activated}          
          initialQuestions={toDrafts(test)}
          locked={test.locked}
          onSave={(v) => save(v)}
          onDeactivate={(v) => save(v, { deactivate: true })}
          onPublish={(v) =>
            save({ ...v, published: true }, { republish: true })
          }
          onActivate={(v) =>
            save(
              { ...v, published: true },
              { activate: true, republish: true }
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              {display.title}
              {/* Dimmed when the test has been Saved since its last
                  explicit Publish — the live version students see is
                  still the last-published one, this is just a "you
                  have unpublished edits" nudge, not an unpublish. */}
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  test.activated && !hasUnpublishedEdits
                    ? "bg-ledger-soft text-ledger"
                    : "bg-paper-line/60 text-ink-soft"
                }`}
              >
                {!test.published ? "unpublished" : hasUnpublishedEdits ? "draft" : test.activated ? "active" : "published"}
              </span>
              {test.locked && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-paper-line/60 text-ink-soft">
                  გაკეთებული
                </span>
              )}
            </div>
            <p className="text-xs text-ink-soft">{TYPE_LABELS[test.type]}</p>
          </div>

          {display.mapImageId && (
            <div className="aspect-square w-full max-w-lg mx-auto border border-paper-line">
              <MapViewer key={display.mapImageId} mapId={display.mapImageId} />
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-paper-line pt-4">
            {display.questions.map((q, i) => (
              <div
                key={q.id ?? i}
                className="border border-paper-line rounded-sm p-3 bg-paper"
              >
                <p className="text-sm text-ink mb-2">
                  <span className="text-ink-soft">შ{i + 1}.</span> {q.prompt}
                </p>
                <div className="flex flex-col gap-1 pl-5">
                  {q.options.map((o, oi) => (
                    <p
                      key={o.id ?? oi}
                      className={`text-sm ${
                        o.isCorrect ? "text-ledger font-medium" : "text-ink-soft"
                      }`}
                    >
                      პ{oi + 1}. {o.text}
                      {o.isCorrect && <UiIcon name="check" className="ml-1" />}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {editing && (
        <button
          onClick={() => {
            setEditing(false);
            // ნახვის გვერდი თავიდან იხსნება, სადაც მისი „← უკან"-ია
            window.scrollTo({ top: 0, behavior: "instant" });
          }}
          className="block mt-3 py-2 text-sm text-marker font-medium"
        >
          ← უკან
        </button>
      )}

      {deleteError && (
        <p className="text-sm text-danger mt-3">{deleteError}</p>
      )}

      {confirmingDelete && (
        <ConfirmDialog
          message={`დარწმუნებული ხარ, რომ გინდა „${test.title}“-ის წაშლა?`}
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </div>
  );
}
