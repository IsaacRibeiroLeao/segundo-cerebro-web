"use client";

import { LegalLinks } from "./LegalLinks";
import { useEffect, useRef } from "react";
import {ReflectionDemo} from "./landing/ReflectionDemo";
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

export function PublicLanding({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  const { tr } = useLanguage();
  const recorded = useRef(false);
  const demoRecorded = useRef(false);
  const page = useRef<HTMLElement>(null);
  const demo = useRef<HTMLElement>(null);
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

  function markDemoOpened() {
    if (!demoRecorded.current) { demoRecorded.current = true; recordJourney("demo_open"); }
  }
  function openDemo() {
    markDemoOpened();
    requestAnimationFrame(() => demo.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }));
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
        <h1>{tr("Do not let time erase what you learn.")} <em>{tr("Remember your walk with God.")}</em></h1>
        <p className="sc-public-lead">{tr("Save your Bible study reflections, discover connections and revisit what you have learned. Second Brain helps you remember.")}</p>
        <div className="sc-public-actions">
          <button className="action action-primary" onClick={openDemo}>{tr("Try it without an account")}<Icon nome="avancar" /></button>
          <button className="action action-outline" onClick={onSignup}>{tr("Start for free")}</button>
        </div>
        <p className="sc-public-free"><Icon nome="check" />{tr("Free plan available. No credit card required.")}</p>
      </div>
      <ReflectionDemo onSignup={onSignup} markOpened={markDemoOpened} demoRef={demo}/>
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

    <LandingSections onSignup={onSignup} />
    <footer data-reveal="" className="sc-public-footer"><div className="sc-public-brand"><Mark />Second Brain</div><p>{tr("AI supports your Bible study. It does not replace Scripture or personal reflection.")}</p><button className="sc-public-login" onClick={onLogin}>{tr("Sign in")}</button><LegalLinks identity /></footer>
  </main>;
}
