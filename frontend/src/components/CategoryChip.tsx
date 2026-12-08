import type { CSSProperties } from 'react';
import { CAT_RU } from '../format';
import type { CategoryId } from '../types';

export function CategoryChip({ category }: { category: CategoryId }) {
  return (
    <span className="cat-chip" style={{ '--c': `var(--c-${category})` } as CSSProperties}>
      <i />
      {CAT_RU[category] ?? category}
    </span>
  );
}
