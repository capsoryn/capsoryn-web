"use client";
import { usePoll } from "@/components/usePoll";
import { api, shortModel, when, type Message } from "@/lib/api";
import { useT } from "@/lib/i18n";

const text = (m: Message) => m.content.map((c) => c.text ?? "").join("");

/** Exactly what the model was told and what it answered. Instructions and tool output start folded. */
export default function Conversation({ name }: { name: string }) {
  const t = useT();
  const [msgs] = usePoll(() => api.transcript(name), 4000, [name]);
  if (!msgs) return <p className="empty">{t("Loading…")}</p>;
  return (
    <div className="talk">
      {msgs.map((m, i) => {
        const who = m.role === "assistant" ? t(shortModel(m.model ?? "agent")) : m.role === "tool" ? t("Tool result") : m.role === "system" ? t("Instructions") : t("Task");
        const head = <>{who}{m.ts && <small>{t(when(m.ts))}</small>}</>;
        if (m.role === "system" || (m.role === "tool" && text(m).length > 400))
          return <details key={i} className={`msg ${m.role}`}><summary>{head}</summary><pre tabIndex={0}>{text(m)}</pre></details>;
        return (
          <div key={i} className={`msg ${m.role}`}>
            <p className="who">{head}</p>
            {text(m) && <pre>{text(m)}</pre>}
            {m.tool_calls?.map((c) => (
              <details key={c.id} className="call"><summary><code>{c.name}</code></summary><pre tabIndex={0}>{JSON.stringify(c.arguments, null, 2)}</pre></details>
            ))}
          </div>
        );
      })}
    </div>
  );
}
