"use client";

import { LegalLinks } from "./LegalLinks";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "./Language";
import { AnimatedLandscape } from "./AnimatedLandscape";
import { StudyBook } from "./StudyBook";
import { ScrollTitle } from "./ScrollTitle";
import { LandingSections } from "./LandingSections";
import { Mark } from "./Mark";
import { Icon } from "./Icon";
import { AlternarTema } from "./AlternarTema";
import { recordJourney } from "@/lib/journey";
import "@/app/landing.css";

const examples = [
  {
    topic: "Trust", passage: "Proverbs 3:5–6",
    note: "Today I reflected on trusting God even when I cannot see the next step.",
    other: "Matthew 6:25–34", otherNote: "Jesus teaches us not to be consumed by tomorrow's worries.",
    connection: "Both passages invite us to trust God's care rather than rely only on our own understanding.",
    question: "Where am I trying to control what I could entrust to God?",
  },
  {
    topic: "Prayer", passage: "Philippians 4:6–7",
    note: "Prayer is a way to bring my worries to God with gratitude.",
    other: "1 Peter 5:7", otherNote: "I can bring my anxieties to God because he cares for me.",
    connection: "Both studies connect prayer and trust with the way we face anxiety.",
    question: "What concern can I bring to prayer today?",
  },
  {
    topic: "Love", passage: "John 13:34–35",
    note: "Jesus calls his disciples to love one another as he loved them.",
    other: "1 Corinthians 13:4–7", otherNote: "Love is expressed in patience, kindness and perseverance.",
    connection: "One passage gives the command to love; the other describes what love looks like in practice.",
    question: "How can I show patient, practical love to someone today?",
  },
] as const;

export function PublicLanding({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  const { tr } = useLanguage();
  const [opened, setOpened] = useState(false);
  const [topic, setTopic] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const recorded = useRef(false);
  const demoRecorded = useRef(false);
  const resultRecorded = useRef(false);
  const page = useRef<HTMLElement>(null);
  const demo = useRef<HTMLElement>(null);
  const example = examples[topic];
  useEffect(() => {
    function view() {
      if (recorded.current || document.visibilityState !== "visible") return;
      recorded.current = true;
      recordJourney("landing_view");
    }
    view();
    document.addEventListener("visibilitychange", view);
    return () => document.removeEventListener("visibilitychange", view);
  }, []);

  useEffect(() => {
    const root = page.current;
    if (!root || !("IntersectionObserver" in window)) return;

    // Replay only after a section has completely left below the viewport.
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) entry.target.classList.add("sc-in-view");
        else if (entry.boundingClientRect.top >= window.innerHeight) {
          entry.target.classList.remove("sc-in-view");
        }
      }
    });
    root.querySelectorAll("[data-reveal]").forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  function openDemo() {
    setOpened(true);
    if (!demoRecorded.current) { demoRecorded.current = true; recordJourney("demo_open"); }
    requestAnimationFrame(() => demo.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }));
  }
  function explore() {
    setRevealed(true);
    if (!resultRecorded.current) { resultRecorded.current = true; recordJourney("demo_result"); }
  }

  return <main className="sc-public" id="top" ref={page}>
    <header className="sc-public-nav">
      <a className="sc-public-brand" href="#top"><Mark />Second Brain</a>
      <nav className="sc-section-links">
        <a href="#tour">{tr("How it works")}</a>
        <a href="#plans">{tr("Plans")}</a>
        <a href="#faq">{tr("FAQ")}</a>
      </nav>
      <div className="sc-public-nav-tools">
        <a className="sc-mobile-plans" href="#plans">{tr("Plans")}</a>
        <span className="sc-public-theme"><AlternarTema /></span>
        <button className="sc-public-login" onClick={onLogin}>{tr("Sign in")}</button>
        <button className="action action-primary nav-signup" onClick={onSignup}>{tr("Start for free")}<Icon nome="avancar" /></button>
      </div>
    </header>

    <section className="sc-public-hero">
      <div className="sc-public-intro">
        <p className="sc-public-eyebrow"><Icon nome="amanhecer" />{tr("Your Bible study companion")}</p>
        <h1>{tr("Remember what you learn.")} <em>{tr("Go deeper in the Word.")}</em></h1>
        <p className="sc-public-lead">{tr("Read the Bible, record what you learn, and discover connections between your reflections with AI.")}</p>
        <div className="sc-public-actions">
          <button className="action action-primary" onClick={onSignup}>{tr("Start for free")}<Icon nome="avancar" /></button>
          <button className="action action-outline" onClick={openDemo}>{tr("Try the demo")}</button>
        </div>
        <p className="sc-public-free"><Icon nome="check" />{tr("Free plan available. No credit card required.")}</p>
      </div>
      <div data-reveal="" className="sc-public-visual" aria-label={tr("Example of connected Bible study notes")}>
        <div className="sc-public-visual-top"><Icon nome="notas" /><span>{tr("My reflections")}</span><Icon nome="cadeado" /></div>
        <div className="sc-public-visual-note">
          <span className="sc-public-mini-label"><Icon nome="pena" />{tr("Today's reflection")}</span>
          <h2>{tr("Trust in God")}</h2><p>{tr(examples[0].note)}</p>
          <span className="sc-public-passage">{tr(examples[0].passage)}</span>
        </div>
        <div className="sc-public-connector"><span /><Icon nome="mapa" /><span /></div>
        <div className="sc-public-linked">
          <div><Icon nome="pro" /><strong>{tr("A connection to another study")}</strong></div>
          <p>{tr(examples[0].connection)}</p><span className="sc-public-passage">{tr(examples[0].other)}</span>
        </div>
        <span className="sc-public-visual-caption">{tr("Illustrative example")}</span>
      </div>
    </section>

    <section className="sc-verse" data-reveal="" aria-labelledby="verse-heading">
      <AnimatedLandscape variant="hills">
        <figure>
          <h2 id="verse-heading" className="verse-heading">
            <Icon nome="livro" />{tr("The verse that inspired Second Brain")}
          </h2>
          <ScrollTitle as="blockquote" text={`“${tr("This I recall to my mind, therefore have I hope.")}”`} />
          <figcaption>{tr("Lamentations 3:21 · KJV")}</figcaption>
        </figure>
      </AnimatedLandscape>
    </section>

    <StudyBook />

    <section className="sc-public-value" aria-label={tr("How it works")}>
      <article data-reveal=""><span className="sc-public-feature-icon"><Icon nome="biblia" /></span><div><h2>{tr("Read and reflect")}</h2><p>{tr("Read the Bible and save your reflections in the same place.")}</p></div></article>
      <article data-reveal=""><span className="sc-public-feature-icon"><Icon nome="mapa" /></span><div><h2>{tr("Discover connections")}</h2><p>{tr("AI helps relate what you write to your previous notes.")}</p></div></article>
      <article data-reveal=""><span className="sc-public-feature-icon"><Icon nome="conversar" /></span><div><h2>{tr("Return to your studies")}</h2><p>{tr("Ask questions about your own notes and revisit what you learned.")}</p></div></article>
    </section>

    <section data-reveal="" className="sc-public-demo" ref={demo} aria-labelledby="sc-public-demo-title">
      <div className="sc-public-demo-header"><div><ScrollTitle id="sc-public-demo-title" text={tr("See how a reflection becomes a connection.")} /><p>{tr("Explore a prepared example without creating an account.")}</p></div>
        {!opened && <button className="action action-primary" onClick={openDemo}>{tr("Try the demo")}<Icon nome="avancar" /></button>}
      </div>
      {opened && <div className="sc-demo-body">
        <label className="sc-demo-label">{tr("Choose a sample topic")}</label>
        <div className="sc-demo-topics" aria-label={tr("Choose a sample topic")}>{examples.map((ex,i) => <button key={ex.topic} className="sc-demo-topic" aria-pressed={topic===i} onClick={()=>{setTopic(i);setRevealed(false);}}>{tr(ex.topic)}</button>)}</div>
        <div key={topic} className="sc-demo-note"><span className="sc-public-mini-label"><Icon nome="pena" />{tr("Sample reflection")}</span><p>{tr(example.note)}</p><span className="sc-public-passage">{tr(example.passage)}</span></div>
        {!revealed ? <button className="action action-primary" onClick={explore}><Icon nome="mapa" />{tr("Show connections")}</button> :
          <div className="sc-demo-result" role="status">
            <header><Icon nome="mapa" /><h3>{tr("Related reflection")}</h3></header>
            <div className="sc-demo-note"><span className="sc-public-passage">{tr(example.other)}</span><p>{tr(example.otherNote)}</p></div>
            <div className="sc-demo-explanation"><h3><Icon nome="pro" />{tr("Why these studies connect")}</h3><p>{tr(example.connection)}</p></div>
            <div className="sc-demo-question"><h3>{tr("A question to reflect on")}</h3><p>{tr(example.question)}</p></div>
            <div className="sc-demo-save"><p>{tr("Ready to connect your own reflections?")}</p><button className="action action-primary" onClick={onSignup}>{tr("Create my free account")}<Icon nome="avancar" /></button></div>
          </div>}
        <p className="sc-public-demo-note"><Icon nome="info" />{tr("This is a prepared example, not a live AI response. Your personal notes stay behind your login.")}</p>
      </div>}
    </section>
    <LandingSections onSignup={onSignup} />
    <footer data-reveal="" className="sc-public-footer"><div className="sc-public-brand"><Mark />Second Brain</div><p>{tr("AI supports your Bible study. It does not replace Scripture or personal reflection.")}</p><button className="sc-public-login" onClick={onLogin}>{tr("Sign in")}</button><LegalLinks identity /></footer>
  </main>;
}
