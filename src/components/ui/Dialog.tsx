"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/Icon";

/** A box over the page. The browser keeps the focus inside, closes it on Escape
 *  and gives the focus back. */
export function Dialog({
  open, onClose, title, children,
}: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref} aria-label={title} onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="rk8-panel m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-xl overflow-y-auto overscroll-contain p-0 text-text"
    >
      {open && (
        <div className="rk8-arrive px-5 pb-6 pt-4 md:px-7 md:pb-7">
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="text-2xl">{title}</h2>
            <button type="button" data-nav-back onClick={onClose} aria-label="Close" className="-mr-3 grid h-11 w-11 shrink-0 place-items-center text-dim hover:text-white">
              <Icon name="close" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
