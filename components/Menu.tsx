"use client";
import { useEffect, useRef, useState } from "react";

/** A button that opens a small panel under it. Closes on Escape, on a click elsewhere, or when `close` is called. */
export default function Menu({ label, className = "", title, disabled, align = "right", children }: {
  label: React.ReactNode; className?: string; title?: string; disabled?: boolean; align?: "left" | "right";
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className="menu" ref={box}>
      <button ref={button} type="button" className={className} aria-expanded={open} aria-label={title} disabled={disabled}
        onClick={() => setOpen(!open)}>
        {label}
        <svg className="caret" viewBox="0 0 10 7" width="10" height="7" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
      </button>
      {open && <div className={`menu-panel ${align}`}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
