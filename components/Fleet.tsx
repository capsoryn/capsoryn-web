"use client";
import Link from "next/link";
import { shortModel, spent, tree, when, type CapsuleSummary } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { Pill } from "./Status";

const SHOWN = 12;

/** Every agent on one line each: its state, its job, and a square for every step it has saved. */
export default function Fleet({ list }: { list: CapsuleSummary[] }) {
  const t = useT();
  return (
    <section className="fleet" aria-labelledby="fleet">
      <h2 id="fleet">{t("Your agents")}</h2>
      <ul className="slab">
        {tree(list).map(({ c, depth }) => {
          const steps = c.usage.model_calls;
          return (
            <li key={c.name}>
              <Link href={`/c/${encodeURIComponent(c.name)}`} style={{ "--depth": depth } as React.CSSProperties}>
                <span className="f-name">{c.name}</span>
                <span className="f-state"><Pill c={c} /></span>
                <span className="f-goal">{c.goal}</span>
                <span className="f-steps">
                  <span aria-hidden="true">{Array.from({ length: Math.min(steps, SHOWN) }, (_, i) => <i key={i} />)}</span>
                  {t(steps === 1 ? "{n} step" : "{n} steps", { n: steps })}
                </span>
                <span className="f-model">{t(shortModel(c.model))}<small>{t(spent(c.model, c.usage))}</small></span>
                <span className="f-when">{t(when(c.updated_at))}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const CAN: { title: string; text: string; glyph: React.ReactNode }[] = [
  {
    title: "Stop it, or crash it",
    text: "It goes on from the last saved step. Nothing before that is lost.",
    glyph: <><path d="M6 20h40M74 20h40" /><rect x="0" y="14" width="12" height="12" /><rect x="34" y="14" width="12" height="12" /><path className="x" d="M54 14l12 12M66 14l-12 12" /><rect x="74" y="14" width="12" height="12" /><rect x="108" y="14" width="12" height="12" /></>,
  },
  {
    title: "Change its model halfway",
    text: "The next model gets the same job, files and conversation.",
    glyph: <><path d="M6 20h48" /><path className="hot" d="M66 20h48" /><rect x="0" y="14" width="12" height="12" /><rect x="28" y="14" width="12" height="12" /><rect className="hot" x="54" y="14" width="12" height="12" transform="rotate(45 60 20)" /><rect className="hot" x="80" y="14" width="12" height="12" /><rect className="hot" x="108" y="14" width="12" height="12" /></>,
  },
  {
    title: "Split it into branches",
    text: "Try several models from the same point, then keep the best result.",
    glyph: <><path d="M6 20h108M40 20V5h74M40 20v15h74" /><rect x="0" y="14" width="12" height="12" /><rect x="34" y="14" width="12" height="12" /><rect x="108" y="-1" width="12" height="12" /><rect x="108" y="14" width="12" height="12" /><rect x="108" y="29" width="12" height="12" /></>,
  },
];

/** For someone with no agents yet: what they'll be able to do with one. */
export function Abilities({ site }: { site: string }) {
  const t = useT();
  return (
    <section className="abilities" aria-labelledby="can">
      <h2 id="can">{t("Once it’s running")}</h2>
      <ul>
        {CAN.map((c) => (
          <li key={c.title}>
            <svg viewBox="-2 -4 124 48" width="124" height="48" aria-hidden="true">{c.glyph}</svg>
            <h3>{t(c.title)}</h3>
            <p>{t(c.text)}</p>
          </li>
        ))}
      </ul>
      <p className="after"><a href={`${site}#replay`}>{t("Watch a recorded run")}</a></p>
    </section>
  );
}
