import { useState, type FormEvent, type RefObject } from "react";
import { residentApi } from "../resident-auth";

interface Props {
  text: string;
  onTextChange: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

interface ComplaintResponse {
  id: number;
  category: string;
  categoryLabel: string;
  urgency: number;
  urgencyLabel: string;
  clusterId: number;
  clusterCount: number;
  merged: boolean;
  createdAt: number;
}

export function ComplaintForm({ text, onTextChange, textareaRef }: Props) {
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ComplaintResponse | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanText = text.trim();
    const cleanAddress = address.trim();

    if (cleanText.length < 8) {
      setError("Опишите проблему подробнее — минимум 8 символов.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await residentApi<ComplaintResponse>("/api/complaints", {
        method: "POST",
        body: JSON.stringify({
          text: cleanText,
          address: cleanAddress || undefined,
        }),
      });

      setResult(response);
      onTextChange("");
      setAddress("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось отправить обращение. Попробуйте ещё раз.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="cp-complaint-widget">
      <form className="cp-complaint-form" onSubmit={handleSubmit}>
        <label className="cp-complaint-field-label" htmlFor="complaint-text">
          ОПИШИТЕ ГОРОДСКУЮ ПРОБЛЕМУ
        </label>

        <textarea
          id="complaint-text"
          ref={textareaRef}
          className="cp-complaint-textarea"
          value={text}
          onChange={(event) => {
            onTextChange(event.target.value);
            setError("");
          }}
          placeholder="Например: возле нашего дома уже несколько дней не работает уличное освещение..."
          rows={5}
          maxLength={1500}
          minLength={8}
          required
          disabled={loading}
        />

        <div className="cp-complaint-counter">
          <span>Минимум 8 символов</span>
          <span>{text.length}/1500</span>
        </div>

        <label className="cp-complaint-field-label" htmlFor="complaint-address">
          АДРЕС ПРОБЛЕМЫ
          <span className="cp-complaint-optional">Необязательно</span>
        </label>

        <input
          id="complaint-address"
          className="cp-complaint-address"
          type="text"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="Улица, дом или ориентир"
          maxLength={200}
          disabled={loading}
        />

        {error && (
          <div className="cp-complaint-error" role="alert">
            <span aria-hidden="true">!</span>
            {error}
          </div>
        )}

        <button
          className="btn primary cp-complaint-submit"
          type="submit"
          disabled={loading || text.trim().length < 8}
        >
          {loading ? (
            <>
              <span className="cp-complaint-spinner" />
              Отправляем обращение...
            </>
          ) : (
            <>
              Отправить обращение
              <span aria-hidden="true">↗</span>
            </>
          )}
        </button>

        <p className="cp-complaint-privacy">
          Ваше обращение будет обработано системой CityPulse AI. Отправить его
          можно даже без регистрации.
        </p>
      </form>

      {result && (
        <section className="cp-complaint-success" aria-live="polite">
          <div className="cp-complaint-success-icon" aria-hidden="true">
            ✓
          </div>

          <div>
            <h3>Обращение успешно отправлено!</h3>
            <p>
              Номер обращения: <strong>#{result.id}</strong>
            </p>
            <p>
              Категория: <strong>{result.categoryLabel}</strong>
            </p>
            <p>
              Срочность: <strong>{result.urgencyLabel}</strong>
            </p>
            {result.merged && (
              <p className="cp-complaint-merged">
                Похожие обращения объединены в один городской инцидент.
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
