import React, { useEffect, useCallback, useState, useRef } from 'react';
import { useColorStore } from './store/colorStore';
import Toolbar from './components/Toolbar';
import type { CategoryFilter } from './components/Toolbar';
import ColorCard from './components/ColorCard';
import type { ColorEntry, ColorSource, UsageType } from '../shared/types';
import type { MessageFromContent } from '../shared/messages';

// 타임아웃 포함 메시지 전송 (promise가 영원히 pending 되는 것을 방지)
function sendToContent(message: object, timeoutMs = 30000): Promise<any> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    chrome.runtime.sendMessage(message, (response) => {
      clearTimeout(timer);
      // chrome.runtime.lastError 자동 소비 (콘솔 오류 방지)
      void chrome.runtime.lastError;
      resolve(response ?? null);
    });
  });
}

// 다크모드 컨버터: hex 입력 시 HSL 명도 반전 기반으로 다크 컴러 생성
function generateDarkColor(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/i.test(hex)) return hex;
  const r = parseInt(hex.slice(1,3),16)/255;
  const g = parseInt(hex.slice(3,5),16)/255;
  const b = parseInt(hex.slice(5,7),16)/255;
  const max = Math.max(r,g,b), min = Math.min(r,g,b);
  const l = (max+min)/2;
  const d = max-min;
  let h = 0, s = 0;
  if (d !== 0) {
    s = l > 0.5 ? d/(2-max-min) : d/(max+min);
    if (max === r) h = ((g-b)/d + (g<b?6:0))/6;
    else if (max === g) h = ((b-r)/d+2)/6;
    else h = ((r-g)/d+4)/6;
  }
  const hDeg = Math.round(h*360);
  const sPct = Math.round(s*100);
  const lPct = Math.round(l*100);
  let newL: number;
  if (lPct >= 60)      newL = Math.max(8,  Math.min(40, 90 - lPct));  // 라이트 → 다크
  else if (lPct <= 35) newL = Math.max(55, Math.min(92, 110 - lPct)); // 다크 → 라이트
  else                 newL = 100 - lPct;                              // 미드 → 플립
  // HSL → Hex
  const sl = sPct/100, ll = newL/100;
  const k = (n: number) => (n + hDeg/30) % 12;
  const a = sl * Math.min(ll, 1-ll);
  const f = (n: number) => Math.round((ll - a*Math.max(-1,Math.min(k(n)-3,Math.min(9-k(n),1))))*255);
  return '#'+[f(0),f(8),f(4)].map(v=>v.toString(16).padStart(2,'0')).join('');
}

// 그룹 메타데이터
const GROUP_META: Record<ColorSource, { label: string }> = {
  'css-var':    { label: 'CSS Variables' },
  'tailwind':   { label: 'Tailwind' },
  'inline':     { label: 'Inline Style' },
  'stylesheet': { label: 'Stylesheet' },
};

const GROUP_ORDER: ColorSource[] = ['css-var', 'tailwind', 'inline', 'stylesheet'];

function groupColors(colors: ColorEntry[]): Map<ColorSource, ColorEntry[]> {
  const groups = new Map<ColorSource, ColorEntry[]>(
    GROUP_ORDER.map((s) => [s, []])
  );
  colors.forEach((entry) => {
    const primary = entry.sources[0] ?? 'stylesheet';
    groups.get(primary)!.push(entry);
  });
  return groups;
}

function CollapsibleGroup({ source, count, children }: { source: ColorSource; count: number; children: React.ReactNode }) {
  const meta = GROUP_META[source];
  const [collapsed, setCollapsed] = React.useState(false);
  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="flex items-center gap-1.5 h-10 w-full text-left select-none"
      >
        <svg
          width="14" height="14" viewBox="0 0 14 14" fill="none"
          className={`shrink-0 transition-transform duration-150 ${collapsed ? '-rotate-90' : ''}`}
        >
          <path d="M3 5L7 9L11 5" stroke="#888" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <span className="font-semibold text-[14px] text-[#222]">{meta.label}</span>
        <span className="text-[13px] text-[#777]">({count})</span>
      </button>
      {!collapsed && <div className="flex flex-col gap-2.5">{children}</div>}
    </div>
  );
}

type ErrorType = 'unsupported_page' | 'timeout' | 'unknown' | null;

const ERROR_MSG: Record<NonNullable<ErrorType>, { title: string; desc: string }> = {
  unsupported_page: {
    title: 'Unsupported Page',
    desc: 'Colors cannot be extracted from\nchrome:// or chrome-extension:// pages.',
  },
  timeout: {
    title: 'Request Timed Out',
    desc: 'Please refresh the tab (F5)\nand try extracting again.',
  },
  unknown: {
    title: 'Extraction Failed',
    desc: 'Please refresh the tab (F5)\nand try extracting again.',
  },
};

const USAGE_PRIORITY: UsageType[] = ['background', 'text', 'border', 'other'];

export default function App() {
  const { colors, setColors, setLoading, isLoading, setSelectedKey, selectedKey, mode, setMode, updateColorHex, setPickedKeys, isDarkMode, setIsDarkMode, resetAllToInitial } = useColorStore();
  const [error, setError] = useState<ErrorType>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('');
  const [showPickToast, setShowPickToast] = useState(false);
  const [pickToastVisible, setPickToastVisible] = useState(false);
  const pickToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showDarkToast, setShowDarkToast] = useState(false);
  const [darkToastVisible, setDarkToastVisible] = useState(false);

  const handlePickActivate = useCallback(() => {
    if (pickToastTimerRef.current) clearTimeout(pickToastTimerRef.current);
    setShowPickToast(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setPickToastVisible(true)));
    pickToastTimerRef.current = setTimeout(() => {
      setPickToastVisible(false);
      setTimeout(() => setShowPickToast(false), 300);
    }, 3000);
  }, []);

  const handleDarkModeToggle = useCallback(async () => {
    if (isDarkMode) {
      // 다크모드 해제: 펜이지 상태 리셋 후 스토어 동기화
      await sendToContent({ type: 'RESET_ALL' }, 5000);
      resetAllToInitial();
      setIsDarkMode(false);
    } else {
      // 다크모드 활성화: 현재 컨잘 기준 다크 컴러 생성후 일괄 적용
      if (colors.length === 0) {
        // 색상이 도출되지 않은 경우 먼저 스캔
        return;
      }
      const pairs = colors
        .map(c => ({ from: c.hex, to: generateDarkColor(c.hex) }))
        .filter(p => p.from !== p.to);
      if (pairs.length === 0) return;
      await sendToContent({ type: 'REPLACE_COLORS_BATCH', pairs }, 10000);
      // 스토어 동기화
      for (const { from, to } of pairs) {
        updateColorHex(from, to);
      }
      setIsDarkMode(true);
      // 토스트 표시
      setShowDarkToast(true);
      requestAnimationFrame(() => requestAnimationFrame(() => setDarkToastVisible(true)));
      setTimeout(() => {
        setDarkToastVisible(false);
        setTimeout(() => setShowDarkToast(false), 300);
      }, 3000);
    }
  }, [isDarkMode, colors, updateColorHex, setIsDarkMode, resetAllToInitial]);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  // 메시지 핸들러에서 최신 colors/mode에 접근하기 위한 ref
  const colorsRef = useRef<ColorEntry[]>(colors);
  const modeRef = useRef<typeof mode>(mode);
  useEffect(() => { colorsRef.current = colors; }, [colors]);
  useEffect(() => { modeRef.current = mode; }, [mode]);

  // selectedKey는 hex 자체 (하이라이트 및 하단 바 표시용)
  const selectedHex = selectedKey ?? null;

  // JSON 다운로드
  const handleDownload = useCallback(() => {
    const data = colors.map(c => ({
      hex: c.hex,
      initialHex: c.initialHex,
      sources: c.sources,
      cssVarNames: c.cssVarNames,
      tailwindClasses: c.tailwindClasses,
      selectorClasses: c.selectorClasses,
      usageTypes: c.usageTypes,
      count: c.usages.length,
    }));
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'opencolor-export.json';
    a.click();
    URL.revokeObjectURL(url);
  }, [colors]);

  // Reset: 페이지 새로고침 + store 초기화
  const handleReset = useCallback(() => {
    // pick 모드 UI 해제
    if (modeRef.current === 'pick') {
      setMode('view');
    }
    // store 초기화
    setColors([]);
    setSelectedKey(null);
    // 페이지 새로고침
    sendToContent({ type: 'RELOAD_TAB' });
  }, [setMode, setColors, setSelectedKey]);

  // 검색 + 카테고리 필터링
  function filterColors(list: ColorEntry[]): ColorEntry[] {
    return list.filter((entry) => {
      if (categoryFilter === 'modified') return entry.hex !== entry.initialHex;
      if (categoryFilter && (entry.sources[0] ?? 'stylesheet') !== categoryFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          entry.hex.toLowerCase().includes(q) ||
          entry.cssVarNames.some((n) => n.toLowerCase().includes(q)) ||
          entry.tailwindClasses.some((c) => c.toLowerCase().includes(q)) ||
          entry.selectorClasses.some((c) => c.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }

  const extractColors = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSelectedKey(null);
    try {
      let res = null;

      // 콘텐츠 스크립트가 페이지 전체를 스크롤한 뒤 색상을 추출합니다.
      // 스크롤 중 추가 렌더링이 발생할 수 있으므로 타임아웃을 30초로 설정했습니다.
      res = await sendToContent({ type: 'EXTRACT_COLORS' });

      if (res === null) {
        setError('timeout');
      } else if (res?.error === 'unsupported_page') {
        setError('unsupported_page');
      } else if (res?.error) {
        setError('unknown');
      } else if (res?.colors) {
        setColors(res.colors);
      } else {
        setError('unknown');
      }
    } catch {
      setError('unknown');
    } finally {
      setLoading(false);
    }
  }, [setColors, setLoading, setSelectedKey]);

  // Side Panel이 닫힐 때 background가 pick mode를 해제할 수 있도록 포트 연결 유지
  // Chrome은 페이지 언로드 시 포트를 자동으로 끊고, background의 onDisconnect가 발화함
  useEffect(() => {
    const port = chrome.runtime.connect({ name: 'sidepanel' });
    return () => port.disconnect();
  }, []);

  useEffect(() => {
    extractColors();

    function handleMessage(message: MessageFromContent) {
      // 페이지 피커에서 색상 최종 확정 → 스토어 동기화
      if (message.type === 'COLOR_CHANGED') {
        updateColorHex(message.from, message.to);
        return;
      }
      if (message.type !== 'ELEMENT_PICKED') return;
      const current = colorsRef.current;

      // 범위 내 색상만 대상으로 매칭 (SPA re-render로 data-colorlens-id가 없으면 빈 set)
      const scope = new Set(message.subtreeIds);
      const scoped = current.filter((c) =>
        c.usages.some((u) => scope.has(u.elementId))
      );

      // scope가 비어있어도 hexList 기반으로 전체에서 매칭 시도 (SPA re-render 대응)
      const searchIn = scoped.length > 0 ? scoped : current;

      // 1순위: elementId로 직접 매칭
      if (message.elementId) {
        const matched = searchIn.filter((c) =>
          c.usages.some((u) => u.elementId === message.elementId)
        );
        if (matched.length > 0) {
          const sorted = [...matched].sort((a, b) =>
            USAGE_PRIORITY.indexOf(a.usageTypes[0]) - USAGE_PRIORITY.indexOf(b.usageTypes[0])
          );
          setSelectedKey(sorted[0].key);
          return;
        }
      }

      // 2순위: hexList로 매칭 (우선순위 순, 대소문자 무시)
      for (const hex of message.hexList) {
        const normalizedHex = hex.toLowerCase();
        const matched = searchIn.filter((c) => c.hex.toLowerCase() === normalizedHex);
        if (matched.length > 0) {
          const sorted = [...matched].sort((a, b) =>
            USAGE_PRIORITY.indexOf(a.usageTypes[0]) - USAGE_PRIORITY.indexOf(b.usageTypes[0])
          );
          setSelectedKey(sorted[0].key);
          return;
        }
      }
    }
    chrome.runtime.onMessage.addListener(handleMessage);
    return () => chrome.runtime.onMessage.removeListener(handleMessage);
  }, [extractColors, setSelectedKey, updateColorHex]);

  // pick 모드: content script가 storage.local에 기록한 전체 hex 목록으로 모든 카드 하이라이트
  useEffect(() => {
    function onStorageChanged(
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) {
      if (area !== 'local') return;
      const change = changes.ocPicked;
      if (!change?.newValue) return;

      const { hexList } = change.newValue as { hexList: string[]; ts: number };
      if (!hexList?.length) return;

      function applyPicked(colors: ColorEntry[]) {
        const hexSet = new Set(hexList.map((h) => h.toLowerCase()));
        const matched = colors.filter((c) => hexSet.has(c.hex.toLowerCase()));
        if (matched.length === 0) return false;

        const sorted = [...matched].sort((a, b) =>
          USAGE_PRIORITY.indexOf(a.usageTypes[0]) - USAGE_PRIORITY.indexOf(b.usageTypes[0])
        );
        setPickedKeys(sorted.map((c) => c.key));

        // 첫 번째 일치 카드로 스크롤
        const firstKey = sorted[0].key;
        setTimeout(() => {
          const card = scrollContainerRef.current?.querySelector(
            `[data-card-key="${firstKey}"]`
          ) as HTMLElement | null;
          card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 50);
        return true;
      }

      if (!applyPicked(colorsRef.current)) {
        extractColors().then(() => applyPicked(colorsRef.current));
      }
    }
    chrome.storage.onChanged.addListener(onStorageChanged);
    return () => chrome.storage.onChanged.removeListener(onStorageChanged);
  }, [setPickedKeys, extractColors]);

  // selectedKey 변경 시 해당 카드로 스크롤 (pickedKeys 스크롤과 충돌 방지 위해 pickedKeys에 없는 경우만)
  useEffect(() => {
    if (!selectedKey || !scrollContainerRef.current) return;
    const card = scrollContainerRef.current.querySelector(
      `[data-card-key="${selectedKey}"]`
    ) as HTMLElement | null;
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [selectedKey]);

  // 선택 4초 후 자동 해제 — pick mode 중에는 비활성화 (직접 다른 요소를 클릭해야 해제)
  useEffect(() => {
    if (!selectedKey) return;
    if (modeRef.current === 'pick') return;
    const timer = setTimeout(() => {
      setSelectedKey(null);
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
    }, 4000);
    return () => clearTimeout(timer);
  }, [selectedKey, setSelectedKey]);

  function renderBody() {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center h-40 gap-2 text-[#888] text-sm">
          <div className="w-5 h-5 border-2 border-[#ccc] border-t-[#808085] rounded-full animate-spin" />
          Extracting...
        </div>
      );
    }

    if (error) {
      const { title, desc } = ERROR_MSG[error];
      return (
        <div className="flex flex-col items-center justify-center h-40 gap-3 px-4 text-center">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="1.5">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
          <div>
            <p className="text-sm font-medium text-[#333]">{title}</p>
            <p className="text-xs text-[#888] mt-1 whitespace-pre-line">{desc}</p>
          </div>
          {error !== 'unsupported_page' && (
            <button
              type="button"
              onClick={extractColors}
              className="text-xs px-3 py-1.5 bg-white shadow-[0px_3px_6px_rgba(0,0,0,0.1)] text-[#666] transition-colors hover:bg-gray-50"
            >
              Retry
            </button>
          )}
        </div>
      );
    }

    if (colors.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center h-full">
          <button
            type="button"
            onClick={extractColors}
            className="flex items-center gap-[10px] h-[48px] px-[30px] rounded-[30px] bg-[#0054DC] hover:bg-[#0048C0] transition-colors"
            style={{ minWidth: '196px' }}
          >
            <img src="icon-scan.svg" width={32} height={32} alt="" />
            <span className="text-white text-[18px] font-medium whitespace-nowrap">Scan colors</span>
          </button>
        </div>
      );
    }

    const filtered = filterColors(colors);
    const filteredGroups = groupColors(filtered);
    const visibleGroups = GROUP_ORDER.filter((s) => (filteredGroups.get(s)?.length ?? 0) > 0);

    if (visibleGroups.length === 0) {
      return (
        <div className="flex items-center justify-center h-32 text-[#aaa] text-sm">
          No results found
        </div>
      );
    }

    return visibleGroups.map((source) => {
      const entries = filteredGroups.get(source)!;
      return (
        <CollapsibleGroup key={source} source={source} count={entries.length}>
          {entries.map((entry) => (
            <ColorCard key={entry.key} entry={entry} />
          ))}
        </CollapsibleGroup>
      );
    });
  }

  return (
    <div className="flex flex-col h-screen bg-[#f2f2f5]">
      {/* Pick Mode Toast */}
      {showPickToast && (
        <div
          className="fixed inset-0 flex justify-center items-center z-50 pointer-events-none"
          style={{ transition: 'opacity 0.3s', opacity: pickToastVisible ? 1 : 0 }}
        >
          <div className="bg-[#1a1a1a]/90 text-white text-[13px] font-medium px-5 py-3 rounded-2xl shadow-xl max-w-[240px] text-center leading-snug">
            Inspect and edit colors of objects selected on this page.
          </div>
        </div>
      )}
      {/* Dark Mode Toast */}
      {showDarkToast && (
        <div
          className="fixed inset-0 flex justify-center items-center z-50 pointer-events-none"
          style={{ transition: 'opacity 0.3s', opacity: darkToastVisible ? 1 : 0 }}
        >
          <div className="bg-[#1a1a1a]/90 text-white text-[13px] font-medium px-5 py-3 rounded-2xl shadow-xl max-w-[240px] text-center leading-snug">
            Dark mode colors applied.
          </div>
        </div>
      )}
      {/* 툴바 (로고 + 버튼 + 검색) */}
      <Toolbar
        onExtract={extractColors}
        onReset={handleReset}
        onPickActivate={handlePickActivate}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        category={categoryFilter}
        onCategoryChange={setCategoryFilter}
      />

      {/* Light / Dark 탭 바 */}
      <div className="shrink-0 bg-[#808085] flex items-end pl-3">
        {/* Light 탭 */}
        <button
          type="button"
          onClick={() => { if (isDarkMode) handleDarkModeToggle(); }}
          className={`flex items-center gap-[4px] h-[36px] px-[10px] transition-colors rounded-none ${
            !isDarkMode ? 'bg-white' : 'bg-[#606066]'
          }`}
        >
          <img
            src={!isDarkMode ? 'icon-lightmode-on.svg' : 'icon-lightmode-off.svg'}
            width={24} height={24} alt=""
          />
        </button>
        {/* Dark 탭 */}
        <button
          type="button"
          onClick={() => { if (!isDarkMode) handleDarkModeToggle(); }}
          className={`flex items-center gap-[0px] h-[36px] pl-[10px] pr-[15px] transition-colors rounded-none ${
            isDarkMode ? 'bg-white' : 'bg-[#606066]'
          }`}
        >
          <img
            src={isDarkMode ? 'icon-darkmode-on.svg' : 'icon-darkmode-off.svg'}
            width={24} height={24} alt=""
          />
          <span className={`text-[13px] font-regular whitespace-nowrap ${isDarkMode ? 'text-[#666]' : 'text-[#eeeeee]'}`}>
            {isDarkMode ? 'Darkmode' : 'Generate Darkmode'}
          </span>
        </button>
      </div>

      {/* 본문 */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto pt-3 px-3 pb-3 bg-white">
        {renderBody()}
      </div>

      {/* 선택된 색상 표시 */}
      {selectedKey && selectedHex && (
        <div className="flex items-center gap-2 px-3 py-2 border-t border-[#ddd] bg-white">
          <div
            className="w-4 h-4 cl-color-box"
            style={{ '--cl-color': selectedHex } as React.CSSProperties}
          />
          <span className="font-mono text-xs text-[#444] uppercase">{selectedHex}</span>
          <button
            type="button"
            onClick={() => { setSelectedKey(null); sendToContent({ type: 'CLEAR_HIGHLIGHT' }); }}
            className="ml-auto text-xs text-[#aaa] hover:text-[#555]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 하단 고정: Download 버튼 */}
      <div className="shrink-0 bg-[#808085] flex items-center justify-center py-[12px]">
        <button
          type="button"
          onClick={handleDownload}
          title="Download colors as JSON"
          disabled={colors.length === 0}
          className="flex items-center gap-[4px] h-[32px] pl-[6px] pr-[10px] rounded-[20px] bg-transparent text-white shadow-[0px_3px_6px_0px_rgba(0,0,0,0.1)] transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <img src="icon-download.svg" width={24} height={24} alt="" />
          <span className="text-[14px] font-normal whitespace-nowrap">Download Colors</span>
        </button>
      </div>
    </div>
  );
}
