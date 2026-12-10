import { useState, type FormEvent } from 'react';

interface Props {
  /** Показать «токен не подошёл»: пользователь уже пробовал войти. */
  failed: boolean;
  onSubmit: (token: string) => void;
}

export function AuthForm({ failed, onSubmit }: Props) {
  const [token, setToken] = useState('');
  // HTTP-заголовки не принимают кириллицу, поэтому проверяем заранее.
  const invalid = token.length > 0 && !/^[\x20-\x7E]+$/.test(token);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (token && !invalid) onSubmit(token);
  }

  return (
    <section className="card auth">
      <h2>Нужен токен администратора</h2>
      <p className="muted">Токен задаётся при запуске сервера в переменной ADMIN_TOKEN.</p>
      <form onSubmit={submit}>
        <label className="lbl" htmlFor="token">
          Токен
        </label>
        <input
          id="token"
          type="password"
          autoComplete="current-password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        {invalid && (
          <p className="form-error" role="alert">
            Токен может содержать только латинские буквы, цифры и знаки.
          </p>
        )}
        {failed && !invalid && (
          <p className="form-error" role="alert">
            Токен не подошёл.
          </p>
        )}
        <button className="btn primary" type="submit">
          Войти
        </button>
      </form>
    </section>
  );
}
