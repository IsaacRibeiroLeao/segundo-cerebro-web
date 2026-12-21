import type { CSSProperties } from "react";

export function ScrollTitle({ text, id }: { text: string; id?: string }) {
  const words = text.split(" ");
  return (
    <h2 id={id} className="sc-scroll-title" aria-label={text}>
      {words.map((word, index) => {
        const start = (index * 14) / words.length;
        return (
          <span key={index} aria-hidden="true">
            <span
              style={
                {
                  "--start": start + "%",
                  "--offset": start * 8 + "px",
                } as CSSProperties
              }
            >
              {word}
            </span>{" "}
          </span>
        );
      })}
    </h2>
  );
}
