import type { CSSProperties } from "react";

import { CAT_ORDER, CAT_RU, fmt } from "../format";
import type { ByCategory, CategoryId } from "../types";

interface Props {
  byCategory: ByCategory;
  total: number;
  active: CategoryId | null;
  onSelect: (category: CategoryId | null) => void;
}

const CATEGORY_ICONS: Record<CategoryId, string> = {
  roads: "🚧",
  lighting: "💡",
  waste: "♻️",
  heating: "🔥",
  other: "📌",
};

const CATEGORY_DESCRIPTIONS: Record<CategoryId, string> = {
  roads: "Дороги и тротуары",
  lighting: "Освещение улиц",
  waste: "Мусор и чистота",
  heating: "Отопление и тепло",
  other: "Другие проблемы",
};

export function CategoryList({ byCategory, total, active, onSelect }: Props) {
  const cats: CategoryId[] =
    byCategory.other > 0 ? [...CAT_ORDER, "other"] : CAT_ORDER;

  return (
    <div className="category-dashboard">
      <div className="category-dashboard-header">
        <div>
          <div className="category-dashboard-title">Категории обращений</div>
          <div className="category-dashboard-description">
            Распределение проблем по направлениям
          </div>
        </div>

        <span className="category-dashboard-total">{fmt(total)}</span>
      </div>

      <button
        type="button"
        className={`category-all ${active === null ? "selected" : ""}`}
        onClick={() => onSelect(null)}
        aria-pressed={active === null}
      >
        <span className="category-all-icon">▦</span>
        <span>
          <strong>Все обращения</strong>
          <small>Показать все категории</small>
        </span>
        <span className="category-all-count">{fmt(total)}</span>
      </button>

      <div className="category-items">
        {cats.map((category) => {
          const count = byCategory[category];
          const percentage = total > 0 ? Math.round((count / total) * 100) : 0;

          const selected = active === category;

          return (
            <button
              key={category}
              type="button"
              className={`category-item ${selected ? "selected" : ""}`}
              aria-pressed={selected}
              onClick={() => onSelect(selected ? null : category)}
              style={
                {
                  "--category-color": `var(--c-${category})`,
                  "--category-width": `${percentage}%`,
                } as CSSProperties
              }
            >
              <span className="category-item-icon">
                {CATEGORY_ICONS[category]}
              </span>

              <span className="category-item-content">
                <span className="category-item-top">
                  <strong>{CAT_RU[category]}</strong>
                  <span className="category-item-percent">{percentage}%</span>
                </span>

                <span className="category-item-description">
                  {CATEGORY_DESCRIPTIONS[category]}
                </span>

                <span className="category-progress">
                  <span />
                </span>
              </span>

              <span className="category-item-count">{fmt(count)}</span>
            </button>
          );
        })}
      </div>

      <div className="category-dashboard-footer">
        <span className="category-footer-dot" />
        Нажмите на категорию, чтобы отфильтровать данные
      </div>
    </div>
  );
}
