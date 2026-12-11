import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { tokenStore } from "../api";
import "./Header.css";

interface HeaderProps {
  isAuthenticated: boolean;
}

function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <defs>
        <linearGradient id="cp-logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#14c8b4" />
          <stop offset="1" stopColor="#087d80" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#cp-logo-g)" />
      <path
        d="M5 17h5l2.6-7.5L17 25l3.2-8H27"
        fill="none"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Header({ isAuthenticated }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  // Админку показываем только тому, кто уже вошёл как администратор,
  // или когда он находится на её страницах. Прямая ссылка /#/admin работает всегда.
  const showAdmin =
    Boolean(tokenStore.get()) || location.pathname.startsWith("/admin");

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  return (
    <header className="cp-site-header">
      <div className="cp-site-header__inner">
        <Link
          className="cp-site-header__brand"
          to="/"
          aria-label="CityPulse AI — главная"
        >
          <LogoMark />
          <span>
            CityPulse<b>AI</b>
          </span>
        </Link>

        <nav
          className={`cp-site-header__nav${open ? " is-open" : ""}`}
          aria-label="Главная навигация"
        >
          <NavLink to="/" end>
            Главная
          </NavLink>
          <NavLink to="/map">Карта проблем</NavLink>
                    <NavLink to="/admin">Администрация</NavLink>
          <div className="cp-site-header__nav-extra">
            <Link to={isAuthenticated ? "/account" : "/login"}>
              {isAuthenticated ? "Личный кабинет" : "Войти"}
            </Link>
            <Link className="is-primary" to="/report">
              Сообщить о проблеме
            </Link>
          </div>
        </nav>

        <div className="cp-site-header__actions">
          <Link
            className="cp-site-header__account"
            to={isAuthenticated ? "/account" : "/login"}
          >
            {isAuthenticated ? "Личный кабинет" : "Войти"}
          </Link>

          <Link className="cp-site-header__report" to="/report">
            Сообщить о проблеме
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path
                d="M4 12 12 4M5.5 4H12v6.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>

          <button
            type="button"
            className="cp-site-header__burger"
            aria-label={open ? "Закрыть меню" : "Открыть меню"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </div>
    </header>
  );
}