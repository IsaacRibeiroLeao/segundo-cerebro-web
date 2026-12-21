import Image from "next/image";
import { useEffect, useRef } from "react";
import { useLanguage } from "./Language";
import { Mark } from "./Mark";
import { Icon } from "./Icon";
import "@/app/study-book.css";

const pages = [
  [
    "biblia",
    "Bible",
    "Pick up where you left off.",
    "Mark chapters as read and highlight verses. When a passage gives you an idea, select it to start a note with the reference already attached.",
  ],
  [
    "pena",
    "My notes",
    "Find the thought behind a verse.",
    "Write in your own words and add tags. Search for a word or an idea to revisit what you wrote, even if you forgot the reference.",
  ],
  [
    "mapa",
    "Connections",
    "See the thread between your studies.",
    "Explore your notes by theme, passage or meaning. Select a connection on the map to see what two reflections have in common.",
  ],
  [
    "conversar",
    "Chat",
    "Ask your notes a question.",
    "Start with a question and revisit the reflections that helped shape the answer.",
  ],
  [
    "calendario",
    "Weekly review",
    "Look back on your week.",
    "With Pro, revisit recurring themes in your last seven days of notes and choose a passage to study again.",
  ],
] as const;

const screens = ["bible", "notes", "map", "chat", "week"];

function Screen({ index }: { index: number }) {
  const { tr, locale } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const name = tr(pages[index][1]);
  const src = `/tour/${locale === "pt-BR" ? "pt" : "en"}-${screens[index]}.webp`;

  return (
    <>
      <button
        type="button"
        className="book-preview"
        data-screen={screens[index]}
        aria-label={tr("Enlarge image") + " · " + name}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <span className="book-crop">
          <Image src={src} alt="" fill unoptimized />
        </span>
        <span className="book-caption">
          <Icon nome="ajustar" />
          {tr("Enlarge image")}
          <span>0{index + 1}</span>
        </span>
      </button>
      <dialog
        ref={dialog}
        className="book-zoom"
        aria-label={name}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <header>
          <strong>{name}</strong>
          <button
            type="button"
            aria-label={tr("Close")}
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        <Image src={src} alt={name} width={1050} height={1000} unoptimized />
        <p>{tr("Screen with sample data")}</p>
      </dialog>
    </>
  );
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
function ease(n: number) {
  const t = clamp((n - 0.035) / 0.84);
  return t * t * (3 - 2 * t);
}

export function StudyBook() {
  const { tr } = useLanguage();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = section.current!;
    const frame = stage.current!;
    const sheets = root.querySelectorAll<HTMLElement>(".book-sheet");
    const faces = root.querySelectorAll<HTMLElement>(".book-face");
    const narrow = matchMedia("(max-width: 760px)");
    let raf = 0;
    let previous = -1;
    function render() {
      raf = 0;
      const rect = root.getBoundingClientRect();
      const distance = root.clientHeight - frame.offsetHeight;
      if (distance <= 0) {
        if (previous === -2) return;
        previous = -2;
        sheets.forEach(sheet => sheet.removeAttribute("style"));
        faces.forEach((face) => (face.inert = false));
        return;
      }
      const position = clamp(-rect.top / distance) * (narrow.matches ? 6 : 3);
      if (position === previous) return;
      previous = position;
      // Only the visible sheet should receive keyboard focus.
      const current = Math.round(position);
      faces.forEach((face, i) => {
        const visible = narrow.matches
          ? i === current
          : Math.ceil(i / 2) === current;
        if (face.inert === visible) face.inert = !visible;
      });
      let shift = -50;
      sheets.forEach((sheet, i) => {
        const step = position - i * (narrow.matches ? 2 : 1);
        const turn = ease(step);
        if (narrow.matches) shift += 100 * (turn - ease(step - 1));
        else if (!i) shift += 50 * turn;
        sheet.style.transform = `rotateY(${-180 * turn}deg)`;
        sheet.style.zIndex = String(turn < 0.5 ? 6 - i : i + 1);
        sheet.style.setProperty(
          "--shade",
          String(Math.sin(Math.PI * turn) * 0.26),
        );
      });
      frame.style.setProperty("--shift", shift + "%");
    }
    function schedule() {
      if (!raf) raf = requestAnimationFrame(render);
    }
    const resize = new ResizeObserver(() => {
      previous = -1;
      schedule();
    });
    resize.observe(root);
    resize.observe(frame);
    window.addEventListener("scroll", schedule, { passive: true });
    render();
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      cancelAnimationFrame(raf);
    };
  }, []);

  function go(direction: number) {
    const rect = section.current!.getBoundingClientRect();
    const count = matchMedia("(max-width: 760px)").matches ? 6 : 3;
    const stride = (rect.height - stage.current!.offsetHeight) / count;
    if (stride <= 0) return;
    const target = Math.max(0, Math.round(-rect.top / stride)) + direction;
    window.scrollBy({ top: rect.top + target * stride, behavior: "smooth" });
  }

  const faces = [
    <div key="cover" className="book-cover">
      <Mark />
      <h2>Second Brain</h2>
      <span>✦</span>
    </div>,
    <div key="dedication" className="book-dedication">
      <Icon nome="amanhecer" />
      <h3>{tr("Do not replace the Bible.")}</h3>
      <p>{tr("This app is here to help you.")}</p>
    </div>,
    ...pages.map(([icon, name, title, description], i) => (
      <div key={name} className="book-chapter">
        <small>
          <Icon nome={icon} />
          {tr(name)}
        </small>
        <h3>{tr(title)}</h3>
        <p>{tr(description)}</p>
        <Screen index={i} />
      </div>
    )),
  ];
  return (
    <section
      id="tour"
      className="book-tour"
      ref={section}
      aria-label={tr("Inside Second Brain")}
    >
      <div className="book-stage" ref={stage}>
        <div className="book-scene">
          <div className="book-volume">
            {[0, 1, 2].map((i) => (
              <div className="book-sheet" key={i}>
                <div className="book-face">{faces[2 * i]}</div>
                <div className="book-face book-back">{faces[2 * i + 1]}</div>
              </div>
            ))}
            <div className="book-face book-end">{faces[6]}</div>
          </div>
        </div>
        <div className="book-controls">
          <button onClick={() => go(-1)} aria-label={tr("Previous page")}>
            <Icon nome="avancar" />
          </button>
          <span>{tr("Scroll to turn the pages")}</span>
          <button onClick={() => go(1)} aria-label={tr("Next page")}>
            <Icon nome="avancar" />
          </button>
        </div>
        <a href="#plans" className="book-skip">
          {tr("Skip to plans")}
        </a>
      </div>
    </section>
  );
}
