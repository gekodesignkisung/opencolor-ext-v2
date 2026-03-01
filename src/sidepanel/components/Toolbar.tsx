import React, { useEffect } from 'react';
import { useColorStore } from '../store/colorStore';
import type { ColorSource } from '../../shared/types';

export type CategoryFilter = ColorSource | '' | 'modified' | 'dev-only';

const CATEGORIES: { value: CategoryFilter; label: string }[] = [
  { value: '',           label: 'All Category' },
  { value: 'modified',   label: 'Modified' },
  { value: 'css-var',    label: 'CSS Variables' },
  { value: 'tailwind',   label: 'Tailwind' },
  { value: 'inline',     label: 'Inline Style' },
  { value: 'stylesheet', label: 'Stylesheet' },
  { value: 'dev-only',   label: 'Token' },
];

interface Props {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  category: CategoryFilter;
  onCategoryChange: (c: CategoryFilter) => void;
}

export default function Toolbar({ searchQuery, onSearchChange, category, onCategoryChange }: Props) {
  const { colors } = useColorStore();

  const availableCategories = CATEGORIES.filter(({ value }) => {
    if (value === '') return true;
    if (value === 'modified') return colors.some(c => c.hex !== c.initialHex);
    if (value === 'dev-only') return colors.some(c => c.devOnly);
    return colors.some(c => (c.sources[0] ?? 'stylesheet') === value);
  });

  useEffect(() => {
    if (category !== '' && !availableCategories.some(c => c.value === category)) {
      onCategoryChange('');
    }
  }, [availableCategories, category, onCategoryChange]);

  return (
    <div className="shrink-0 flex items-end gap-3 px-5 py-4 bg-white">
      {/* Search */}
      <div className="flex-1 h-8 bg-[#eeeeee] flex items-center pl-2 pr-1 min-w-0 rounded-[4px]">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search"
          className="w-full bg-transparent text-[#666] text-[12px] font-medium placeholder-[#888] outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => onSearchChange('')}
            className="shrink-0 text-[#999] hover:text-[#555] ml-1"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        )}
      </div>
      {/* Category */}
      <div className="relative shrink-0">
        <select
          value={category}
          onChange={(e) => onCategoryChange(e.target.value as CategoryFilter)}
          aria-label="Category filter"
          className="appearance-none h-8 w-[132px] bg-[#eeeeee] text-[#222] text-[12px] font-medium pl-2 pr-6 outline-none cursor-pointer rounded-[4px] border-0"
        >
          {availableCategories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.value === '' ? `Total: ${colors.length}` : c.label}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2">
          <img src="icon-bullet-dn.svg" alt="" width={14} height={14} />
        </span>
      </div>
    </div>
  );
}
