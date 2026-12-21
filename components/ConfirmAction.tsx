"use client";

import { useId, useRef } from "react";
import { Icon } from "./Icon";

type Props = {
  label: string;
  title: string;
  description: string;
  dismiss: string;
  className: string;
  disabled?: boolean;
  icon: "mapa" | "escudo";
  onConfirm: () => void;
};

export function ConfirmAction({
  label, title, description, dismiss, className, disabled, icon, onConfirm,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button type="button" className={className} disabled={disabled}
        aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        {label}
      </button>
      <dialog ref={ref} className="confirmation" role="alertdialog"
        aria-labelledby={id} aria-describedby={id + "-body"}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}>
        <div>
          <span><Icon nome={icon} /></span>
          <h2 id={id}>{title}</h2>
          <p id={id + "-body"}>{description}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="action action-soft"
              onClick={() => ref.current?.close()}>{dismiss}</button>
            <button type="button" className="action action-outline danger-text"
              disabled={disabled}
              onClick={() => {
                ref.current?.close();
                onConfirm();
              }}>{label}</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
