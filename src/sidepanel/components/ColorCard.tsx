import React, { useState, useRef, useCallback, useEffect } from 'react';
import type { ColorEntry, ColorSource } from '../../shared/types';
import { useColorStore } from '../store/colorStore';
import ColorPickerPopup from './ColorPickerPopup';

interface Props {
  entry: ColorEntry;
}

const USAGE_LABEL: Record<string, string> = {
  background: 'BG',
  text: 'TXT',
  border: 'BD',
  other: 'ETC',
};

// 소스별 배지 스타일
const SOURCE_BADGE: Record<ColorSource, { label: string; className: string }> = {
  'css-var':    { label: 'VAR',  className: 'bg-violet-900/60 text-violet-300 border border-violet-700' },
  'tailwind':   { label: 'TW',   className: 'bg-cyan-900/60 text-cyan-300 border border-cyan-700' },
  'inline':     { label: 'INL',  className: 'bg-amber-900/60 text-amber-300 border border-amber-700' },
  'stylesheet': { label: 'CSS',  className: 'bg-neutral-800 text-neutral-400 border border-neutral-600' },
};

function sendToContent(message: object) {
  chrome.runtime.sendMessage(message);
}

export default function ColorCard({ entry }: Props) {
  const { selectedKey, setSelectedKey, updateColorHex } = useColorStore();
  const [showPicker, setShowPicker] = useState(false);
  const [editingHex, setEditingHex] = useState(false);
  const [hexInput, setHexInput] = useState(entry.hex);
  // 피커 드래그 중 임시 색상 (store는 닫힐 때만 업데이트 → 키 변경 방지)
  const [localHex, setLocalHex] = useState(entry.hex);
  const originalHexRef = useRef(entry.hex); // 피커 열 때의 원본 hex
  const inputRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const isSelected = selectedKey === entry.key;

  // 선택 상태가 되면 카드를 뷰포트 내로 스크롤
  useEffect(() => {
    if (isSelected) {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [isSelected]);

  // 카드 클릭 시 항상 하이라이트 토글
  function handleCardClick() {
    if (isSelected) {
      setSelectedKey(null);
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
    } else {
      setSelectedKey(entry.key);
      sendToContent({ type: 'HIGHLIGHT_COLOR', hex: entry.hex });
    }
  }

  function handleColorBoxClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (!showPicker) {
      // 피커 열기: 원본 hex 기록
      originalHexRef.current = entry.hex;
      setLocalHex(entry.hex);
    }
    setShowPicker((v) => !v);
  }

  // 드래그 중: content script에만 반영, store는 건드리지 않음
  const handlePickerChange = useCallback(
    (newHex: string) => {
      setLocalHex(newHex);
      sendToContent({ type: 'REPLACE_COLOR', from: originalHexRef.current, to: newHex });
      originalHexRef.current = newHex; // 연속 변경을 위해 from도 업데이트
    },
    []
  );

  // 피커 닫힐 때: 최종 색상을 store에 반영
  function handlePickerClose() {
    if (localHex !== entry.hex) {
      updateColorHex(entry.hex, localHex);
    }
    setShowPicker(false);
  }

  function handleHexClick(e: React.MouseEvent) {
    e.stopPropagation();
    setHexInput(entry.hex);
    setEditingHex(true);
    setTimeout(() => inputRef.current?.select(), 0);
  }

  function handleHexSubmit() {
    const normalized = hexInput.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(normalized) && normalized !== entry.hex) {
      sendToContent({ type: 'REPLACE_COLOR', from: entry.hex, to: normalized });
      updateColorHex(entry.hex, normalized);
    } else {
      setHexInput(entry.hex);
    }
    setEditingHex(false);
  }

  function handleHexKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') handleHexSubmit();
    if (e.key === 'Escape') { setHexInput(entry.hex); setEditingHex(false); }
  }

  // 소스 표시: 대표 소스 하나 + 추가 클래스/변수명
  const primarySource = entry.sources[0];
  const badge = SOURCE_BADGE[primarySource];

  // 표시할 메타 태그들 (클래스명, 변수명 등)
  const metaTags: string[] = [
    ...entry.cssVarNames.slice(0, 2),
    ...entry.tailwindClasses.slice(0, 2),
    ...entry.selectorClasses.slice(0, 2),
  ].slice(0, 3);

  return (
    <div
      ref={cardRef}
      onClick={handleCardClick}
      className={`group relative flex gap-3 px-3 py-2.5 rounded-lg transition-colors ${
        isSelected
          ? 'bg-neutral-700 ring-1 ring-amber-400'
          : 'bg-neutral-900 hover:bg-neutral-800'
      } cursor-pointer`}
    >
      {/* 색상 박스 - localHex로 실시간 색상 반영 */}
      <div
        className="relative flex-shrink-0"
        style={{ '--cl-color': localHex } as React.CSSProperties}
      >
        <button
          type="button"
          onClick={handleColorBoxClick}
          title="색상 피커 열기"
          className="cl-color-box w-10 h-10 rounded-lg border border-white/10 shadow hover:scale-105 transition-transform"
        />
        {showPicker && (
          <ColorPickerPopup
            color={localHex}
            onChange={handlePickerChange}
            onClose={handlePickerClose}
          />
        )}
      </div>

      {/* 색상 정보 */}
      <div className="flex-1 min-w-0">
        {/* 첫 줄: HEX + 소스 배지 + 사용 유형 */}
        <div className="flex items-center gap-2">
          {editingHex ? (
            <>
              <label htmlFor={`hex-input-${entry.key}`} className="sr-only">HEX 색상값 입력</label>
              <input
                id={`hex-input-${entry.key}`}
                ref={inputRef}
                value={hexInput}
                onChange={(e) => setHexInput(e.target.value)}
                onBlur={handleHexSubmit}
                onKeyDown={handleHexKeyDown}
                onClick={(e) => e.stopPropagation()}
                placeholder="#000000"
                className="w-24 bg-neutral-800 text-white font-mono text-sm uppercase px-1.5 py-0.5 rounded border border-indigo-500 outline-none"
                maxLength={7}
              />
            </>
          ) : (
            <button
              type="button"
              onClick={handleHexClick}
              title="HEX 직접 입력"
              className="font-mono text-sm uppercase text-white hover:text-indigo-300 transition-colors"
            >
              {localHex}
            </button>
          )}

          {/* 소스 배지 */}
          <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold tracking-wide ${badge.className}`}>
            {badge.label}
          </span>

          {/* 사용 유형 배지 */}
          <span className="text-[10px] px-1 py-0.5 rounded bg-neutral-800/60 text-neutral-400">
            {USAGE_LABEL[entry.usageType]}
          </span>

          {/* 불투명도 */}
          {entry.opacity !== undefined && entry.opacity < 1 && (
            <span className="text-[10px] text-neutral-500">
              {Math.round(entry.opacity * 100)}%
            </span>
          )}

          {/* 사용 횟수 */}
          <span className="ml-auto text-[10px] text-neutral-600">{entry.count}곳</span>
        </div>

        {/* 두 번째 줄: 클래스명 / 변수명 태그 */}
        {metaTags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {metaTags.map((tag) => (
              <span
                key={tag}
                className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-400 truncate max-w-[120px]"
                title={tag}
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
