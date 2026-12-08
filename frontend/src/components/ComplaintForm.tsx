import { useState, type FormEvent, type RefObject } from 'react';
import { api } from '../api';
import type { IngestResult } from '../types';
import { ResultCard } from './ResultCard';

interface Props {
  text: string;
  onTextChange: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

/** Форма жителя: отправляет POST /api/complaints и показывает разбор. */
export function ComplaintForm({ text, onTextChange, textareaRef }: Props) {
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<IngestResult | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const body = { text: text.trim(), address: address.trim() };
    if (body.text.length < 8) {
      setError('Опишите проблему подробнее: хотя бы несколько слов.');
      return;
    }
    setBusy(true);
    try {
      const r = await api<IngestResult>('/api/complaints', { method: 'POST', body: JSON.stringify(body) });
      setResult(r);
      onTextChange('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить. Проверьте соединение и повторите.');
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
          onChange={(e) => onTextChange(e.target.value)}
          required
        />
        <label className="lbl" htmlFor="address">
          Адрес <span className="opt">необязательно, но помогает объединять обращения</span>
        </label>
        <input
          id="address"
          type="text"
          maxLength={200}
          autoComplete="street-address"
          placeholder="Например: ул. Заводская 12"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? 'Отправляю…' : 'Отправить обращение'}
        </button>
      </form>
      {result && <ResultCard result={result} />}
    </section>
  );
}
