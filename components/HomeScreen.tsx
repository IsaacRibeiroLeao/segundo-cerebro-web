"use client";
import { useLanguage } from "@/components/Language";

import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "./Icon";
import { Mark } from "./Mark";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    scInstall?: InstallEvent;
    scInstalled?: boolean;
  }
}

const compact = "(width < 768px)";
const standalone = "(display-mode: standalone)";
function platform() {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (
    !matchMedia(compact).matches ||
    window.scInstalled ||
    nav.standalone ||
    matchMedia(standalone).matches
  )
    return null;
  if (
    /iPhone|iPod|iPad/i.test(nav.userAgent) ||
    (nav.platform === "MacIntel" && nav.maxTouchPoints > 1)
  )
    return "apple";
  if (/Android/i.test(nav.userAgent)) return "android";
  return "other";
}

function subscribe(update: () => void) {
  const queries = [matchMedia(standalone), matchMedia(compact)];
  queries.forEach((query) => query.addEventListener("change", update));
  window.addEventListener("appinstalled", update);
  window.addEventListener("sc-installed", update);
  return () => {
    queries.forEach((query) => query.removeEventListener("change", update));
    window.removeEventListener("appinstalled", update);
    window.removeEventListener("sc-installed", update);
  };
}

export function HomeScreen() {
  const { tr } = useLanguage();
  const device = useSyncExternalStore(subscribe, platform, () => null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [pending, setPending] = useState(false);

  async function add() {
    const offer = window.scInstall;
    if (!offer) {
      dialog.current?.showModal();
      return;
    }
    delete window.scInstall;
    setPending(true);
    try {
      await offer.prompt();
      const choice = await offer.userChoice;
      if (choice.outcome === "accepted") {
        window.scInstalled = true;
        window.dispatchEvent(new Event("sc-installed"));
      }
    } catch {
      dialog.current?.showModal();
    } finally {
      setPending(false);
    }
  }

  if (!device) return null;
  return (
    <>
      <button
        className="home-screen" title={tr("Add to Home Screen")} aria-label={tr("Add to Home Screen")}
        type="button"
        onClick={add}
        disabled={pending}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <rect x="5" y="2" width="14" height="20" rx="3" />
          <path d="M9 10h6m-3-3v6m-1 5h2" />
        </svg>
        <span>{tr("Add to Home Screen")}</span>
      </button>
      <dialog
        ref={dialog}
        className="install-guide"
        aria-labelledby={title}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div>
          <Mark />
          <h2 id={title}>{tr("Add to Home Screen")}</h2>
          <p>{tr("Open Second Brain from your home screen without an app store.")}</p>
          {device !== "android" && (
            <>
              <h3>{tr("iPhone & iPad")}</h3>
              <ol>
                <li>
                  {tr("Open this site in")} <strong>Safari</strong>.
                </li>
                <li>
                  {tr("Tap")}{" "}
                  <Icon
                    nome="compartilhar"
                    className="inline size-4 align-text-bottom"
                  />{" "}
                  <strong>{tr("Share")}</strong> {tr("in the toolbar or the ••• menu.")}
                </li>
                <li>
                  {tr("Choose")} <strong>{tr("Add to Home Screen")}</strong>{tr(". Turn on")}{" "}
                  <strong>{tr("Open as Web App")}</strong> {tr("if available, then tap")}{" "}
                  <strong>{tr("Add")}</strong>.
                </li>
              </ol>
            </>
          )}
          {device !== "apple" && (
            <>
              <h3>Android</h3>
              <ol>
                <li>
                  {tr("Open this site in")} <strong>Chrome</strong>.
                </li>
                <li>
                  {tr("Tap")} <strong>⋮</strong> {tr("and choose")}{" "}
                  <strong>{tr("Add to Home screen")}</strong> {tr("or")}{" "}
                  <strong>{tr("Install and create shortcut")}</strong>.
                </li>
                <li>
                  {tr("Choose")} <strong>{tr("Create shortcut")}</strong> {tr("or")}{" "}
                  <strong>{tr("Install")}</strong> {tr("and confirm.")}
                </li>
              </ol>
            </>
          )}
          <button
            type="button"
            className="action action-primary"
            onClick={() => dialog.current?.close()}
          >
            {tr("Got it")}
          </button>
        </div>
      </dialog>
    </>
  );
}
