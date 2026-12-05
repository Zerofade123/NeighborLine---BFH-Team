"use client";

import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";

import { IconButton } from "./Button";
import styles from "./Dialog.module.css";
import { cx } from "./cx";

interface ModalProps {
  open: boolean;
  /** Called when the person closes it: Escape, the backdrop, or the close button. */
  onClose: () => void;
  /** Always visible: the title is also the accessible name. */
  title: string;
  /** One or two sentences under the title. */
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons. In a Dialog: the cancel action first, the confirming action last. */
  actions?: ReactNode;
  /** Set false while a request is running, so the choice cannot be dismissed half-way. */
  dismissible?: boolean;
  className?: string;
}

function Modal({ open, onClose, title, description, children, actions, dismissible = true, className, placement }: ModalProps & { placement: "center" | "bottom" }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  // The native <dialog> gives the focus trap, Escape, the backdrop, and focus return for free.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  function onBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (dismissible && event.target === ref.current) onClose();
  }

  return (
    <dialog
      ref={ref}
      className={cx(styles.modal, styles[placement], className)}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClick={onBackdrop}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
    >
      {open ? (
        <div className={styles.panel}>
          {placement === "bottom" ? <span className={styles.handle} aria-hidden="true" /> : null}
          <header className={styles.header}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {dismissible ? <IconButton icon="close" label="Close" size="sm" className={styles.close} onClick={onClose} /> : null}
          </header>
          {description ? (
            <div id={descriptionId} className={styles.description}>
              {description}
            </div>
          ) : null}
          {children ? <div className={styles.content}>{children}</div> : null}
          {actions ? <footer className={styles.actions}>{actions}</footer> : null}
        </div>
      ) : null}
    </dialog>
  );
}

export type DialogProps = ModalProps;

/**
 * A centered modal for short confirmations only: report, block, confirm given, release, remove number.
 * Never use it to show an item, a match or a form with more than a couple of fields: those are pages.
 */
export function Dialog(props: DialogProps) {
  return <Modal {...props} placement="center" />;
}

export type SheetProps = ModalProps;

/**
 * A sheet that rises from the bottom on phones and sits centered on larger screens.
 * Used for quick choices such as the Give / Ask sheet behind the "+" tab.
 */
export function Sheet(props: SheetProps) {
  return <Modal {...props} placement="bottom" />;
}
