"use client";

import React, { useEffect } from "react";

interface DetailModalProps {
  open: boolean;
  onClose: () => void;
  onBack?: () => void;
  disableKeyShortcuts?: boolean;
  labelledBy?: string;
  children: React.ReactNode;
}

export function DetailModal({
  open,
  onClose,
  onBack,
  disableKeyShortcuts = false,
  labelledBy,
  children,
}: DetailModalProps) {
  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (disableKeyShortcuts) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.altKey && e.key === "ArrowLeft" && onBack) {
        e.preventDefault();
        onBack();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, onBack, disableKeyShortcuts]);

  if (!open) return null;

  return (
    <div
      className="animate-modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="animate-modal-panel flex max-h-[90vh] w-full max-w-[960px] flex-col overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
