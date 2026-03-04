import type { ColorEntry, ColorUsage, ColorSource, UsageType } from '../shared/types';
import type { MessageToContent } from '../shared/messages';

// chrome.runtime.getURL은 컨텍스트 무효화 전에 미리 캐시
let ICON_CANCEL_URL = '';
let ICON_OK_URL = '';
try {
  ICON_CANCEL_URL = chrome.runtime.getURL('icon-picker-cancel.svg');
  ICON_OK_URL     = chrome.runtime.getURL('icon-picker-ok.svg');
} catch (_) { /* extension context invalidated */ }

// ─── 색상 파싱 유틸 ───────────────────────────────────────────────────────────

/**
 * rgb()/rgba(), #hex, hsl()/hsla(), oklch(), oklab(), lch(), lab(), color() 지원
 * getComputedStyle 반환값(항상 rgb/rgba)은 물론 스타일시트 선언값(hex/hsl)도 파싱
 */

// linear sRGB → sRGB 감마 인코딩
function linearToSrgb(c: number): number {
  const cC = Math.max(0, Math.min(1, c));
  return cC <= 0.0031308 ? 12.92 * cC : 1.055 * Math.pow(cC, 1 / 2.4) - 0.055;
}
// sRGB → linear sRGB 감마 디코딩
function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
// oklch(L C H) → [r,g,b] 0-255
function oklchToRgb255(L: number, C: number, H: number): [number, number, number] {
  const hRad = (H * Math.PI) / 180;
  const a = C * Math.cos(hRad), b = C * Math.sin(hRad);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const lr =  4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  return [Math.round(linearToSrgb(lr)*255), Math.round(linearToSrgb(lg)*255), Math.round(linearToSrgb(lb)*255)];
}
// oklab(L a b) → [r,g,b] 0-255
function oklabToRgb255(L: number, a: number, b: number): [number, number, number] {
  return oklchToRgb255(L, Math.sqrt(a*a + b*b), Math.atan2(b, a) * 180 / Math.PI);
}

function parseColor(color: string): [number, number, number, number] | null {
  if (!color || color === 'transparent' || color === 'none') return null;

  // rgb() / rgba() — 쉼표 구분
  const rgbC = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (rgbC) return [+rgbC[1], +rgbC[2], +rgbC[3], rgbC[4] !== undefined ? +rgbC[4] : 1];

  // rgb() modern space-syntax: rgb(R G B / A)
  const rgbS = color.match(/rgba?\(\s*(\d+)\s+(\d+)\s+(\d+)(?:\s*\/\s*([\d.]+%?))?\s*\)/);
  if (rgbS) {
    const a = rgbS[4]
      ? rgbS[4].endsWith('%') ? parseFloat(rgbS[4]) / 100 : +rgbS[4]
      : 1;
    return [+rgbS[1], +rgbS[2], +rgbS[3], a];
  }

  // #hex (#rgb, #rgba, #rrggbb, #rrggbbaa)
  const hexM = color.match(/^#([0-9a-fA-F]+)$/);
  if (hexM) {
    const h = hexM[1];
    if (h.length === 3)
      return [parseInt(h[0]+h[0],16), parseInt(h[1]+h[1],16), parseInt(h[2]+h[2],16), 1];
    if (h.length === 4)
      return [parseInt(h[0]+h[0],16), parseInt(h[1]+h[1],16), parseInt(h[2]+h[2],16), parseInt(h[3]+h[3],16)/255];
    if (h.length === 6)
      return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16), 1];
    if (h.length === 8)
      return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16), parseInt(h.slice(6,8),16)/255];
  }

  // hsl() / hsla() — 쉼표 및 space 구문 모두
  const hslM = color.match(/hsla?\(\s*([\d.]+)(?:deg)?\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%(?:[,\/]\s*([\d.]+%?))?\s*\)/);
  if (hslM) {
    const hDeg = +hslM[1], s = +hslM[2] / 100, l = +hslM[3] / 100;
    const a4 = hslM[4] !== undefined
      ? (hslM[4].endsWith('%') ? parseFloat(hslM[4]) / 100 : +hslM[4])
      : 1;
    const k = (n: number) => (n + hDeg / 30) % 12;
    const c = s * Math.min(l, 1 - l);
    const f = (n: number) =>
      Math.round((l - c * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))) * 255);
    return [f(0), f(8), f(4), a4];
  }

  // oklch(L C H [/ A])  — L: 0-1 또는 0%-100%, C: 0-0.5, H: 0-360
  const oklchM = color.match(/oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/);
  if (oklchM) {
    const Lraw = oklchM[1], Craw = oklchM[2];
    const LL = Lraw.endsWith('%') ? parseFloat(Lraw)/100 : +Lraw;
    const CC = Craw.endsWith('%') ? parseFloat(Craw)/100*0.4 : +Craw;
    const HH = +oklchM[3];
    const aa = oklchM[4] !== undefined
      ? (oklchM[4].endsWith('%') ? parseFloat(oklchM[4])/100 : +oklchM[4])
      : 1;
    const [r,g,b] = oklchToRgb255(LL, CC, HH);
    return [r, g, b, aa];
  }

  // oklab(L a b [/ A])
  const oklabM = color.match(/oklab\(\s*([\d.]+%?)\s+(-?[\d.]+%?)\s+(-?[\d.]+%?)(?:\s*\/\s*([\d.]+%?))?\s*\)/);
  if (oklabM) {
    const LL = oklabM[1].endsWith('%') ? parseFloat(oklabM[1])/100 : +oklabM[1];
    const AA = oklabM[2].endsWith('%') ? parseFloat(oklabM[2])/100*0.4 : +oklabM[2];
    const BB = oklabM[3].endsWith('%') ? parseFloat(oklabM[3])/100*0.4 : +oklabM[3];
    const aa = oklabM[4] !== undefined
      ? (oklabM[4].endsWith('%') ? parseFloat(oklabM[4])/100 : +oklabM[4])
      : 1;
    const [r,g,b] = oklabToRgb255(LL, AA, BB);
    return [r, g, b, aa];
  }

  // color(srgb R G B [/ A])  또는 color(srgb-linear ...)  — 0-1 범위
  const colorFnM = color.match(/color\(\s*([\w-]+)\s+(-?[\d.]+%?)\s+(-?[\d.]+%?)\s+(-?[\d.]+%?)(?:\s*\/\s*([\d.]+%?))?\s*\)/);
  if (colorFnM) {
    const space = colorFnM[1];
    let rr = +colorFnM[2], gg = +colorFnM[3], bb = +colorFnM[4];
    const aa = colorFnM[5] !== undefined
      ? (colorFnM[5].endsWith('%') ? parseFloat(colorFnM[5])/100 : +colorFnM[5])
      : 1;
    if (space === 'srgb') {
      return [Math.round(Math.max(0,Math.min(1,rr))*255), Math.round(Math.max(0,Math.min(1,gg))*255), Math.round(Math.max(0,Math.min(1,bb))*255), aa];
    }
    if (space === 'srgb-linear') {
      return [Math.round(linearToSrgb(rr)*255), Math.round(linearToSrgb(gg)*255), Math.round(linearToSrgb(bb)*255), aa];
    }
    if (space === 'display-p3') {
      // Display P3 → linear sRGB matrix
      const lr = srgbToLinear(rr), lg = srgbToLinear(gg), lb = srgbToLinear(bb);
      const lrS =  1.2249401*lr - 0.2249401*lg;
      const lgS = -0.0420576*lr + 1.0420576*lg;
      const lbS =                              1.0*lb; // simplified (P3 blue ≈ sRGB blue)
      return [Math.round(linearToSrgb(lrS)*255), Math.round(linearToSrgb(lgS)*255), Math.round(linearToSrgb(lbS)*255), aa];
    }
  }

  return null;
}

/** 그라디언트 / box-shadow 문자열에서 색상 파싱 (rgb, oklch 등 포함) */
function parseColorsFromStr(str: string): Array<[number,number,number,number]> {
  const results: Array<[number,number,number,number]> = [];
  // rgb()/rgba()
  const rgbPat = /rgba?\([^)]+\)/g;
  let m: RegExpExecArray | null;
  while ((m = rgbPat.exec(str)) !== null) {
    const p = parseColor(m[0]); if (p) results.push(p);
  }
  // oklch()/oklab()/hsl() — 이미 getComputedStyle이 rgb로 변환하는 경우가 대부분이나 혹시 모르니 처리
  const modernPat = /(?:oklch|oklab|hsl|hsla|color)\([^)]+\)/g;
  while ((m = modernPat.exec(str)) !== null) {
    const p = parseColor(m[0]); if (p) results.push(p);
  }
  return results;
}

function toHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function isTransparent(color: string): boolean {
  if (!color || color === 'transparent' || color === 'none') return true;
  const parsed = parseColor(color);
  return parsed !== null && parsed[3] === 0;
}

// ─── 스타일시트 맵 (단일 순회 통합) ─────────────────────────────────────────
// cssVarMap  : hex → CSS 변수명[]  (--custom-property 선언 역매핑)
// sheetRuleMap: hex → 해당 색상을 사용하는 CSS 선택자/속성 목록

interface SheetRule {
  selector: string;
  prop: string;
  usesVar: boolean;
  varName?: string;
}

interface SheetMaps {
  cssVarMap: Map<string, string[]>;
  sheetRuleMap: Map<string, SheetRule[]>;
}

const COLOR_PROPS_CSS = [
  'background-color', 'color', 'border-color', 'outline-color',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'fill', 'stroke', 'text-decoration-color',
];

function buildSheetMaps(): SheetMaps {
  const cssVarMap    = new Map<string, string[]>();
  const sheetRuleMap = new Map<string, SheetRule[]>();
  const rootComputed = getComputedStyle(document.documentElement);

  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      Array.from(sheet.cssRules || []).forEach((rule) => {
        if (!(rule instanceof CSSStyleRule)) return;
        const style = rule.style;

        // ① CSS 변수 선언 수집 (--xxx: <color>)
        for (let i = 0; i < style.length; i++) {
          const p = style[i];
          if (!p.startsWith('--')) continue;
          let val = rootComputed.getPropertyValue(p).trim();
          if (!val) val = style.getPropertyValue(p).trim();
          if (!val) continue;
          const parsed = parseColor(val);
          if (!parsed) continue;
          const hex = toHex(parsed[0], parsed[1], parsed[2]);
          const existing = cssVarMap.get(hex) ?? [];
          if (!existing.includes(p)) cssVarMap.set(hex, [...existing, p]);
        }

        // ② 색상 속성 규칙 수집
        COLOR_PROPS_CSS.forEach((prop) => {
          const val = style.getPropertyValue(prop).trim();
          if (!val) return;

          const usesVar = /var\(--[^)]+\)/.test(val);
          const varMatch = val.match(/var\((--[^),\s]+)/);
          const varName = varMatch?.[1];

          // var() 선언은 computedStyle로 값을 알 수 없으므로 규칙만 기록
          // (실제 hex 값은 요소의 getComputedStyle 시점에 확인)
          if (usesVar) {
            // var() 규칙은 hex 없이 selector 매핑 테이블에 따로 보관
            // → sheetRuleMap에는 hex '' 로 저장 (요소 매칭 시 사용)
            const key = `var:${rule.selectorText}:${prop}`;
            sheetRuleMap.set(key, [{ selector: rule.selectorText, prop, usesVar: true, varName }]);
            return;
          }

          const parsed = parseColor(val);
          if (!parsed) return;
          const hex = toHex(parsed[0], parsed[1], parsed[2]);
          const existing = sheetRuleMap.get(hex) ?? [];
          existing.push({ selector: rule.selectorText, prop, usesVar: false, varName: undefined });
          sheetRuleMap.set(hex, existing);
        });
      });
    } catch {
      // cross-origin stylesheet
    }
  });

  return { cssVarMap, sheetRuleMap };
}

// ─── 향상된 CSS 분석 (raw text 파싱 + CSS 변수 체인 해결) ─────────────────────

async function fetchStyleSheetText(sheet: CSSStyleSheet): Promise<string> {
  // linked stylesheet: background service worker를 통해 CORS-free fetch
  if (sheet.href) {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'FETCH_STYLESHEET', url: sheet.href });
      if (res?.text) return res.text;
    } catch {}
  }
  // inline <style>: cssRules로 fallback
  try {
    return Array.from(sheet.cssRules).map((r) => r.cssText).join('\n');
  } catch {}
  return '';
}

/**
 * 모든 stylesheet 원문(raw text)을 파싱해
 * CSS 변수 선언을 완전히 추출하고 var() 참조 체인을 해결한다.
 *
 * CSSOM buildSheetMaps()와 달리:
 * - @theme / @layer / @media / @scope 블록 내부의 변수도 캡처
 * - Tailwind v4 @theme 인라인 변수 포함
 * - background service worker를 통해 외부 stylesheet 원문 획득 (CORS-free)
 * - var(--a) → var(--b) → #hex 체인 완전 해소
 */
async function buildCssVarMap(): Promise<Map<string, string[]>> {
  const cssVarMap        = new Map<string, string[]>();
  const rawVarValues     = new Map<string, string>();  // varName → raw 선언값

  // 1. <style> 태그 textContent 직접 수집 (CSSOM 우회, @theme 등 원문 그대로)
  const texts: string[] = [];
  document.querySelectorAll('style').forEach((el) => {
    if (el.textContent) texts.push(el.textContent);
  });

  // 2. linked stylesheet 원문 fetch (localhost에서 cross-origin 없음)
  const sheetResults = await Promise.allSettled(
    Array.from(document.styleSheets).map(fetchStyleSheetText)
  );
  sheetResults.forEach((r) => {
    if (r.status === 'fulfilled' && r.value) texts.push(r.value);
  });

  const fullText = texts.join('\n');

  // 3. --var-name: value 선언 전체 추출 (모든 @rule 블록 포함)
  const varDeclRe = /(--[\w-]+)\s*:\s*([^;}\n]+)/g;
  let m: RegExpExecArray | null;
  while ((m = varDeclRe.exec(fullText)) !== null) {
    const name = m[1].trim();
    const val  = m[2].trim();
    if (!rawVarValues.has(name)) rawVarValues.set(name, val);
  }

  // 4. CSS 변수 체인 해결: --a: var(--b) → --b의 실제 색상값까지 재귀 추적
  function resolveVar(name: string, seen = new Set<string>()): string | null {
    if (seen.has(name)) return null;  // 순환 참조 방지
    seen.add(name);
    const raw =
      rawVarValues.get(name) ??
      getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    if (!raw) return null;
    const varRef = raw.match(/var\(\s*(--[\w-]+)/);
    if (varRef) return resolveVar(varRef[1], seen);
    return raw;
  }

  // 5. 해결된 값을 parseColor → hex → cssVarMap에 등록
  rawVarValues.forEach((_, name) => {
    const resolved = resolveVar(name);
    if (!resolved) return;
    const parsed = parseColor(resolved);
    if (!parsed) return;
    const hex      = toHex(parsed[0], parsed[1], parsed[2]);
    const existing = cssVarMap.get(hex) ?? [];
    if (!existing.includes(name)) cssVarMap.set(hex, [...existing, name]);
  });

  return cssVarMap;
}

// ─── Tailwind 클래스 감지 ─────────────────────────────────────────────────────

const TW_PROP_PREFIXES: Record<string, string[]> = {
  'background-color': ['bg-'],
  'color': ['text-', 'decoration-', 'placeholder-', 'caret-', 'accent-'],
  'border-color': ['border-', 'border-t-', 'border-r-', 'border-b-', 'border-l-', 'divide-', 'ring-'],
  'outline-color': ['outline-', 'ring-'],
};

// 표준 Tailwind 클래스명 패턴 (e.g. bg-blue-500, text-white)
const TW_CLASS_BASE_PATTERN =
  /^(bg|text|border|border-[trbl]|divide|ring|outline|decoration|placeholder|caret|accent|fill|stroke|from|to|via)-(transparent|black|white|inherit|current|[a-z]+-(?:\d{1,3}|DEFAULT)|[a-z]+)(\/[\d.]+)?$/;

// arbitrary 값 패턴 (e.g. bg-[#fff], text-[rgb(1,2,3)])
const TW_ARBITRARY_PATTERN =
  /^(bg|text|border|fill|stroke|decoration|caret|accent|outline|ring|divide|from|to|via)-\[.+\]$(\/[\d.]+)?/;

// variant prefix stripper (e.g. "dark:", "hover:sm:" → base class)
const TW_VARIANT_RE = /^(?:[\w-]+:)+/;

function findTailwindClass(el: Element, prop: string): string | undefined {
  const prefixes = TW_PROP_PREFIXES[prop];
  if (!prefixes) return undefined;
  return Array.from(el.classList).find((cls) => {
    const base = cls.replace(TW_VARIANT_RE, ''); // variant 제거
    return (
      prefixes.some((p) => base.startsWith(p)) &&
      (TW_CLASS_BASE_PATTERN.test(base) || TW_ARBITRARY_PATTERN.test(base))
    );
  });
}

function extractClassesFromSelector(selector: string): string[] {
  return selector.match(/\.[\w-]+/g) ?? [];
}

// ─── 메인 색상 추출 ───────────────────────────────────────────────────────────

const COLOR_PROP_DEFS: { prop: string; type: UsageType }[] = [
  { prop: 'background-color',      type: 'background' },
  { prop: 'color',                 type: 'text' },
  { prop: 'border-color',          type: 'border' },
  { prop: 'border-top-color',      type: 'border' },
  { prop: 'border-right-color',    type: 'border' },
  { prop: 'border-bottom-color',   type: 'border' },
  { prop: 'border-left-color',     type: 'border' },
  { prop: 'outline-color',         type: 'border' },
  { prop: 'text-decoration-color', type: 'text' },
  { prop: 'caret-color',           type: 'text' },   // 텍스트 입력 커서
  { prop: 'accent-color',          type: 'other' },  // 폼/체크박스 강조색
  { prop: 'fill',                  type: 'other' },  // SVG
  { prop: 'stroke',                type: 'other' },  // SVG
  { prop: 'column-rule-color',     type: 'border' }, // 다단 구분선
];

// ─── 도큐먼트 유틸 (iframe + Shadow DOM 지원) ────────────────────────────────

// 접근 가능한 모든 Document (top + 동일 출처 iframe)
function getAllDocuments(): Document[] {
  const docs: Document[] = [document];
  const visited = new Set<Document>();
  visited.add(document);

  function collectFromRoot(root: Document | ShadowRoot) {
    root.querySelectorAll('*').forEach((el) => {
      // Shadow DOM 내부도 재귀 탐색
      if ((el as HTMLElement).shadowRoot) {
        collectFromRoot((el as HTMLElement).shadowRoot!);
      }
      if (el.tagName === 'IFRAME') {
        try {
          const doc = (el as HTMLIFrameElement).contentDocument;
          if (doc && !visited.has(doc)) {
            visited.add(doc);
            docs.push(doc);
            collectFromRoot(doc); // 중첩 iframe도 탐색
          }
        } catch {} // cross-origin
      }
    });
  }

  collectFromRoot(document);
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

function extractColors(overrideCssVarMap?: Map<string, string[]>): ColorEntry[] {
  const { cssVarMap: csomCssVarMap, sheetRuleMap } = buildSheetMaps();

  // DEV 모드에서 주입된 devCssVarMap과 CSSOM 맵을 병합 (dev 맵이 우선)
  let cssVarMap = csomCssVarMap;
  if (overrideCssVarMap) {
    cssVarMap = new Map(csomCssVarMap);
    overrideCssVarMap.forEach((vars, hex) => {
      const existing = cssVarMap.get(hex) ?? [];
      const merged   = [...new Set([...vars, ...existing])];
      cssVarMap.set(hex, merged);
    });
  }

  lastCssVarMap = cssVarMap; // replaceColor에서 CSS 변수 직접 수정에 사용
  // 키: hex → 동일 색상은 용도(BG/TXT/BD)와 무관하게 하나의 카드로 합침
  const colorMap = new Map<string, ColorEntry>();

  // colorMap 에 항목 생성/누적을 담당하는 헬퍼
  function addToMap(
    hex: string, raw: string, type: UsageType, a: number,
    source: ColorSource, elementId: string,
    className?: string, cssVarName?: string
  ) {
    const mapKey = hex; // 동일 색상은 하나로 합침
    const usage: ColorUsage = { elementId, usageType: type, source, className, cssVarName };
    if (colorMap.has(mapKey)) {
      const entry = colorMap.get(mapKey)!;
      entry.count++;
      entry.usages.push(usage);
      if (!entry.usageTypes.includes(type)) entry.usageTypes.push(type);
      if (!entry.sources.includes(source)) entry.sources.push(source);
      if (className && source === 'tailwind' && !entry.tailwindClasses.includes(className))
        entry.tailwindClasses.push(className);
      if (className && source === 'stylesheet' && !entry.selectorClasses.includes(className))
        entry.selectorClasses.push(className);
      if (cssVarName && !entry.cssVarNames.includes(cssVarName))
        entry.cssVarNames.push(cssVarName);
    } else {
      colorMap.set(mapKey, {
        key: mapKey, hex, initialHex: hex, original: raw, usageTypes: [type],
        usages: [usage], count: 1, opacity: a,
        sources: [source],
        cssVarNames:     cssVarName  ? [cssVarName]  : [],
        tailwindClasses: className && source === 'tailwind'    ? [className] : [],
        selectorClasses: className && source === 'stylesheet'   ? [className] : [],
      });
    }
  }

  getAllElements().forEach((htmlEl, idx) => {
    const elementId = `cl-${idx}`;
    htmlEl.dataset.colorlensId = elementId;

    const win = htmlEl.ownerDocument.defaultView ?? window;
    const cs  = win.getComputedStyle(htmlEl);

    COLOR_PROP_DEFS.forEach(({ prop, type }) => {
      const raw = cs.getPropertyValue(prop).trim();
      if (!raw || isTransparent(raw)) return;

      const parsed = parseColor(raw);
      if (!parsed) return;

      const [r, g, b, a] = parsed;
      const hex = toHex(r, g, b);

      // ─── 소스 감지 (개선된 우선순위) ────────────────────────────────
      let source: ColorSource = 'stylesheet';
      let className: string | undefined;
      let cssVarName: string | undefined;

      const inlineVal = htmlEl.style.getPropertyValue(prop).trim();
      const twClass   = findTailwindClass(htmlEl, prop);

      if (inlineVal) {
        // 1순위: 인라인 스타일 — var() 사용 여부 확인
        const iVarMatch = inlineVal.match(/var\((--[^),\s]+)/);
        if (iVarMatch) { source = 'css-var'; cssVarName = iVarMatch[1]; }
        else { source = 'inline'; }
      } else if (twClass) {
        // 2순위: Tailwind 클래스 (variant/arbitrary 포함)
        source = 'tailwind';
        className = twClass;
      } else {
        // 3순위: 스타일시트 규칙 매칭
        //   → 규칙에 var()가 있으면 css-var, 없으면 stylesheet
        const rules = sheetRuleMap.get(hex) ?? [];
        const matchedRule = rules.find((rule) => {
          try { return htmlEl.matches(rule.selector); } catch { return false; }
        });
        if (matchedRule?.usesVar && matchedRule.varName) {
          source = 'css-var';
          cssVarName = matchedRule.varName;
        } else if (matchedRule) {
          source = 'stylesheet';
          const classes = extractClassesFromSelector(matchedRule.selector);
          className = classes[classes.length - 1];
        } else if (cssVarMap.has(hex)) {
          // 4순위: hex → CSS 변수명 fallback
          source = 'css-var';
          cssVarName = cssVarMap.get(hex)![0];
        }
      }

      addToMap(hex, raw, type, a, source, elementId, className, cssVarName);
    });

    // ─── background-image 그라디언트 컬러 추출 ────────────────────────
    const bgImg = cs.getPropertyValue('background-image').trim();
    if (bgImg && bgImg !== 'none' && /(linear|radial|conic)-gradient/.test(bgImg)) {
      parseColorsFromStr(bgImg).forEach(([r, g, b, a]) => {
        if (a === 0) return;
        addToMap(toHex(r,g,b), bgImg, 'background', a, 'stylesheet', elementId);
      });
    }

    // ─── box-shadow 컬러 추출 ─────────────────────────────────────────
    const boxShadow = cs.getPropertyValue('box-shadow').trim();
    if (boxShadow && boxShadow !== 'none') {
      parseColorsFromStr(boxShadow).forEach(([r, g, b, a]) => {
        if (a === 0) return;
        addToMap(toHex(r,g,b), boxShadow, 'other', a, 'stylesheet', elementId);
      });
    }

    // ─── 의사요소 (::before / ::after) ─────────────────────────────────
    for (const pseudo of ['::before', '::after'] as const) {
      const pcs     = win.getComputedStyle(htmlEl, pseudo);
      const content = pcs.getPropertyValue('content');
      // content가 none/normal이면 의사요소가 없는 것으로 간주
      if (!content || content === 'none' || content === 'normal') continue;
      const pseudoId = `${elementId}-${pseudo === '::before' ? 'pb' : 'pa'}`;
      COLOR_PROP_DEFS.forEach(({ prop, type }) => {
        const raw = pcs.getPropertyValue(prop).trim();
        if (!raw || isTransparent(raw)) return;
        const parsed = parseColor(raw);
        if (!parsed) return;
        const [r, g, b, a] = parsed;
        addToMap(toHex(r, g, b), raw, type, a, 'stylesheet', pseudoId);
      });
    }
  });

  // ─── SVG 그라디언트 stop 색상 추출 ─────────────────────────────────────
  // <linearGradient>/<radialGradient> 안의 <stop stop-color="..."> 는
  // getAllElements() 순회 시 getComputedStyle('fill') 로 잡히지 않으므로 별도 처리
  getAllDocuments().forEach((doc) => {
    doc.querySelectorAll<SVGStopElement>('linearGradient stop, radialGradient stop').forEach((stop, idx) => {
      // stop-color 속성 또는 스타일 우선 (presentation attribute fallback)
      const win2 = stop.ownerDocument.defaultView ?? window;
      const cs   = win2.getComputedStyle(stop);
      const raw  = cs.getPropertyValue('stop-color').trim()
                || stop.getAttribute('stop-color')
                || '';
      if (!raw || isTransparent(raw)) return;
      const parsed = parseColor(raw);
      if (!parsed) return;
      const [r, g, b, a] = parsed;
      const stopOpacityStr = cs.getPropertyValue('stop-opacity').trim()
                          || stop.getAttribute('stop-opacity')
                          || '1';
      const stopAlpha = a * parseFloat(stopOpacityStr);
      if (stopAlpha === 0) return;
      const gradientId = stop.closest('[id]')?.id ?? `gradient-${idx}`;
      addToMap(toHex(r, g, b), raw, 'other', stopAlpha, 'stylesheet', `svg-stop-${gradientId}-${idx}`);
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
        const parsed = parseColor(cs.getPropertyValue(prop).trim());
        return parsed ? toHex(parsed[0], parsed[1], parsed[2]) === hex : false;
      });
      if (matches) el.classList.add(HIGHLIGHT_CLASS);
    });
  });

  // 하이라이트된 요소 중 뷰포트 밖에 있는 첫 번째 요소로 스크롤
  const highlighted = Array.from(document.querySelectorAll<HTMLElement>(`.${HIGHLIGHT_CLASS}`));
  if (highlighted.length === 0) return;

  const inViewport = (el: HTMLElement): boolean => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  };

  // 뷰포트 안에 있는 요소가 하나도 없을 때만 스크롤
  const anyVisible = highlighted.some(inViewport);
  if (!anyVisible) {
    highlighted[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function clearHighlight(): void {
  getAllDocuments().forEach((doc) => {
    doc.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((el) => el.classList.remove(HIGHLIGHT_CLASS));
  });
}

// ─── HSL ↔ HEX 변환 (커스텀 피커용) ─────────────────────────────────────────

function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const ll = (max + min) / 2;
  if (max === min) return [0, 0, Math.round(ll * 100)];
  const d = max - min;
  const ss = ll > 0.5 ? d / (2 - max - min) : d / (max + min);
  let hh = 0;
  if (max === r) hh = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) hh = (b - r) / d + 2;
  else hh = (r - g) / d + 4;
  return [Math.round(hh * 60), Math.round(ss * 100), Math.round(ll * 100)];
}

function hslToHex(h: number, s: number, l: number): string {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    Math.round((l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))) * 255);
  return '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

// ─── 페이지 내 커스텀 컬러피커 (Shadow DOM, opencolor 디자인) ─────────────────

const PAGE_PICKER_ID = 'opencolor-picker-host';
const PAGE_PICKER_OVERLAY_ID = 'opencolor-picker-overlay';

function isPickerTarget(e: Event): boolean {
  const host = document.getElementById(PAGE_PICKER_ID);
  if (!host) return false;
  return e.composedPath().includes(host);
}

let pickerCancelFn: (() => void) | null = null;

function hidePagePicker(): void {
  pickerCancelFn = null;
  document.getElementById(PAGE_PICKER_ID)?.remove();
  document.getElementById(PAGE_PICKER_OVERLAY_ID)?.remove();
}

function showPagePicker(fromHex: string, cx: number, cy: number, overrideCssVarMap?: Map<string, string[]>): void {
  const pickMap = overrideCssVarMap ?? lastCssVarMap;
  hidePagePicker();
  hideHoverMenu();
  // 사이드패널 카드 피커 닫기
  try { chrome.runtime.sendMessage({ type: 'CLOSE_CARD_PICKER' }, () => { void chrome.runtime.lastError; }); } catch (_) {}

  // 배경 오버레이
  const overlay = document.createElement('div');
  overlay.id = PAGE_PICKER_OVERLAY_ID;
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.3);z-index:2147483646;pointer-events:auto;';
  overlay.addEventListener('click', () => hidePagePicker());
  document.body.appendChild(overlay);

  getAllDocuments().forEach((doc) => {
    doc.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach((el) => el.classList.remove(PICK_HOVER_CLASS));
  });

  // ── 로컬 HSV 변환 헬퍼 ──────────────────────────────────────────────────
  function hexToHsv(hex: string): [number, number, number] {
    const r = parseInt(hex.slice(1,3),16)/255, g = parseInt(hex.slice(3,5),16)/255, b = parseInt(hex.slice(5,7),16)/255;
    const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max-min;
    let h = 0;
    if (d !== 0) {
      if (max===r) h = ((g-b)/d+(g<b?6:0))/6;
      else if (max===g) h = ((b-r)/d+2)/6;
      else h = ((r-g)/d+4)/6;
    }
    return [Math.round(h*360), max===0?0:Math.round(d/max*100), Math.round(max*100)];
  }
  function _hsvToHex(h: number, s: number, v: number): string {
    h%=360; s/=100; v/=100;
    const c=v*s, x=c*(1-Math.abs(((h/60)%2)-1)), m=v-c;
    let r=0,g=0,b=0;
    if(h<60){r=c;g=x;}else if(h<120){r=x;g=c;}else if(h<180){g=c;b=x;}else if(h<240){g=x;b=c;}else if(h<300){r=x;b=c;}else{r=c;b=x;}
    return '#'+[r+m,g+m,b+m].map(n=>Math.round(n*255).toString(16).padStart(2,'0')).join('');
  }
  function _hsvToRgb(h: number, s: number, v: number): [number,number,number] {
    h%=360; s/=100; v/=100;
    const c=v*s, x=c*(1-Math.abs(((h/60)%2)-1)), m=v-c;
    let r=0,g=0,b=0;
    if(h<60){r=c;g=x;}else if(h<120){r=x;g=c;}else if(h<180){g=c;b=x;}else if(h<240){g=x;b=c;}else if(h<300){r=x;b=c;}else{r=c;b=x;}
    return [Math.round((r+m)*255),Math.round((g+m)*255),Math.round((b+m)*255)];
  }

  const [initH, initS, initV] = hexToHsv(fromHex);
  let pH = initH, pS = initS, pV = initV;
  let colorFmt: 'hex'|'rgb'|'hsv' = 'hex';
  let currentHex = fromHex;
  const originalHex = fromHex;

  const PW = 260, PH_EST = 544;
  const px = Math.max(8, Math.min(cx + 12, window.innerWidth  - PW - 8));
  const py = Math.max(8, Math.min(cy + 12, window.innerHeight - PH_EST - 8));

  const host = document.createElement('div');
  host.id = PAGE_PICKER_ID;
  host.style.cssText = `position:fixed;top:${py}px;left:${px}px;z-index:2147483647;`;
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `<style>
*{box-sizing:border-box;margin:0;padding:0;}
.p{background:#fff;width:260px;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.35);user-select:none;}
.pal{position:relative;width:260px;height:260px;cursor:crosshair;overflow:hidden;}
.pal-sat{position:absolute;inset:0;}
.pal-dark{position:absolute;inset:0;background:linear-gradient(to top,#000,transparent);}
.pal-cur{position:absolute;width:8px;height:8px;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.3);pointer-events:none;transform:translate(-50%,-50%);}
.sl{position:relative;width:260px;height:24px;cursor:pointer;}
.sl-t{position:absolute;top:0;width:3px;height:24px;background:#fff;pointer-events:none;transform:translateX(-50%);}
.prev-row{display:flex;gap:20px;align-items:center;padding:20px;}
.sw{width:80px;height:80px;flex-shrink:0;}
.fmt-area{flex:1;display:flex;flex-direction:column;align-items:center;}
.fmt-sel{position:relative;width:120px;}
.fmt-btn{background:#fff;border:1px solid #b1b6bf;display:flex;align-items:center;height:30px;padding:0 8px;width:120px;cursor:pointer;font:500 14px/1 system-ui,sans-serif;color:#010814;box-shadow:0 1px 2px rgba(5,32,81,.05);gap:4px;}
.fmt-btn span{flex:1;}
.fmt-drop{position:absolute;top:100%;left:0;width:120px;background:#fff;border:1px solid #b1b6bf;border-top:none;box-shadow:0 1px 2px rgba(5,32,81,.05);z-index:99;display:none;}
.fmt-drop.open{display:block;}
.fmt-opt{padding:8px;font:500 14px/1 system-ui,sans-serif;color:#010814;cursor:pointer;}
.fmt-opt:hover{background:#f3f4f6;}
.val-wrap{background:#e6e7ea;display:flex;align-items:center;width:120px;height:32px;padding:0 4px;margin-top:10px;}
.val-pfx{font:500 14px/1 system-ui,sans-serif;color:#354259;margin-left:4px;margin-right:-2px;flex-shrink:0;}
.val-inp{background:transparent;text-align:center;font:500 14px/1 system-ui,sans-serif;color:#354259;border:none;outline:none;width:100%;}
.tri-wrap{display:flex;gap:4px;margin-top:10px;}
.tri-field{display:flex;flex-direction:column;align-items:center;gap:2px;}
.tri-inp{width:34px;height:32px;text-align:center;background:#e6e7ea;border:none;outline:none;font:500 13px/1 system-ui,sans-serif;color:#354259;}
.tri-lbl{font:500 11px/1 system-ui,sans-serif;color:#888;}
.btns{display:flex;width:260px;}
.btn{flex:1;height:50px;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;}
.btn img{transition:transform .15s ease;}
.btn:hover img{transform:scale(1.15);}
.btn-c{background:#777;}.btn-s{background:#999;}
</style><div class="p">
<div class="pal" id="pal"><div class="pal-sat" id="pal-sat"></div><div class="pal-dark"></div><div class="pal-cur" id="pal-cur"></div></div>
<div class="sl" id="hue-sl" style="background:linear-gradient(to right,hsl(0,100%,50%) 0%,hsl(60,100%,50%) 16.67%,hsl(120,100%,50%) 33.33%,hsl(180,100%,50%) 50%,hsl(240,100%,50%) 66.67%,hsl(300,100%,50%) 83.33%,hsl(360,100%,50%) 100%)"><div class="sl-t" id="hue-t"></div></div>
<div class="sl" id="sat-sl"><div class="sl-t" id="sat-t"></div></div>
<div class="sl" id="val-sl"><div class="sl-t" id="val-t"></div></div>
<div class="prev-row">
  <div class="sw" id="sw"></div>
  <div class="fmt-area">
    <div class="fmt-sel">
      <div class="fmt-btn" id="fmt-btn"><span id="fmt-lbl">HEX</span><svg width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1L5 5L9 1" stroke="#888" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <div class="fmt-drop" id="fmt-drop"><div class="fmt-opt" data-fmt="hex">HEX</div><div class="fmt-opt" data-fmt="rgb">RGB</div><div class="fmt-opt" data-fmt="hsv">HSV</div></div>
    </div>
    <div class="val-wrap" id="val-wrap"><span class="val-pfx" id="val-pfx">#</span><input class="val-inp" id="val-inp" type="text" maxlength="9"></div>
    <div class="tri-wrap" id="tri-wrap" style="display:none">
      <div class="tri-field"><input class="tri-inp" id="tri-0" type="text" maxlength="3"><span class="tri-lbl" id="tri-lbl-0">R</span></div>
      <div class="tri-field"><input class="tri-inp" id="tri-1" type="text" maxlength="3"><span class="tri-lbl" id="tri-lbl-1">G</span></div>
      <div class="tri-field"><input class="tri-inp" id="tri-2" type="text" maxlength="3"><span class="tri-lbl" id="tri-lbl-2">B</span></div>
    </div>
  </div>
</div>
<div class="btns">
  <button class="btn btn-c" id="btn-c"><img src="${ICON_CANCEL_URL}" width="40" height="40" alt="Cancel"></button>
  <button class="btn btn-s" id="btn-s"><img src="${ICON_OK_URL}" width="40" height="40" alt="OK"></button>
</div></div>`;

  document.body.appendChild(host);

  const palEl   = shadow.getElementById('pal')!;
  const palSat  = shadow.getElementById('pal-sat')! as HTMLElement;
  const palCur  = shadow.getElementById('pal-cur')! as HTMLElement;
  const hueSl   = shadow.getElementById('hue-sl')! as HTMLElement;
  const hueT    = shadow.getElementById('hue-t')!  as HTMLElement;
  const satSl   = shadow.getElementById('sat-sl')! as HTMLElement;
  const satT    = shadow.getElementById('sat-t')!  as HTMLElement;
  const valSl   = shadow.getElementById('val-sl')! as HTMLElement;
  const valT    = shadow.getElementById('val-t')!  as HTMLElement;
  const swEl    = shadow.getElementById('sw')!     as HTMLElement;
  const fmtBtn  = shadow.getElementById('fmt-btn')! as HTMLElement;
  const fmtLbl  = shadow.getElementById('fmt-lbl')! as HTMLElement;
  const fmtDrop = shadow.getElementById('fmt-drop')! as HTMLElement;
  const valWrap = shadow.getElementById('val-wrap')! as HTMLElement;
  const valPfx  = shadow.getElementById('val-pfx')! as HTMLElement;
  const valInp  = shadow.getElementById('val-inp')! as HTMLInputElement;
  const triWrap = shadow.getElementById('tri-wrap')! as HTMLElement;
  const tri0    = shadow.getElementById('tri-0')! as HTMLInputElement;
  const tri1    = shadow.getElementById('tri-1')! as HTMLInputElement;
  const tri2    = shadow.getElementById('tri-2')! as HTMLInputElement;
  const triLbl0 = shadow.getElementById('tri-lbl-0')! as HTMLElement;
  const triLbl1 = shadow.getElementById('tri-lbl-1')! as HTMLElement;
  const triLbl2 = shadow.getElementById('tri-lbl-2')! as HTMLElement;
  const btnC    = shadow.getElementById('btn-c')!  as HTMLButtonElement;
  const btnS    = shadow.getElementById('btn-s')!  as HTMLButtonElement;

  function syncUI() {
    const hex = _hsvToHex(pH, pS, pV);
    if (hex !== currentHex) { replaceColor(currentHex, hex, pickMap); currentHex = hex; }
    palSat.style.background = `linear-gradient(to right,hsl(${pH},100%,100%),hsl(${pH},100%,50%))`;
    palCur.style.left = pS + '%';
    palCur.style.top  = (100 - pV) + '%';
    satSl.style.background = `linear-gradient(to right,hsl(${pH},0%,50%),hsl(${pH},100%,50%))`;
    valSl.style.background = `linear-gradient(to right,hsl(${pH},${pS}%,0%),hsl(${pH},${pS}%,100%))`;
    hueT.style.left = (pH / 360 * 100) + '%';
    satT.style.left = pS + '%';
    valT.style.left = pV + '%';
    swEl.style.background = hex;
    swEl.style.border = hex.toLowerCase() === '#ffffff' ? '1px solid #ddd' : 'none';
    if (colorFmt === 'rgb') {
      valWrap.style.display = 'none';
      triWrap.style.display = 'flex';
      triLbl0.textContent = 'R'; triLbl1.textContent = 'G'; triLbl2.textContent = 'B';
      const [r,g,b] = _hsvToRgb(pH, pS, pV);
      if (shadow.activeElement !== tri0) tri0.value = String(r);
      if (shadow.activeElement !== tri1) tri1.value = String(g);
      if (shadow.activeElement !== tri2) tri2.value = String(b);
    } else if (colorFmt === 'hsv') {
      valWrap.style.display = 'none';
      triWrap.style.display = 'flex';
      triLbl0.textContent = 'H'; triLbl1.textContent = 'S'; triLbl2.textContent = 'V';
      if (shadow.activeElement !== tri0) tri0.value = String(pH);
      if (shadow.activeElement !== tri1) tri1.value = String(pS);
      if (shadow.activeElement !== tri2) tri2.value = String(pV);
    } else {
      valWrap.style.display = '';
      triWrap.style.display = 'none';
      valPfx.style.display = '';
      valInp.value = hex.slice(1).toUpperCase();
    }
  }
  syncUI();

  let drag: 'pal'|'hue'|'sat'|'val'|null = null;
  function movePal(e: MouseEvent) {
    const r = palEl.getBoundingClientRect();
    pS = Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width,  1)) * 100);
    pV = Math.round(Math.max(0, Math.min(1 - (e.clientY - r.top) / r.height, 1)) * 100);
    syncUI();
  }
  function moveHue(e: MouseEvent) {
    const r = hueSl.getBoundingClientRect();
    pH = Math.min(360, Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 360));
    syncUI();
  }
  function moveSat(e: MouseEvent) {
    const r = satSl.getBoundingClientRect();
    pS = Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 100);
    syncUI();
  }
  function moveVal(e: MouseEvent) {
    const r = valSl.getBoundingClientRect();
    pV = Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 100);
    syncUI();
  }

  palEl.addEventListener('mousedown',  (e: Event) => { drag = 'pal'; movePal(e as MouseEvent); e.stopPropagation(); });
  hueSl.addEventListener('mousedown',  (e: Event) => { drag = 'hue'; moveHue(e as MouseEvent); e.stopPropagation(); });
  satSl.addEventListener('mousedown',  (e: Event) => { drag = 'sat'; moveSat(e as MouseEvent); e.stopPropagation(); });
  valSl.addEventListener('mousedown',  (e: Event) => { drag = 'val'; moveVal(e as MouseEvent); e.stopPropagation(); });

  const onDocMove = (e: Event) => {
    if (!drag) return;
    const me = e as MouseEvent;
    if (drag === 'pal') movePal(me); else if (drag === 'hue') moveHue(me); else if (drag === 'sat') moveSat(me); else moveVal(me);
  };
  const onDocUp = () => { drag = null; };
  document.addEventListener('mousemove', onDocMove);
  document.addEventListener('mouseup',   onDocUp);

  fmtBtn.addEventListener('click', (e: Event) => { e.stopPropagation(); fmtDrop.classList.toggle('open'); });
  fmtDrop.addEventListener('click', (e: Event) => {
    const opt = (e.target as HTMLElement).closest('[data-fmt]') as HTMLElement | null;
    if (!opt) return;
    colorFmt = opt.dataset.fmt as 'hex'|'rgb'|'hsv';
    fmtLbl.textContent = colorFmt.toUpperCase();
    fmtDrop.classList.remove('open');
    syncUI();
  });

  valInp.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      const v = valInp.value.trim();
      if (/^[0-9a-fA-F]{6}$/.test(v)) {
        [pH, pS, pV] = hexToHsv('#' + v); syncUI();
      }
    }
    e.stopPropagation();
  });
  valInp.addEventListener('click', (e: Event) => e.stopPropagation());

  function applyTriInput() {
    const v0 = tri0.value.trim(), v1 = tri1.value.trim(), v2 = tri2.value.trim();
    const n0 = parseInt(v0), n1 = parseInt(v1), n2 = parseInt(v2);
    if (isNaN(n0) || isNaN(n1) || isNaN(n2)) return;
    if (colorFmt === 'rgb' && n0 <= 255 && n1 <= 255 && n2 <= 255) {
      [pH, pS, pV] = hexToHsv('#' + [n0,n1,n2].map(n => n.toString(16).padStart(2,'0')).join('')); syncUI();
    } else if (colorFmt === 'hsv' && n0 <= 360 && n1 <= 100 && n2 <= 100) {
      pH = n0; pS = n1; pV = n2; syncUI();
    }
  }
  [tri0, tri1, tri2].forEach((inp) => {
    inp.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Enter') applyTriInput(); e.stopPropagation(); });
    inp.addEventListener('change', () => applyTriInput());
    inp.addEventListener('focus', (e: Event) => (e.target as HTMLInputElement).select());
    inp.addEventListener('click', (e: Event) => e.stopPropagation());
  });

  shadow.addEventListener('click',  (e: Event) => e.stopPropagation());

  function cleanup() {
    document.removeEventListener('mousemove', onDocMove);
    document.removeEventListener('mouseup',   onDocUp);
  }
  function doApply() {
    cleanup();
    try {
      chrome.runtime.sendMessage({ type: 'COLOR_CHANGED', from: originalHex, to: currentHex }, () => { void chrome.runtime.lastError; });
    } catch (_) { /* extension context invalidated */ }
    hidePagePicker();
  }
  function doCancel() {
    cleanup();
    if (currentHex !== originalHex) replaceColor(currentHex, originalHex, pickMap);
    hidePagePicker();
  }
  pickerCancelFn = doCancel;
  btnC.addEventListener('click', doCancel);
  btnS.addEventListener('click', doApply);
  document.addEventListener('keydown', function onEsc(e: KeyboardEvent) {
    if (e.key === 'Escape') { document.removeEventListener('keydown', onEsc, true); doCancel(); }
  }, true);
}

// ─── 호버 컬러 선택 팝업

const HOVER_MENU_ID = 'opencolor-hover-menu';
const HOVER_OVERLAY_ID = 'opencolor-hover-overlay';
let isMouseOverHoverMenu = false;
let hoverMenuAnchorEl: HTMLElement | null = null;

function isHoverMenuTarget(e: Event): boolean {
  const host = document.getElementById(HOVER_MENU_ID);
  if (!host) return false;
  return e.composedPath().includes(host);
}

function hideHoverMenu(): void {
  document.getElementById(HOVER_MENU_ID)?.remove();
  document.getElementById(HOVER_OVERLAY_ID)?.remove();
  isMouseOverHoverMenu = false;
  hoverMenuAnchorEl = null;
}

// 클릭 시 커러 선택 메뉴 (커러 2개 이상인 경우)
function isLightColor(hex: string): boolean {
  const c = hex.replace('#', '');
  if (c.length < 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return r >= 243 && g >= 243 && b >= 243;
}

function showColorSelectMenu(hexList: string[], el: HTMLElement, cx: number, cy: number): void {
  hideHoverMenu();
  hoverMenuAnchorEl = el;

  const ITEM_H = 40;
  const MENU_W = 176;
  const MENU_H = hexList.length * ITEM_H;
  let x = cx - MENU_W / 2;
  let y = cy + 16;
  x = Math.max(8, Math.min(x, window.innerWidth  - MENU_W - 8));
  if (y + MENU_H > window.innerHeight) y = cy - MENU_H - 8;

  const overlay = document.createElement('div');
  overlay.id = HOVER_OVERLAY_ID;
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.3);z-index:2147483646;pointer-events:auto;';
  overlay.addEventListener('click', () => hideHoverMenu());
  document.body.appendChild(overlay);

  const host = document.createElement('div');
  host.id = HOVER_MENU_ID;
  host.style.cssText = `position:fixed;top:${y}px;left:${x}px;z-index:2147483647;pointer-events:auto;`;

  const shadow = host.attachShadow({ mode: 'open' });
  const USAGE_LABEL: Record<string, string> = {
    'background-color': 'BG', color: 'TXT',
    'border-color': 'BD', 'outline-color': 'OL',
    fill: 'Fill', stroke: 'Stk', 'text-decoration-color': 'Dec',
  };
  const win2 = el.ownerDocument.defaultView ?? window;
  const cs2 = win2.getComputedStyle(el);
  const hexProps = new Map<string, string[]>();
  for (const { prop } of COLOR_PROP_DEFS) {
    if (!isColorPropVisible(cs2, prop)) continue;
    const raw = cs2.getPropertyValue(prop).trim();
    if (!raw || isTransparent(raw)) continue;
    const parsed = parseColor(raw);
    if (!parsed) continue;
    const h = toHex(parsed[0], parsed[1], parsed[2]);
    if (!hexProps.has(h)) hexProps.set(h, []);
    const label = USAGE_LABEL[prop] ?? prop;
    if (!hexProps.get(h)!.includes(label)) hexProps.get(h)!.push(label);
  }

  const swatches = hexList.map((hex, i) => {
    const labels = (hexProps.get(hex) ?? []).join(' · ');
    const isLast = i === hexList.length - 1;
    return `<button class="sw${isLast ? ' last' : ''}" data-hex="${hex}" title="${hex}">
      <span class="dot" style="background:${hex}${isLightColor(hex) ? ';box-shadow:inset 0 0 0 1px #dddddd' : ''}"></span>
      <span class="info">
        <span class="title">${labels || hex.slice(1).toUpperCase()}</span>
        <span class="hexval">${hex.toUpperCase()}</span>
      </span>
    </button>`;
  }).join('');

  shadow.innerHTML = `<style>
*{box-sizing:border-box;margin:0;padding:0;}
.wrap{background:#fff;border-radius:0;overflow:hidden;box-shadow:0 10px 20px rgba(0,0,0,.1);padding:10px 0;}
.sw{display:flex;align-items:center;gap:10px;padding:0 15px;height:${ITEM_H}px;width:100%;background:none;border:none;cursor:pointer;transition:background .1s;text-align:left;}
.sw:hover{background:#f5f5ff;}
.dot{width:30px;height:30px;border-radius:50%;flex-shrink:0;display:block;}
.info{display:flex;flex-direction:column;gap:2px;min-width:0;}
.title{color:#333;font:600 10px/1 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.hexval{color:#666;font:500 9px/1 monospace;}
</style><div class="wrap">${swatches}</div>`;

  document.body.appendChild(host);

  host.addEventListener('mouseenter', () => { isMouseOverHoverMenu = true; });
  host.addEventListener('mouseleave', () => { isMouseOverHoverMenu = false; });

  shadow.addEventListener('click', (e: Event) => {
    const btn = (e.composedPath() as Element[]).find(
      (node) => node instanceof HTMLElement && (node as HTMLElement).dataset.hex
    ) as HTMLElement | undefined;
    if (!btn) return;
    const hex = btn.dataset.hex!;
    e.stopPropagation();
    hideHoverMenu();
    try { chrome.storage.local.set({ ocPicked: { hexList: [hex], ts: Date.now() } }); } catch (_) {}
    const r2 = el.getBoundingClientRect();
    showPagePicker(hex, r2.left + r2.width / 2, r2.top + r2.height / 2, lastPickCssVarMap);
  });
}

// ─── 색상 속성 가시성 체크 (outline/border가 실제로 표시될 때만 색상 포함) ────

function isColorPropVisible(cs: CSSStyleDeclaration, prop: string): boolean {
  if (prop === 'outline-color') {
    const style = cs.getPropertyValue('outline-style').trim();
    return !!style && style !== 'none';
  }
  if (prop === 'border-color') {
    const style = cs.getPropertyValue('border-style').trim();
    if (!style || style === 'none' || style === 'hidden') return false;
    const width = cs.getPropertyValue('border-width').trim();
    return width !== '0px';
  }
  if (prop === 'border-top-color') {
    return cs.getPropertyValue('border-top-style').trim() !== 'none'
      && cs.getPropertyValue('border-top-width').trim() !== '0px';
  }
  if (prop === 'border-right-color') {
    return cs.getPropertyValue('border-right-style').trim() !== 'none'
      && cs.getPropertyValue('border-right-width').trim() !== '0px';
  }
  if (prop === 'border-bottom-color') {
    return cs.getPropertyValue('border-bottom-style').trim() !== 'none'
      && cs.getPropertyValue('border-bottom-width').trim() !== '0px';
  }
  if (prop === 'border-left-color') {
    return cs.getPropertyValue('border-left-style').trim() !== 'none'
      && cs.getPropertyValue('border-left-width').trim() !== '0px';
  }
  return true;
}

// ─── 요소 선택 모드 ──────────────────────────────────────────────────────────

const PICK_HOVER_CLASS = 'colorlens-pick-hover';
const PICK_STYLE_ID = 'colorlens-pick-style';

function injectPickStyleInDoc(doc: Document): void {
  if (doc.getElementById(PICK_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = PICK_STYLE_ID;
  style.textContent = `.${PICK_HOVER_CLASS}{outline:2px dashed #6366f1!important;outline-offset:2px!important;}*{user-select:none!important;cursor:crosshair!important;}`;
  (doc.head ?? doc.documentElement).appendChild(style);
}

let pickModeActive = false;
let pendingPickerHexList: string[] = [];
let pendingPickerEl: HTMLElement | null = null; // 클릭한 요소
let pendingPickerX = 0;
let pendingPickerY = 0;

// Pick 모드 전용 색상 수집
// SVG 요소: fill/stroke만 (color는 상속값이므로 제외)
// HTML 요소: 시각적으로 의미있는 속성만 (caret/accent/text-decoration 제외)
const PICK_HTML_PROPS = [
  'background-color', 'color',
  'border-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'outline-color',
];
const PICK_SVG_PROPS = ['fill', 'stroke'];

// Dev mode: pick 시 요소에 직접 매칭된 CSS 규칙에서 var() 참조를 수집
// 전역 lastCssVarMap은 "동일 hex를 쓰는 모든 변수"를 포함하지만,
// 이 함수는 "이 요소의 이 속성에 실제로 선언된 변수"만 반환한다.
function getElementCssVarHints(el: Element): Map<string, string> {
  const result = new Map<string, string>();
  const win = el.ownerDocument.defaultView ?? window;
  const rootCs = win.getComputedStyle(document.documentElement);
  const allPickProps = [...PICK_HTML_PROPS, ...PICK_SVG_PROPS];

  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      Array.from(sheet.cssRules || []).forEach((rule) => {
        if (!(rule instanceof CSSStyleRule)) return;
        try { if (!el.matches(rule.selectorText)) return; } catch { return; }
        const style = rule.style;
        for (const prop of allPickProps) {
          const val = style.getPropertyValue(prop).trim();
          if (!val) continue;
          const varMatch = val.match(/var\(\s*(--[\w-]+)/);
          if (!varMatch) continue;
          const varName = varMatch[1];
          // CSS 변수 체인 1단계 해소 (var(--a) → var(--b) → #hex)
          let resolved = rootCs.getPropertyValue(varName).trim();
          if (/var\(--/.test(resolved)) {
            const m2 = resolved.match(/var\(\s*(--[\w-]+)/);
            if (m2) resolved = rootCs.getPropertyValue(m2[1]).trim();
          }
          const parsed = parseColor(resolved);
          if (!parsed) continue;
          const h = toHex(parsed[0], parsed[1], parsed[2]);
          if (!result.has(h)) result.set(h, varName);
        }
      });
    } catch { /* cross-origin */ }
  });
  return result;
}

// Pick 시 사용되는 정밀 CSS 변수 맵 (요소 매칭 기반 → collectPickColors 호출 시 갱신)
let lastPickCssVarMap: Map<string, string[]> = new Map();

function collectPickColors(el: Element): string[] {
  const win = el.ownerDocument.defaultView ?? window;
  const cs = win.getComputedStyle(el);
  // SVG 그래픽 요소(rect, path, circle...)는 fill/stroke만 수집
  const isSvgShape = el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg';
  const props = isSvgShape ? PICK_SVG_PROPS : PICK_HTML_PROPS;
  const hexList: string[] = [];

  for (const prop of props) {
    if (!isColorPropVisible(cs, prop)) continue;
    const raw = cs.getPropertyValue(prop).trim();
    if (!raw || isTransparent(raw)) continue;
    const parsed = parseColor(raw);
    if (!parsed) continue;
    const h = toHex(parsed[0], parsed[1], parsed[2]);
    if (!hexList.includes(h)) hexList.push(h);
  }

  // 색상 없으면 가장 가까운 불투명 부모 background-color fallback
  if (hexList.length === 0) {
    let parent = el.parentElement;
    while (parent) {
      const raw = (parent.ownerDocument.defaultView ?? window).getComputedStyle(parent).getPropertyValue('background-color').trim();
      if (!isTransparent(raw)) {
        const parsed = parseColor(raw);
        if (parsed) hexList.push(toHex(parsed[0], parsed[1], parsed[2]));
        break;
      }
      parent = parent.parentElement;
    }
  }

  if (hexList.length === 0) hexList.push('#000000');

  // 요소 매칭 규칙으로 정밀한 CSS 변수 맵 구성
  // → 같은 hex를 공유하는 여러 변수 중 이 요소에 직접 적용된 변수만 사용
  lastPickCssVarMap = new Map(lastCssVarMap);
  getElementCssVarHints(el).forEach((varName, hex) => {
    lastPickCssVarMap.set(hex, [varName]);
  });

  return hexList;
}


function onPickHover(e: MouseEvent): void {
  // 피커 또는 선택 메뉴가 열려 있으면 outline 잠금
  if (document.getElementById(PAGE_PICKER_ID)) return;
  if (document.getElementById(HOVER_MENU_ID)) return;
  // composedPath()[0]: Shadow DOM retargeting 우회 (e.target은 shadow host로 retarget됨)
  const rawTarget = (e.composedPath?.()[0] as Element | undefined) ?? (e.target as Element);
  // SVGElement는 CSS outline이 표시되지 않으므로 가장 가까운 HTMLElement 조상 사용
  let el: HTMLElement;
  if (rawTarget instanceof HTMLElement) {
    el = rawTarget;
  } else {
    let parent = rawTarget.parentElement;
    while (parent && !(parent instanceof HTMLElement)) parent = parent.parentElement;
    el = parent ?? document.body;
  }
  const doc = el.ownerDocument;
  doc.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach((h) => h.classList.remove(PICK_HOVER_CLASS));
  el.classList.add(PICK_HOVER_CLASS);
}

// pointerdown: 이벤트 차단 + 클릭 요소의 hex/좌표 저장
function onPickDown(e: Event): void {
  // 피커 내부 클릭은 통과
  if (document.getElementById(PAGE_PICKER_ID)) {
    if (isPickerTarget(e)) return;
    // 피커 외부 클릭: 현재 피커 취소 후 클릭한 요소로 계속 진행
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    pickerCancelFn?.();
    pendingPickerHexList = [];
    // 오버레이가 클릭을 가로챘으므로 실제 요소를 찾아 처리
    const pe0 = e as PointerEvent;
    const realTarget = document.elementFromPoint(pe0.clientX, pe0.clientY);
    if (!realTarget || realTarget === document.body || realTarget === document.documentElement) return;
    realTarget.ownerDocument.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach((h) => h.classList.remove(PICK_HOVER_CLASS));
    pendingPickerEl = realTarget as HTMLElement;
    pendingPickerHexList = collectPickColors(realTarget);
    pendingPickerX = pe0.clientX;
    pendingPickerY = pe0.clientY;
    return;
  }

  // 커러 선택 메뉴가 열려 있음
  if (document.getElementById(HOVER_MENU_ID)) {
    if (isHoverMenuTarget(e)) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      return;
    }
    // 메뉴 외부 클릭: 메뉴를 닫고 클릭한 요소 처리를 계속 진행
    hideHoverMenu();
    // 오버레이(pointer-events:auto)가 클릭을 가로챘으므로 실제 아래 엘리먼트를 찾아 target을 교체
    const pe2 = e as PointerEvent;
    const realEl = document.elementFromPoint(pe2.clientX, pe2.clientY);
    if (realEl && realEl !== document.body && realEl !== document.documentElement) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      realEl.ownerDocument.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach((h) => h.classList.remove(PICK_HOVER_CLASS));
      pendingPickerEl = realEl as HTMLElement;
      pendingPickerHexList = collectPickColors(realEl);
      pendingPickerX = pe2.clientX;
      pendingPickerY = pe2.clientY;
      return;
    }
    // 실제 엘리먼트 없음(빈 공간 클릭): 처리 중단
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    pendingPickerHexList = [];
    return;
  }

  const target = e.target;
  if (!(target instanceof Element)) return;
  if ((target as Element).tagName === 'IFRAME') return;

  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();

  const el = target as HTMLElement;
  const pe = e as PointerEvent;
  pendingPickerEl = el;
  pendingPickerX = pe.clientX;
  pendingPickerY = pe.clientY;

  // hover class 제거 (SVG일 경우 HTML 부모에 붙어 있으므로 doc 전체에서 제거)
  el.ownerDocument.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach((h) => h.classList.remove(PICK_HOVER_CLASS));
  pendingPickerHexList = collectPickColors(el);
}

// pointerup: 요소 선택 → 사이드패널 카드 하이라이트 + 컬러 피커 오픈
function onPickUp(e: Event): void {
  if (isHoverMenuTarget(e)) return;
  if (isPickerTarget(e)) return;
  if (!pickModeActive) return;

  const pe = e as PointerEvent;
  const upX = pe.clientX;
  const upY = pe.clientY;

  // onPickDown이 차단됐거나 좌표가 없을 때 pointerup에서 직접 수집 (fallback)
  if (pendingPickerHexList.length === 0) {
    const realEl = document.elementFromPoint(upX, upY);
    if (!realEl || realEl === document.body || realEl === document.documentElement) return;
    // 피커/호버메뉴 자체 요소는 무시
    const pickerHost = document.getElementById(PAGE_PICKER_ID);
    const menuHost   = document.getElementById(HOVER_MENU_ID);
    if (pickerHost?.contains(realEl) || menuHost?.contains(realEl)) return;

    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();

    const el2 = realEl as HTMLElement;
    const hl2 = collectPickColors(realEl);
    try { chrome.storage.local.set({ ocPicked: { hexList: hl2, ts: Date.now() } }); } catch (_) {}
    if (hl2.length === 1) {
      const r2 = el2.getBoundingClientRect();
      showPagePicker(hl2[0], r2.left + r2.width / 2, r2.top + r2.height / 2, lastPickCssVarMap);
    } else {
      showColorSelectMenu(hl2, el2, upX, upY);
    }
    return;
  }

  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();

  const hexList = pendingPickerHexList;
  const el      = pendingPickerEl;
  const cx      = pendingPickerX;
  const cy      = pendingPickerY;
  pendingPickerHexList = [];
  pendingPickerEl = null;

  // 사이드패널 카드 하이라이트
  try { chrome.storage.local.set({ ocPicked: { hexList, ts: Date.now() } }); } catch (_) {}

  // 컬러 피커 오픈 (1개일 때 직접, 2개 이상은 선택 메뉴 → 피커 순서)
  if (hexList.length === 1) {
    if (el) {
      const r = el.getBoundingClientRect();
      showPagePicker(hexList[0], r.left + r.width / 2, r.top + r.height / 2, lastPickCssVarMap);
    } else {
      showPagePicker(hexList[0], cx, cy, lastPickCssVarMap);
    }
  } else if (el) {
    showColorSelectMenu(hexList, el, cx, cy);
  } else {
    showPagePicker(hexList[0], cx, cy, lastPickCssVarMap);
  }
}

// pick mode에서 click/contextmenu 이벤트의 기본 동작(링크 이동 등)을 차단
// 단, 페이지 피커·호버 메뉴 내부 이벤트는 통과시킴
function suppressEvent(e: Event): void {
  if (isPickerTarget(e)) return;
  if (isHoverMenuTarget(e)) return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
}

function setupPickInDoc(doc: Document): void {
  injectPickStyleInDoc(doc);
  const win = doc.defaultView ?? window;
  // window 레벨 capture: Next.js등이 document 레벨 capture로 stopImmediatePropagation 해도 우리가 먼저 처리
  // composedPath와 함께 사용 시 Shadow DOM 내부 요소도 정확히 잡음
  win.addEventListener('mouseover', onPickHover, true);
  // pointerdown: 이벤트 차단 + hex 저장
  win.addEventListener('pointerdown', onPickDown, true);
  // pointerup: 새 유저 제스처로 컬러피커 오픈
  win.addEventListener('pointerup', onPickUp, true);
  // click/contextmenu: 링크 이동, 기본 메뉴 등 모두 차단
  win.addEventListener('click', suppressEvent, true);
  win.addEventListener('contextmenu', suppressEvent, true);
  if (doc.body) doc.body.style.cursor = 'crosshair';
}

function teardownPickInDoc(doc: Document): void {
  const win = doc.defaultView ?? window;
  win.removeEventListener('mouseover', onPickHover, true);
  doc.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach((el) => el.classList.remove(PICK_HOVER_CLASS));
  win.removeEventListener('pointerdown', onPickDown, true);
  win.removeEventListener('pointerup', onPickUp, true);
  win.removeEventListener('click', suppressEvent, true);
  win.removeEventListener('contextmenu', suppressEvent, true);
  if (doc.body) doc.body.style.cursor = '';
  doc.getElementById(PICK_STYLE_ID)?.remove();
  pendingPickerHexList = [];
  hidePagePicker();
  hideHoverMenu();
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

// 원본 인라인 스타일 추적: 처음 override 하기 전 값을 저장
const originalStyleMap = new Map<HTMLElement, Map<string, string | null>>();
// 마지막으로 빌드된 cssVarMap 캐시 (replaceColor에서 CSS 변수 직접 수정에 사용)
let lastCssVarMap = new Map<string, string[]>();

function saveOriginalStyle(el: HTMLElement, prop: string): void {
  if (!originalStyleMap.has(el)) originalStyleMap.set(el, new Map());
  const propMap = originalStyleMap.get(el)!;
  if (!propMap.has(prop)) {
    // override 전 원본 인라인 값 저장 (없으면 null)
    propMap.set(prop, el.style.getPropertyValue(prop) || null);
  }
}

// 원본 CSS 변수 값 추적
const originalCssVarMap = new Map<string, string>();

function replaceCssVar(varName: string, toHexVal: string): void {
  const r = parseInt(toHexVal.slice(1, 3), 16);
  const g = parseInt(toHexVal.slice(3, 5), 16);
  const b = parseInt(toHexVal.slice(5, 7), 16);
  const newVal = `rgb(${r},${g},${b})`;

  // 원본 값 저장 (최초 1회만)
  if (!originalCssVarMap.has(varName)) {
    const originalVal = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    originalCssVarMap.set(varName, originalVal);
  }

  // :root에 변수 설정
  document.documentElement.style.setProperty(varName, newVal);

  // 스코프 CSS 변수 처리: :root 이외의 선택자에 변수가 선언된 경우
  // 해당 요소에 직접 override해야 :root보다 높은 우선순위가 유지됨
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      Array.from(sheet.cssRules || []).forEach((rule) => {
        if (!(rule instanceof CSSStyleRule)) return;
        const declaredVal = rule.style.getPropertyValue(varName).trim();
        if (!declaredVal) return;
        // :root, html 은 이미 위에서 처리
        const sel = rule.selectorText;
        if (sel === ':root' || sel === 'html') return;
        try {
          document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
            if (el === document.documentElement) return; // :root는 originalCssVarMap으로 처리
            // originalStyleMap 에 저장 → resetAllColors 시 자동 복원
            saveOriginalStyle(el, varName);
            el.style.setProperty(varName, newVal);
          });
        } catch { /* 잘못된 selector 무시 */ }
      });
    } catch { /* cross-origin */ }
  });

  // Shadow root에서 변수를 선언한 경우도 처리
  getAllElements().forEach((el) => {
    if (el.shadowRoot) {
      const hostComputed = getComputedStyle(el);
      const currentVal = hostComputed.getPropertyValue(varName).trim();
      if (currentVal) {
        (el as HTMLElement).style.setProperty(varName, newVal);
      }
    }
  });
}

function replaceColor(fromHex: string, toHexVal: string, cssVarMap: Map<string, string[]> = lastCssVarMap): void {
  // CSS 변수로 관리되는 색상이면 변수 직접 수정 (더 효율적이고 정확함)
  const cssVars = cssVarMap.get(fromHex);
  if (cssVars && cssVars.length > 0) {
    cssVars.forEach((varName) => replaceCssVar(varName, toHexVal));
    // CSS 변수로 처리된 경우에도 CSS 변수를 사용하지 않는 동일 색상 요소는 인라인으로 처리
  }
  const r = parseInt(toHexVal.slice(1, 3), 16);
  const g = parseInt(toHexVal.slice(3, 5), 16);
  const b = parseInt(toHexVal.slice(5, 7), 16);
  // 피커/호버메뉴 Shadow DOM 내부 요소는 제외
  const pickerHost  = document.getElementById(PAGE_PICKER_ID);
  const menuHost    = document.getElementById(HOVER_MENU_ID);
  const excludedRoots = new Set<ShadowRoot>();
  if (pickerHost?.shadowRoot) excludedRoots.add(pickerHost.shadowRoot);
  if (menuHost?.shadowRoot)   excludedRoots.add(menuHost.shadowRoot);

  getAllElements().forEach((el) => {
    const root = el.getRootNode();
    if (excludedRoots.has(root as ShadowRoot)) return; // 피커 UI 내부 스킵
    const win = el.ownerDocument.defaultView ?? window;
    COLOR_PROP_DEFS.forEach(({ prop }) => {
      const parsed = parseColor(win.getComputedStyle(el).getPropertyValue(prop).trim());
      if (!parsed || toHex(parsed[0], parsed[1], parsed[2]) !== fromHex) return;
      saveOriginalStyle(el, prop);
      const newColor = parsed[3] < 1 ? `rgba(${r},${g},${b},${parsed[3]})` : `rgb(${r},${g},${b})`;
      el.style.setProperty(prop, newColor, 'important');
    });
  });
}

function resetAllColors(sweep = false): void {
  // 인라인 스타일 먼저 복원 (스코프 CSS 변수 포함)
  originalStyleMap.forEach((propMap, el) => {
    propMap.forEach((originalValue, prop) => {
      if (originalValue === null || originalValue === '') {
        el.style.removeProperty(prop);
      } else {
        el.style.setProperty(prop, originalValue);
      }
    });
  });
  originalStyleMap.clear();

  // CSS 변수(:root)는 나중에 복원 → 스코프 처리된 html 요소 실수 덮어쓰기 방지
  originalCssVarMap.forEach((originalVal, varName) => {
    if (originalVal) {
      document.documentElement.style.setProperty(varName, originalVal);
    } else {
      document.documentElement.style.removeProperty(varName);
    }
  });
  originalCssVarMap.clear();

  // sweep 모드: React 리렌더 등으로 originalStyleMap ref가 stale해졌을 경우
  // DOM 전체를 순회해 !important inline color 오버라이드를 강제 제거
  if (sweep) {
    const pickerHost = document.getElementById(PAGE_PICKER_ID);
    const menuHost   = document.getElementById(HOVER_MENU_ID);
    getAllElements().forEach((el) => {
      if (pickerHost?.contains(el) || menuHost?.contains(el)) return;
      COLOR_PROP_DEFS.forEach(({ prop }) => {
        if ((el as HTMLElement).style?.getPropertyPriority(prop) === 'important') {
          (el as HTMLElement).style.removeProperty(prop);
        }
      });
    });
    // scoped CSS 변수도 정리: document.documentElement 이외 요소에 직접 override된 vars
    const allVarNames = new Set<string>();
    Array.from(document.styleSheets).forEach((sheet) => {
      try {
        Array.from(sheet.cssRules || []).forEach((rule) => {
          if (!(rule instanceof CSSStyleRule)) return;
          const style = (rule as CSSStyleRule).style;
          for (let i = 0; i < style.length; i++) {
            const p = style[i];
            if (p.startsWith('--')) allVarNames.add(p);
          }
        });
      } catch { /* cross-origin */ }
    });
    getAllElements().forEach((el) => {
      if (el === document.documentElement) return;
      allVarNames.forEach((varName) => {
        if ((el as HTMLElement).style?.getPropertyValue(varName)) {
          (el as HTMLElement).style.removeProperty(varName);
        }
      });
    });
  }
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

  // raw CSS 파싱 + 변수 체인 해결로 완전한 추출
  const cssVarMap = await buildCssVarMap();
  const colors    = extractColors(cssVarMap);

  // CSS 변수로 선언됐지만 현재 DOM 요소에 사용된 카드가 없는 색상도 추가
  // (디자인 토큰 중 현재 화면에 렌더링되지 않은 색상 포함)
  cssVarMap.forEach((vars, hex) => {
    if (colors.some((c) => c.hex === hex)) return;
    colors.push({
      key:            hex,
      hex,
      initialHex:     hex,
      original:       hex,
      usageTypes:     ['other'],
      usages:         [],
      count:          0,
      opacity:        1,
      sources:        ['css-var'],
      cssVarNames:    vars,
      tailwindClasses: [],
      selectorClasses: [],
      devOnly:        true,
    });
  });

  return colors.sort((a, b) => b.count - a.count);
}

// ─── 메시지 리스너 ───────────────────────────────────────────────────────────

try {
chrome.runtime.onMessage.addListener((message: any, _sender, sendResponse) => {
  try {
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
    case 'HIGHLIGHT_COLORS': {
      // pick 모드에서 요소의 모든 hex를 동시에 하이라이트
      clearHighlight();
      const hexSet = new Set(msg.hexList.map((h: string) => h.toLowerCase()));
      getAllDocuments().forEach((doc) => {
        injectHighlightStyleInDoc(doc);
        (doc.querySelectorAll('*') as NodeListOf<HTMLElement>).forEach((el) => {
          const win2 = el.ownerDocument.defaultView ?? window;
          const cs2  = win2.getComputedStyle(el);
          const hits = COLOR_PROP_DEFS.some(({ prop }) => {
            const p = parseColor(cs2.getPropertyValue(prop).trim());
            return p ? hexSet.has(toHex(p[0], p[1], p[2]).toLowerCase()) : false;
          });
          if (hits) el.classList.add(HIGHLIGHT_CLASS);
        });
      });
      sendResponse({ ok: true });
      break;
    }
    case 'CLEAR_HIGHLIGHT': clearHighlight(); sendResponse({ ok: true }); break;
    case 'ENABLE_PICK_MODE': enablePickMode(); sendResponse({ ok: true }); break;
    case 'DISABLE_PICK_MODE': disablePickMode(); sendResponse({ ok: true }); break;
    case 'REPLACE_COLOR': replaceColor(msg.from, msg.to); sendResponse({ ok: true }); break;
    case 'REPLACE_COLORS_BATCH':
      for (const { from, to } of msg.pairs) replaceColor(from, to);
      sendResponse({ ok: true });
      break;
    case 'RESET_ALL': resetAllColors(!!(msg as any).sweep); sendResponse({ ok: true }); break;
    case 'HIDE_PAGE_PICKER': hidePagePicker(); sendResponse({ ok: true }); break;
  }
  return true;
  } catch (_) { return false; /* extension context invalidated */ }
});
} catch (_) { /* addListener failed — extension context invalidated */ }
