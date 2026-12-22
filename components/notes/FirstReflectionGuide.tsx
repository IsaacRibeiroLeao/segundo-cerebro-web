"use client";

import Link from "next/link";
import {useLanguage} from "@/components/Language";
import {Icon} from "@/components/Icon";

export function FirstReflectionGuide({study,ai}: {study:boolean;ai:boolean}) {
  const {tr}=useLanguage();
  return <div className="first-reflection-guide">
    <p>{tr("Start with a sentence about what you read, learned or want to remember.")}</p>
    <ol className="first-reflection-steps">
      <li><Icon nome="pena"/><span>{tr("Write a reflection")}</span></li>
      <li><Icon nome="check"/><span>{tr(ai?"Save and receive an insight":"Save what you learned")}</span></li>
      <li><Icon nome="livro"/><span>{tr("Revisit it anytime")}</span></li>
    </ol>
    {!study&&<Link className="first-reflection-privacy" href="/perfil#privacidade">{tr("Enable study storage in Privacy to save your notes.")}</Link>}
  </div>;
}

export function FirstReflectionSaved({ai,processing}: {ai:boolean;processing:boolean}) {
  const {tr}=useLanguage();
  return <section className="panel first-reflection-saved" role="status">
    <Icon nome="check"/>
    <div><h3>{tr("Your first reflection is saved!")}</h3>
      <p>{tr(ai&&processing?"Your note is saved. An optional AI insight is being prepared.":"Find it in Notes whenever you want to remember what you learned.")}</p>
      <Link className="text-accent underline" href="/notas">{tr("View my reflections")}</Link>
    </div>
  </section>;
}
