"use client";
import Link from "next/link";
import type { CapsuleSummary, Checkpoint } from "@/lib/api";
import { stateOf } from "./Status";

const GAP = 64;
const PAD = 28;
const Y = 34;
const BRANCH_Y = 84;
const BRANCH_ROW = 28;

/**
 * The capsule's history as one strand: a node per checkpoint, the head filled.
 * Steps undone by a restore stay visible in grey; branches hang below their fork point.
 */
export default function Strand({
  checkpoints,
  head,
  running,
  branches,
  selected,
  onSelect,
}: {
  checkpoints: Checkpoint[];
  head: string | null;
  running: boolean;
  branches: CapsuleSummary[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  if (!checkpoints.length) return <p className="empty">No checkpoints yet. The first one is saved when the agent starts.</p>;

  const x = new Map(checkpoints.map((c, i) => [c.id, PAD + i * GAP]));
  // checkpoints on the path from the first one to the head are "live"; others were undone
  const byId = new Map(checkpoints.map((c) => [c.id, c]));
  const live = new Set<string>();
  for (let id = head; id; id = byId.get(id)?.parent ?? null) live.add(id);

  const hasBranches = branches.length > 0;
  const width = PAD * 2 + (checkpoints.length - 1) * GAP + (hasBranches ? 200 : 0);
  const height = hasBranches ? BRANCH_Y + (branches.length - 1) * BRANCH_ROW + 24 : Y + 34;

  return (
    <div className="strand" role="group" aria-label="Checkpoints">
      <svg width={width} height={height}>
        {checkpoints.map((c, i) => {
          if (!c.parent || !x.has(c.parent)) return null;
          const x1 = x.get(c.parent)!;
          const x2 = x.get(c.id)!;
          const cls = live.has(c.id) ? "line" : "line old";
          if (i > 0 && checkpoints[i - 1].id === c.parent) return <line key={c.id} className={cls} x1={x1} y1={Y} x2={x2} y2={Y} />;
          // resumed from an earlier checkpoint: arc over the undone steps
          return <path key={c.id} className={cls} d={`M${x1},${Y} C${x1},${Y - 30} ${x2},${Y - 30} ${x2},${Y}`} />;
        })}
        {branches.map((b, i) => {
          const from = b.parent ? x.get(b.parent.checkpoint) : undefined;
          if (from === undefined) return null;
          // one row per branch, so names never collide
          const by = BRANCH_Y + i * BRANCH_ROW;
          const bx = from + 34;
          return (
            <g key={b.capsule_id}>
              <path className="branch-line" d={`M${from},${Y + 32} L${from},${by - 10} Q${from},${by} ${from + 10},${by} L${bx},${by}`} />
              <circle cx={bx} cy={by} r={5} className={stateOf(b) === "running" ? "live" : ""}
                fill={stateOf(b) === "completed" ? "var(--pass)" : stateOf(b) === "failed" ? "var(--fail)" : "var(--ink-3)"} />
              <Link href={`/c/${encodeURIComponent(b.name)}`}>
                <text className="blabel name" x={bx + 10} y={by + 4}>{b.name}</text>
              </Link>
            </g>
          );
        })}
        {checkpoints.map((c) => {
          const cx = x.get(c.id)!;
          const isHead = c.id === head;
          const cls = ["node", isHead ? "head" : "", live.has(c.id) ? "" : "off", selected === c.id ? "selected" : ""].join(" ");
          return (
            <g key={c.id} className={cls} tabIndex={0} role="button"
              aria-label={`${c.id}${isHead ? ", current" : ""}`}
              onClick={() => onSelect(c.id)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(c.id))}>
              <rect x={cx - GAP / 2} y={Y - 18} width={GAP} height={50} fill="transparent" />
              <circle cx={cx} cy={Y} r={8} />
              <text x={cx} y={Y + 26} textAnchor="middle">{c.id.replace("cp-", "")}</text>
            </g>
          );
        })}
        {running && head && x.has(head) && <circle className="live" cx={x.get(head)! + GAP / 2} cy={Y} r={6} />}
      </svg>
    </div>
  );
}
