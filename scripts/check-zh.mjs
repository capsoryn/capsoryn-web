// Fails when a phrase shown in the interface has no Chinese, or a translation lost a {placeholder}.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const files = ["app", "components", "lib"].flatMap((d) =>
  readdirSync(d, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f)).map((f) => join(d, f)));
const zh = new Map();
const used = new Set();
for (const f of files) {
  const src = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const strings = (n) => {
    if (ts.isStringLiteralLike(n)) used.add(n.text);
    else if (ts.isConditionalExpression(n)) { strings(n.whenTrue); strings(n.whenFalse); }
  };
  const walk = (n) => {
    if (f.endsWith("zh.ts") && ts.isPropertyAssignment(n)) zh.set(n.name.text, n.initializer.text);
    if (ts.isCallExpression(n) && n.expression.getText() === "t" && n.arguments[0]) strings(n.arguments[0]);
    if (f.endsWith("history.ts") && ts.isCallExpression(n) && n.expression.getText() === "add" && n.arguments[1]) strings(n.arguments[1]);
    if (f.endsWith("Status.tsx") && ts.isPropertyAssignment(n)) strings(n.initializer);
    // lists of examples and features, translated where they are shown
    if (/(Composer|Fleet)\.tsx$/.test(f) && ts.isPropertyAssignment(n) && /^(label|goal|title|text)$/.test(n.name.text)) strings(n.initializer);
    ts.forEachChild(n, walk);
  };
  walk(src);
}
const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const bad = [...used].filter((s) => !zh.has(s)).map((s) => `no Chinese: ${s}`)
  .concat([...zh].filter(([en, t]) => holes(en) !== holes(t)).map(([en]) => `placeholders differ: ${en}`));
// shown through a helper rather than t("…")
const indirect = new Set(["scripted model", "just now", "Unknown", "agent", "New agent"]);
bad.push(...[...zh.keys()].filter((en) => !used.has(en) && !indirect.has(en)).map((en) => `not used any more: ${en}`));
bad.forEach((b) => console.log(b));
console.log(`${used.size} phrases checked, ${bad.length} problems`);
process.exit(bad.length ? 1 : 0);
