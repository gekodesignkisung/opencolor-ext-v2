import React from 'react';
import { useColorStore } from '../store/colorStore';
import type { ColorSource } from '../../shared/types';

function sendToContent(message: object) {
  chrome.runtime.sendMessage(message);
}

const CATEGORIES: { value: ColorSource | ''; label: string }[] = [
  { value: '',           label: 'Category' },
  { value: 'css-var',    label: 'CSS Variables' },
  { value: 'tailwind',   label: 'Tailwind' },
  { value: 'inline',     label: 'Inline Style' },
  { value: 'stylesheet', label: 'Stylesheet' },
];

interface Props {
  onExtract: () => void;
  onReset: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  category: ColorSource | '';
  onCategoryChange: (c: ColorSource | '') => void;
}

export default function Toolbar({ onExtract, onReset, searchQuery, onSearchChange, category, onCategoryChange }: Props) {
  const { mode, setMode } = useColorStore();
  const isPick = mode === 'pick';

  function togglePickMode() {
    if (isPick) {
      setMode('view');
      sendToContent({ type: 'DISABLE_PICK_MODE' });
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
    } else {
      setMode('pick');
      sendToContent({ type: 'ENABLE_PICK_MODE' });
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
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
            className="flex items-center gap-1 h-8 pl-[6px] pr-[10px] bg-white shadow-[0px_3px_6px_rgba(0,0,0,0.1)] text-[#666] text-[14px] font-medium hover:bg-gray-50 transition-colors"
          >
            <img src="icon-scan.svg" alt="" width={24} height={24} />
            Scan
          </button>

          {/* Picker */}
          <button
            type="button"
            onClick={togglePickMode}
            className={`flex items-center gap-1 h-8 pl-[6px] pr-[10px] shadow-[0px_3px_6px_rgba(0,0,0,0.1)] text-[14px] font-medium transition-colors ${
              isPick ? 'bg-[#4b6bfb] text-white' : 'bg-white text-[#666] hover:bg-gray-50'
            }`}
          >
            <img src="icon-picker.svg" alt="" width={24} height={24} />
            Picker
          </button>

          {/* Reset */}
          <button
            type="button"
            onClick={onReset}
            className="flex items-center h-8 px-[10px] bg-white shadow-[0px_3px_6px_rgba(0,0,0,0.1)] text-[#666] text-[14px] font-medium hover:bg-gray-50 transition-colors"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Row 2: 검색 + 카테고리 */}
      <div className="flex items-center gap-1.5 px-3 pb-3">
        <div className="flex-1 h-8 bg-[#ccccd5] flex items-center pl-2 pr-1 min-w-0">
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
            onChange={(e) => onCategoryChange(e.target.value as ColorSource | '')}
            className="appearance-none h-8 w-[132px] bg-[#ccccd5] text-[#222] text-[12px] font-medium pl-2 pr-6 outline-none cursor-pointer"
          >
            {CATEGORIES.map((c) => (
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
