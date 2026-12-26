"use client";
import { useLanguage } from "@/components/Language";
import { useLegal } from "./LegalGate";
import { EmailReminderInvitation } from "./EmailReminders";
import { HomeScreen } from "@/components/HomeScreen";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Icon } from "./Icon";

import { Avatar } from "./Avatar";
import { AlternarTema } from "./AlternarTema";
import { usePerfil } from "@/lib/perfil";

import { Mark } from "./Mark";
const titles: Record<string, string> = {
  "/notas": "My notes",
  "/linha-do-tempo": "Timeline",
  "/mapa": "My connections",
  "/biblia": "Bible",
  "/conversar": "Chat",
  "/perfil": "My profile",
};
const itens = [
  { href: "/", nome: "Today", icone: "hoje" },
  { href: "/notas", nome: "Notes", icone: "notas" },
  { href: "/biblia", nome: "Bible", icone: "biblia" },
  { href: "/conversar", nome: "Chat", icone: "conversar" },
  { href: "/mapa", nome: "Map", icone: "mapa" },
] as const;

export function Shell({ children }: { children: React.ReactNode }) {
  const { tr } = useLanguage();
  const pathname = usePathname();
  const {state:legal}=useLegal();
  const { perfil } = usePerfil();
  const nomePerfil = perfil?.nome;
  // Use real fragment navigation on this page so hashchange and browser history stay in sync.
  const ProfileLink = pathname === "/perfil" ? "a" : Link;
  const ativo = (href: string) =>
    href === "/"
      ? pathname === "/"
      : href === "/notas"
        ? pathname.startsWith("/notas") ||
          pathname.startsWith("/linha-do-tempo")
        : pathname.startsWith(href);

  const links = (mobile = false) =>
    itens.map((i) => (
      <Link
        key={i.href}
        href={i.href}
        aria-current={ativo(i.href) ? "page" : undefined}
      >
        <Icon nome={i.icone} />
        {mobile
          ? tr(i.nome)
          : i.href === "/notas"
            ? tr("My notes")
            : i.href === "/mapa"
              ? tr("Connections")
              : tr(i.nome)}
      </Link>
    ));
  return (
    <div className="min-h-screen md:flex">
      <aside className="rail">
        <Link href="/" className="brand">
          <Mark /> Second Brain
        </Link>
        <Link className="search" href="/notas?busca=1">
          <Icon nome="busca" />
          {tr("Search notes")}
        </Link>
        <nav>{links()}</nav>
        <div className="account">
          <ProfileLink href="/perfil#assinatura" className="pro-link"><Icon nome="pro" />Second Brain Pro<Icon nome="seta" className="ml-auto size-4" /></ProfileLink>
          <div className="preferences"><AlternarTema /></div>
          <ProfileLink className="profile-link" href={pathname === "/perfil" ? "#conta" : "/perfil"}>
            <Avatar tamanho={36} />
            <span className="truncate">{nomePerfil || tr("My profile")}</span>
            <Icon nome="seta" className="ml-auto size-4 shrink-0" />
          </ProfileLink>
        </div>
      </aside>
      <main className="shell-main min-w-0 flex-1 pb-24 md:pb-10">
        <div className="mobile-tools md:hidden">
          <Link className="mobile-brand" href="/" aria-label="Second Brain"><Mark /><span>Second Brain</span></Link>
          {pathname === "/" && <HomeScreen />}
          <Link href="/notas?busca=1" aria-label={tr("Search notes")}>
            <Icon nome="busca" />
          </Link>
          <ProfileLink href="/perfil#assinatura" className="pro-link"><Icon nome="pro" className="size-4" />Pro</ProfileLink>
          <AlternarTema />
          <ProfileLink href={pathname === "/perfil" ? "#conta" : "/perfil"} aria-label={tr("My profile")}>
            <Avatar tamanho={34} />
          </ProfileLink>
        </div>
        <div
          key={pathname}
          className={`anim-fade-in mx-auto w-full px-5 py-6 ${pathname === "/" ? "dashboard" : "workspace route-" + pathname.split("/")[1]}`}
        >
          {pathname !== "/" && pathname !== "/notas" && (
            <header className="page-head">
              <h1>{tr(titles[pathname])}</h1>
              {pathname !== "/perfil" && pathname !== "/conversar" && <Link className="action action-outline" href="/?novo=1">
                <Icon nome="mais" className="size-4" />
                <span>{tr("New note")}</span>
              </Link>}
            </header>
          )}
          {pathname!=="/perfil" && (!legal?.accepted || !legal.study || !legal.ai) && <div className="sc-privacy-banner">
            <Icon nome="escudo"/><span>{tr(!legal?.accepted?"Accept the current terms to unlock editing and AI.":!legal.study?"Authorize study data to save or edit notes.":"AI is disabled until you authorize it in Privacy.")}</span><Link href="/perfil#privacidade">{tr("Review privacy")}</Link>
          </div>}
          {legal?.accepted && <EmailReminderInvitation show={pathname === "/"} path={pathname}/>}
          {children}
        </div>
      </main>
      <nav className="bottom-nav">{links(true)}</nav>
    </div>
  );
}

