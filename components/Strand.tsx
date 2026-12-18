"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CapsuleEvent, CapsuleSummary, Checkpoint } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { anchored, marks, type Mark } from "@/lib/history";
import { stateOf } from "./Status";

const GAP = 76;
const PAD = 40;
const Y = 72;
const BRANCH_Y = Y + 64;
const BRANCH_ROW = 32;
// px, roughly: a Chinese character is about twice as wide as a Latin one
const labelWidth = (s: string) => [...s].reduce((w, ch) => w + (ch > "\u2e80" ? 14.5 : 7.4), 0);

/**
 * The capsule's history as one line: a square per checkpoint in the colour of the model that made it,
 * with handovers, crashes, moves and checks marked where they happened. Steps undone by a restore
 * stay visible in grey; branches hang below their fork point.
 */
export default function Strand({
  checkpoints,
  head,
  running,
  branches,
  events,
  models,
  selected,
  onSelect,
}: {
  checkpoints: Checkpoint[];
  head: string | null;
  running: boolean;
  branches: CapsuleSummary[];
  events: CapsuleEvent[];
  models: string[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const any = checkpoints.length > 0;
  useEffect(() => {
    if (!box.current) return;
    const o = new ResizeObserver(([e]) => setRoom(e.contentRect.width));
    o.observe(box.current);
    return () => o.disconnect();
  }, [any]);
  // keep the newest part in view as the line grows, and show new branches where they start
  const wide = useRef(0);
  useEffect(() => {
    const el = box.current;
    if (!el || el.scrollWidth === wide.current) return;
    wide.current = el.scrollWidth;
    el.scrollLeft = el.scrollWidth;
  });
  useEffect(() => {
    const dot = box.current?.querySelector<SVGRectElement>("rect.branch");
    if (dot) box.current!.scrollLeft = Math.max(0, dot.x.baseVal.value - 120);
  }, [branches.length]);

  if (!any) return <p className="empty">{t("No checkpoints yet. The first one is saved when the agent starts.")}</p>;

  const marked = marks(events, checkpoints);
  const receipts = anchored(events);
  const markWidth = (m: Mark) => Math.max(GAP, labelWidth(t(m.label)) + 28);
  const color = (m: string) => `m${Math.max(0, models.indexOf(m)) % 3}`;

  // lay everything out left to right, then share spare width between the gaps
  const items = checkpoints.flatMap((c) => [
    { key: c.id as string | number, w: GAP },
    ...(marked.get(c.id) ?? []).map((m) => ({ key: m.seq as string | number, w: markWidth(m) })),
  ]);
  const natural = items.reduce((w, it) => w + it.w, PAD * 2);
  const extra = Math.max(0, Math.min(90, (room - natural) / items.length));
  const x = new Map<string | number, number>();
  let end = PAD - GAP / 2;
  items.forEach((it, i) => {
    end += i ? (items[i - 1].w + it.w) / 2 + extra : GAP / 2;
    x.set(it.key, end);
  });

  // checkpoints on the path from the first one to the head are "live"; others were undone
  const byId = new Map(checkpoints.map((c) => [c.id, c]));
  const live = new Set<string>();
  for (let id = head; id; id = byId.get(id)?.parent ?? null) live.add(id);

  const last = checkpoints[checkpoints.length - 1];
  const width = Math.max(end + items[items.length - 1].w / 2 + (running ? 40 : 0), ...branches.map((b) => (x.get(b.parent?.checkpoint ?? "") ?? 0) + 60 + b.name.length * 8));
  const height = branches.length ? BRANCH_Y + (branches.length - 1) * BRANCH_ROW + 24 : Y + 48;

  return (
    <div className="strand" role="group" aria-label={t("History")} ref={box}>
      <svg width={width} height={height}>
        {end > x.get(last.id)! && <line className="line old" x1={x.get(last.id)} y1={Y} x2={end} y2={Y} />}
        {checkpoints.map((c, i) => {
          if (!c.parent || !x.has(c.parent)) return null;
          const x1 = x.get(c.parent)!;
          const x2 = x.get(c.id)!;
          const cls = live.has(c.id) ? "line" : "line old";
          if (i > 0 && checkpoints[i - 1].id === c.parent) return <line key={c.id} className={cls} x1={x1} y1={Y} x2={x2} y2={Y} />;
          // resumed from an earlier checkpoint: step over the undone steps
          return <path key={c.id} className={cls} d={`M${x1},${Y} V${Y - 46} H${x2} V${Y}`} />;
        })}
        {branches.map((b, i) => {
          const from = b.parent ? x.get(b.parent.checkpoint) : undefined;
          if (from === undefined) return null;
          // one row per branch, so names never collide
          const by = BRANCH_Y + i * BRANCH_ROW;
          const bx = from + 34;
          return (
            <g key={b.name}>
              <path className="branch-line" d={`M${from},${Y + 38} V${by} H${bx}`} />
              <rect x={bx - 6} y={by - 6} width={12} height={12} className={`branch ${stateOf(b)}`} />
              <Link href={`/c/${encodeURIComponent(b.name)}`}>
                <text className="blabel" x={bx + 14} y={by + 5}>{b.name}</text>
              </Link>
            </g>
          );
        })}
        {[...marked.values()].flat().map((m) => {
          const mx = x.get(m.seq)!;
          return (
            <g key={m.seq} className={`mark ${m.kind} ${m.model ? color(m.model) : ""}`}>
              {m.kind === "crash" || m.kind === "fail" ? (
                <>
                  <rect className="gap" x={mx - 11} y={Y - 11} width={22} height={22} />
                  <path d={`M${mx - 6},${Y - 6} l12,12 M${mx + 6},${Y - 6} l-12,12`} />
                </>
              ) : m.kind === "pass" ? (
                <>
                  <rect className="gap" x={mx - 11} y={Y - 11} width={22} height={22} />
                  <path d={`M${mx - 7},${Y} l5,5 l9,-10`} />
                </>
              ) : m.kind === "move" ? (
                <rect x={mx - 8} y={Y - 7} width={16} height={14} />
              ) : (
                <rect x={mx - 7} y={Y - 7} width={14} height={14} transform={`rotate(45 ${mx} ${Y})`} />
              )}
              <text x={mx} y={Y - 24} textAnchor="middle">{t(m.label)}</text>
            </g>
          );
        })}
        {checkpoints.map((c) => {
          const cx = x.get(c.id)!;
          const isHead = c.id === head;
          const half = isHead ? 9 : 7;
          const cls = ["node", color(c.model), isHead ? "head" : "", live.has(c.id) ? "" : "off", selected === c.id ? "selected" : ""].join(" ");
          return (
            <g key={c.id} className={cls} tabIndex={0} role="button" aria-pressed={selected === c.id}
              aria-label={t(`{id}${isHead ? ", current" : ""}${receipts.has(c.id) ? ", has an on-chain receipt" : ""}`, { id: c.id })}
              onClick={() => onSelect(c.id)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(c.id))}>
              <rect x={cx - 22} y={Y - 22} width={44} height={58} fill="transparent" />
              {receipts.has(c.id) && <rect className="receipt" x={cx - 15} y={Y - 15} width={30} height={30} />}
              {selected === c.id && <rect className="ring" x={cx - 13} y={Y - 13} width={26} height={26} />}
              <rect className="bead" x={cx - half} y={Y - half} width={half * 2} height={half * 2} />
              <text x={cx} y={Y + 32} textAnchor="middle">{Number(c.id.replace(/\D/g, ""))}</text>
            </g>
          );
        })}
        {running && <rect className="live" x={end + 34} y={Y - 6} width={12} height={12} />}
      </svg>
    </div>
  );
}
