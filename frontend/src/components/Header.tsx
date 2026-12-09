import { Link, NavLink } from "react-router-dom";

interface Props {
  isAuthenticated: boolean;
}

export function Header({ isAuthenticated }: Props) {
  return (
    <header className="top">
      <Link className="brand" to="/" aria-label="CityPulse AI, главная">
        <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect
            x="1"
            y="1"
            width="26"
            height="26"
            rx="7"
            className="brand-box"
            strokeWidth="1.6"
          />
          <path
            d="M4 15h5l2.5-7 4 13 2.5-6H24"
            className="brand-line"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        CityPulse AI
      </Link>

      <nav className="nav" aria-label="Разделы">
        <NavLink to="/" end>
          Жителям
        </NavLink>

        <NavLink to="/admin">Администрации</NavLink>

        {isAuthenticated ? (
          <NavLink to="/account">Личный кабинет</NavLink>
        ) : (
          <NavLink to="/login">Войти</NavLink>
        )}
      </nav>
    </header>
  );
}
