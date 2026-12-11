import { useState } from "react";
import { api } from "../api";

interface Props {
  /** Адрес запроса, например `/api/ai/clusters/12/brief` */
  url: string;
  /** Поле ответа: brief, draft или digest */
  field: "brief" | "draft" | "digest";
  label: string;
}

/** Кнопка «спросить ИИ»: по нажатию просит Gemini и показывает ответ. */
export function AiBrief({ url, field, label }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    try {
      const data = await api<Record<string, string>>(url);
      setText(data[field] ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось получить ответ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ai-brief">
      <button type="button" className="ai-brief__btn" onClick={run} disabled={busy}>
        {busy ? "ИИ думает…" : `✧ ${label}`}
      </button>
      {error && <p className="ai-brief__error" role="alert">{error}</p>}
      {text && <p className="ai-brief__text">{text}</p>}
    </div>
  );
}