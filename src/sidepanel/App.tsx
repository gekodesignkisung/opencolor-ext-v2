import React, { useEffect, useCallback, useState, useRef } from 'react';
import { useColorStore } from './store/colorStore';
import Toolbar from './components/Toolbar';
import type { CategoryFilter } from './components/Toolbar';
import ColorCard from './components/ColorCard';
import ReviewPanel from './components/ReviewPanel';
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
    title: '지원되지 않는 페이지',
    desc: '이 사이트는 컬러추출에 제약이 있습니다.\nchrome:// or chrome-extension:// pages.',
  },
  timeout: {
    title: '대기시간 초과네요',
    desc: 'F5 를 눌러서 페이지를 새로고침하고\n다시 시도해 보세요.',
  },
  unknown: {
    title: '컬러 추출이 안되네요',
    desc: 'F5 를 눌러서 페이지를 새로고침하고\n다시 시도해 보세요.',
  },
};

const USAGE_PRIORITY: UsageType[] = ['background', 'text', 'border', 'other'];

export default function App() {
  const { colors, setColors, setLoading, isLoading, setSelectedKey, selectedKey, mode, setMode, updateColorHex, setPickedKeys, isDarkMode, setIsDarkMode, resetAllToInitial, triggerClosePicker } = useColorStore();
  const [activeTab, setActiveTab] = useState<'colors' | 'review'>('colors');
  const [reviewSubTab, setReviewSubTab] = useState<'color' | 'design'>('color');
  const [currentUrl, setCurrentUrl] = useState('');
  const [error, setError] = useState<ErrorType>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [isLocalhost, setIsLocalhost] = useState(false);
  const [isDarkModeLoading, setIsDarkModeLoading] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('');
  const [colorsPendingRefresh, setColorsPendingRefresh] = useState(false);
  const [reviewPendingRefresh, setReviewPendingRefresh] = useState(false);
  const [scanDimmed, setScanDimmed] = useState(false);
  const [darkModeGenerated, setDarkModeGenerated] = useState(false);
  const lastScannedUrlRef = useRef<string>('');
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
    setIsDarkModeLoading(true);
    try {
      if (isDarkMode) {
        // 다크모드 해제: 페이지 상태 리셋 후 스토어 동기화 (darkModeGenerated는 유지)
        await sendToContent({ type: 'RESET_ALL' }, 5000);
        resetAllToInitial();
        setIsDarkMode(false);
      } else {
        // 다크모드 활성화: 현재 컬러 기준 다크 컬러 생성 후 일괄 적용
        if (colors.length === 0) return;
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
        // 최초 생성 시에만 토스트 표시
        if (!darkModeGenerated) {
          setDarkModeGenerated(true);
          setShowDarkToast(true);
          requestAnimationFrame(() => requestAnimationFrame(() => setDarkToastVisible(true)));
          setTimeout(() => {
            setDarkToastVisible(false);
            setTimeout(() => setShowDarkToast(false), 300);
          }, 3000);
        }
      }
    } finally {
      setIsDarkModeLoading(false);
    }
  }, [isDarkMode, darkModeGenerated, colors, updateColorHex, setIsDarkMode, resetAllToInitial]);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  // 메시지 핸들러에서 최신 colors/mode에 접근하기 위한 ref
  const colorsRef = useRef<ColorEntry[]>(colors);
  const modeRef = useRef<typeof mode>(mode);
  const isDarkModeRef = useRef(isDarkMode);
  const currentUrlRef = useRef('');
  useEffect(() => { colorsRef.current = colors; }, [colors]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { isDarkModeRef.current = isDarkMode; }, [isDarkMode]);
  useEffect(() => { currentUrlRef.current = currentUrl; }, [currentUrl]);

  // selectedKey는 hex 자체 (하이라이트 및 하단 바 표시용)
  const selectedHex = selectedKey ?? null;

  // JSON 다운로드
  const handleDownload = useCallback(() => {
    // build light version always
    const lightData = colors.map(c => ({
      hex: c.hex,
      initialHex: c.initialHex,
      sources: c.sources,
      cssVarNames: c.cssVarNames,
      tailwindClasses: c.tailwindClasses,
      selectorClasses: c.selectorClasses,
      usageTypes: c.usageTypes,
      count: c.usages.length,
    }));
    let wrapper: any = { light: lightData };
    // include dark list only if dark mode has been generated/applied
    if (isDarkMode) {
      const darkData = colors.map(c => ({
        hex: generateDarkColor(c.hex),
        initialHex: c.initialHex,
        sources: c.sources,
        cssVarNames: c.cssVarNames,
        tailwindClasses: c.tailwindClasses,
        selectorClasses: c.selectorClasses,
        usageTypes: c.usageTypes,
        count: c.usages.length,
      }));
      wrapper.dark = darkData;
    }
    const blob = new Blob([JSON.stringify(wrapper, null, 2)], { type: 'application/json' });
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    const hostname = (() => { try { return new URL(currentUrl).hostname.replace(/^www\./, ''); } catch { return 'unknown'; } })();
    const date = new Date().toISOString().slice(0, 10);
    a.download = `opencolor-${hostname}-${date}.json`;
    a.click();
    URL.revokeObjectURL(objUrl);
  }, [colors, isDarkMode, currentUrl]);

  // 검색 + 카테고리 필터링
  function filterColors(list: ColorEntry[]): ColorEntry[] {
    return list.filter((entry) => {
      if (categoryFilter === 'modified') return entry.hex !== entry.initialHex;
      if (categoryFilter === 'dev-only') return !!entry.devOnly;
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

  // 저장된 사용자 교체 매핑 불러오기
  async function loadReplacements(): Promise<Record<string,string>> {
    try {
      const res = await new Promise<Record<string, unknown>>((resolve) =>
        chrome.storage.local.get('ocReplacements', resolve)
      );
      return (res['ocReplacements'] as Record<string,string>) || {};
    } catch {
      return {};
    }
  }

  const extractColors = useCallback(async (keepPickMode = false) => {
    // pick 모드가 활성화되어 있으면 스캔 전 자동 해제 (pick mode 내부 호출 시 제외)
    if (!keepPickMode && modeRef.current === 'pick') {
      setMode('view');
      sendToContent({ type: 'DISABLE_PICK_MODE' });
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
    }
    setLoading(true);
    setError(null);
    setSelectedKey(null);
    // 다크모드 활성 상태 저장 후 페이지만 리셋 (isDarkMode 상태는 유지)
    const wasInDarkMode = isDarkModeRef.current;
    if (wasInDarkMode) {
      await sendToContent({ type: 'RESET_ALL' }, 5000);
      resetAllToInitial();
    }

    try {
      let res = null;

      // 콘텐츠 스크립트가 페이지 전체를 스크롤한 뒤 색상을 추출합니다.
      // 스크롤 중 추가 렌더링이 발생할 수 있으므로 타임아웃을 30초로 설정했습니다.
      res = await sendToContent({ type: 'EXTRACT_COLORS' });

      if (res === null) {
        setError('timeout');
        if (wasInDarkMode) setIsDarkMode(false);
      } else if (res?.error === 'unsupported_page') {
        // chrome://, chrome-extension://, about:, 또는 주소 없음 → google.com 자동 이동 후 재스캔
        const curUrl = currentUrlRef.current;
        if (!curUrl || curUrl.startsWith('chrome://') || curUrl.startsWith('chrome-extension://') || curUrl.startsWith('about:')) {
          await sendToContent({ type: 'NAVIGATE_AND_WAIT', url: 'https://www.google.com/' }, 20000);
          return extractColors(keepPickMode);
        }
        setError('unsupported_page');
        if (wasInDarkMode) setIsDarkMode(false);
      } else if (res?.error) {
        setError('unknown');
        if (wasInDarkMode) setIsDarkMode(false);
      } else if (res?.colors) {
        let colorsList = res.colors as import('../shared/types').ColorEntry[];
        const replacements = await loadReplacements();
        const pairs = Object.entries(replacements).map(([from, to]) => ({ from, to }));
        if (pairs.length > 0) {
          // 페이지에도 동일하게 적용
          await sendToContent({ type: 'REPLACE_COLORS_BATCH', pairs }, 10000);
          // 사이드패널 목록으로도 반영
          const normMap: Record<string,string> = {};
          Object.entries(replacements).forEach(([k,v]) => {
            normMap[k.toLowerCase()] = v;
          });
          colorsList = colorsList.map((c) => {
            const newHex = normMap[c.hex.toLowerCase()];
            if (newHex) return { ...c, hex: newHex, key: newHex };
            return c;
          });
          // 교체 후 같은 key가 된 항목을 합침 (하나의 hex로 수렴된 경우)
          const mergedList: typeof colorsList = [];
          const mergeIndex = new Map<string, number>();
          for (const card of colorsList) {
            const i = mergeIndex.get(card.key);
            if (i !== undefined) {
              const base = mergedList[i];
              base.count += card.count;
              base.usages = [...base.usages, ...card.usages];
              for (const t of card.usageTypes)       if (!base.usageTypes.includes(t))       base.usageTypes.push(t);
              for (const s of card.sources)          if (!base.sources.includes(s))          base.sources.push(s);
              for (const v of card.cssVarNames)      if (!base.cssVarNames.includes(v))      base.cssVarNames.push(v);
              for (const t of card.tailwindClasses)  if (!base.tailwindClasses.includes(t))  base.tailwindClasses.push(t);
              for (const t of card.selectorClasses)  if (!base.selectorClasses.includes(t))  base.selectorClasses.push(t);
            } else {
              mergeIndex.set(card.key, mergedList.length);
              mergedList.push({ ...card });
            }
          }
          colorsList = mergedList;
        }
        setColors(colorsList);
        lastScannedUrlRef.current = currentUrlRef.current;
        setColorsPendingRefresh(false);
        setScanDimmed(true);
        if (!wasInDarkMode) setDarkModeGenerated(false); // 새 스캔이면 다크모드 이력 초기화
        // 다크모드 재적용 (탭상태 및 색상 유지)
        if (wasInDarkMode && colorsList.length > 0) {
          const darkPairs = colorsList
            .map(c => ({ from: c.hex, to: generateDarkColor(c.hex) }))
            .filter(p => p.from !== p.to);
          if (darkPairs.length > 0) {
            await sendToContent({ type: 'REPLACE_COLORS_BATCH', darkPairs }, 10000);
            for (const { from, to } of darkPairs) {
              updateColorHex(from, to);
            }
          }
        }
      } else {
        setError('unknown');
        if (wasInDarkMode) setIsDarkMode(false);
      }
    } catch {
      setError('unknown');
      if (wasInDarkMode) setIsDarkMode(false);
    } finally {
      setLoading(false);
    }
  }, [setColors, setLoading, setSelectedKey, resetAllToInitial, setIsDarkMode, setMode, updateColorHex, setDarkModeGenerated]);

  const togglePickMode = useCallback(() => {
    if (mode === 'pick') {
      setMode('view');
      sendToContent({ type: 'DISABLE_PICK_MODE' });
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
    } else {
      setMode('pick');
      sendToContent({ type: 'ENABLE_PICK_MODE' });
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
      handlePickActivate();
    }
  }, [mode, setMode, handlePickActivate]);

  const domain = (() => {
    if (!currentUrl) return '';
    try { return new URL(currentUrl).hostname; } catch { return currentUrl; }
  })();

  // Reset: 모든 색상 초기화 + 자동 재스캔
  const handleReset = useCallback(async () => {
    // pick 모드 UI + 페이지 pick 모드 해제
    if (modeRef.current === 'pick') {
      setMode('view');
      sendToContent({ type: 'DISABLE_PICK_MODE' });
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
    }
    // 페이지 새로고침 (색상 복원 포함)
    resetAllToInitial();
    setIsDarkMode(false);
    setDarkModeGenerated(false);
    sendToContent({ type: 'RELOAD_TAB' });
  }, [setMode, resetAllToInitial, setIsDarkMode]);

  // Side Panel이 닫힐 때 background가 pick mode를 해제할 수 있도록 포트 연결 유지
  // Chrome은 페이지 언로드 시 포트를 자동으로 끊고, background의 onDisconnect가 발화함
  useEffect(() => {
    const port = chrome.runtime.connect({ name: 'sidepanel' });
    return () => port.disconnect();
  }, []);

  // 현재 탭이 localhost인지 감지
  useEffect(() => {
    function checkTab(tabId?: number) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const url = tabs[0]?.url ?? tabs[0]?.pendingUrl ?? '';
        setCurrentUrl(url);
        try {
          const hostname = new URL(url).hostname;
          setIsLocalhost(hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1');
        } catch {
          setIsLocalhost(false);
        }
      });
    }
    checkTab();
    chrome.tabs.onActivated.addListener(checkTab);
    chrome.tabs.onUpdated.addListener((_id, info) => {
      if (info.status === 'complete') checkTab();
    });
    return () => {
      chrome.tabs.onActivated.removeListener(checkTab);
    };
  }, []);

  // Colors 탭: URL 변경 시 다시 스캔 버튼 노출 / 원래 사이트 복귀 시 배너 숨김
  useEffect(() => {
    if (!lastScannedUrlRef.current) return;
    const host = (url: string) => { try { return new URL(url).hostname; } catch { return url; } };
    const isUnsupported = !currentUrl ||
      currentUrl.startsWith('chrome://') ||
      currentUrl.startsWith('chrome-extension://') ||
      currentUrl.startsWith('about:');
    if (isUnsupported) {
      if (colors.length > 0) { setColorsPendingRefresh(true); setScanDimmed(false); }
    } else if (host(currentUrl) === host(lastScannedUrlRef.current)) {
      setColorsPendingRefresh(false);
    } else if (colors.length > 0) {
      setColorsPendingRefresh(true);
      setScanDimmed(false);
    }
  }, [currentUrl]);

  // 컬러값 변경 시 Scan 버튼 활성화 (딤 해제)
  useEffect(() => {
    if (colors.some(c => c.hex !== c.initialHex)) {
      setScanDimmed(false);
    }
  }, [colors]);

  useEffect(() => {
    extractColors();

    function handleMessage(message: MessageFromContent) {
      // 페이지 피커가 열릴 때 카드 피커 모두 닫기
      if (message.type === 'CLOSE_CARD_PICKER') {
        triggerClosePicker();
        return;
      }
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
        extractColors(true).then(() => applyPicked(colorsRef.current));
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
          추출중...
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
              onClick={() => extractColors()}
              className="text-xs px-3 py-1.5 bg-white shadow-[0px_3px_6px_rgba(0,0,0,0.1)] text-[#666] transition-colors hover:bg-gray-50"
            >
              재시도
            </button>
          )}
        </div>
      );
    }

    if (colors.length === 0) {
      return <div className="flex items-center justify-center h-full text-[#aaa] text-sm">추출된 컬러가 없습니다</div>;
    }

    const filtered = filterColors(colors);
    const filteredGroups = groupColors(filtered);
    const visibleGroups = GROUP_ORDER.filter((s) => (filteredGroups.get(s)?.length ?? 0) > 0);

    if (visibleGroups.length === 0) {
      return (
        <div className="flex items-center justify-center h-32 text-[#aaa] text-sm">
          검색 결과가 없습니다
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
      {/* 상단 탭 네비게이션 */}
      <div className={`shrink-0 h-[56px] flex items-end justify-between px-5 ${isLocalhost ? 'bg-[#404050]' : 'bg-[#808085]'}`}>
        <div className="h-[56px] w-[48px] relative">
          <img src="logo-opencolor.svg" alt="OpenColor" className="absolute block w-full h-full object-contain" />
        </div>
        <div className="flex h-[36px] items-end">
          <button
            type="button"
            onClick={() => setActiveTab('colors')}
            className={`h-full px-[30px] text-[13px] font-medium transition-colors rounded-tl-[4px] ${
              activeTab === 'colors' ? 'bg-white text-[#606066] pointer-events-none' : `bg-black/40 text-[#ddd] ${colorsPendingRefresh || reviewPendingRefresh ? '' : 'hover:bg-black/30'}`
            } ${activeTab === 'colors' && colorsPendingRefresh ? 'opacity-30' : ''}`}
          >Colors</button>
          <button
            type="button"
            onClick={() => setActiveTab('review')}
            className={`h-full px-[30px] text-[13px] font-medium transition-colors rounded-tr-[4px] ${
              activeTab === 'review' ? 'bg-white text-[#606066] pointer-events-none' : `bg-black/40 text-[#ddd] ${colorsPendingRefresh || reviewPendingRefresh ? '' : 'hover:bg-black/30'}`
            } ${activeTab === 'review' && reviewPendingRefresh ? 'opacity-30' : ''}`}
          >Review</button>
        </div>
      </div>

      {/* 세컨드 바 - 탭별 컨텍스트 */}
      {activeTab === 'colors' ? (
        <div className="shrink-0 h-[80px] flex items-end justify-between px-5 border-b border-[#ddd] bg-white">
          {/* 라이트/다크 모드 아이콘 탭 */}
          <div className={`flex gap-[10px] items-center transition-opacity ${colorsPendingRefresh ? 'opacity-30' : ''}`}>
            <button
              type="button"
              onClick={() => { if (isDarkMode && !isDarkModeLoading) handleDarkModeToggle(); }}
              disabled={isDarkModeLoading}
              className={`h-9 flex items-center px-1 ${!isDarkMode ? 'border-b-2 border-[#666] pointer-events-none' : ''}`}
            >
              <img src="icon-lightmode.svg" width={24} height={24} alt="" />
            </button>
            <button
              type="button"
              title={darkModeGenerated ? 'Dark mode' : 'Generate Dark mode'}
              onClick={() => { if (!isDarkMode && !isDarkModeLoading) handleDarkModeToggle(); }}
              disabled={isDarkModeLoading}
              className={`h-9 flex items-center px-1 ${isDarkMode ? 'border-b-2 border-[#666] pointer-events-none' : ''}`}
            >
              {isDarkModeLoading
                ? <div className="w-6 h-6 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin" />
                : <img src="icon-darkmode.svg" width={24} height={24} alt="" />
              }
            </button>
          </div>
          {/* 액션 버튼: Scan Picker Export Reset */}
          <div className="flex gap-[10px] h-full items-center">
            {([
              { src: 'icon-scan.svg',     label: 'Scan',   onClick: () => extractColors(),    disabled: false, active: false, dimmed: scanDimmed, title: '이 페이지에서 사용중인 컬러정보를 가져옵니다' },
              { src: 'icon-picker-off.svg', label: 'Picker', onClick: togglePickMode, disabled: false, active: mode === 'pick', dimmed: false, title: mode === 'pick' ? '클릭하면 선택모드가 꺼집니다' : '객체를 선택하여 색을 바꿔볼 수 있습니다' },
              { src: 'icon-export.svg', label: 'Export', onClick: handleDownload,   disabled: colors.length === 0, active: false, dimmed: false, title: '컬러정보들을 Json으로 저장합니다' },
              { src: 'icon-reset.svg',    label: 'Reset',  onClick: handleReset,      disabled: false, active: false, dimmed: false, title: '모든 변경사항을 초기화 합니다' },
            ] as const).map(({ src, label, onClick, disabled, active, dimmed, title }) => (
              <button
                key={label}
                type="button"
                onClick={onClick as () => void}
                disabled={disabled}
                title={title}
                className={`w-[40px] flex flex-col items-center justify-center rounded-[4px] overflow-hidden p-1 border disabled:opacity-40 disabled:cursor-not-allowed transition-opacity ${dimmed ? 'opacity-30 pointer-events-none border-transparent' : active ? 'bg-[#eee] border-blue-500 border-dashed' : 'border-transparent hover:bg-[#eee]'}`}
              >
                <img src={src} width={24} height={24} alt="" />
                <span className="text-[11px] leading-normal text-[#666]">{label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="shrink-0 h-[60px] flex items-end justify-between px-5 border-b border-[#ddd] bg-white">
          {/* Color / Design 서브탭 */}
          <div className={`flex gap-[10px] items-center transition-opacity ${reviewPendingRefresh ? 'opacity-30' : ''}`}>
            <button
              type="button"
              onClick={() => setReviewSubTab('color')}
              className={`h-9 flex items-center px-1 text-[13px] font-semibold text-[#666] transition-colors ${reviewSubTab === 'color' ? 'border-b-2 border-[#666] pointer-events-none' : ''}`}
            >Color</button>
            <button
              type="button"
              onClick={() => setReviewSubTab('design')}
              className={`h-9 flex items-center px-1 text-[13px] font-semibold text-[#666] transition-colors ${reviewSubTab === 'design' ? 'border-b-2 border-[#666] pointer-events-none' : ''}`}
            >Design</button>
          </div>
          {/* 도메인 */}
          {domain && (
            <div className="flex items-center h-full">
              <span className="text-[12px] text-[#999] truncate max-w-[180px]" title={currentUrl}>{domain}</span>
            </div>
          )}
        </div>
      )}

      {/* Colors 탭 URL 변경 배너 */}
      {activeTab === 'colors' && colorsPendingRefresh && !isLoading && (
        <div className="shrink-0 flex items-center justify-between px-5 py-2.5 bg-[#f5f5f5] border-b border-[#e8e8e8]">
          <span className="text-[12px] text-[#888]">페이지가 변경되었습니다.</span>
          <button
            type="button"
            onClick={() => extractColors()}
            className="text-[12px] text-[#0054DC] hover:underline"
          >다시 스캔</button>
        </div>
      )}

      {/* Search + Category - Colors 탭만 */}
      {activeTab === 'colors' && (
        <Toolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          category={categoryFilter}
          onCategoryChange={setCategoryFilter}
        />
      )}

      {/* 본문 */}
      <div className="flex-1 relative overflow-hidden">
        {/* 알림 토스트 - 카드영역 상단 */}
        {showPickToast && (
          <div
            className="absolute top-0 left-0 right-0 flex justify-center pt-3 z-10 pointer-events-none"
            style={{ transition: 'opacity 0.3s', opacity: pickToastVisible ? 1 : 0 }}
          >
            <div className="bg-[#1a1a1a]/90 text-white text-[13px] font-medium px-[30px] py-[14px] rounded-2xl shadow-xl max-w-[240px] text-center leading-snug">
              페이지가 객체 선택모드로 변경되었습니다. 페이지 안에서 선택한 대상의 색을 변경할 수 있습니다.
            </div>
          </div>
        )}
        {showDarkToast && (
          <div
            className="absolute top-0 left-0 right-0 flex justify-center pt-3 z-10 pointer-events-none"
            style={{ transition: 'opacity 0.3s', opacity: darkToastVisible ? 1 : 0 }}
          >
            <div className="bg-[#1a1a1a]/90 text-white text-[13px] font-medium px-[30px] py-[14px] rounded-2xl shadow-xl max-w-[240px] text-center leading-snug">
              생성된 다크모드 컬러가 미리보기로 적용되었습니다.
            </div>
          </div>
        )}
        {/* Colors/Review 탭 모두 항상 마운트 유지 → 탭 전환 시 내용 보존 */}
        <div ref={scrollContainerRef} className={`h-full overflow-y-auto pt-0 px-5 pb-3 bg-white ${activeTab !== 'colors' ? 'hidden' : ''}`}>
          {renderBody()}
        </div>
        <div className={`h-full ${activeTab !== 'review' ? 'hidden' : ''}`}>
          <ReviewPanel reviewSubTab={reviewSubTab} currentUrl={currentUrl} onPendingRefreshChange={setReviewPendingRefresh} isActive={activeTab === 'review'} />
        </div>
      </div>

      {/* 선택된 색상 표시 - Colors 탭에서만 */}
      {activeTab === 'colors' && selectedKey && selectedHex && (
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
            닫기
          </button>
        </div>
      )}
    </div>
  );
}
