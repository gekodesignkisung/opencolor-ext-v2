import React, { useState, useEffect, useRef, useCallback } from 'react';

declare const __GEMINI_API_KEY__: string;
const API_KEY = __GEMINI_API_KEY__;
const GEMINI_MODEL = 'gemini-2.5-flash';
const SYSTEM_PROMPT = 'You must respond only in Korean (한국어). Never use Japanese, Chinese, or any other language. All output must be in Korean only.';

// ── Inline Markdown Parser ─────────────────────────────────────────────────

function parseInline(text: string): React.ReactNode[] {
  const result: React.ReactNode[] = [];
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  parts.forEach((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      result.push(
        <strong key={i} className="font-bold text-[#111]">
          {part.slice(2, -2)}
        </strong>
      );
    } else {
      result.push(<React.Fragment key={i}>{part}</React.Fragment>);
    }
  });
  return result;
}

function MarkdownContent({ text }: { text: string }) {
  const lines = text.split('\n');
  const nodes: React.ReactNode[] = [];
  let listBuffer: { type: 'ul' | 'ol'; items: React.ReactNode[] } | null = null;

  const flushList = (key: string) => {
    if (!listBuffer) return;
    const { type, items } = listBuffer;
    if (type === 'ul') {
      nodes.push(
        <ul key={key} className="pl-1 mb-3 space-y-1">
          {items}
        </ul>
      );
    } else {
      nodes.push(
        <ol key={key} className="pl-1 mb-3 space-y-1">
          {items}
        </ol>
      );
    }
    listBuffer = null;
  };

  lines.forEach((line, i) => {
    const key = `l${i}`;

    if (line.startsWith('### ')) {
      flushList(`fl${i}`);
      nodes.push(
        <h3 key={key} className="text-[16px] font-bold text-[#111] mt-4 mb-1.5 leading-snug">
          {parseInline(line.slice(4))}
        </h3>
      );
    } else if (line.startsWith('## ')) {
      flushList(`fl${i}`);
      nodes.push(
        <h2 key={key} className="text-[17px] font-bold text-[#111] mt-4 mb-2 leading-snug">
          {parseInline(line.slice(3))}
        </h2>
      );
    } else if (line.startsWith('# ')) {
      flushList(`fl${i}`);
      nodes.push(
        <h1 key={key} className="text-[18px] font-bold text-[#000] mt-4 mb-2 leading-snug">
          {parseInline(line.slice(2))}
        </h1>
      );
    } else if (/^[-*] (.+)/.test(line)) {
      if (!listBuffer || listBuffer.type !== 'ul') {
        flushList(`fl${i}`);
        listBuffer = { type: 'ul', items: [] };
      }
      const content = line.slice(2);
      listBuffer.items.push(
        <li key={key} className="flex gap-2 text-[14px] text-[#444] leading-relaxed">
          <span className="shrink-0 mt-[7px] w-[3px] h-[3px] rounded-full bg-[#999]" />
          <span>{parseInline(content)}</span>
        </li>
      );
    } else if (/^\d+\. (.+)/.test(line)) {
      const match = line.match(/^(\d+)\. (.+)/);
      if (match) {
        if (!listBuffer || listBuffer.type !== 'ol') {
          flushList(`fl${i}`);
          listBuffer = { type: 'ol', items: [] };
        }
        listBuffer.items.push(
          <li key={key} className="flex gap-2 text-[14px] text-[#444] leading-relaxed">
            <span className="shrink-0 font-semibold text-[#555] min-w-[16px]">{match[1]}.</span>
            <span>{parseInline(match[2])}</span>
          </li>
        );
      }
    } else if (line.trim() === '') {
      flushList(`fl${i}`);
      nodes.push(<div key={key} className="h-1.5" />);
    } else {
      flushList(`fl${i}`);
      nodes.push(
        <p key={key} className="text-[14px] text-[#444] leading-relaxed">
          {parseInline(line)}
        </p>
      );
    }
  });

  flushList('final');
  return <>{nodes}</>;
}

// ── ReviewPanel ────────────────────────────────────────────────────────────

interface Props {
  reviewSubTab: 'color' | 'design';
  currentUrl: string;
  onPendingRefreshChange?: (v: boolean) => void;
  isActive: boolean;
}

export default function ReviewPanel({ reviewSubTab, currentUrl, onPendingRefreshChange, isActive }: Props) {
  const [isStreamingColor, setIsStreamingColor] = useState(false);
  const [isStreamingFull, setIsStreamingFull] = useState(false);
  const [colorReview, setColorReview] = useState('');
  const [fullReview, setFullReview] = useState('');
  const [error, setError] = useState('');
  const [pendingRefresh, setPendingRefresh] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const reviewedUrlRef = useRef<string>('');  // 리뷰가 생성된 URL

  const getHostname = (url: string) => {
    try { return new URL(url).hostname; } catch { return url; }
  };

  // URL 변경 감지: 호스트 단위로 비교 — 같은 사이트면 배너 숨김, 다른 사이트면 배너 표시
  useEffect(() => {
    if (!currentUrl) return;
    if (reviewedUrlRef.current) {
      if (getHostname(currentUrl) === getHostname(reviewedUrlRef.current)) {
        setPendingRefresh(false);
      } else {
        abortRef.current?.abort();
        setPendingRefresh(true);
      }
    }
  }, [currentUrl]);

  // pendingRefresh 변경 시 부모에 알림
  useEffect(() => {
    onPendingRefreshChange?.(pendingRefresh);
  }, [pendingRefresh, onPendingRefreshChange]);

  // 스트리밍 중 자동 스크롤 (아래로)
  useEffect(() => {
    if (isStreamingColor || isStreamingFull) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    }
  }, [colorReview, fullReview, isStreamingColor, isStreamingFull]);

  // 생성 완료 후 맨 위로 스크롤
  useEffect(() => {
    if (!isStreamingColor && colorReview) {
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [isStreamingColor]);

  useEffect(() => {
    if (!isStreamingFull && fullReview) {
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [isStreamingFull]);

  const streamGemini = async (
    prompt: string,
    onChunk: (text: string) => void,
    signal: AbortSignal
  ) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse&key=${API_KEY}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 4096 },
      }),
      signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`API error ${response.status}${errText ? ': ' + errText : ''}`);
    }

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6).trim();
        if (!data) continue;
        try {
          const parsed = JSON.parse(data);
          const text = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) onChunk(text);
        } catch (_) {}
      }
    }
  };

  const handleGenerateColorReview = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    reviewedUrlRef.current = currentUrl;
    setIsStreamingColor(true);
    setColorReview('');
    setError('');

    try {
      const prompt = `URL: ${currentUrl}\n\n이 사이트의 전체 페이지를 디자이너의 관점에서 컬러 리뷰를 작성해 줘. 잘된 점이 있더라도 과도한 칭찬은 피하고 간략하게만 언급해 줘.`;
      await streamGemini(prompt, (chunk: string) => {
        setColorReview((prev) => prev + chunk);
      }, controller.signal);
    } catch (e: any) {
      if (e.name !== 'AbortError') {
        setError(e.message || 'API 오류가 발생했습니다.');
      }
    } finally {
      setIsStreamingColor(false);
    }
  }, [currentUrl]);

  const fetchFullReview = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    reviewedUrlRef.current = currentUrl;
    setIsStreamingFull(true);
    setFullReview('');

    try {
      const prompt = `URL: ${currentUrl}\n\n이 웹사이트에 대한 전반적인 디자인 리뷰를 디자이너의 시각으로 구조/레이아웃, 색상/타이포그래피, 디자인 완성도 및 시각적 일관성, UX/사용성, 총평 순서로 분석해 줘. 문제점과 개선사항을 구체적으로 정리해 줘.`;
      await streamGemini(prompt, (chunk: string) => {
        setFullReview((prev) => prev + chunk);
      }, controller.signal);
    } catch (e: any) {
      if (e.name !== 'AbortError') {
        setFullReview('리뷰 생성 중 오류가 발생했습니다.');
      }
    } finally {
      setIsStreamingFull(false);
    }
  }, [currentUrl]);

  // Color 탭: 활성 상태이고 내용 없을 때 자동 fetch
  useEffect(() => {
    if (isActive && reviewSubTab === 'color' && !colorReview && !isStreamingColor && currentUrl && !pendingRefresh) {
      handleGenerateColorReview();
    }
  }, [isActive, reviewSubTab, currentUrl, pendingRefresh]);

  // Design 탭으로 전환 시 자동 fetch (활성 상태일 때만)
  useEffect(() => {
    if (isActive && reviewSubTab === 'design' && !fullReview && !isStreamingFull && currentUrl && !pendingRefresh) {
      fetchFullReview();
    }
  }, [isActive, reviewSubTab, currentUrl, pendingRefresh]);

  return (
    <div className="h-full flex flex-col bg-white">
      {pendingRefresh && (
        <div className="shrink-0 flex items-center justify-between px-5 py-2.5 bg-[#f5f5f5] border-b border-[#e8e8e8]">
          <span className="text-[12px] text-[#888]">페이지가 변경되었습니다.</span>
          <button
            type="button"
            onClick={() => {
              setPendingRefresh(false);
              setColorReview('');
              setFullReview('');
              setError('');
            }}
            className="text-[12px] text-[#0054DC] hover:underline"
          >다시 생성</button>
        </div>
      )}

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-5">

        {reviewSubTab === 'color' ? (
          <>
            {/* Initial loading state */}
            {!colorReview && isStreamingColor && !error && (
              <div className="flex items-center gap-2 text-[12px] text-[#999] py-2">
                <div className="w-3.5 h-3.5 border-2 border-[#ddd] border-t-[#808085] rounded-full animate-spin shrink-0" />
                컬러 리뷰 생성 중...
              </div>
            )}

            {/* Error */}
            {error && !isStreamingColor && (
              <div className="mb-4">
                <div className="text-[12px] text-red-500 bg-red-50 px-3 py-2.5 rounded-[6px] leading-relaxed">
                  {error}
                </div>
                <button
                  type="button"
                  onClick={handleGenerateColorReview}
                  className="mt-3 text-[12px] text-[#0054DC] hover:underline"
                >
                  다시 시도
                </button>
              </div>
            )}

            {/* Color Review */}
            {(colorReview || isStreamingColor) && (
              <div>
                <MarkdownContent text={colorReview} />
                {isStreamingColor && (
                  <span className="inline-block w-[2px] h-[14px] bg-[#555] ml-0.5 animate-pulse rounded-full" />
                )}
                {!isStreamingColor && colorReview && (
                  <div className="mt-6 mb-2 flex justify-center">
                    <button
                      type="button"
                      onClick={handleGenerateColorReview}
                      className="text-[12px] text-[#999] hover:text-[#666] transition-colors"
                    >
                      다시 생성
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          /* Design Review */
          <div>
            {isStreamingFull && !fullReview && (
              <div className="flex items-center gap-2 text-[12px] text-[#999] py-2">
                <div className="w-3.5 h-3.5 border-2 border-[#ddd] border-t-[#808085] rounded-full animate-spin shrink-0" />
                전체 리뷰 생성 중...
              </div>
            )}
            <MarkdownContent text={fullReview} />
            {isStreamingFull && fullReview && (
              <span className="inline-block w-[2px] h-[14px] bg-[#555] ml-0.5 animate-pulse rounded-full" />
            )}
            {!isStreamingFull && fullReview && (
              <div className="mt-6 mb-2 flex justify-center">
                <button
                  type="button"
                  onClick={fetchFullReview}
                  className="text-[11px] text-[#bbb] hover:text-[#555] transition-colors"
                >
                  다시 생성
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
