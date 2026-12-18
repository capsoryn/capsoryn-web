"use client";
import { useState } from "react";
import { usePoll } from "@/components/usePoll";
import { api, type Message } from "@/lib/api";
import { useT } from "@/lib/i18n";

/**
 * The files the agent wrote, as it last wrote them. The conversation follows restores and adopted branches, so a
 * step that was undone doesn't show here. Changes made by commands aren't in it, and the page says so.
 */
export function written(msgs: Message[]): Map<string, string> {
  const ok = new Set(msgs.filter((m) => m.role === "tool" && m.content.map((c) => c.text ?? "").join("").startsWith("wrote ")).map((m) => m.tool_call_id));
  const out = new Map<string, string>();
  for (const m of msgs)
    for (const c of m.tool_calls ?? [])
      if (c.name === "write_file" && ok.has(c.id) && typeof c.arguments.content === "string")
        out.set(String(c.arguments.path).replace(/^\.\//, ""), c.arguments.content);
  return out;
}

export default function Files({ name, open, onOpen }: { name: string; open: string | null; onOpen: (path: string) => void }) {
  const t = useT();
  const [msgs] = usePoll(() => api.transcript(name), 4000, [name]);
  const [copied, setCopied] = useState<string | null>(null);
  if (!msgs) return <p className="empty">{t("Loading…")}</p>;
  const files = written(msgs);
  if (!files.size) return <p className="empty">{t("No files yet. They show up here as the agent writes them.")}</p>;
  const paths = [...files.keys()].sort();
  const want = open?.replace(/^\.\//, "");
  const path = want && files.has(want) ? want : paths[0];
  const text = files.get(path)!;

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: path.split("/").pop() });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <div className="files slab">
        <ul aria-label={t("Files")}>
          {paths.map((p) => <li key={p}><button type="button" aria-current={p === path || undefined} onClick={() => onOpen(p)}>{p}</button></li>)}
        </ul>
        <div className="file">
          <header>
            <span>{path}</span>
            <button type="button" onClick={() => navigator.clipboard?.writeText(text).then(() => { setCopied(path); setTimeout(() => setCopied(null), 1600); }, () => {})}>
              {copied === path ? t("Copied") : t("Copy")}
            </button>
            <button type="button" onClick={download}>{t("Download")}</button>
          </header>
          <pre tabIndex={0}><code>{text.replace(/\n$/, "").split("\n").map((l, i) => <span key={i}>{l}{"\n"}</span>)}</code></pre>
        </div>
      </div>
      <p className="fine">{t("Shown as the agent last wrote them. Changes made by commands it ran aren’t included.")}</p>
    </>
  );
}
