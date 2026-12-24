"use client";
import { useLanguage } from "@/components/Language";
import type { DailyActivity } from "@/lib/admin-stats";

export function DailyActivityPanel({ activity }: { activity?: DailyActivity }) {
  const { tr, locale } = useLanguage();
  const title = <h2>{tr("Study activity today")}</h2>;
  if (!activity) return <section className="panel admin-panel">
    {title}<p className="admin-caption">{tr("Activity data unavailable.")}</p>
  </section>;

  const { active, previous, notes, chapters, highlights, hours } = activity;
  const total = notes + chapters + highlights;
  const max = Math.max(1, ...hours);
  const number = (n: number) => n.toLocaleString(locale);
  const hour = (h: number) => String(h).padStart(2, "0") + "h";
  const metrics = [
    [tr("Notes created"), notes],
    [tr("Chapters marked as read"), chapters],
    [tr("Highlights added"), highlights],
  ] as const;

  return <section className="panel admin-panel">
    {title}
    <p className="admin-caption">{tr("Each account counts once if it saved at least one of the actions below. Deleted records are excluded.")}</p>
    <div className="admin-activity">
      <div>
        <strong className="admin-large-value">{number(active)}</strong> {tr(active === 1 ? "active account" : "active accounts")}
        <p className="admin-caption">{tr("Yesterday at this time")} · {number(previous)}</p>
        <dl>{metrics.map(([label, value]) =>
          <div className="admin-rate" key={label}><dt>{label}</dt><dd>{number(value)}</dd></div>
        )}</dl>
      </div>
      <div>
        <div className="admin-activity-title">
          <strong>{tr("Actions by hour")} · UTC−3</strong>
          <span>{tr("Total")} · {number(total)}</span>
        </div>
        {total === 0 ? <p className="admin-caption">{tr("No study activity recorded today.")}</p> :
          <ol className="admin-hours" aria-label={tr("Actions by hour")}>
            {Array.from({ length: 24 }, (_, h) => {
              const n = hours[h];
              const label = hour(h) + " · " + (n === undefined ? "—" : number(n));
              return <li key={h} aria-label={label} title={label}>
                <div>{n > 0 && <span style={{ height: n / max * 100 + "%" }} />}</div>
                <small>{h % 4 === 0 ? hour(h) : ""}</small>
              </li>;
            })}
          </ol>}
        {total > 0 && <p className="admin-caption">{tr("Peak hour")} · {hour(hours.indexOf(max))} ({number(max)})</p>}
      </div>
    </div>
  </section>;
}
