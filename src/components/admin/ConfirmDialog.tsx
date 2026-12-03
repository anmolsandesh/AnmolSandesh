"use client";

import { useEffect, useRef, useState } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  requireFeedback?: boolean;
  feedbackLabel?: string;
  onConfirm: (feedback?: string) => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "पुष्टि करें",
  cancelLabel = "रद्द करें",
  destructive = false,
  requireFeedback = false,
  feedbackLabel = "संपादकीय टिप्पणी / कारण",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (requireFeedback && !feedback.trim()) {
      setError("कृपया संपादकीय टिप्पणी दर्ज करें।");
      return;
    }
    const val = feedback.trim();
    setFeedback("");
    setError("");
    onConfirm(val || undefined);
  }

  function handleClose() {
    setFeedback("");
    setError("");
    onCancel();
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      aria-labelledby="confirm-dialog-title"
      className="m-auto w-[min(92dvw,28rem)] rounded-2xl border border-border bg-surface p-0 text-foreground shadow-2xl backdrop:bg-black/60"
    >
      <form onSubmit={handleConfirm} className="p-5 sm:p-6 space-y-4">
        <div>
          <h2 id="confirm-dialog-title" className="font-serif text-lg font-bold text-foreground">
            {title}
          </h2>
          <p className="mt-1.5 text-sm text-muted leading-relaxed">{description}</p>
        </div>

        {requireFeedback && (
          <div>
            <label htmlFor="dialog-feedback" className="block text-xs font-semibold text-foreground mb-1">
              {feedbackLabel} <span className="text-accent">*</span>
            </label>
            <textarea
              id="dialog-feedback"
              rows={3}
              value={feedback}
              onChange={(e) => {
                setFeedback(e.target.value);
                if (error) setError("");
              }}
              placeholder="संशोधन या अस्वीकृति का कारण लिखें..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
            {error && (
              <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                {error}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[38px] rounded-lg border border-border bg-background px-4 py-1.5 text-xs font-semibold text-foreground hover:border-accent cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-bold text-white cursor-pointer ${
              destructive ? "bg-red-700 hover:bg-red-800" : "bg-accent hover:opacity-95"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
