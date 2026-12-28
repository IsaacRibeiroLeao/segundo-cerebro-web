"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  autoUpdate, flip, FloatingPortal, hide, offset, safePolygon, shift,
  useDismiss, useFloating, useHover, useInteractions, useRole,
} from "@floating-ui/react";
import type { Fonte } from "@/lib/types";
import { formatarData } from "@/lib/cerebro";
import { Icon } from "./Icon";
import { useLanguage } from "./Language";

export function NotaPreview({ fonte, children, className }: {
  fonte: Fonte;
  children?: ReactNode;
  className: string;
}) {
  const { tr, locale } = useLanguage();
  const [open, setOpen] = useState(false);
  const { refs: { setReference, setFloating }, floatingStyles, context, middlewareData } = useFloating({
    open, onOpenChange: setOpen, placement: "top",
    whileElementsMounted: autoUpdate,
    middleware: [offset(10), flip({ padding: 12 }), shift({ padding: 12 }), hide()],
  });
  const hover = useHover(context, {
    mouseOnly: true, delay: { open: 140 }, handleClose: safePolygon(),
  });
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: "tooltip" });
  const { getReferenceProps, getFloatingProps } = useInteractions([hover, dismiss, role]);
  const label = tr("Note {number}").replace("{number}", String(fonte.n));

  return <>
    <Link ref={setReference} href={`/notas#${fonte.id}`} className={className}
      aria-label={children ? undefined : label}
      {...getReferenceProps({
        onFocus: (event: React.FocusEvent<HTMLAnchorElement>) => {
          if (event.currentTarget.matches(":focus-visible")) setOpen(true);
        },
        onBlur: () => setOpen(false),
        onClick: () => setOpen(false),
      })}>
      {children ?? fonte.n}
    </Link>
    {open && <FloatingPortal>
      <div ref={setFloating} className="note-preview" {...getFloatingProps()}
        style={{ ...floatingStyles, visibility: middlewareData.hide?.referenceHidden ? "hidden" : undefined }}>
        <div className="note-preview-meta">
          <span><Icon nome="notas" />{label}</span>
          <time dateTime={fonte.created_at}>{formatarData(fonte.created_at, locale)}</time>
        </div>
        {!!fonte.referencias?.length && <div className="note-preview-passage">
          <Icon nome="livro" /><span>{fonte.referencias.join(" · ")}</span>
        </div>}
        <p>{fonte.trecho}{fonte.trecho?.length === 160 && "…"}</p>
        {fonte.motivo && fonte.motivo !== fonte.trecho && <p className="note-preview-reason">{fonte.motivo}</p>}
      </div>
    </FloatingPortal>}
  </>;
}
