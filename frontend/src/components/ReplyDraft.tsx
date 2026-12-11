import { useState } from "react";
import { api } from "../api";

type Status = "in_progress" | "resolved";

const LABELS: Record<Status, string> = {
  in_progress: "Ответ: взято в работу",
  resolved: "Ответ: проблема решена",
};

/** Черновик ответа жителю: ИИ пишет, администратор правит и отправляет в личный кабинет. */
export function ReplyDraft({ complaintId }: { complaintId: number }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function draft(status: Status) {
    setBusy(true);
    setError("");
    setSent(false);
    try {
      const data = await api<{ draft: string }>(
        `/api/ai/complaints/${complaintId}/reply?status=${status}`,
      );
      setText(data.draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось получить черновик");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/ai/complaints/${complaintId}/send`, {
        method: "POST",
        body: JSON.stringify({ message: text }),
      });
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось отправить");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="reply-draft">
      <div className="reply-draft__buttons">
        {(Object.keys(LABELS) as Status[]).map((status) => (
          <button
            key={status}
            type="button"
            className="ai-brief__btn"
            onClick={() => draft(status)}
            disabled={busy}
          >
            ✧ {LABELS[status]}
          </button>
        ))}
      </div>

      {error && <p className="ai-brief__error" role="alert">{error}</p>}

      {text && (
        <>
          <textarea
            className="reply-draft__text"
            value={text}
            maxLength={1000}
            rows={4}
            onChange={(event) => {
              setText(event.target.value);
              setSent(false);
            }}
            aria-label="Текст ответа жителю"
          />
          <button
            type="button"
            className="reply-draft__send"
            onClick={send}
            disabled={busy || sent || !text.trim()}
          >
            {sent ? "✓ Отправлено в личный кабинет" : "Отправить жителю"}
          </button>
        </>
      )}
    </div>
  );
}