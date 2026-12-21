import { ScrollTitle } from "./ScrollTitle";
import { Icon } from "./Icon";
import { useLanguage } from "./Language";

const questions = [
  [
    "Can I start without a credit card?",
    "Yes. You start on the free plan. If you want more AI features, select Pro under Profile → Subscription.",
  ],
  [
    "Can I use it on my phone?",
    "Open the site in your mobile browser. To keep it handy, choose Add to Home Screen in the browser menu or the Share menu on iPhone.",
  ],
  [
    "How does AI use my notes?",
    "AI suggests links to earlier notes and helps you revisit passages. Check its suggestions against the biblical text and your own reflections.",
  ],
  [
    "Can I take my notes with me?",
    "In My notes, choose Export to download Markdown, JSON or a ZIP file for Obsidian.",
  ],
];

const plans = [
  ["10 AI questions and searches", "5 note analyses"],
  [
    "200 AI questions and searches",
    "100 note analyses",
    "30 minutes of transcription",
    "Weekly reviews and theme summaries",
  ],
];

export function LandingSections({ onSignup }: { onSignup: () => void }) {
  const { tr } = useLanguage();
  return (
    <>
      <section id="plans" className="sc-section sc-plans" data-reveal="">
        <h2>{tr("Plans")}</h2>
        <p>
          {tr(
            "Read the Bible and write unlimited notes on either plan. AI allowances reset monthly.",
          )}
        </p>
        <div className="sc-plan-grid">
          {plans.map((features, i) => (
            <article key={i}>
              <h3>
                <Icon nome={i ? "pro" : "livro"} />
                {i ? "Second Brain Pro" : tr("Free")}
              </h3>
              <p>
                <strong>{i ? "R$ 14,90" : "R$ 0"}</strong> / {tr("month")}
              </p>
              <ul>
                {features.map((feature) => (
                  <li key={feature}>
                    <Icon nome="check" />
                    {tr(feature)}
                  </li>
                ))}
              </ul>
              <small>
                {i
                  ? tr(
                      "Weekly reviews and theme summaries count toward your AI question quota.",
                    )
                  : tr("Free plan available. No credit card required.")}
              </small>
            </article>
          ))}
        </div>
      </section>
      <section id="faq" className="sc-section sc-faq" data-reveal="">
        <ScrollTitle text={tr("Frequently asked questions")} />
        <div>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                <span>{tr(q)}</span>
                <Icon nome="mais" />
              </summary>
              <p>{tr(a)}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="sc-section sc-invite" data-reveal="">
        <Icon nome="amanhecer" />
        <ScrollTitle text={tr("What stayed with you from today’s reading?")} />
        <button className="action action-primary" onClick={onSignup}>
          {tr("Create my free account")}
          <Icon nome="avancar" />
        </button>
      </section>
    </>
  );
}
