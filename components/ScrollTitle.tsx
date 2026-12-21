import type { CSSProperties } from "react";

export function ScrollTitle({ text, id, as: Tag = "h2" }: {
  text: string;
  id?: string;
  as?: "h2" | "blockquote";
}) {
  const words = text.split(" ");
  return (
    <Tag id={id} className="sc-scroll-title" aria-label={text}>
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
    </Tag>
  );
}
