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

function Example({ index }: { index: number }) {
  const { tr } = useLanguage();
  switch (index) {
    case 0:
      return (
        <>
          <b>{tr("Psalms 23")}:2</b>
          <p>
            <mark>{tr("He leads me beside still waters.")}</mark>
          </p>
        </>
      );
    case 1:
      return (
        <>
          <p>
            {tr(
              "Rest is also a way to trust. Where can I find still waters in my daily routine?",
            )}
          </p>
          <small>
            {tr("#rest")}　{tr("#trust")}
          </small>
        </>
      );
    case 2:
      return (
        <div className="book-map">
          {["Psalms 23", "Matthew 6", "Proverbs 3"].map((name) => (
            <span key={name}>
              <Icon nome="livro" />
              {tr(name)}
            </span>
          ))}
        </div>
      );
    case 3:
      return (
        <>
          <p>{tr("What did I write about trust?")}</p>
          <small>
            {tr("Psalms 23")}:2　·　{tr("Proverbs 3")}:5
          </small>
        </>
      );
    default:
      return (
        <>
          <div className="book-days">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <span key={d}>
                {d === 2 || d === 5 ? d : <Icon nome="check" />}
              </span>
            ))}
          </div>
          <small>{tr("5 notes about trust and rest")}</small>
        </>
      );
  }
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
function ease(n: number) {
  const t = clamp((n - 0.12) / 0.68);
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
    const narrow = matchMedia("(max-width: 760px)");
    let raf = 0;
    let previous = -1;
    function render() {
      raf = 0;
      const rect = root.getBoundingClientRect();
      const distance = rect.height - frame.offsetHeight;
      if (distance <= 0) return;
      const position = clamp(-rect.top / distance) * (narrow.matches ? 6 : 3);
      if (position === previous) return;
      previous = position;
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
    const target = Math.round(-rect.top / stride) + direction;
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
        <div className="book-example">
          <Example index={i} />
        </div>
        <footer>
          {tr("Illustrative example")}
          <span>0{i + 1}</span>
        </footer>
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
