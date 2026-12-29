"use client";

// THE PANEL THAT SLIDES IN FROM THE RIGHT, for a form opened from a page that
// must still be there when it closes (Andre, 2026-12-29: "ela não tem como
// voltar para onde eu vim"). It wears the PK item drawer's look (.pkd): the
// whole width on a phone, 520px from there up. The dim, Escape and the close
// button shut it; focus goes back to what opened it.

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function SidePanel({
  crumb,
  title,
  wide = false,
  onClose,
  children,
}: {
  /** The quiet line over the title: whose this is. */
  crumb?: string;
  title: string;
  /** For a form with lines side by side: a quote. */
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const name = useId();
  const shut = useRef(onClose);
  useEffect(() => {
    shut.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const prior = root.style.overflow;
    root.style.overflow = "hidden";
    close.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // In a box, or on something open inside, Escape is not the panel's: a
        // half-written quote is not thrown away by it.
        const at = e.target as HTMLElement | null;
        if (e.defaultPrevented || at?.closest("input, textarea, select, [aria-expanded='true']")) return;
        shut.current();
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const inside = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
      const first = inside[0];
      const last = inside[inside.length - 1];
      const at = document.activeElement;
      if (!first || !last) return;
      if (e.shiftKey && (at === first || !panel.current.contains(at))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !panel.current.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      root.style.overflow = prior;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <>
      <div className="pkd-scrim" aria-hidden="true" onClick={onClose} />
      <aside ref={panel} className="pkd" data-wide={wide || undefined} role="dialog" aria-modal="true" aria-labelledby={name}>
        <header className="pkd-head">
          <div className="pkd-head-text">
            {crumb && <p className="pkd-crumb">{crumb}</p>}
            <h2 className="pkd-title" id={name}>
              {title}
            </h2>
          </div>
          <button ref={close} type="button" className="pkd-x" aria-label="Close" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <div className="pkd-body">{children}</div>
      </aside>
    </>,
    document.body,
  );
}
