import { Link, NavLink } from "react-router-dom";
import "./Header.css";

interface HeaderProps {
  isAuthenticated: boolean;
}

export function Header({ isAuthenticated }: HeaderProps) {
  return (
    <header className="cp-site-header">
      <div className="cp-site-header__inner">
        <Link
          className="cp-site-header__brand"
          to="/"
          aria-label="CityPulse AI — главная"
        >
          <span className="cp-site-header__brand-icon">✳</span>
          <span>
            CityPulse <strong>AI</strong>
          </span>
        </Link>

        <nav className="cp-site-header__nav" aria-label="Главная навигация">
          <NavLink to="/" end>
            Главная
          </NavLink>
          <NavLink to="/report">Подать обращение</NavLink>
          <NavLink to="/map">Карта проблем</NavLink>
          <NavLink to="/admin">Администрации</NavLink>
        </nav>

        <div className="cp-site-header__actions">
          <Link
            className="cp-site-header__account"
            to={isAuthenticated ? "/account" : "/login"}
          >
            {isAuthenticated ? "Личный кабинет" : "Войти"}
          </Link>

          <Link className="cp-site-header__report" to="/report">
            Сообщить о проблеме <span>↗</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
