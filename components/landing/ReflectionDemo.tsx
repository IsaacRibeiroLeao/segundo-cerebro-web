"use client";

import {useRef,useState} from "react";
import {useLanguage} from "@/components/Language";
import {Icon} from "@/components/Icon";
import {recordJourney} from "@/lib/journey";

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

export function ReflectionDemo({onSignup, markOpened, demoRef}: {
  onSignup: () => void;
  markOpened: () => void;
  demoRef: React.Ref<HTMLElement>;
}) {
  const {tr}=useLanguage();
  const [topic,setTopic]=useState(0);
  const [revealed,setRevealed]=useState(false);
  const resultRecorded=useRef(false);
  const example=examples[topic];
  function choose(index:number) {
    markOpened();
    if(index!==topic){setTopic(index);setRevealed(false);}
  }
  function explore() {
    markOpened();
    setRevealed(true);
    if(!resultRecorded.current){resultRecorded.current=true;recordJourney("demo_result");}
  }
  return <section className="sc-public-visual sc-hero-demo" id="try-demo" ref={demoRef} aria-labelledby="demo-title">
    <div className="sc-public-visual-top"><Icon nome="mapa"/><h2 id="demo-title">{tr("Try it without an account")}</h2></div>
    <p className="sc-hero-demo-question">{tr("What have you been learning lately?")}</p>
    <div className="sc-demo-topics" aria-label={tr("Choose a sample topic")}>
      {examples.map((ex,i)=><button type="button" key={ex.topic} className="sc-demo-topic" aria-pressed={topic===i} onClick={()=>choose(i)}>{tr(ex.topic)}</button>)}
    </div>
    <div className="sc-demo-note">
      <span className="sc-public-mini-label"><Icon nome="pena"/>{tr("Sample reflection")}</span>
      <p>{tr(example.note)}</p><span className="sc-public-passage">{tr(example.passage)}</span>
    </div>
    {!revealed?<button type="button" className="action action-primary w-full" onClick={explore}><Icon nome="mapa"/>{tr("Show connections")}</button>:
      <div className="sc-demo-result" role="status">
        <div className="sc-public-connector"><span/><Icon nome="mapa"/><span/></div>
        <div className="sc-demo-note">
          <span className="sc-public-mini-label"><Icon nome="livro"/>{tr("Related reflection")}</span>
          <p>{tr(example.otherNote)}</p><span className="sc-public-passage">{tr(example.other)}</span>
        </div>
        <div className="sc-demo-explanation"><h3><Icon nome="pro"/>{tr("Why these studies connect")}</h3><p>{tr(example.connection)}</p></div>
        <div className="sc-demo-question"><h3>{tr("A question to reflect on")}</h3><p>{tr(example.question)}</p></div>
        <button type="button" className="action action-primary w-full" onClick={onSignup}>{tr("Start my Second Brain for free")}<Icon nome="avancar"/></button>
      </div>}
    <p className="sc-public-demo-note"><Icon nome="info"/>{tr("Prepared example. No account or personal data needed.")}</p>
  </section>;
}
