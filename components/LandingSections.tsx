import { useState } from "react";
import { AnimatedLandscape } from "./AnimatedLandscape";
import { Icon } from "./Icon";
import { useLanguage } from "./Language";

const tour = [
  {
    name: "Bible", icon: "biblia",
    heading: "Pick up where you left off.",
    text: "Mark chapters as read and highlight verses. When a passage gives you an idea, select it to start a note with the reference already attached.",
  },
  {
    name: "My notes", icon: "notas",
    heading: "Find the thought behind a verse.",
    text: "Write in your own words and add tags. Search for a word or an idea to revisit what you wrote, even if you forgot the reference.",
  },
  {
    name: "Connections", icon: "mapa",
    heading: "See the thread between your studies.",
    text: "Explore your notes by theme, passage or meaning. Select a connection on the map to see what two reflections have in common.",
  },
] as const;

const questions = [
  ["Can I start without a credit card?", "Yes. You start on the free plan. If you want more AI features, select Pro under Profile → Subscription."],
  ["Can I use it on my phone?", "Open the site in your mobile browser. To keep it handy, choose Add to Home Screen in the browser menu or the Share menu on iPhone."],
  ["How does AI use my notes?", "AI suggests links to earlier notes and helps you revisit passages. Check its suggestions against the biblical text and your own reflections."],
  ["Can I take my notes with me?", "In My notes, choose Export to download Markdown, JSON or a ZIP file for Obsidian."],
];

const plans = [
  ["10 AI questions and searches", "5 note analyses"],
  ["200 AI questions and searches", "100 note analyses", "30 minutes of transcription", "Weekly reviews and theme summaries"],
];

function StudyTour() {
  const { tr, locale } = useLanguage();
  const [step, setStep] = useState(0);
  const current = tour[step];
  return (
    <section id="tour" data-reveal="" className="sc-tour sc-section">
      <div>
        <p className="sc-public-eyebrow"><Icon nome="livro" />{tr("Inside Second Brain")}</p>
        <div className="sc-tour-controls" role="group" aria-label={tr("Inside Second Brain")}>
          {tour.map(({ name, icon }, i) => (
            <button key={name} aria-pressed={i === step} onClick={() => setStep(i)}>
              <Icon nome={icon} />{tr(name)}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          <h2>{tr(current.heading)}</h2>
          <p>{tr(current.text)}</p>
        </div>
      </div>
      <figure className="sc-sample">
        <div key={step} className="sc-sample-view">
          {step === 0 ? <>
            <AnimatedLandscape variant="hills">
              <p><Icon nome="livro" />{tr("Continue reading")}</p>
              <strong>{tr("Psalms 23")}</strong>
            </AnimatedLandscape>
            <div className="sc-sample-progress">
              <span>500 {tr("of")} {(1189).toLocaleString(locale)} {tr("chapters")} <b>42%</b></span>
              <progress className="meter" aria-label={tr("Chapters read")} value={500} max={1189} />
            </div>
          </> : step === 1 ? (
            <div className="sc-sample-note">
              <span className="sc-public-eyebrow"><Icon nome="pena" />{tr("Today's reflection")}</span>
              <strong>{tr("Psalms 23")}:2</strong>
              <p>{tr("Rest is also a way to trust. Where can I find still waters in my daily routine?")}</p>
              <span className="sc-public-passage">{tr("#rest")}</span>{" "}
              <span className="sc-public-passage">{tr("#trust")}</span>
            </div>
          ) : (
            <div className="sc-sample-map">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path d="M50 33 L24 75" /><path d="M50 33 L76 75" strokeDasharray="5 5" />
              </svg>
              {["Psalms 23","Matthew 6","Proverbs 3"].map(name => <span key={name}><Icon nome="livro" /><b>{tr(name)}</b></span>)}
            </div>
          )}
        </div>
        <figcaption>{tr("Illustrative example")}</figcaption>
      </figure>
    </section>
  );
}

export function LandingSections({ onSignup }: { onSignup: () => void }) {
  const { tr } = useLanguage();
  return <>
    <StudyTour />
    <section id="plans" className="sc-section sc-plans" data-reveal="">
      <h2>{tr("Plans")}</h2>
      <p>{tr("Read the Bible and write unlimited notes on either plan. AI allowances reset monthly.")}</p>
      <div className="sc-plan-grid">
        {plans.map((features, i) => (
          <article key={i}>
            <h3><Icon nome={i ? "pro" : "livro"} />{i ? "Second Brain Pro" : tr("Free")}</h3>
            <p><strong>{i ? "R$ 14,90" : "R$ 0"}</strong> / {tr("month")}</p>
            <ul>{features.map(feature => <li key={feature}><Icon nome="check" />{tr(feature)}</li>)}</ul>
            <small>{i ? tr("Weekly reviews and theme summaries count toward your AI question quota.") : tr("Free plan available. No credit card required.")}</small>
          </article>
        ))}
      </div>
    </section>
    <section id="faq" className="sc-section sc-faq" data-reveal="">
      <h2>{tr("Frequently asked questions")}</h2>
      <div>{questions.map(([q, a]) => <details key={q}>
        <summary>{tr(q)}<Icon nome="mais" /></summary><p>{tr(a)}</p>
      </details>)}</div>
    </section>
    <section className="sc-section sc-invite" data-reveal="">
      <Icon nome="amanhecer" />
      <h2>{tr("What stayed with you from today’s reading?")}</h2>
      <button className="action action-primary" onClick={onSignup}>{tr("Create my free account")}<Icon nome="avancar" /></button>
    </section>
  </>;
}
