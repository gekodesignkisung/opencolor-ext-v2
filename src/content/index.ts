import type { ColorEntry, ColorUsage, ColorSource, UsageType } from '../shared/types';
import type { MessageToContent } from '../shared/messages';

// ─── 색상 파싱 유틸 ───────────────────────────────────────────────────────────

function parseRgb(color: string): [number, number, number, number] | null {
  const m = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (!m) return null;
  return [parseInt(m[1]), parseInt(m[2]), parseInt(m[3]), m[4] !== undefined ? parseFloat(m[4]) : 1];
}

function toHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function isTransparent(color: string): boolean {
  if (!color || color === 'transparent') return true;
  const parsed = parseRgb(color);
  return parsed !== null && parsed[3] === 0;
}

// ─── CSS 변수 맵 사전 구축 ────────────────────────────────────────────────────
// hex → CSS 변수명[] 매핑을 스타일시트에서 추출

function buildCssVarMap(): Map<string, string[]> {
  const varMap = new Map<string, string[]>();
  const rootComputed = getComputedStyle(document.documentElement);

  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      Array.from(sheet.cssRules || []).forEach((rule) => {
        if (!(rule instanceof CSSStyleRule)) return;
        const style = rule.style;
        for (let i = 0; i < style.length; i++) {
          const prop = style[i];
          if (!prop.startsWith('--')) continue;

          let rawValue = rootComputed.getPropertyValue(prop).trim();
          if (!rawValue) rawValue = style.getPropertyValue(prop).trim();
          if (!rawValue) continue;

          const parsed = parseRgb(rawValue);
          if (!parsed) continue;

          const hex = toHex(parsed[0], parsed[1], parsed[2]);
          const existing = varMap.get(hex) ?? [];
          if (!existing.includes(prop)) varMap.set(hex, [...existing, prop]);
        }
      });
    } catch {
      // cross-origin stylesheet는 접근 불가
    }
  });

  return varMap;
}

// ─── 스타일시트 규칙 맵 구축 ──────────────────────────────────────────────────
// hex → 해당 색상을 사용하는 CSS 선택자/클래스 목록

interface SheetRule {
  selector: string;
  prop: string;
  usesVar: boolean;
  varName?: string;
}

const COLOR_PROPS_CSS = ['background-color', 'color', 'border-color', 'outline-color'];

function buildSheetRuleMap(): Map<string, SheetRule[]> {
  const ruleMap = new Map<string, SheetRule[]>();

  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      Array.from(sheet.cssRules || []).forEach((rule) => {
        if (!(rule instanceof CSSStyleRule)) return;
        const style = rule.style;

        COLOR_PROPS_CSS.forEach((prop) => {
          const val = style.getPropertyValue(prop).trim();
          if (!val) return;

          const usesVar = /var\(--[^)]+\)/.test(val);
          const varMatch = val.match(/var\((--[^),\s]+)/);
          const varName = varMatch?.[1];

          const parsed = parseRgb(val);
          if (!parsed) return;

          const hex = toHex(parsed[0], parsed[1], parsed[2]);
          const existing = ruleMap.get(hex) ?? [];
          existing.push({ selector: rule.selectorText, prop, usesVar, varName });
          ruleMap.set(hex, existing);
        });
      });
    } catch {
      // cross-origin
    }
  });

  return ruleMap;
}

// ─── Tailwind 클래스 감지 ─────────────────────────────────────────────────────

const TW_PROP_PREFIXES: Record<string, string[]> = {
  'background-color': ['bg-'],
  'color': ['text-', 'decoration-', 'placeholder-', 'caret-', 'accent-'],
  'border-color': ['border-', 'border-t-', 'border-r-', 'border-b-', 'border-l-', 'divide-', 'ring-'],
  'outline-color': ['outline-', 'ring-'],
};

const TW_CLASS_PATTERN =
  /^(bg|text|border|border-[trbl]|divide|ring|outline|decoration|placeholder|caret|accent|fill|stroke|from|to|via)-(transparent|black|white|inherit|current|[a-z]+-(?:\d{1,3}|DEFAULT)|[a-z]+)(\/[\d.]+)?$/;

function findTailwindClass(el: Element, prop: string): string | undefined {
  const prefixes = TW_PROP_PREFIXES[prop];
  if (!prefixes) return undefined;
  return Array.from(el.classList).find(
    (cls) => TW_CLASS_PATTERN.test(cls) && prefixes.some((p) => cls.startsWith(p))
  );
}

function extractClassesFromSelector(selector: string): string[] {
  return selector.match(/\.[\w-]+/g) ?? [];
}

// ─── 메인 색상 추출 ───────────────────────────────────────────────────────────

const COLOR_PROP_DEFS: { prop: string; type: UsageType }[] = [
  { prop: 'background-color', type: 'background' },
  { prop: 'color', type: 'text' },
  { prop: 'border-color', type: 'border' },
  { prop: 'outline-color', type: 'border' },
];

// ─── 도큐먼트 유틸 (iframe + Shadow DOM 지원) ────────────────────────────────

// 접근 가능한 모든 Document (top + 동일 출처 iframe)
function getAllDocuments(): Document[] {
  const docs: Document[] = [document];
  document.querySelectorAll('iframe').forEach((iframe) => {
    try {
      const doc = (iframe as HTMLIFrameElement).contentDocument;
      if (doc && doc !== document) docs.push(doc);
    } catch {} // cross-origin
  });
  return docs;
}

// Shadow DOM + 동일 출처 iframe 포함 모든 요소 수집
function getAllElements(): HTMLElement[] {
  const result: HTMLElement[] = [];
  const visitedDocs = new Set<Document>();

  function traverse(root: Document | ShadowRoot) {
    if (root instanceof Document) {
      if (visitedDocs.has(root)) return;
      visitedDocs.add(root);
    }
    (root.querySelectorAll('*') as NodeListOf<HTMLElement>).forEach((el) => {
      result.push(el);
      if (el.shadowRoot) traverse(el.shadowRoot);
      if (el.tagName === 'IFRAME') {
        try {
          const doc = (el as HTMLIFrameElement).contentDocument;
          if (doc) traverse(doc);
        } catch {} // cross-origin
      }
    });
  }
  traverse(document);
  return result;
}

function extractColors(): ColorEntry[] {
  const cssVarMap = buildCssVarMap();
  const sheetRuleMap = buildSheetRuleMap();
  // 키: '${hex}:${usageType}' → 같은 색이라도 용도(BG/TXT/BD)가 다르면 별도 카드
  const colorMap = new Map<string, ColorEntry>();

  getAllElements().forEach((htmlEl, idx) => {
    const elementId = `cl-${idx}`;
    htmlEl.dataset.colorlensId = elementId;

    const win = htmlEl.ownerDocument.defaultView ?? window;
    const cs = win.getComputedStyle(htmlEl);

    COLOR_PROP_DEFS.forEach(({ prop, type }) => {
      const raw = cs.getPropertyValue(prop).trim();
      if (!raw || isTransparent(raw)) return;

      const parsed = parseRgb(raw);
      if (!parsed) return;

      const [r, g, b, a] = parsed;
      const hex = toHex(r, g, b);
      const mapKey = `${hex}:${type}`;

      // 소스 감지
      let source: ColorSource = 'stylesheet';
      let className: string | undefined;
      let cssVarName: string | undefined;

      if (htmlEl.style.getPropertyValue(prop).trim()) {
        // 1순위: 인라인 스타일
        source = 'inline';
      } else {
        const twClass = findTailwindClass(htmlEl, prop);
        if (twClass) {
          // 2순위: Tailwind 클래스
          source = 'tailwind';
          className = twClass;
        } else if (cssVarMap.has(hex)) {
          // 3순위: CSS 변수
          source = 'css-var';
          cssVarName = cssVarMap.get(hex)![0];
        } else {
          // 4순위: 일반 stylesheet → 매칭 선택자에서 클래스 추출
          source = 'stylesheet';
          const rules = sheetRuleMap.get(hex) ?? [];
          const matchedRule = rules.find((r) => {
            try { return htmlEl.matches(r.selector); } catch { return false; }
          });
          if (matchedRule) {
            const classes = extractClassesFromSelector(matchedRule.selector);
            className = classes[classes.length - 1];
            if (matchedRule.usesVar && matchedRule.varName) {
              cssVarName = matchedRule.varName;
            }
          }
        }
      }

      const usage: ColorUsage = { elementId, usageType: type, source, className, cssVarName };

      if (colorMap.has(mapKey)) {
        const entry = colorMap.get(mapKey)!;
        entry.count++;
        entry.usages.push(usage);
        if (!entry.sources.includes(source)) entry.sources.push(source);
        if (className && source === 'tailwind' && !entry.tailwindClasses.includes(className))
          entry.tailwindClasses.push(className);
        if (className && source === 'stylesheet' && !entry.selectorClasses.includes(className))
          entry.selectorClasses.push(className);
        if (cssVarName && !entry.cssVarNames.includes(cssVarName))
          entry.cssVarNames.push(cssVarName);
      } else {
        colorMap.set(mapKey, {
          key: mapKey,
          hex,
          original: raw,
          usageType: type,
          usages: [usage],
          count: 1,
          opacity: a,
          sources: [source],
          cssVarNames: cssVarName ? [cssVarName] : [],
          tailwindClasses: className && source === 'tailwind' ? [className] : [],
          selectorClasses: className && source === 'stylesheet' ? [className] : [],
        });
      }
    });
  });

  return Array.from(colorMap.values()).sort((a, b) => b.count - a.count);
}

// ─── 하이라이트 모드 ─────────────────────────────────────────────────────────

const HIGHLIGHT_CLASS = 'colorlens-highlight';
const HIGHLIGHT_STYLE_ID = 'colorlens-highlight-style';

function injectHighlightStyleInDoc(doc: Document): void {
  if (doc.getElementById(HIGHLIGHT_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = HIGHLIGHT_STYLE_ID;
  style.textContent = `.${HIGHLIGHT_CLASS}{outline:2px solid #f59e0b!important;outline-offset:2px!important;transition:outline .15s ease!important;}`;
  (doc.head ?? doc.documentElement).appendChild(style);
}

function highlightColor(hex: string): void {
  clearHighlight();
  getAllDocuments().forEach((doc) => {
    injectHighlightStyleInDoc(doc);
    // data-colorlens-id가 React re-render로 사라져도 computed color로 직접 비교
    (doc.querySelectorAll('*') as NodeListOf<HTMLElement>).forEach((el) => {
      const win = el.ownerDocument.defaultView ?? window;
      const cs = win.getComputedStyle(el);
      const matches = COLOR_PROP_DEFS.some(({ prop }) => {
        const parsed = parseRgb(cs.getPropertyValue(prop).trim());
        return parsed ? toHex(parsed[0], parsed[1], parsed[2]) === hex : false;
      });
      if (matches) el.classList.add(HIGHLIGHT_CLASS);
    });
  });
}

function clearHighlight(): void {
  getAllDocuments().forEach((doc) => {
    doc.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((el) => el.classList.remove(HIGHLIGHT_CLASS));
  });
}

// ─── 요소 선택 모드 ──────────────────────────────────────────────────────────

const PICK_HOVER_CLASS = 'colorlens-pick-hover';
const PICK_STYLE_ID = 'colorlens-pick-style';

function injectPickStyleInDoc(doc: Document): void {
  if (doc.getElementById(PICK_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = PICK_STYLE_ID;
  style.textContent = `.${PICK_HOVER_CLASS}{outline:2px dashed #6366f1!important;outline-offset:2px!important;cursor:crosshair!important;}*{user-select:none!important;cursor:crosshair!important;}`;
  (doc.head ?? doc.documentElement).appendChild(style);
}

let pickModeActive = false;

function onPickHover(e: MouseEvent): void {
  // 이벤트가 발생한 document 안에서만 hover 표시 초기화
  const doc = (e.target as HTMLElement).ownerDocument;
  doc.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach((el) => el.classList.remove(PICK_HOVER_CLASS));
  (e.target as HTMLElement).classList.add(PICK_HOVER_CLASS);
}

function onPickClick(e: Event): void {
  const target = e.target;
  if (!(target instanceof HTMLElement)) return;
  // iframe 요소 자체 클릭 시 무시 (iframe 내부 리스너가 처리)
  if (target.tagName === 'IFRAME') return;

  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();

  const el = target;
  const win = el.ownerDocument.defaultView ?? window;
  const elementId = el.dataset.colorlensId ?? '';

  const propOrder = ['background-color', 'color', 'border-color', 'outline-color'];
  const hexList: string[] = [];

  propOrder.forEach((prop) => {
    const raw = win.getComputedStyle(el).getPropertyValue(prop).trim();
    if (!raw || isTransparent(raw)) return;
    const parsed = parseRgb(raw);
    if (!parsed) return;
    const hex = toHex(parsed[0], parsed[1], parsed[2]);
    if (!hexList.includes(hex)) hexList.push(hex);
  });

  // 배경이 없으면 가장 가까운 부모의 배경색을 fallback으로 추가
  const bgRaw = win.getComputedStyle(el).getPropertyValue('background-color').trim();
  if (isTransparent(bgRaw)) {
    let parent = el.parentElement;
    const rootEl = el.ownerDocument.documentElement;
    while (parent && parent !== rootEl) {
      const raw = win.getComputedStyle(parent).getPropertyValue('background-color').trim();
      if (!isTransparent(raw)) {
        const parsed = parseRgb(raw);
        if (parsed) {
          const hex = toHex(parsed[0], parsed[1], parsed[2]);
          if (!hexList.includes(hex)) hexList.push(hex);
        }
        break;
      }
      parent = parent.parentElement;
    }
  }

  const subtreeIds: string[] = [];
  if (elementId) subtreeIds.push(elementId);
  el.querySelectorAll<HTMLElement>('[data-colorlens-id]').forEach((child) => {
    const cid = child.dataset.colorlensId;
    if (cid) subtreeIds.push(cid);
  });

  if (elementId || hexList.length > 0) {
    chrome.runtime.sendMessage({ type: 'ELEMENT_PICKED', elementId, hexList, subtreeIds });
  }
}

// pick mode에서 click/contextmenu 이벤트의 기본 동작(링크 이동 등)을 차단
function suppressEvent(e: Event): void {
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
}

function setupPickInDoc(doc: Document): void {
  injectPickStyleInDoc(doc);
  const win = doc.defaultView ?? window;
  doc.addEventListener('mouseover', onPickHover);
  // pointerdown: 요소 선택 로직 실행
  win.addEventListener('pointerdown', onPickClick, true);
  // click/contextmenu: 링크 이동, 기본 메뉴 등 모두 차단
  win.addEventListener('click', suppressEvent, true);
  win.addEventListener('contextmenu', suppressEvent, true);
  if (doc.body) doc.body.style.cursor = 'crosshair';
}

function teardownPickInDoc(doc: Document): void {
  const win = doc.defaultView ?? window;
  doc.removeEventListener('mouseover', onPickHover);
  win.removeEventListener('pointerdown', onPickClick, true);
  win.removeEventListener('click', suppressEvent, true);
  win.removeEventListener('contextmenu', suppressEvent, true);
  doc.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach((el) => el.classList.remove(PICK_HOVER_CLASS));
  if (doc.body) doc.body.style.cursor = '';
  doc.getElementById(PICK_STYLE_ID)?.remove();
}

let pickModeObserver: MutationObserver | null = null;

// iframe이 로드된 후 pick mode 설정
function setupPickOnIframe(iframe: HTMLIFrameElement): void {
  const trySetup = () => {
    try {
      const doc = iframe.contentDocument;
      if (doc && !doc.getElementById(PICK_STYLE_ID)) setupPickInDoc(doc);
    } catch {} // cross-origin
  };
  trySetup();
  iframe.addEventListener('load', trySetup);
}

function enablePickMode(): void {
  if (pickModeActive) return;
  pickModeActive = true;
  extractColors(); // 빠른 재스캔으로 data-colorlens-id 최신화
  getAllDocuments().forEach(setupPickInDoc);

  // React가 나중에 추가하는 iframe도 감지해서 pick mode 적용
  pickModeObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node instanceof HTMLIFrameElement) {
          setupPickOnIframe(node);
        }
      }
    }
  });
  pickModeObserver.observe(document.body, { childList: true, subtree: true });
}

function disablePickMode(): void {
  if (!pickModeActive) return;
  pickModeActive = false;
  pickModeObserver?.disconnect();
  pickModeObserver = null;
  getAllDocuments().forEach(teardownPickInDoc);
}

// ─── 색상 교체 ───────────────────────────────────────────────────────────────

function replaceColor(fromHex: string, toHexVal: string): void {
  const r = parseInt(toHexVal.slice(1, 3), 16);
  const g = parseInt(toHexVal.slice(3, 5), 16);
  const b = parseInt(toHexVal.slice(5, 7), 16);
  // iframe 포함 모든 요소에서 색상 교체
  getAllElements().forEach((el) => {
    const win = el.ownerDocument.defaultView ?? window;
    COLOR_PROP_DEFS.forEach(({ prop }) => {
      const parsed = parseRgb(win.getComputedStyle(el).getPropertyValue(prop).trim());
      if (!parsed || toHex(parsed[0], parsed[1], parsed[2]) !== fromHex) return;
      const newColor = parsed[3] < 1 ? `rgba(${r},${g},${b},${parsed[3]})` : `rgb(${r},${g},${b})`;
      el.style.setProperty(prop, newColor, 'important');
    });
  });
}

// ─── 스크롤 후 색상 추출 (lazy-loading SPA 대응) ─────────────────────────────

// DOM 변경이 멈출 때까지 최대 maxWait ms 대기 (API fetch + React render 완료 감지)
function waitForDomStable(quietMs = 400, maxWait = 3000): Promise<void> {
  return new Promise<void>((resolve) => {
    let timer: ReturnType<typeof setTimeout>;
    const done = () => { observer.disconnect(); resolve(); };
    const reset = () => { clearTimeout(timer); timer = setTimeout(done, quietMs); };

    const observer = new MutationObserver(reset);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });

    // 최대 대기 보장
    setTimeout(done, maxWait);
    reset(); // 초기 타이머 시작
  });
}

async function scrollContainer(el: HTMLElement, viewportH: number): Promise<void> {
  let pos = 0;
  while (pos < el.scrollHeight) {
    el.scrollTop = pos;
    await waitForDomStable(200, 800); // 각 스크롤 위치에서 DOM 안정화 대기
    pos += viewportH * 0.75;
  }
  el.scrollTop = 0;
}

async function scrollAndExtract(): Promise<ColorEntry[]> {
  const winH = window.innerHeight || 800;

  // 1. window 스크롤 + DOM 안정화 대기
  let winPos = 0;
  while (winPos < document.documentElement.scrollHeight) {
    window.scrollTo(0, winPos);
    await waitForDomStable(200, 800);
    winPos += winH * 0.75;
  }
  window.scrollTo(0, 0);

  // 2. 페이지 내 독립 스크롤 컨테이너 탐색 및 스크롤
  const scrollables = new Set<HTMLElement>();
  document.querySelectorAll('*').forEach((el) => {
    const h = el as HTMLElement;
    const ov = getComputedStyle(h).overflowY;
    if (/(auto|scroll)/.test(ov) && h.scrollHeight > h.clientHeight + 10) {
      scrollables.add(h);
    }
  });

  for (const el of scrollables) {
    await scrollContainer(el, el.clientHeight || 400);
  }

  // 3. 최종 안정화
  await waitForDomStable(500, 2000);

  return extractColors();
}

// ─── 메시지 리스너 ───────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message: any, _sender, sendResponse) => {
  // Background의 ping 응답 (content script 존재 확인용)
  if (message.type === 'PING') {
    sendResponse({ ok: true });
    return true;
  }

  const msg = message as MessageToContent;
  switch (msg.type) {
    case 'EXTRACT_COLORS':
      scrollAndExtract().then((colors) => sendResponse({ colors }));
      break;
    case 'HIGHLIGHT_COLOR': highlightColor(msg.hex); sendResponse({ ok: true }); break;
    case 'CLEAR_HIGHLIGHT': clearHighlight(); sendResponse({ ok: true }); break;
    case 'ENABLE_PICK_MODE': enablePickMode(); sendResponse({ ok: true }); break;
    case 'DISABLE_PICK_MODE': disablePickMode(); sendResponse({ ok: true }); break;
    case 'REPLACE_COLOR': replaceColor(msg.from, msg.to); sendResponse({ ok: true }); break;
  }
  return true;
});
