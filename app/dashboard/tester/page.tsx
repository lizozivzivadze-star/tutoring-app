"use client";

import dynamic from "next/dynamic";
import { usePreload } from "@/lib/preload";
import { useEffect, useRef, useState, FormEvent } from "react";
import { TYPE_LABELS, TestTemplate } from "./tests/types";
import DropdownSelect from "@/components/dropdown-select";
import { MAP_TIME_SECONDS, QUESTION_TIME_SECONDS } from "@/lib/test-taking";
const NewSentTests = dynamic(() => import("@/components/new-sent-tests"));
const SentTestsArchive = dynamic(() => import("@/components/sent-tests-archive"));
import CollapsibleSection from "@/components/collapsible-section";
import UiIcon from "@/components/ui-icon";
import ConfirmDialog from "@/components/confirm-dialog";
import { MyStats } from "@/components/stats-block";

type GroupOption = {
  id: string;
  name: string;
  students: { id: string; label: string }[];
};
type TestOption = {
  value: string;
  label: string;
  disabled?: boolean;
  indent?: boolean;
  dot?: "green" | "grey";
};

type Status = "idle" | "sending" | "sent" | "error";

export default function TesterStartTab() {
  usePreload(() => import("@/components/new-sent-tests"), () => import("@/components/sent-tests-archive"));
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [themeOptions, setThemeOptions] = useState<TestOption[]>([]);
  const [testsByTheme, setTestsByTheme] = useState<Record<string, TestOption[]>>({});
  const [themeId, setThemeId] = useState("");
  const [questionCounts, setQuestionCounts] = useState<Record<string, number>>({});
  const [testTypes, setTestTypes] = useState<Record<string, TestTemplate>>({});
  const [selection, setSelection] = useState(""); // "group:<id>" ან "student:<id>"
  const [testId, setTestId] = useState("");
  const [timerOn, setTimerOn] = useState(true);
  const [backOn, setBackOn] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [sentCount, setSentCount] = useState(0);
  const lastSentKey = useRef("");
  // სამიზნეს ტესტი უკვე გაკეთებული აქვს: გაფრთხილების ტექსტი (null = არ ჩანს)
  const [confirmDone, setConfirmDone] = useState<string | null>(null);
  // „უკან" (მისალმების გასწვრივ): ჩანს მხოლოდ მაშინ, როცა აქ „დაწყება"-თი მოვედით —
  // „ტესტების" ტაბიდან ან „გაკეთებული ტესტების" popup-იდან; აბრუნებს იქ, საიდანაც მოვედით
  const [backVisible, setBackVisible] = useState(false);
  const [notice, setNotice] = useState<{
    type: "sent" | "duplicate";
    id: number;
  } | null>(null);
  const [noticeShown, setNoticeShown] = useState(false);

  useEffect(() => {
    if (!notice) return;
    setNoticeShown(true);
    const fade = setTimeout(() => setNoticeShown(false), 4500);
    const clear = setTimeout(() => setNotice(null), 5000);
    return () => {
      clearTimeout(fade);
      clearTimeout(clear);
    };
  }, [notice]);

  function showNotice(type: "sent" | "duplicate") {
    setNotice({ type, id: Date.now() });
  }

  useEffect(() => {
    // „დაწყება" („გაკეთებული ტესტების" popup-იდან): ჯგუფი/მოსწავლე, საიდანაც მოვიდა, წინასწარ არჩეულია.
    // მისამართს ქვემოთ (თემების ჩატვირთვის მერე) ვასუფთავებთ, ამიტომ აქვე ვიმახსოვრებთ.
    const preParams = new URLSearchParams(window.location.search);
    const preTarget = preParams.get("target");
    // ნებისმიერი „დაწყება" სუფთა არჩევანით იწყება: ეკრანი მეხსიერებაშია და წინა ჯგუფი/მოსწავლე
    // არ უნდა დარჩეს („ტესტების" ტაბიდან მოსვლისას მასწავლებელი თავად ირჩევს)
    const viaStart = !!preParams.get("test");
    if (viaStart) setSelection("");
    setBackVisible(viaStart);

    fetch("/api/tester/groups")
      .then((r) => r.json())
      .then((data) => {
        const list: GroupOption[] = (data.groups ?? []).map(
          (g: {
            id: string;
            name: string;
            students?: {
              id: string;
              name: string | null;
              surname: string | null;
            }[];
          }) => ({
            id: g.id,
            name: g.name,
            students: (g.students ?? []).map((s) => ({
              id: s.id,
              label: [s.name, s.surname].filter(Boolean).join(" ") || "—",
            })),
          })
        );
        setGroups(list);
        if (preTarget) {
          const [kind, targetId] = preTarget.split(":");
          const exists =
            kind === "group"
              ? list.some((g) => g.id === targetId)
              : kind === "student" && list.some((g) => g.students.some((s) => s.id === targetId));
          if (exists) setSelection(preTarget);
        }
      });

    fetch("/api/themes")
      .then((r) => r.json())
      .then((data) => {
        type ThemeWithTests = {
          id: string;
          name: string;
          tests: {
            id: string;
            type: TestTemplate;
            title: string;
            published: boolean;
            activated: boolean;
            _count: { questions: number };
          }[];
        };

        const themeList: TestOption[] = [];
        const byTheme: Record<string, TestOption[]> = {};
        const counts: Record<string, number> = {};
        const typeOf: Record<string, TestTemplate> = {};
        (data.themes ?? []).forEach((theme: ThemeWithTests) => {
          theme.tests.forEach((t) => {
            counts[t.id] = t._count?.questions ?? 0;
            typeOf[t.id] = t.type;
          });

          const published = theme.tests.filter((t) => t.published);
          const types = Array.from(new Set(published.map((t) => t.type)));

          if (published.length === 0) return;
          themeList.push({ value: theme.id, label: theme.name });
          byTheme[theme.id] = [];

          types.forEach((type) => {
            published
              .filter((t) => t.type === type)
              .forEach((t) => {
                byTheme[theme.id].push({
                  value: t.id,
                  label: `${t.title} · ${TYPE_LABELS[type]}`,
                  disabled: !t.activated,
                  dot: t.activated ? "green" : "grey",
                });
              });
          });

          // FlashCards: MCQ ტესტების ასლი (value = "fc:<testId>")
          published
            .filter((t) => t.type === "type1")
            .forEach((t) => {
              byTheme[theme.id].push({
                value: `fc:${t.id}`,
                label: `${t.title} · FlashCards`,
                disabled: !t.activated,
                dot: t.activated ? "green" : "grey",
              });
            });
        });

        setThemeOptions(themeList);
        setTestsByTheme(byTheme);
        setQuestionCounts(counts);
        setTestTypes(typeOf);
        // „დაწყება" („გაკეთებული ტესტების" popup-იდან): თემა და ტესტი წინასწარ არჩეულია
        const params = new URLSearchParams(window.location.search);
        const preTheme = params.get("theme");
        const preTest = params.get("test");
        if (preTheme && preTest) {
          const opt = byTheme[preTheme]?.find((o) => o.value === preTest && !o.disabled);
          if (opt) {
            setThemeId(preTheme);
            setTestId(preTest);
          }
          window.history.replaceState(null, "", window.location.pathname);
        }
      });
  }, []);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!selection || !themeId || !testId) {
      setError("გთხოვთ მონიშნეთ სამივე ველი");
      setStatus("error");
      return;
    }

    const key = selection + "|" + testId;
    if (lastSentKey.current === key) {
      showNotice("duplicate");
      return;
    }
    lastSentKey.current = key; // იბლოკება მაშინვე, პასუხის ლოდინის გარეშე
    setNotice(null);
    setStatus("sending");
    setError("");

    // სამიზნეს ეს ტესტი უკვე გაკეთებული აქვს? — გაფრთხილება, გაგზავნა მაინც შეიძლება
    const [checkKind, checkId] = selection.split(":");
    const check = testId.startsWith("fc:") ? null : await fetch(
      `/api/done-tests/check?testId=${encodeURIComponent(testId)}&${checkKind}Id=${encodeURIComponent(checkId)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (check && check.done > 0) {
      setStatus("idle");
      setConfirmDone(
        checkKind === "student"
          ? "ამ მოსწავლეს ეს ტესტი უკვე გაკეთებული აქვს."
          : `ჯგუფიდან ${check.done}/${check.groupSize}-ს ეს ტესტი უკვე გაკეთებული აქვს.`
      );
      return;
    }
    await doSend();
  }

  async function doSend() {
    setStatus("sending");
    const [kind, id] = selection.split(":");
    // FlashCards: იგივე ტესტი, engine = "flashcards"
    const fc = testId.startsWith("fc:");
    const extra = { timerEnabled: timerOn, allowBack: backOn, ...(fc ? { engine: "flashcards" } : {}) };
    const realTestId = fc ? testId.slice(3) : testId;
    const body =
      kind === "student"
        ? { studentId: id, testId: realTestId, ...extra }
        : { groupId: id, testId: realTestId, ...extra };

    const res = await fetch("/api/tester/send-test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

        if (res.status === 409) {
      setStatus("idle");
      showNotice("duplicate");
      return;
    }

    if (!res.ok) {
      lastSentKey.current = "";
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "გაგზავნა ვერ მოხერხდა.");
      setStatus("error");
      return;
    }

    setStatus("sent");
    showNotice("sent");
    setSentCount((c) => c + 1);
  }

  const active = !!testId && !testId.startsWith("fc:"); // FlashCards-ს დრო/უკან არ აქვს
  const themeActive = !!selection || !!themeId; // თემა popup-იდან შეიძლება წინასწარ იყოს არჩეული
  const testStepActive = !!themeId;
  const isMap = testTypes[testId] === "type2"; // რუკის ანალიზი: მხოლოდ დროის ღილაკი
  const totalSeconds = isMap
    ? MAP_TIME_SECONDS
    : (questionCounts[testId] ?? 0) * QUESTION_TIME_SECONDS;
  const timeLabel = `${Math.floor(totalSeconds / 60)}:${String(
    totalSeconds % 60
  ).padStart(2, "0")}`;
  const pillBase =
    "w-[40%] rounded-full border-2 py-1.5 text-sm font-medium transition-colors";
  const pillOn = "border-marker text-marker";
  const pillOff = "border-paper-line text-ink-soft bg-paper";

  return (
    <div className="flex flex-col gap-5">
    <MyStats
      right={
        backVisible ? (
          <button
            type="button"
            onClick={() => {
              setBackVisible(false);
              window.history.back();
            }}
            className="-my-1 rounded-full bg-gold text-ink font-body font-medium text-sm px-4 py-1
                       hover:bg-gold-hover transition-colors"
          >
            ← უკან
          </button>
        ) : undefined
      }
    />
    <form onSubmit={handleSend} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-5">
        <DropdownSelect
          value={selection}
          onChange={setSelection}
          required
          placeholder="აირჩიეთ ჯგუფი ან მოსწავლე"
          placeholderInList
          compactList
          groupStyle
          options={groups.flatMap((g) => [
            { value: `group:${g.id}`, label: g.name },
            ...g.students.map((s) => ({
              value: `student:${s.id}`,
              label: s.label,
              indent: true,
            })),
          ])}
        />

        <DropdownSelect
          value={themeId}
          onChange={(v) => {
            setThemeId(v);
            setTestId("");
            setTimerOn(true);
            setBackOn(false);
          }}
          disabled={!themeActive}
          placeholder="აირჩიეთ თემა"
                    placeholderInList
          compactList
          searchPlaceholder="ან ჩაწერე დასახელება აქ ..."
          options={themeOptions}
        />

        <DropdownSelect
          value={testId}
          onChange={(v) => {
            setTestId(v);
            setTimerOn(true);
            setBackOn(false);
          }}
          required
          disabled={!testStepActive}
          placeholder="აირჩიეთ ტესტი"
                    placeholderInList
          compactList
          options={testsByTheme[themeId] ?? []}
        />
      </div>

      {/* ღილაკები ტესტის არჩევის შემდეგ ჩნდება: MCQ — ორივე, რუკის ანალიზი — მხოლოდ დრო */}
      {active && (
      <div className="flex justify-center gap-[6%] mt-2">
        <button
          type="button"
          onClick={() => {
            setTimerOn((v) => !v);
            setBackOn(false);
          }}
          className={`${pillBase} ${timerOn ? pillOn : pillOff}`}
        >
          {timerOn ? `დრო ${timeLabel}` : "დრო"}
        </button>
        {!isMap && (
        <button
          type="button"
          onClick={() => {
            if (timerOn) return; // უკან დაბრუნება მხოლოდ გამორთულ დროსთან
            setBackOn((v) => !v);
          }}
          className={`${pillBase} ${!backOn ? pillOn : pillOff}`}
        >
          {!backOn ? "swipe back off" : "swipe back"}
        </button>
        )}
      </div>
      )}

      <button
        type="submit"
        disabled={status === "sending"}
className="mb-5 rounded-full bg-gold text-ink font-body font-medium
           py-2.5 transition-colors hover:bg-gold-hover
           disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {status === "sending" ? "იგზავნება..." : "გააგზავნე"}
      </button>


      {status === "error" && (
        <p className="text-sm text-danger text-center">{error}</p>
      )}

      {notice && (
        <p
          className={`text-center transition-opacity duration-500 ${
            noticeShown ? "opacity-100" : "opacity-0"
          } ${
            notice.type === "sent"
              ? "text-base font-display font-semibold text-ledger"
              : "text-sm text-danger"
          }`}
        >
          {notice.type === "sent"
            ? (
              <>
                ტესტი წარმატებით გაიგზავნა <UiIcon name="check-green" />
              </>
            )
            : "ტესტი უკვე გაგზავნილია."}
        </p>
      )}
      {confirmDone && (
        <ConfirmDialog
          message={confirmDone}
          confirmLabel="გაგზავნა"
          onConfirm={() => {
            setConfirmDone(null);
            doSend();
          }}
          onCancel={() => {
            setConfirmDone(null);
            lastSentKey.current = "";
          }}
        />
      )}

      <CollapsibleSection openKey="archiveReturn">
        <NewSentTests endpoint="/api/tester/sent-tests" refreshKey={sentCount} />
        <SentTestsArchive endpoint="/api/tester/archive" />
      </CollapsibleSection>
    </form>
    </div>
  );
}
