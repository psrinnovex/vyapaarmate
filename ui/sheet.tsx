"use client";

import { clsx } from "clsx";
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { Notice } from "@/features/sync/client";

/**
 * A panel over the page: rises from the bottom on phones, slides in from the right on wide
 * screens. Built on <dialog>, so focus stays inside and Escape closes it.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={clsx(
        "vm-sheet m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-[22px] bg-paper p-0 text-ink shadow-float backdrop:bg-ink/45 md:ml-auto md:mr-0 md:mt-0 md:h-dvh md:max-h-none md:rounded-none md:rounded-l-[22px]",
        wide ? "md:w-[560px]" : "md:w-[460px]"
      )}
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col md:h-dvh md:max-h-none">
          <div className="flex items-start gap-3 border-b border-rule px-5 pb-4 pt-5">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[26px] font-bold leading-tight [font-stretch:108%]">{title}</h2>
              {description && <div className="mt-1 text-[15px] text-smoke">{description}</div>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control hover:bg-counter">
              <X className="size-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
          {footer && <div className="safe-bottom border-t border-rule bg-paper px-5 pt-4">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/** Messages from the sync client: errors stay longer than confirmations. */
export function Notices({ notices, onDismiss, className }: { notices: Notice[]; onDismiss: (id: string) => void; className?: string }) {
  return (
    <div aria-live="polite" className={clsx("pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]", className)}>
      {notices.map((notice) => (
        <div
          key={notice.id}
          role={notice.tone === "error" ? "alert" : "status"}
          className={clsx(
            "vm-rise pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-card px-4 py-3 text-[15px] font-medium shadow-float",
            notice.tone === "error" ? "bg-alert text-paper" : notice.tone === "success" ? "bg-ink text-paper" : "bg-ink text-paper"
          )}
        >
          {notice.tone !== "error" && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-signal" aria-hidden />}
          <p className="flex-1">{notice.text}</p>
          <button type="button" onClick={() => onDismiss(notice.id)} className="-my-1 -mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-control hover:bg-paper/15" aria-label="Dismiss">
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
