import type { CSSProperties } from 'react';
import { CAT_ORDER, CAT_RU, fmt } from '../format';
import type { ByCategory, CategoryId } from '../types';

interface Props {
  byCategory: ByCategory;
  total: number;
  active: CategoryId | null;
  onSelect: (category: CategoryId | null) => void;
}

/** Счётчики по категориям. Клик по категории фильтрует карту, инциденты и ленту. */
export function CategoryList({ byCategory, total, active, onSelect }: Props) {
  const cats: CategoryId[] = byCategory.other ? [...CAT_ORDER, 'other'] : CAT_ORDER;
  const max = Math.max(1, ...cats.map((c) => byCategory[c]));

  return (
    <>
      <div className="cats">
        {cats.map((c) => (
          <button
            key={c}
            type="button"
            className="cat"
            aria-pressed={active === c}
            style={{ '--c': `var(--c-${c})`, '--w': `${(byCategory[c] / max) * 100}%` } as CSSProperties}
            onClick={() => onSelect(active === c ? null : c)}
          >
            <span className="nm">
              <span className="sw" />
              {CAT_RU[c]}
            </span>
            <span className="n">{fmt(byCategory[c])}</span>
            <span className="bar">
              <b />
            </span>
          </button>
        ))}
      </div>
      <div className="total">
        <span>Всего обращений</span>
        <span className="mono">{fmt(total)}</span>
      </div>
    </>
  );
}
