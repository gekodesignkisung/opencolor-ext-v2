import React, { useEffect, useCallback, useState, useRef } from 'react';
import { useColorStore } from './store/colorStore';
import Toolbar from './components/Toolbar';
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

// 그룹 메타데이터
const GROUP_META: Record<ColorSource, { label: string; description: string; className: string }> = {
  'css-var':    { label: 'CSS Variables',  description: '--custom-property',   className: 'text-violet-400 border-violet-800' },
  'tailwind':   { label: 'Tailwind',       description: 'bg-*, text-*, ...',   className: 'text-cyan-400 border-cyan-800' },
  'inline':     { label: 'Inline Style',   description: 'style="..."',         className: 'text-amber-400 border-amber-800' },
  'stylesheet': { label: 'Stylesheet',     description: '.class { color: }',   className: 'text-neutral-400 border-neutral-700' },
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

function GroupHeader({ source, count }: { source: ColorSource; count: number }) {
  const meta = GROUP_META[source];
  return (
    <div className={`flex items-center gap-2 px-1 py-1.5 mt-3 mb-1 border-b ${meta.className}`}>
      <span className={`text-xs font-semibold ${meta.className.split(' ')[0]}`}>{meta.label}</span>
      <span className="text-[10px] text-neutral-600 font-mono">{meta.description}</span>
      <span className="ml-auto text-[10px] text-neutral-600">{count}</span>
    </div>
  );
}

type ErrorType = 'unsupported_page' | 'timeout' | 'unknown' | null;

const ERROR_MSG: Record<NonNullable<ErrorType>, { title: string; desc: string }> = {
  unsupported_page: {
    title: '지원하지 않는 페이지',
    desc: 'chrome://, chrome-extension:// 페이지에서는\n색상을 추출할 수 없습니다.',
  },
  timeout: {
    title: '응답 시간 초과',
    desc: '탭을 새로고침(F5)한 뒤\n추출 버튼을 다시 눌러주세요.',
  },
  unknown: {
    title: '추출 실패',
    desc: '탭을 새로고침(F5)한 뒤\n추출 버튼을 다시 눌러주세요.',
  },
};

const USAGE_PRIORITY: UsageType[] = ['background', 'text', 'border', 'other'];

export default function App() {
  const { colors, setColors, setLoading, isLoading, setSelectedKey, selectedKey, mode } = useColorStore();
  const [error, setError] = useState<ErrorType>(null);
  // Select object 클릭 시 해당 요소+자손의 elementId 집합 (null = 전체 표시)
  const [scopeIds, setScopeIds] = useState<Set<string> | null>(null);
  // 메시지 핸들러에서 최신 colors에 접근하기 위한 ref
  const colorsRef = useRef<ColorEntry[]>(colors);
  useEffect(() => { colorsRef.current = colors; }, [colors]);

  // selectedKey에서 hex 추출 (하이라이트 및 하단 바 표시용)
  const selectedHex = selectedKey ? selectedKey.split(':')[0] : null;

  const extractColors = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSelectedKey(null);
    setScopeIds(null);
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

  useEffect(() => {
    extractColors();

    function handleMessage(message: MessageFromContent) {
      if (message.type !== 'ELEMENT_PICKED') return;
      const current = colorsRef.current;

      // 클릭된 요소+자손 범위로 목록 필터링
      const scope = new Set(message.subtreeIds);

      // 범위 내 색상만 대상으로 매칭 (SPA re-render로 data-colorlens-id가 없으면 빈 set)
      const scoped = current.filter((c) =>
        c.usages.some((u) => scope.has(u.elementId))
      );

      // scope에 매칭 색상이 있으면 해당 범위만 표시, 없으면 전체 표시 유지
      if (scoped.length > 0) {
        setScopeIds(scope);
      }
      // scope가 비어있어도 hexList 기반으로 전체에서 매칭 시도 (SPA re-render 대응)
      const searchIn = scoped.length > 0 ? scoped : current;

      // 1순위: elementId로 직접 매칭
      if (message.elementId) {
        const matched = searchIn.filter((c) =>
          c.usages.some((u) => u.elementId === message.elementId)
        );
        if (matched.length > 0) {
          const sorted = [...matched].sort((a, b) =>
            USAGE_PRIORITY.indexOf(a.usageType) - USAGE_PRIORITY.indexOf(b.usageType)
          );
          setSelectedKey(sorted[0].key);
          return;
        }
      }

      // 2순위: hexList로 매칭 (우선순위 순)
      for (const hex of message.hexList) {
        const matched = searchIn.filter((c) => c.hex === hex);
        if (matched.length > 0) {
          const sorted = [...matched].sort((a, b) =>
            USAGE_PRIORITY.indexOf(a.usageType) - USAGE_PRIORITY.indexOf(b.usageType)
          );
          setSelectedKey(sorted[0].key);
          return;
        }
      }
    }
    chrome.runtime.onMessage.addListener(handleMessage);
    return () => chrome.runtime.onMessage.removeListener(handleMessage);
  }, [extractColors, setSelectedKey]);

  // selectedKey 변경 시 하이라이트 업데이트
  useEffect(() => {
    if (selectedHex) {
      sendToContent({ type: 'HIGHLIGHT_COLOR', hex: selectedHex });
    }
  }, [selectedHex]);

  // pick mode 해제 시 범위 필터 초기화
  useEffect(() => {
    if (mode === 'view') setScopeIds(null);
  }, [mode]);

  // scopeIds가 있으면 해당 범위 내 색상만 표시
  const displayColors = scopeIds
    ? colors.filter((c) => c.usages.some((u) => scopeIds.has(u.elementId)))
    : colors;

  const groups = groupColors(displayColors);
  const totalGroups = GROUP_ORDER.filter((s) => (groups.get(s)?.length ?? 0) > 0);

  function renderBody() {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center h-32 gap-2 text-neutral-500 text-sm">
          <div className="w-5 h-5 border-2 border-neutral-600 border-t-amber-400 rounded-full animate-spin" />
          추출 중...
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
            <p className="text-sm font-medium text-neutral-300">{title}</p>
            <p className="text-xs text-neutral-600 mt-1 whitespace-pre-line">{desc}</p>
          </div>
          {error !== 'unsupported_page' && (
            <button
              type="button"
              onClick={extractColors}
              className="text-xs px-3 py-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-300 transition-colors"
            >
              다시 시도
            </button>
          )}
        </div>
      );
    }

    if (colors.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center h-32 gap-2 text-neutral-600 text-sm">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="12" cy="12" r="10" /><path d="M8 12h8M12 8v8" />
          </svg>
          상단 추출 버튼을 눌러주세요
        </div>
      );
    }

    if (displayColors.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center h-32 gap-2 text-neutral-600 text-sm">
          이 요소에 색상이 없습니다
        </div>
      );
    }

    return totalGroups.map((source) => {
      const entries = groups.get(source)!;
      return (
        <div key={source}>
          <GroupHeader source={source} count={entries.length} />
          <div className="space-y-0.5">
            {entries.map((entry) => (
              <ColorCard key={entry.key} entry={entry} />
            ))}
          </div>
        </div>
      );
    });
  }

  return (
    <div className="flex flex-col h-screen bg-neutral-950">
      {/* 헤더 */}
      <div className="flex items-center gap-2 px-3 py-3 border-b border-neutral-800">
        <div className="w-5 h-5 rounded-full bg-gradient-to-br from-amber-400 to-rose-500" />
        <span className="text-sm font-semibold text-white">OpenColor</span>
        <span className="ml-auto text-xs text-neutral-500">
          {scopeIds
            ? `${displayColors.length} / ${colors.length}개`
            : colors.length > 0 ? `${colors.length}개 색상` : ''}
        </span>
      </div>

      {/* 툴바 */}
      <Toolbar onExtract={extractColors} />

      {/* 본문 */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {renderBody()}
      </div>

      {/* 선택된 색상 표시 (하단) */}
      {selectedKey && selectedHex && (
        <div className="flex items-center gap-2 px-3 py-2 border-t border-neutral-800 bg-neutral-900">
          <div
            className="w-4 h-4 rounded border border-neutral-700 cl-color-box"
            style={{ '--cl-color': selectedHex } as React.CSSProperties}
          />
          <span className="font-mono text-xs text-neutral-300 uppercase">{selectedHex}</span>
          <button
            type="button"
            onClick={() => { setSelectedKey(null); sendToContent({ type: 'CLEAR_HIGHLIGHT' }); }}
            className="ml-auto text-xs text-neutral-600 hover:text-neutral-400"
          >
            해제
          </button>
        </div>
      )}
    </div>
  );
}
