/** Small things the pages hand each other without a server: the sign-in request, the draft, one message. */

export const SIGN_IN = "capsoryn:sign-in";
/** Any part of the page can ask for the sign-in window; the account control in the header opens it. */
export const askSignIn = () => window.dispatchEvent(new Event(SIGN_IN));

export type Draft = { goal: string; model: string; check: string; name: string };
const DRAFT = "capsoryn:draft";

function read(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null; // storage is blocked: nothing is kept, everything else works
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    /* see read() */
  }
}

/** What was typed survives signing in, which reloads the page. */
export const loadDraft = (): Draft | null => {
  try {
    return JSON.parse(read(DRAFT) ?? "null");
  } catch {
    return null;
  }
};
export const saveDraft = (d: Draft | null) => write(DRAFT, d && JSON.stringify(d));

/** A message for the page that opens next. */
export const leaveNote = (name: string, text: string) => write(`capsoryn:note:${name}`, text);
export const takeNote = (name: string) => {
  const s = read(`capsoryn:note:${name}`);
  write(`capsoryn:note:${name}`, null);
  return s;
};

const SKIP = new Set("a an the and or of to in on for with that which it its is are be by from as into using use please me my i this write create make build add implement fix function py".split(" "));
/** A short name from the goal, unused so far: the file it asks for, or else its first words. A goal with no Latin letters gives agent, agent-2, … */
export function nameFrom(goal: string, taken: string[]): string {
  const text = goal.toLowerCase();
  const file = text.match(/\b([a-z][a-z0-9_-]*)\.[a-z]{1,4}\b/)?.[1];
  const words = text.match(/[a-z][a-z0-9]*/g)?.filter((w) => !SKIP.has(w)) ?? [];
  const base = (file ?? words.slice(0, 3).join("-")).slice(0, 40) || "agent";
  const used = new Set(taken);
  for (let i = 1; ; i++) {
    const name = i === 1 ? base : `${base}-${i}`;
    if (!used.has(name)) return name;
  }
}
