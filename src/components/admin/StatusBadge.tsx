import { WORKFLOW_STATUS_LABELS } from "@/lib/admin/permissions";
import type { ArticleWorkflowStatus, EPaperStatus } from "@/types/news";

export function ArticleStatusBadge({
  status = "draft",
}: {
  status?: ArticleWorkflowStatus;
}) {
  const styles: Record<ArticleWorkflowStatus, string> = {
    draft: "bg-stone-100 text-stone-800 border-stone-300 dark:bg-stone-800 dark:text-stone-200 dark:border-stone-700",
    submitted: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:border-blue-800",
    in_review: "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-200 dark:border-indigo-800",
    approved: "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950 dark:text-teal-200 dark:border-teal-800",
    scheduled: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800",
    published: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800",
    rejected: "bg-red-50 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-200 dark:border-red-800",
    revision_requested: "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950 dark:text-orange-200 dark:border-orange-800",
    archived: "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${styles[status]}`}
    >
      {WORKFLOW_STATUS_LABELS[status]}
    </span>
  );
}

export function EpaperStatusBadge({ status }: { status: EPaperStatus }) {
  const map: Record<EPaperStatus, { label: string; cls: string }> = {
    published: {
      label: "प्रकाशित (Published)",
      cls: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800",
    },
    draft: {
      label: "ड्राफ्ट (Draft)",
      cls: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800",
    },
    archived: {
      label: "संग्रहीत (Archived)",
      cls: "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
    },
  };

  const entry = map[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${entry.cls}`}
    >
      {entry.label}
    </span>
  );
}
