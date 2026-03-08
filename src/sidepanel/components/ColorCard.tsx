import React, { useState, useRef, useCallback, useEffect } from 'react';
import type { ColorEntry, ColorSource } from '../../shared/types';
import { useColorStore } from '../store/colorStore';
import ColorPickerPopup from './ColorPickerPopup';
import { t } from '../../i18n';

interface Props {
  entry: ColorEntry;
}

const USAGE_LABEL: Record<string, string> = {
  background: 'BG',
  text: 'TXT',
  border: 'BD',
  other: 'ETC',
};

// #f3f3f3(243,243,243) 보다 밝은지 여부
function isLighterThan(hex: string, threshold = 243): boolean {
  const c = hex.replace('#', '');
  if (c.length !== 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return r >= threshold && g >= threshold && b >= threshold;
}

// 소스별 배지 스타일 (피그마 디자인)
const SOURCE_BADGE: Record<ColorSource, { label: string; bg: string }> = {
  'css-var':    { label: 'VAR', bg: '#b8fbc2' },
  'tailwind':   { label: 'TW',  bg: '#b4e0ff' },
  'inline':     { label: 'INL', bg: '#ffd6aa' },
  'stylesheet': { label: 'CSS', bg: '#e2d5ff' },
};

function sendToContent(message: object) {
  chrome.runtime.sendMessage(message);
}

export default function ColorCard({ entry }: Props) {
  const { pickerKey, setPickerKey, updateColorHex, pickedKeys, closePickerSignal, language } = useColorStore();
  const [showPicker, setShowPicker] = useState(false);
  const [editingHex, setEditingHex] = useState(false);
  const [hexInput, setHexInput] = useState(entry.hex);
  // 피커 드래그 중 임시 색상 (store는 닫힐 때만 업데이트 → 키 변경 방지)
  const [localHex, setLocalHex] = useState(entry.hex);
  const [flashActive, setFlashActive] = useState(false);
  const originalHexRef = useRef(entry.hex); // 피커 열 때의 원본 hex
  const inputRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // pick 모드에서 클릭한 요소의 색상 그룹에 포함 여부
  const isPicked = pickedKeys.includes(entry.key);

  // 언마운트 시 flash 타이머 정리
  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  function handleInfoAreaClick() {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    sendToContent({ type: 'HIGHLIGHT_COLOR', hex: entry.hex });
    setFlashActive(true);
    flashTimerRef.current = setTimeout(() => {
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
      setFlashActive(false);
      flashTimerRef.current = null;
    }, 2500);
  }

  // pick mode에서 객체 클릭 시 자동으로 피커 오픈
  useEffect(() => {
    if (pickerKey === entry.key) {
      originalHexRef.current = entry.hex;
      setLocalHex(entry.hex);
      setShowPicker(true);
      setPickerKey(null); // 소비 후 초기화
    }
  }, [pickerKey, entry.key, entry.hex, setPickerKey]);

  // 페이지 피커가 열릴 때 카드 피커 닫기
  const closePickerSignalRef = useRef(closePickerSignal);
  useEffect(() => {
    if (closePickerSignal !== closePickerSignalRef.current) {
      closePickerSignalRef.current = closePickerSignal;
      setShowPicker(false);
    }
  }, [closePickerSignal]);

  // 수정 여부 (initialHex와 현재값이 다를 때)
  const isModified = entry.initialHex !== entry.hex;

  function handleReset(e: React.MouseEvent) {
    e.stopPropagation();
    if (!isModified) return;
    sendToContent({ type: 'REPLACE_COLOR', from: entry.hex, to: entry.initialHex });
    updateColorHex(entry.hex, entry.initialHex);
    setLocalHex(entry.initialHex);
  }

  function handleColorBoxClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (!showPicker) {
      // 피커 열기: 원본 hex 기록 + 페이지 피커 닫기
      originalHexRef.current = entry.hex;
      setLocalHex(entry.hex);
      sendToContent({ type: 'HIDE_PAGE_PICKER' });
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

  // 피커 취소: 원본 hex로 되돌리고 store는 건드리지 않음
  function handlePickerCancel() {
    if (localHex !== entry.hex) {
      sendToContent({ type: 'REPLACE_COLOR', from: localHex, to: entry.hex });
      setLocalHex(entry.hex);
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
      data-card-key={entry.key}
      className="relative flex items-stretch min-h-[60px] transition-all"
    >
      {/* 60x60 full circle 컬러 박스 */}
      <div className="relative shrink-0 w-[60px] flex items-start justify-center" style={{ '--cl-color': localHex } as React.CSSProperties}>
        <button
          type="button"
          onClick={handleColorBoxClick}
          title={t(language,'open_picker')}
          className="cl-color-box w-[60px] h-[60px] rounded-tl-[20px] rounded-tr-[100px] rounded-br-[20px] rounded-bl-[20px] block"
          style={isLighterThan(localHex) ? { boxShadow: 'inset 0 0 0 1px #ddd' } : undefined}
        />
        {isModified && (
          <span className="absolute top-0 right-0 w-2 h-2 rounded-full bg-[#ccc]" title={t(language,'modified')} />
        )}
        {showPicker && (
          <>
            <div
              className="fixed inset-0 bg-black/30 z-40"
              onClick={handlePickerCancel}
            />
            <ColorPickerPopup
              color={localHex}
              onChange={handlePickerChange}
              onClose={handlePickerClose}
              onCancel={handlePickerCancel}
            />
          </>
        )}
      </div>

      {/* 정보 영역 */}
      <div
        className={`flex-1 min-w-0 px-[12px] py-2 flex flex-col justify-center gap-1 bg-white border-b cursor-pointer select-none ${
          (flashActive || isPicked) ? 'border-[#f59e0b] border-b-[1px]' : 'border-[#eeeeee]'
        }`}
        onClick={handleInfoAreaClick}
      >
        {/* 첫 줄: 이름 (cssVar / TW 클래스 / 셀렉터) */}
        <div className="overflow-hidden leading-[110%] -mt-[4px]">
          {metaTags.length > 0 ? (
            <span
              className="font-semibold text-[12px] text-[#333] truncate block"
              title={metaTags.join('  ')}
            >
              {metaTags.join('  ')}
            </span>
          ) : (
            <span className="font-semibold text-[12px] text-[#333] leading-[110%]">{entry.hex.toUpperCase()}</span>
          )}
        </div>

        {/* 둘째 줄: HEX + 배지들 */}
        <div className="flex items-center justify-between gap-1 mt-[4px]">
          {/* HEX 값 + 되돌리기 버튼 */}
          <div className="flex items-center gap-1">
          {editingHex ? (
            <input
              id={`hex-input-${entry.key}`}
              ref={inputRef}
              value={hexInput}
              onChange={(e) => setHexInput(e.target.value)}
              onBlur={handleHexSubmit}
              onKeyDown={handleHexKeyDown}
              onClick={(e) => e.stopPropagation()}
              placeholder="#000000"
              className="w-24 bg-[#f3f4f6] text-[#333] font-mono text-[12px] uppercase px-1.5 py-0.5 border border-[#4b6bfb] outline-none"
              maxLength={7}
            />
          ) : (
            <button
              type="button"
              onClick={handleHexClick}
              title="색상 편집"
              className="font-medium text-[12px] text-[#666] hover:text-[#333] transition-colors uppercase"
            >
              {localHex}
            </button>
          )}
          {isModified && (
            <button
              type="button"
              onClick={handleReset}
              title={`${t(language,'revert_original')} (${entry.initialHex})`}
              className="text-[#aaa] hover:text-[#e74c3c] transition-colors"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M3 7h10a6 6 0 0 1 0 12H7" />
                <path d="M3 7l4-4M3 7l4 4" />
              </svg>
            </button>
          )}
          </div>

          {/* 배지 그룹 */}
          <div className="flex items-center gap-1 shrink-0">

            {/* 사용 횟수 (border만) — 가장 왼쪽 */}
            <span className="text-[10px] font-medium px-1 py-[1px] rounded-[3px] border border-[#ccc] text-[#333]">
              {entry.count}
            </span>

            {/* 사용 유형 배지 */}
            {entry.usageTypes.map((t) => (
              <span
                key={t}
                className="text-[10px] font-medium px-1 py-[1px] rounded-[3px] bg-[#f3f4f6] border border-[#ccc] text-[#333]"
              >
                {USAGE_LABEL[t]}
              </span>
            ))}

            {/* 소스 배지 — 가장 오른쪽 */}
            {entry.devOnly ? (
              <span
                className="text-[10px] font-medium px-1 py-[2px] rounded-[3px] text-white bg-[#999]"
                title="CSS Token (여기서 사용되지 않음)"
              >
                Token
              </span>
            ) : (
              <span
                className="text-[10px] font-medium px-1 py-[2px] rounded-[3px] text-[#333]"
                style={{ backgroundColor: badge.bg }}
              >
                {badge.label}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
