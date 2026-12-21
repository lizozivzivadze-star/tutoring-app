"use client";

import dynamic from "next/dynamic";
import { usePreload } from "@/lib/preload";
import { useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import { GroupRecord, StudentRecord } from "./types";
import GroupCard from "./group-card";
const AddGroupModal = dynamic(() => import("./add-group-modal"));
const StudentFormModal = dynamic(() => import("./student-form-modal"));
import ConfirmDialog from "@/components/confirm-dialog";
import LoadingBar from "@/components/loading-bar";
import Toast from "@/components/toast";
import UiIcon from "@/components/ui-icon";
import RedoTable from "@/components/redo-table";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";

const EXP_KEY = "testerGroupsExpanded";
const SCROLL_KEY = "testerGroupsScroll";
const SCROLL_MAX_AGE = 30 * 60 * 1000; // 30 წუთი

export default function GroupsTab() {
  usePreload(() => import("./add-group-modal"), () => import("./student-form-modal"));
  const [groups, setGroups] = useState<GroupRecord[] | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    try {
      const raw = sessionStorage.getItem(EXP_KEY);
      if (raw) return new Set<string>(JSON.parse(raw));
    } catch {}
    return new Set<string>();
  });
  const restoreScrollRef = useRef<number | null>(null);
  const [addGroupOpen, setAddGroupOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [addStudentGroupId, setAddStudentGroupId] = useState<string | null>(
    null
  );
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(
    null
  );
  const [deletingStudent, setDeletingStudent] = useState<StudentRecord | null>(
    null
  );
  const [groupDeleteConfirmTemplate, setGroupDeleteConfirmTemplate] =
    useState<string | undefined>(undefined);
  const [studentDeleteConfirmText, setStudentDeleteConfirmText] = useState(
    "დარწმუნებული ხარ, რომ გინდა ამ მოსწავლის წაშლა?"
  );
    // გახსნილი ჯგუფები ყოველთვის ინახება
  useEffect(() => {
    try {
      sessionStorage.setItem(EXP_KEY, JSON.stringify(Array.from(expandedIds)));
    } catch {}
  }, [expandedIds]);

  // უკან დაბრუნებისას სქროლის პოზიცია
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(SCROLL_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (Date.now() - s.t < SCROLL_MAX_AGE) restoreScrollRef.current = s.y;
      else sessionStorage.removeItem(SCROLL_KEY);
    } catch {}
  }, []);

  // ჯგუფები რომ ჩაიტვირთება და გამოჩნდება, წინასწარ გამოჩენამდე ვსქროლავთ
  useLayoutEffect(() => {
    if (!groups || restoreScrollRef.current == null) return;
    const y = restoreScrollRef.current;
    restoreScrollRef.current = null;
    try {
      sessionStorage.removeItem(SCROLL_KEY);
    } catch {}
    window.scrollTo({ top: y, behavior: "instant" });
  }, [groups]);

  // ბმულზე (შედეგების პიქტოგრამა) დაჭერისას ვიმახსოვრებთ სქროლს
  function rememberScroll(e: React.MouseEvent) {
    if (!(e.target as HTMLElement).closest("a")) return;
    try {
      sessionStorage.setItem(
        SCROLL_KEY,
        JSON.stringify({ y: window.scrollY, t: Date.now() })
      );
    } catch {}
  }

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/tester/groups");
    const data = await res.json();
    setGroups(data.groups ?? []);
  }, []);

  useEffect(() => {
    load();
    fetch("/api/settings/texts")
      .then((r) => r.json())
      .then((data) => {
        setGroupDeleteConfirmTemplate(data.groupDeleteConfirmText);
        if (data.studentDeleteConfirmText) {
          setStudentDeleteConfirmText(data.studentDeleteConfirmText);
        }
      })
      .catch(() => {});
  }, [load]);

  // მოსწავლის მიერ შეცვლილი სახელი refresh-ის გარეშე ჩანს:
  // ყოველ 15 წამში და აპლიკაციაში დაბრუნებისას ვაახლებთ მხოლოდ სახელს/გვარს
  useEffect(() => {
    async function syncNames() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/tester/groups");
        if (!res.ok) return;
        const data = await res.json();
        const fresh = new Map<string, { name: string | null; surname: string | null }>();
        for (const g of data.groups ?? []) {
          for (const s of g.students ?? []) {
            fresh.set(s.id, { name: s.name, surname: s.surname });
          }
        }
        setGroups((prev) => {
          if (!prev) return prev;
          let changed = false;
          const next = prev.map((g) => ({
            ...g,
            students: g.students.map((s) => {
              const f = fresh.get(s.id);
              if (f && (f.name !== s.name || f.surname !== s.surname)) {
                changed = true;
                return { ...s, name: f.name, surname: f.surname };
              }
              return s;
            }),
          }));
          return changed ? next : prev;
        });
      } catch {}
    }
    const timer = setInterval(syncNames, 15000);
    document.addEventListener("visibilitychange", syncNames);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", syncNames);
    };
  }, []);

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function renameGroup(groupId: string, name: string) {
    const res = await fetch(`/api/tester/groups/${groupId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      return data?.error ?? "ვერ განახლდა";
    }
    await load();
  }

  async function deleteGroup(groupId: string) {
    setGroups((prev) => prev?.filter((g) => g.id !== groupId) ?? prev);
    await fetch(`/api/tester/groups/${groupId}`, { method: "DELETE" });
  }

  function handleGroupDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!groups || !over || active.id === over.id) return;

    const ids = groups.map((g) => g.id);
    const fromIndex = ids.indexOf(active.id as string);
    const toIndex = ids.indexOf(over.id as string);
    const newIds = arrayMove(ids, fromIndex, toIndex);

    const reordered = newIds
      .map((id) => groups.find((g) => g.id === id)!)
      .filter(Boolean);
    setGroups(reordered);

    fetch("/api/tester/groups/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: newIds }),
    });
  }

  async function reorderStudents(groupId: string, orderedIds: string[]) {
    setGroups(
      (prev) =>
        prev?.map((g) =>
          g.id !== groupId
            ? g
            : {
                ...g,
                students: orderedIds
                  .map((id) => g.students.find((s) => s.id === id)!)
                  .filter(Boolean),
              }
        ) ?? prev
    );

    await fetch("/api/tester/students/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId, orderedIds }),
    });
  }

  async function deleteStudent(student: StudentRecord) {
    setGroups(
      (prev) =>
        prev?.map((g) =>
          g.id !== student.groupId
            ? g
            : { ...g, students: g.students.filter((s) => s.id !== student.id) }
        ) ?? prev
    );
    await fetch(`/api/tester/students/${student.id}`, { method: "DELETE" });
  }

  if (!groups) {
    return <LoadingBar />;
  }

  return (
    <div onClickCapture={rememberScroll}>
    {toast && <Toast message={toast} onClose={() => setToast("")} />}
    <div className="flex flex-col gap-3">
      {/* მხოლოდ ამ მასწავლებლის მოსწავლეები და ჯგუფები */}
      <p className="flex -mt-1.5 mb-2">
        <span className="font-body font-medium text-ink-soft text-[17.5px]">
          {groups.reduce((n, g) => n + g.students.length, 0)} მოსწავლე {groups.length} ჯგუფში
        </span>
      </p>
      {/* რენდომ/ქრეშ ტესტები: მოსწავლეების pool-ები და გაგზავნა */}
      <RedoTable endpoint="/api/tester/redo" />
      {groups.length === 0 && (
        <p className="text-ink-soft text-sm text-center pb-8">
          ჯერ არცერთი ჯგუფი არ გაქვთ დამატებული.
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleGroupDragEnd}
      >
        <SortableContext
          items={groups.map((g) => g.id)}
          strategy={verticalListSortingStrategy}
        >
          {groups.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              expanded={expandedIds.has(group.id)}
              onToggleExpand={() => toggleExpand(group.id)}
              onRename={(name) => renameGroup(group.id, name)}
              onDelete={() => deleteGroup(group.id)}
              onAddStudent={() => setAddStudentGroupId(group.id)}
              onEditStudent={(student) => setEditingStudent(student)}
              onDeleteStudent={(student) => setDeletingStudent(student)}
              onReorderStudents={(ids) => reorderStudents(group.id, ids)}
              deleteConfirmTemplate={groupDeleteConfirmTemplate}
            />
          ))}
        </SortableContext>
      </DndContext>

      <button
        onClick={() => setAddGroupOpen(true)}
        className="mt-2 text-base text-marker font-medium text-left hover:text-marker-hover"
      >
        <UiIcon name="plus" /> ჯგუფის დამატება
      </button>

      {addGroupOpen && (
        <AddGroupModal
          onClose={() => setAddGroupOpen(false)}
          onCreated={(groupId) => {
            setAddGroupOpen(false);
            setExpandedIds((prev) => new Set(prev).add(groupId));
            load();
          }}
        />
      )}

      {addStudentGroupId && (
        <StudentFormModal
          title="მოსწავლის დამატება"
          searchUrl="/api/tester/students/search"
          onClose={() => setAddStudentGroupId(null)}
          onSubmit={async (values) => {
            const res = await fetch(
              `/api/tester/groups/${addStudentGroupId}/students`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
              }
            );
            const data = await res.json().catch(() => null);
            if (!res.ok) {
              return data?.error ?? "ვერ დაემატა";
            }
            setToast(
              data?.emailSent === false
                ? "მოსწავლე დამატებულია, მაგრამ მეილი ვერ გაიგზავნა"
                : "მოსწავლე დამატებულია. შესვლის ბმული გაეგზავნა მეილზე"
            );
            setAddStudentGroupId(null);
            setExpandedIds((prev) => new Set(prev).add(addStudentGroupId));
            load();
          }}
        />
      )}

      {editingStudent && (
        <StudentFormModal
          title="მოსწავლის რედაქტირება"
          initial={editingStudent}
          onClose={() => setEditingStudent(null)}
          onSubmit={async (values) => {
            const res = await fetch(`/api/tester/students/${editingStudent.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(values),
            });
            if (!res.ok) {
              const data = await res.json().catch(() => null);
              return data?.error ?? "ვერ განახლდა";
            }
            setEditingStudent(null);
            load();
          }}
        />
      )}

      {deletingStudent && (
        <ConfirmDialog
          message={studentDeleteConfirmText}
          onConfirm={() => {
            deleteStudent(deletingStudent);
            setDeletingStudent(null);
          }}
          onCancel={() => setDeletingStudent(null)}
        />
      )}
    </div>
    </div>
  );
}