"use client";

import { useEffect, useRef, useState } from "react";
import ConfirmDialog from "@/components/confirm-dialog";
import { parseTestText, type ParsedTest } from "./parse-test-file";
import QuestionEditor, { newQuestion } from "./question-editor";
import { QuestionDraft, TestTemplate, TYPE_LABELS, TYPES } from "./types";
import DropdownSelect from "@/components/dropdown-select";
import UiIcon from "@/components/ui-icon";
import MapUpload from "./map-upload";

type ThemeOption = { id: string; name: string };

const inputClass =
  "w-full border border-paper-line rounded-sm px-3 py-2.5 font-body text-sm text-ink bg-white " +
  "focus:outline-none focus:ring-2 focus:ring-marker/40 focus:border-marker";

export default function TestForm({
  initialThemeId,
  type,
  initialTitle = "",
  initialInstruction = "",
  initialMapImageId = null,
  initialPublished = false,
  initialActivated = false,   // ← ახალი
  initialQuestions,
  locked = false,
  onSave,
  onPublish,
  onActivate,                 // ← ახალი
  onDeactivate,
  saveLabel = "Save",
  onTypeChange,
}: {
  initialThemeId: string;
  type: TestTemplate;
  initialTitle?: string;
  initialInstruction?: string;
  initialMapImageId?: string | null;
  initialPublished?: boolean;
  initialActivated?: boolean;
  initialQuestions?: QuestionDraft[];
  locked?: boolean;
  onSave: (values: {
    themeId: string;
    title: string;
    instruction: string;
    mapImageId: string | null;
    questions: QuestionDraft[];
    published: boolean;
  }) => Promise<string | void>;
  onPublish: (values: {
    themeId: string;
    title: string;
    instruction: string;
    mapImageId: string | null;
    questions: QuestionDraft[];
    published: boolean;
  }) => Promise<string | void>;
  onActivate?: (values: {
    themeId: string;
    title: string;
    instruction: string;
    mapImageId: string | null;
    questions: QuestionDraft[];
    published: boolean;
  }) => Promise<string | void>;
  onDeactivate?: (values: {
    themeId: string;
    title: string;
    instruction: string;
    mapImageId: string | null;
    questions: QuestionDraft[];
    published: boolean;
  }) => Promise<string | void>;
  saveLabel?: string;
  onTypeChange?: (type: TestTemplate) => void;
}) {
  const [themes, setThemes] = useState<ThemeOption[]>([]);
  const [themeId, setThemeId] = useState(initialThemeId);
  const [title, setTitle] = useState(initialTitle);
  // გრიფის ტექსტის ველი მხოლოდ რუკის ანალიზს აქვს; MCQ-ზე ბაზაში უკვე ჩაწერილი უცვლელად ბრუნდება
  const [instruction, setInstruction] = useState(initialInstruction);
  const isMap = type === "type2";
  const [mapImageId, setMapImageId] = useState<string | null>(initialMapImageId);
  const [mapUploading, setMapUploading] = useState(false);
  const [published, setPublished] = useState(initialPublished);
  const [questions, setQuestions] = useState<QuestionDraft[]>(
    initialQuestions?.length ? initialQuestions : [newQuestion()]
  );
  const [error, setError] = useState("");
  const [activated, setActivated] = useState(initialActivated);
  const [saving, setSaving] = useState<"save" | "publish" | "unpublish" | "activate" | "deactivate" | null>(null);
  const [savedNotice, setSavedNotice] = useState(""); // ბოლო მოქმედების შედეგი
    const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importNotice, setImportNotice] = useState("");
  const [pendingImport, setPendingImport] = useState<ParsedTest | null>(null);
  // Save ოქროსფერია, სანამ ბოლო შენახვის შემდეგ ტესტში არაფერი შეცვლილა
  const current = JSON.stringify({ themeId, title, instruction, mapImageId, questions });
  const [savedSnap, setSavedSnap] = useState<string | null>(() =>
    initialQuestions ? current : null
  );

  useEffect(() => {
    fetch("/api/themes")
      .then((r) => r.json())
      .then((data) =>
        setThemes((data.themes ?? []).map((t: { id: string; name: string }) => ({
          id: t.id,
          name: t.name,
        })))
      );
  }, []);

  function updateQuestion(clientId: string, q: QuestionDraft) {
    setQuestions((prev) => prev.map((p) => (p.clientId === clientId ? q : p)));
  }

  function removeQuestion(clientId: string) {
    setQuestions((prev) => prev.filter((p) => p.clientId !== clientId));
  }
    function applyImport(test: ParsedTest) {
    setTitle(test.title);
    setQuestions(test.questions);
    setImportErrors([]);
    setImportNotice(`ჩაიტვირთა ${test.questions.length} შეკითხვა`);
  }

  async function handlePopulate() {
    if (!file) return;
    setImportErrors([]);
    setImportNotice("");
    let text: string;
    try {
      text = await file.text();
    } catch {
      setImportErrors(["ფაილის წაკითხვა ვერ მოხერხდა, აირჩიეთ ხელახლა"]);
      return;
    }
    const result = parseTestText(text);
    if (!result.ok) {
      setImportErrors(result.errors);
      return;
    }
    const hasContent = questions.some(
      (q) => q.prompt.trim() || q.options.some((o) => o.text.trim())
    );
    if (hasContent) setPendingImport(result.test);
    else applyImport(result.test);
  }

  async function run(action: "save" | "publish" | "unpublish" | "activate" | "deactivate") {
    setSaving(action);
    setError("");
    const snap = current;

    // Save და Deactivate გამოქვეყნების სტატუსს არ ცვლის;
    // Publish და Activate ტესტს აქვეყნებს.
    // unpublish: გამოქვეყნებას იხსნის (და Activate-საც თიშავს)
    const nextPublished =
      action === "unpublish"
        ? false
        : action === "save" || action === "deactivate"
        ? published
        : true;
    const fn =
      action === "save"
        ? onSave
        : action === "publish"
        ? onPublish
        : action === "activate"
        ? onActivate
        : onDeactivate;
    const result = fn
      ? await fn({
          themeId,
          title,
          instruction,
          mapImageId: isMap ? mapImageId : null,
          questions,
          published: nextPublished,
        })
      : undefined;
    if (result) {
      setError(result);
    } else {
      setSavedSnap(snap);
      setPublished(nextPublished);
      if (action === "activate") setActivated(true);
      if (action === "deactivate" || action === "unpublish") setActivated(false);
      // ტექსტი ბოლო დაჭერილ ღილაკს მიჰყვება; გამორთვისას ერთი საფეხურით უკან ბრუნდება
      setSavedNotice(
        action === "activate"
          ? "შენახულია, გამოქვეყნებულია, აქტიურია"
          : action === "publish" || (action === "deactivate" && nextPublished)
          ? "შენახულია და გამოქვეყნებულია"
          : "შენახულია"
      );
    }
    setSaving(null);
  }

  return (
    <div className="flex flex-col gap-4">
      {locked && (
        <p className="text-xs text-ink-soft bg-paper border border-paper-line rounded-sm px-3 py-2">
          ეს ტესტი მოსწავლეებს უკვე გაკეთებული აქვთ. შეკითხვების ან პასუხების
          შეცვლისას შეიქმნება ტესტის ახალი ვერსია: ძველი შედეგები უცვლელი
          დარჩება, ხოლო გასაკეთებელი და ხელახლა გასაკეთებელი ტესტები ახალ
          ვერსიას გახსნის.
        </p>
      )}

      <div>
        <label className="block text-sm text-ink-soft mb-2">თემა</label>
        <DropdownSelect
          value={themeId}
          onChange={setThemeId}
          options={themes.map((t) => ({ value: t.id, label: t.name }))}
        />
      </div>

      <div>
        <label className="block text-sm text-ink-soft mb-2">ტიპი</label>
        {onTypeChange ? (
          <DropdownSelect
            value={type}
            onChange={(v) => onTypeChange(v as TestTemplate)}
            options={TYPES.map((t) => ({
              value: t,
              label: TYPE_LABELS[t],
              disabled: t !== "type1" && t !== "type2",
            }))}
          />
        ) : (
          <div className="border border-paper-line rounded-sm px-3 py-2.5 text-ink-soft bg-paper">
            {TYPE_LABELS[type]}
          </div>
        )}
      </div>

      <div>
        <label className="block text-sm text-ink-soft mb-2">სათაური</label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass}
        />
      </div>

      {isMap && (
        <>
          <div>
            <label className="block text-sm text-ink-soft mb-2">გრიფის ტექსტი</label>
            <textarea
              rows={3}
              maxLength={500}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onFocus={(e) =>
                e.currentTarget.scrollIntoView({ behavior: "smooth", block: "center" })
              }
              className={inputClass}
            />
          </div>
          <MapUpload
            mapImageId={mapImageId}
            onChange={setMapImageId}
            uploading={mapUploading}
            onUploading={setMapUploading}
          />
        </>
      )}

            {/* ფაილიდან ატვირთვა — გაკეთებულ ტესტზეც (ახალი ვერსია შეიქმნება) */}
            {true && (
        <div className="border border-paper-line rounded-sm bg-paper p-3 flex flex-col gap-3">
          <p className="text-sm text-ink-soft text-center">
            ტესტის ატვირთვა ფაილიდან (.txt)
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              setImportErrors([]);
              setImportNotice("");
              e.target.value = "";
            }}
          />
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex-1 rounded-full border-2 border-marker text-marker
                         font-medium py-2.5 hover:bg-marker hover:text-white
                         transition-colors"
            >
              Browse
            </button>
            <button
              type="button"
              onClick={handlePopulate}
              disabled={!file}
              className="flex-1 rounded-full bg-gold text-ink font-medium py-2.5
                         hover:bg-gold-hover transition-colors disabled:opacity-50"
            >
              Populate
            </button>
          </div>
          {file && (
            <p className="text-xs text-ink-soft text-center truncate">{file.name}</p>
          )}
          {importErrors.length > 0 && (
            <ul className="text-sm text-danger flex flex-col gap-1">
              {importErrors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
          {importNotice && (
            <p className="text-sm text-ledger text-center">{importNotice}</p>
          )}
        </div>
      )}

      {/* გვერდის ბოლოში გადახტომა (Save / Publish / Activate). სიგანე = Populate-ის ნახევარი */}
      <button
        type="button"
        onClick={() =>
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })
        }
        className="self-center w-[calc((100%-38px)/4)] min-w-fit rounded-full bg-marker text-white
                   text-sm font-medium px-3 py-2.5 hover:bg-marker-hover transition-colors"
      >
        ქვემოთ
      </button>

      <div className="flex flex-col gap-3 border-t border-paper-line pt-4">
        {questions.map((q, i) => (
              <QuestionEditor
                key={q.clientId}
                question={q}
                index={i}
                onChange={(next) => updateQuestion(q.clientId, next)}
                onRemove={() => removeQuestion(q.clientId)}
                removable={questions.length > 1}
              />
            ))}

        <button
          onClick={() => setQuestions((prev) => [...prev, newQuestion()])}
          className="text-sm text-marker font-medium text-left"
        >
          <UiIcon name="plus" /> კითხვის დამატება
        </button>
      </div>

      {error && <p className="text-sm text-danger text-center">{error}</p>}
      {/* შენახვის მერე ტესტში რამე თუ შეიცვალა, ტექსტი ქრება */}
      {!error && savedNotice && savedSnap === current && (
        <p className="text-sm text-ledger text-center">{savedNotice}</p>
      )}

      <div className="grid grid-cols-3 gap-3 border-t border-paper-line pt-4">
        <button
          onClick={() => run("save")}
          disabled={saving !== null || mapUploading}
          className={`rounded-full border-2 text-sm font-medium py-2.5 transition-colors disabled:opacity-50 ${
            savedSnap === current
              ? "border-gold bg-gold text-ink"
              : "border-paper-line bg-paper text-ink-soft"
          }`}
        >
          {saving === "save" ? "ინახება..." : saveLabel}
        </button>
        <button
          onClick={() => run(published ? "unpublish" : "publish")}
          disabled={saving !== null || mapUploading}
          className={`rounded-full border-2 text-sm font-medium py-2.5 transition-colors disabled:opacity-50 ${
            published
              ? "border-gold bg-gold text-ink"
              : "border-paper-line bg-paper text-ink-soft"
          }`}
        >
          {saving === "publish"
            ? "ქვეყნდება..."
            : saving === "unpublish"
            ? "იხსნება..."
            : "Publish"}
        </button>
        {onActivate && (
          <button
            onClick={() => run(activated ? "deactivate" : "activate")}
            disabled={saving !== null || mapUploading}
            className={`rounded-full border-2 text-sm font-medium py-2.5 transition-colors disabled:opacity-50 ${
              activated
                ? "border-gold bg-gold text-ink"
                : "border-paper-line bg-paper text-ink-soft"
            }`}
          >
            {saving === "activate"
              ? "აქტიურდება..."
              : saving === "deactivate"
              ? "ითიშება..."
              : "Activate"}
          </button>
        )}
      </div>
            {pendingImport && (
        <ConfirmDialog
          message="ახლანდელი სათაური და შეკითხვები ჩანაცვლდება ფაილის შიგთავსით"
          onConfirm={() => {
            applyImport(pendingImport);
            setPendingImport(null);
          }}
          onCancel={() => setPendingImport(null)}
        />
      )}
    </div>
  );
}
