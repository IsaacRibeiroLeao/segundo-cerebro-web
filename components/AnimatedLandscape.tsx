"use client";
import { useLanguage } from "@/components/Language";

import { useState, type ReactNode } from "react";

export function AnimatedLandscape({
  children,
  variant,
}: {
  children?: ReactNode;
  variant: "landscape" | "hills";
}) {
  const { tr } = useLanguage();
  const [paused, setPaused] = useState(false);
  return (
    <div className={variant + " dawn"} data-paused={paused}>
      <div aria-hidden="true" className="scenery">
        <div className="sunrise" />
        <div className="forest" />
        <div className="mist" />
        <div className="flock">
          {[0, 1, 2, 3, 4].map((i) => (
            <svg
              key={i}
              viewBox="0 0 40 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M20 16Q13 7 2 7" />
              <path d="M20 16Q27 7 38 7" />
            </svg>
          ))}
        </div>
      </div>
      <button
        className="motion-control"
        type="button"
        aria-label={paused ? tr("Play animation") : tr("Pause animation")}
        onClick={() => setPaused(!paused)}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d={paused ? "M5 3L17 10 5 17Z" : "M5 4h3v12H5zM12 4h3v12h-3z"}
          />
        </svg>
      </button>
      {children}
    </div>
  );
}
