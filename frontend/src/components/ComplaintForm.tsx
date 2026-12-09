import { useState, type FormEvent, type RefObject } from "react";
import { api } from "../api";
import type { IngestResult } from "../types";
import { ResultCard } from "./ResultCard";

interface Props {
  text: string;
  onTextChange: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

/** Форма жителя: отправляет POST /api/complaints и показывает разбор. */
export function ComplaintForm({ text, onTextChange, textareaRef }: Props) {
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<IngestResult | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");

    const body = {
      text: text.trim(),
      address: address.trim(),
    };

    if (body.text.length < 8) {
      setError("Опишите проблему подробнее: хотя бы несколько слов.");
      return;
    }

    setBusy(true);

    try {
      const response = await api<IngestResult>("/api/complaints", {
        method: "POST",
        body: JSON.stringify(body),
      });

      setResult(response);
      onTextChange("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось отправить. Проверьте соединение и повторите.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card form-card" aria-labelledby="form-title">
      <h2 id="form-title">Сообщить о проблеме</h2>

      <form onSubmit={submit} noValidate>
        <label className="lbl" htmlFor="text">
          Что случилось
        </label>

        <textarea
          id="text"
          ref={textareaRef}
          rows={4}
          maxLength={1500}
          placeholder="Опишите проблему своими словами"
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          required
        />

        <label className="lbl" htmlFor="address">
          Улица и номер дома
          <span className="opt"> необязательно</span>
        </label>

        <input
          id="address"
          type="text"
          maxLength={200}
          autoComplete="street-address"
          placeholder="Например: ул. Абая, дом 25"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />

        <p className="address-hint">
          Укажите городскую улицу и номер дома. Так системе будет проще найти
          точное место на карте.
        </p>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? "Отправляю…" : "Отправить обращение"}
        </button>
      </form>

      {result && <ResultCard result={result} />}
    </section>
  );
}
