import React, { useEffect } from 'react';
import { useColorStore } from '../store/colorStore';
import type { ColorSource } from '../../shared/types';

export type CategoryFilter = ColorSource | '' | 'modified';

function sendToContent(message: object) {
  try {
    chrome.runtime.sendMessage(message, () => { void chrome.runtime.lastError; });
  } catch (_) { /* extension context invalidated */ }
}

const CATEGORIES: { value: CategoryFilter; label: string }[] = [
  { value: '',           label: 'All Category' },
  { value: 'modified',   label: 'Modified' },
  { value: 'css-var',    label: 'CSS Variables' },
  { value: 'tailwind',   label: 'Tailwind' },
  { value: 'inline',     label: 'Inline Style' },
  { value: 'stylesheet', label: 'Stylesheet' },
];

interface Props {
  onExtract: () => void;
  onReset: () => void;
  onPickActivate?: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  category: CategoryFilter;
  onCategoryChange: (c: CategoryFilter) => void;
}

export default function Toolbar({ onExtract, onReset, onPickActivate, searchQuery, onSearchChange, category, onCategoryChange }: Props) {
  const { mode, setMode, colors } = useColorStore();
  const isPick = mode === 'pick';

  // 실제 스캔된 카드가 있는 카테고리만 표시
  const availableCategories = CATEGORIES.filter(({ value }) => {
    if (value === '') return true; // All은 항상 표시
    if (value === 'modified') return colors.some(c => c.hex !== c.initialHex);
    return colors.some(c => (c.sources[0] ?? 'stylesheet') === value);
  });

  // 현재 선택된 카테고리가 목록에서 사라지면 전체보기로 초기화
  useEffect(() => {
    if (category !== '' && !availableCategories.some(c => c.value === category)) {
      onCategoryChange('');
    }
  }, [availableCategories, category, onCategoryChange]);

  function togglePickMode() {
    if (isPick) {
      setMode('view');
      sendToContent({ type: 'DISABLE_PICK_MODE' });
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
    } else {
      setMode('pick');
      sendToContent({ type: 'ENABLE_PICK_MODE' });
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
      onPickActivate?.();
    }
  }

  return (
    <div className="bg-[#808085] shrink-0">
      {/* Row 1: 로고 + 버튼 */}
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        {/* OpenColor 로고 */}
        <div className="leading-none select-none shrink-0">
          <img src="logo-opencolor.svg" alt="OpenColor" className="h-8" />
        </div>

        {/* 버튼 그룹 */}
        <div className="flex items-center gap-1.5">
          {/* Scan */}
          <button
            type="button"
            onClick={onExtract}
            title="Extract colors from this page"
            className="flex items-center h-[30px] pl-1.5 pr-2.5 gap-0 rounded-full text-white text-[14px] font-regular hover:bg-white/10 transition-colors"
          >
            <img src="icon-scan.svg" alt="" width={24} height={24} />
            Scan
          </button>

          {/* Select / Picker */}
          <button
            type="button"
            onClick={togglePickMode}
            title="Pick and edit colors directly"
            className={`flex items-center h-[30px] pl-1.5 pr-2.5 gap-0 rounded-full text-[14px] font-regular transition-colors ${
              isPick
                ? 'text-white shadow-[inset_0_0_0_1.5px_white]'
                : 'text-white hover:bg-white/10'
            }`}
          >
            <img src="icon-picker.svg" alt="" width={24} height={24} />
            Select
          </button>

          {/* Reset */}
          <button
            type="button"
            onClick={onReset}
            title="Reset page"
            className="flex items-center h-[30px] pl-1.5 pr-2.5 gap-0 rounded-full text-white text-[14px] font-regular hover:bg-white/10 transition-colors"
          >
            <img src="icon-reset.svg" alt="" width={24} height={24} />
            Reset
          </button>

        </div>
      </div>

      {/* Row 2: 검색 + 카테고리 */}
      <div className="flex items-center gap-1.5 px-3 pb-3">
        <div className="flex-1 h-8 bg-[#ddd] flex items-center pl-2 pr-1 min-w-0 rounded-[4px]">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search"
            className="w-full bg-transparent text-[#666] text-[12px] font-medium placeholder-[#888] outline-none"
          />
          {searchQuery && (
            <button type="button" onClick={() => onSearchChange('')} className="shrink-0 text-[#999] hover:text-[#555] ml-1">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </button>
          )}
        </div>
        <div className="relative shrink-0">
          <select
            value={category}
            onChange={(e) => onCategoryChange(e.target.value as CategoryFilter)}
            className="appearance-none h-8 w-[132px] bg-[#ddd] text-[#222] text-[12px] font-medium pl-2 pr-6 outline-none cursor-pointer rounded-[4px] border-0"
          >
            {availableCategories.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2">
            <img src="icon-bullet-dn.svg" alt="" width={14} height={14} />
          </span>
        </div>
      </div>
    </div>
  );
}
