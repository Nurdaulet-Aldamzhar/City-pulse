import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  residentApi,
  residentTokenStore,
  type AuthResponse,
} from "../resident-auth";

interface Props {
  onAuth: (user: AuthResponse["user"]) => void;
}

export function AuthPage({ onAuth }: Props) {
  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";

      const body =
        mode === "register" ? { name, email, password } : { email, password };

      const result = await residentApi<AuthResponse>(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });

      residentTokenStore.set(result.accessToken);
      onAuth(result.user);
      navigate("/account");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Произошла ошибка.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="resident-auth-page">
      <section className="resident-auth-card">
        <Link to="/" className="resident-auth-back">
          ← На главную
        </Link>

        <p className="eyebrow">CITYPULSE AI · АККАУНТ ЖИТЕЛЯ</p>

        <h1>{mode === "login" ? "С возвращением!" : "Создать аккаунт"}</h1>

        <p className="resident-auth-description">
          {mode === "login"
            ? "Войдите, чтобы следить за своими обращениями."
            : "Зарегистрируйтесь, чтобы отслеживать историю обращений."}
        </p>

        <div className="resident-auth-tabs">
          <button
            type="button"
            className={mode === "login" ? "active" : ""}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Войти
          </button>

          <button
            type="button"
            className={mode === "register" ? "active" : ""}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Регистрация
          </button>
        </div>

        <form onSubmit={submit} className="resident-auth-form">
          {mode === "register" && (
            <label>
              Ваше имя
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Например, Адлет"
                maxLength={80}
                autoComplete="name"
              />
            </label>
          )}

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              required
              maxLength={254}
              autoComplete="email"
            />
          </label>

          <label>
            Пароль
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Минимум 8 символов"
              required
              minLength={8}
              maxLength={72}
              autoComplete={
                mode === "register" ? "new-password" : "current-password"
              }
            />
          </label>

          {error && (
            <div className="resident-auth-error" role="alert">
              {error}
            </div>
          )}

          <button
            className="btn primary resident-auth-submit"
            type="submit"
            disabled={busy}
          >
            {busy
              ? "Подождите..."
              : mode === "login"
                ? "Войти в аккаунт"
                : "Создать аккаунт"}
          </button>
        </form>

        <p className="resident-auth-note">
          Отправить сообщение о городской проблеме можно и без регистрации.
          <Link to="/"> Перейти к форме обращения</Link>
        </p>
      </section>
    </main>
  );
}
