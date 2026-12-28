import { useEffect, useState } from "react";
import { AnimatedLandscape } from "./AnimatedLandscape";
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
    "Smart daily memory",
  ],
];

export function LandingSections({ onSignup }: { onSignup: () => void }) {
  const { tr } = useLanguage();
  const [launch, setLaunch] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch("/api/billing/offer", {
          cache: "no-store", signal: controller.signal,
        });
        setLaunch(response.ok && (await response.json()).available === true);
      } catch { if (!controller.signal.aborted) setLaunch(false); }
    }
    void check();
    window.addEventListener("focus", check);
    return () => {
      controller.abort();
      window.removeEventListener("focus", check);
    };
  }, []);
  return (
    <>
      <section id="plans" className="sc-section sc-plans" data-reveal="">
        <ScrollTitle text={tr("Plans")} />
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
                {i === 1 && launch && <span className="sc-launch">{tr("First 10 monthly subscribers")}</span>}
              </h3>
              <p>
                <strong>{i ? launch ? "R$ 9,90" : "R$ 14,90" : "R$ 0"}</strong> / {tr("month")}
                {i === 1 && launch && <>
                  {" "}{tr("for the first 3 months")}
                  <span className="sc-renewal">{tr("Then R$ 14.90 per month. Cancel anytime.")}</span>
                </>}
              </p>
              {i === 1 && <span className="sc-annual">{tr("Or R$ 149.00 per year")} · {tr("2 months free")}</span>}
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
              {i === 1 ? (
                <a href="/perfil?plano=pro#assinatura" className="action action-primary">{tr("Start with Pro")}<Icon nome="avancar" /></a>
              ) : (
                <button onClick={onSignup} className="action action-outline">{tr("Create free account")}</button>
              )}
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
        <AnimatedLandscape variant="hills">
          <Icon nome="amanhecer" />
          <ScrollTitle text={tr("What stayed with you from today’s reading?")} />
          <button className="action action-primary" onClick={onSignup}>
            {tr("Create my free account")}
            <Icon nome="avancar" />
          </button>
        </AnimatedLandscape>
      </section>
    </>
  );
}
