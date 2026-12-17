"use client";

import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "./Icon";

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
        className="home-screen"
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
        Add to Home Screen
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
          <h2 id={title}>Add to Home Screen</h2>
          <p>Open Second Brain from your home screen without an app store.</p>
          {device !== "android" && (
            <>
              <h3>iPhone &amp; iPad</h3>
              <ol>
                <li>
                  Open this site in <strong>Safari</strong>.
                </li>
                <li>
                  Tap{" "}
                  <Icon
                    nome="compartilhar"
                    className="inline size-4 align-text-bottom"
                  />{" "}
                  <strong>Share</strong> in the toolbar or the ••• menu.
                </li>
                <li>
                  Choose <strong>Add to Home Screen</strong>. Turn on{" "}
                  <strong>Open as Web App</strong> if available, then tap{" "}
                  <strong>Add</strong>.
                </li>
              </ol>
            </>
          )}
          {device !== "apple" && (
            <>
              <h3>Android</h3>
              <ol>
                <li>
                  Open this site in <strong>Chrome</strong>.
                </li>
                <li>
                  Tap <strong>⋮</strong> and choose{" "}
                  <strong>Add to Home screen</strong> or{" "}
                  <strong>Install and create shortcut</strong>.
                </li>
                <li>
                  Choose <strong>Create shortcut</strong> or{" "}
                  <strong>Install</strong> and confirm.
                </li>
              </ol>
            </>
          )}
          <button
            type="button"
            className="btn-accent"
            onClick={() => dialog.current?.close()}
          >
            Got it
          </button>
        </div>
      </dialog>
    </>
  );
}
