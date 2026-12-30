"use client";

import dynamic from "next/dynamic";
const DoneTestsPopup = dynamic(() => import("@/components/done-tests-popup"));
import { useState } from "react";
import Link from "next/link";
import { StudentRecord } from "./types";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Modal from "@/components/modal";
import UiIcon from "@/components/ui-icon";
import DragHandleIcon from "@/components/drag-handle-icon";
import SlideIcons from "@/components/slide-icons";
import SendLoginButton from "@/components/send-login-button";

function fullName(student: StudentRecord) {
  return [student.name, student.surname].filter(Boolean).join(" ") || "—";
}

export default function StudentRow({
  student,
  index,
  onEdit,
  onDelete,
}: {
  student: StudentRecord;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [viewing, setViewing] = useState(false);


  const [iconsOpen, setIconsOpen] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: student.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="border border-paper-line rounded-sm bg-paper pl-3 pr-2.5 py-[8px]"
    >
      <div className="flex items-center gap-2 text-sm">
        <span className="text-ink-soft shrink-0">{index + 1}</span>

        <button
          onClick={() => setViewing(true)}
          className="flex-1 min-w-0 truncate text-left text-ink hover:text-marker transition-colors"
        >
          {fullName(student)}
        </button>

        <div className="flex items-center shrink-0">
          {/* გაკეთებული ტესტები — დაჭერით იხსნება „გაკეთებული ტესტების" popup */}
          <button
            type="button"
            aria-label="გაკეთებული ტესტები"
            onClick={() => setShowDone(true)}
            className="icon-btn text-ink-soft hover:text-marker"
          >
            <UiIcon name="tests-done" />
          </button>
          <SlideIcons open={iconsOpen} className="gap-2 pl-2">
                  <Link
                    href={`/dashboard/tester/groups/students/${student.id}/history`}
                    className="icon-btn text-ink-soft hover:text-ledger"
                  >
                    <UiIcon name="archive" />
                  </Link>

                  <button
                    onClick={onEdit}
                    className="icon-btn text-ink-soft hover:text-marker"
                  >
                    <UiIcon name="edit" />
                  </button>
                  <button
                    onClick={onDelete}
                    className="icon-btn text-ink-soft hover:text-marker-hover"
                  >
                    <UiIcon name="delete-pupil" />
                  </button>

          <SendLoginButton
            endpoint={`/api/tester/students/${student.id}/send-login`}
            count={1}
          />
        </SlideIcons>
        </div>

        <span
          {...attributes}
          {...listeners}
          // მოკლე დაჭერა: პიქტოგრამების გამოსრიალება/შესრიალება;
          // თითის სრიალი (8px+): გადათრევა
          onClick={() => setIconsOpen((v) => !v)}
          style={{ touchAction: "none" }}
          className="cursor-grab text-ink-soft/60 px-0.5 -ml-[2px] select-none shrink-0 inline-flex items-center justify-center h-7"
          title="გადაადგილება"
        >
          <DragHandleIcon />
        </span>
      </div>
      {showDone && (
        <DoneTestsPopup
          kind="student"
          id={student.id}
          name={fullName(student)}
          base="/dashboard/tester"
          sendEndpoint="/api/tester/send-test"
          onClose={() => setShowDone(false)}
        />
      )}

      {viewing && (
        <Modal title="მოსწავლის მონაცემები" onClose={() => setViewing(false)}>
          <div className="flex flex-col gap-3 text-sm">
            <div>
              <span className="text-ink-soft">სახელი: </span>
              <span className="text-ink">{student.name || "—"}</span>
            </div>
            <div>
              <span className="text-ink-soft">email: </span>
              <span className="text-ink">{student.email}</span>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}