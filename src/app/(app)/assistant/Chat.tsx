"use client";

import { useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { gradeLabel } from "@/lib/ui/status";
import { ask, type Answer } from "@/lib/assistant/actions";
import { SUGGESTIONS } from "@/lib/assistant/intents";

type Turn = { q: string; a: Answer | null };

export default function Chat() {
  const t = useT();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  async function send(q: string) {
    const clean = q.trim();
    if (!clean || busy) return;
    setText("");
    setBusy(true);
    setTurns((x) => [...x, { q: clean, a: null }]);
    let a: Answer;
    try {
      const history = turns.flatMap((x) => (x.a?.ok && x.a.ai ? [{ q: x.q, a: x.a.text }] : []));
      a = await ask(clean, history);
    } catch {
      a = { ok: false, error: "assistant.err.server" };
    }
    setTurns((x) => x.map((turn, i) => (i === x.length - 1 ? { ...turn, a } : turn)));
    setBusy(false);
    setTimeout(() => end.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  return (
    <div className="card dx-card">
      <div className="card-body">
        <div className="alert alert-light border dx-s"><i className="bx bx-shield-quarter me-1" />{t("assistant.note")}</div>
        <div className="d-flex flex-wrap gap-2 mb-3">
          {SUGGESTIONS.map((s) => (
            <button key={s} className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => send(t(`assistant.suggest.${s}` as Key))}>{t(`assistant.suggest.${s}` as Key)}</button>
          ))}
        </div>
        <div className="d-flex flex-column gap-3 mb-3">
          {turns.map((turn, i) => (
            <div key={i}>
              <div className="d-flex justify-content-end"><div className="bg-primary-subtle rounded px-3 py-2">{turn.q}</div></div>
              <div className="mt-2 bg-light rounded px-3 py-2">
                {!turn.a ? (
                  <span className="text-muted">{t("common.pleaseWait")}</span>
                ) : turn.a.ok && turn.a.ai ? (
                  <>
                    <div style={{ whiteSpace: "pre-wrap" }}>{turn.a.text}</div>
                    <div className="text-muted dx-s mt-1"><i className="bx bx-bot me-1" />{t("assistant.byModel", { model: turn.a.model })}</div>
                  </>
                ) : !turn.a.ok ? (
                  <span className="text-danger">{t(turn.a.error)}</span>
                ) : (
                  <>
                    {turn.a.notice && <div className="text-warning dx-s mb-1"><i className="bx bx-error me-1" />{t(turn.a.notice)}</div>}
                    <div>{t(`assistant.answer.${turn.a.intent}` as Key, turn.a.data)}</div>
                    {turn.a.rows.length > 0 && (
                      <ul className="list-unstyled mb-0 mt-2 dx-s">
                        {turn.a.rows.map((r, j) => (
                          <li key={j} className="d-flex justify-content-between border-top py-1"><span>{r.grade ? gradeLabel(r.grade, t) : r.label}</span><span className="fw-semibold">{r.value}</span></li>
                        ))}
                      </ul>
                    )}
                    {turn.a.intent !== "help" && turn.a.rows.length === 0 && Object.keys(turn.a.data).length === 0 && <div className="text-muted dx-s">{t("assistant.nothing")}</div>}
                  </>
                )}
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
        <form className="d-flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
          <input className="form-control" value={text} maxLength={500} placeholder={t("assistant.placeholder")} onChange={(e) => setText(e.target.value)} aria-label={t("assistant.placeholder")} />
          <button className="btn btn-primary" disabled={busy || !text.trim()}><i className="bx bx-send" /></button>
        </form>
      </div>
    </div>
  );
}
