/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	// The require scope
/******/ 	var __webpack_require__ = {};
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	(() => {
/******/ 		// define __esModule on exports
/******/ 		__webpack_require__.r = (exports) => {
/******/ 			if(typeof Symbol !== 'undefined' && Symbol.toStringTag) {
/******/ 				Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 			}
/******/ 			Object.defineProperty(exports, '__esModule', { value: true });
/******/ 		};
/******/ 	})();
/******/ 	
/************************************************************************/
var __webpack_exports__ = {};
/*!******************************!*\
  !*** ./src/content/index.ts ***!
  \******************************/
__webpack_require__.r(__webpack_exports__);
// chrome.runtime.getURL은 컨텍스트 무효화 전에 미리 캐시
let ICON_CANCEL_URL = '';
let ICON_OK_URL = '';
try {
  ICON_CANCEL_URL = chrome.runtime.getURL('icon-picker-cancel.svg');
  ICON_OK_URL = chrome.runtime.getURL('icon-picker-ok.svg');
} catch (_) {/* extension context invalidated */}

// ─── 색상 파싱 유틸 ───────────────────────────────────────────────────────────

/**
 * rgb()/rgba(), #hex, hsl()/hsla(), oklch(), oklab(), lch(), lab(), color() 지원
 * getComputedStyle 반환값(항상 rgb/rgba)은 물론 스타일시트 선언값(hex/hsl)도 파싱
 */

// linear sRGB → sRGB 감마 인코딩
function linearToSrgb(c) {
  const cC = Math.max(0, Math.min(1, c));
  return cC <= 0.0031308 ? 12.92 * cC : 1.055 * Math.pow(cC, 1 / 2.4) - 0.055;
}
// sRGB → linear sRGB 감마 디코딩
function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
// oklch(L C H) → [r,g,b] 0-255
function oklchToRgb255(L, C, H) {
  const hRad = H * Math.PI / 180;
  const a = C * Math.cos(hRad),
    b = C * Math.sin(hRad);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ ** 3,
    m = m_ ** 3,
    s = s_ ** 3;
  const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  return [Math.round(linearToSrgb(lr) * 255), Math.round(linearToSrgb(lg) * 255), Math.round(linearToSrgb(lb) * 255)];
}
// oklab(L a b) → [r,g,b] 0-255
function oklabToRgb255(L, a, b) {
  return oklchToRgb255(L, Math.sqrt(a * a + b * b), Math.atan2(b, a) * 180 / Math.PI);
}
function parseColor(color) {
  if (!color || color === 'transparent' || color === 'none') return null;

  // rgb() / rgba() — 쉼표 구분
  const rgbC = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (rgbC) return [+rgbC[1], +rgbC[2], +rgbC[3], rgbC[4] !== undefined ? +rgbC[4] : 1];

  // rgb() modern space-syntax: rgb(R G B / A)
  const rgbS = color.match(/rgba?\(\s*(\d+)\s+(\d+)\s+(\d+)(?:\s*\/\s*([\d.]+%?))?\s*\)/);
  if (rgbS) {
    const a = rgbS[4] ? rgbS[4].endsWith('%') ? parseFloat(rgbS[4]) / 100 : +rgbS[4] : 1;
    return [+rgbS[1], +rgbS[2], +rgbS[3], a];
  }

  // #hex (#rgb, #rgba, #rrggbb, #rrggbbaa)
  const hexM = color.match(/^#([0-9a-fA-F]+)$/);
  if (hexM) {
    const h = hexM[1];
    if (h.length === 3) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), 1];
    if (h.length === 4) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), parseInt(h[3] + h[3], 16) / 255];
    if (h.length === 6) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
    if (h.length === 8) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), parseInt(h.slice(6, 8), 16) / 255];
  }

  // hsl() / hsla() — 쉼표 및 space 구문 모두
  const hslM = color.match(/hsla?\(\s*([\d.]+)(?:deg)?\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%(?:[,\/]\s*([\d.]+%?))?\s*\)/);
  if (hslM) {
    const hDeg = +hslM[1],
      s = +hslM[2] / 100,
      l = +hslM[3] / 100;
    const a4 = hslM[4] !== undefined ? hslM[4].endsWith('%') ? parseFloat(hslM[4]) / 100 : +hslM[4] : 1;
    const k = n => (n + hDeg / 30) % 12;
    const c = s * Math.min(l, 1 - l);
    const f = n => Math.round((l - c * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))) * 255);
    return [f(0), f(8), f(4), a4];
  }

  // oklch(L C H [/ A])  — L: 0-1 또는 0%-100%, C: 0-0.5, H: 0-360
  const oklchM = color.match(/oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/);
  if (oklchM) {
    const Lraw = oklchM[1],
      Craw = oklchM[2];
    const LL = Lraw.endsWith('%') ? parseFloat(Lraw) / 100 : +Lraw;
    const CC = Craw.endsWith('%') ? parseFloat(Craw) / 100 * 0.4 : +Craw;
    const HH = +oklchM[3];
    const aa = oklchM[4] !== undefined ? oklchM[4].endsWith('%') ? parseFloat(oklchM[4]) / 100 : +oklchM[4] : 1;
    const [r, g, b] = oklchToRgb255(LL, CC, HH);
    return [r, g, b, aa];
  }

  // oklab(L a b [/ A])
  const oklabM = color.match(/oklab\(\s*([\d.]+%?)\s+(-?[\d.]+%?)\s+(-?[\d.]+%?)(?:\s*\/\s*([\d.]+%?))?\s*\)/);
  if (oklabM) {
    const LL = oklabM[1].endsWith('%') ? parseFloat(oklabM[1]) / 100 : +oklabM[1];
    const AA = oklabM[2].endsWith('%') ? parseFloat(oklabM[2]) / 100 * 0.4 : +oklabM[2];
    const BB = oklabM[3].endsWith('%') ? parseFloat(oklabM[3]) / 100 * 0.4 : +oklabM[3];
    const aa = oklabM[4] !== undefined ? oklabM[4].endsWith('%') ? parseFloat(oklabM[4]) / 100 : +oklabM[4] : 1;
    const [r, g, b] = oklabToRgb255(LL, AA, BB);
    return [r, g, b, aa];
  }

  // color(srgb R G B [/ A])  또는 color(srgb-linear ...)  — 0-1 범위
  const colorFnM = color.match(/color\(\s*([\w-]+)\s+(-?[\d.]+%?)\s+(-?[\d.]+%?)\s+(-?[\d.]+%?)(?:\s*\/\s*([\d.]+%?))?\s*\)/);
  if (colorFnM) {
    const space = colorFnM[1];
    let rr = +colorFnM[2],
      gg = +colorFnM[3],
      bb = +colorFnM[4];
    const aa = colorFnM[5] !== undefined ? colorFnM[5].endsWith('%') ? parseFloat(colorFnM[5]) / 100 : +colorFnM[5] : 1;
    if (space === 'srgb') {
      return [Math.round(Math.max(0, Math.min(1, rr)) * 255), Math.round(Math.max(0, Math.min(1, gg)) * 255), Math.round(Math.max(0, Math.min(1, bb)) * 255), aa];
    }
    if (space === 'srgb-linear') {
      return [Math.round(linearToSrgb(rr) * 255), Math.round(linearToSrgb(gg) * 255), Math.round(linearToSrgb(bb) * 255), aa];
    }
    if (space === 'display-p3') {
      // Display P3 → linear sRGB matrix
      const lr = srgbToLinear(rr),
        lg = srgbToLinear(gg),
        lb = srgbToLinear(bb);
      const lrS = 1.2249401 * lr - 0.2249401 * lg;
      const lgS = -0.0420576 * lr + 1.0420576 * lg;
      const lbS = 1.0 * lb; // simplified (P3 blue ≈ sRGB blue)
      return [Math.round(linearToSrgb(lrS) * 255), Math.round(linearToSrgb(lgS) * 255), Math.round(linearToSrgb(lbS) * 255), aa];
    }
  }
  return null;
}

/** 그라디언트 / box-shadow 문자열에서 색상 파싱 (rgb, oklch 등 포함) */
function parseColorsFromStr(str) {
  const results = [];
  // rgb()/rgba()
  const rgbPat = /rgba?\([^)]+\)/g;
  let m;
  while ((m = rgbPat.exec(str)) !== null) {
    const p = parseColor(m[0]);
    if (p) results.push(p);
  }
  // oklch()/oklab()/hsl() — 이미 getComputedStyle이 rgb로 변환하는 경우가 대부분이나 혹시 모르니 처리
  const modernPat = /(?:oklch|oklab|hsl|hsla|color)\([^)]+\)/g;
  while ((m = modernPat.exec(str)) !== null) {
    const p = parseColor(m[0]);
    if (p) results.push(p);
  }
  return results;
}
function toHex(r, g, b) {
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}
function isTransparent(color) {
  if (!color || color === 'transparent' || color === 'none') return true;
  const parsed = parseColor(color);
  return parsed !== null && parsed[3] === 0;
}

// ─── 스타일시트 맵 (단일 순회 통합) ─────────────────────────────────────────
// cssVarMap  : hex → CSS 변수명[]  (--custom-property 선언 역매핑)
// sheetRuleMap: hex → 해당 색상을 사용하는 CSS 선택자/속성 목록

const COLOR_PROPS_CSS = ['background-color', 'color', 'border-color', 'outline-color', 'fill', 'stroke', 'text-decoration-color'];
function buildSheetMaps() {
  const cssVarMap = new Map();
  const sheetRuleMap = new Map();
  const rootComputed = getComputedStyle(document.documentElement);
  Array.from(document.styleSheets).forEach(sheet => {
    try {
      Array.from(sheet.cssRules || []).forEach(rule => {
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
        COLOR_PROPS_CSS.forEach(prop => {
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
            sheetRuleMap.set(key, [{
              selector: rule.selectorText,
              prop,
              usesVar: true,
              varName
            }]);
            return;
          }
          const parsed = parseColor(val);
          if (!parsed) return;
          const hex = toHex(parsed[0], parsed[1], parsed[2]);
          const existing = sheetRuleMap.get(hex) ?? [];
          existing.push({
            selector: rule.selectorText,
            prop,
            usesVar: false,
            varName: undefined
          });
          sheetRuleMap.set(hex, existing);
        });
      });
    } catch {
      // cross-origin stylesheet
    }
  });
  return {
    cssVarMap,
    sheetRuleMap
  };
}

// ─── Tailwind 클래스 감지 ─────────────────────────────────────────────────────

const TW_PROP_PREFIXES = {
  'background-color': ['bg-'],
  'color': ['text-', 'decoration-', 'placeholder-', 'caret-', 'accent-'],
  'border-color': ['border-', 'border-t-', 'border-r-', 'border-b-', 'border-l-', 'divide-', 'ring-'],
  'outline-color': ['outline-', 'ring-']
};

// 표준 Tailwind 클래스명 패턴 (e.g. bg-blue-500, text-white)
const TW_CLASS_BASE_PATTERN = /^(bg|text|border|border-[trbl]|divide|ring|outline|decoration|placeholder|caret|accent|fill|stroke|from|to|via)-(transparent|black|white|inherit|current|[a-z]+-(?:\d{1,3}|DEFAULT)|[a-z]+)(\/[\d.]+)?$/;

// arbitrary 값 패턴 (e.g. bg-[#fff], text-[rgb(1,2,3)])
const TW_ARBITRARY_PATTERN = /^(bg|text|border|fill|stroke|decoration|caret|accent|outline|ring|divide|from|to|via)-\[.+\]$(\/[\d.]+)?/;

// variant prefix stripper (e.g. "dark:", "hover:sm:" → base class)
const TW_VARIANT_RE = /^(?:[\w-]+:)+/;
function findTailwindClass(el, prop) {
  const prefixes = TW_PROP_PREFIXES[prop];
  if (!prefixes) return undefined;
  return Array.from(el.classList).find(cls => {
    const base = cls.replace(TW_VARIANT_RE, ''); // variant 제거
    return prefixes.some(p => base.startsWith(p)) && (TW_CLASS_BASE_PATTERN.test(base) || TW_ARBITRARY_PATTERN.test(base));
  });
}
function extractClassesFromSelector(selector) {
  return selector.match(/\.[\w-]+/g) ?? [];
}

// ─── 메인 색상 추출 ───────────────────────────────────────────────────────────

const COLOR_PROP_DEFS = [{
  prop: 'background-color',
  type: 'background'
}, {
  prop: 'color',
  type: 'text'
}, {
  prop: 'border-color',
  type: 'border'
}, {
  prop: 'outline-color',
  type: 'border'
}, {
  prop: 'text-decoration-color',
  type: 'text'
}, {
  prop: 'caret-color',
  type: 'text'
},
// 텍스트 입력 커서
{
  prop: 'accent-color',
  type: 'other'
},
// 폼/체크박스 강조색
{
  prop: 'fill',
  type: 'other'
},
// SVG
{
  prop: 'stroke',
  type: 'other'
},
// SVG
{
  prop: 'column-rule-color',
  type: 'border'
} // 다단 구분선
];

// ─── 도큐먼트 유틸 (iframe + Shadow DOM 지원) ────────────────────────────────

// 접근 가능한 모든 Document (top + 동일 출처 iframe)
function getAllDocuments() {
  const docs = [document];
  document.querySelectorAll('iframe').forEach(iframe => {
    try {
      const doc = iframe.contentDocument;
      if (doc && doc !== document) docs.push(doc);
    } catch {} // cross-origin
  });
  return docs;
}

// Shadow DOM + 동일 출처 iframe 포함 모든 요소 수집
function getAllElements() {
  const result = [];
  const visitedDocs = new Set();
  function traverse(root) {
    if (root instanceof Document) {
      if (visitedDocs.has(root)) return;
      visitedDocs.add(root);
    }
    root.querySelectorAll('*').forEach(el => {
      result.push(el);
      if (el.shadowRoot) traverse(el.shadowRoot);
      if (el.tagName === 'IFRAME') {
        try {
          const doc = el.contentDocument;
          if (doc) traverse(doc);
        } catch {} // cross-origin
      }
    });
  }
  traverse(document);
  return result;
}
function extractColors() {
  const {
    cssVarMap,
    sheetRuleMap
  } = buildSheetMaps();
  // 키: hex → 동일 색상은 용도(BG/TXT/BD)와 무관하게 하나의 카드로 합침
  const colorMap = new Map();

  // colorMap 에 항목 생성/누적을 담당하는 헬퍼
  function addToMap(hex, raw, type, a, source, elementId, className, cssVarName) {
    const mapKey = hex; // 동일 색상은 하나로 합침
    const usage = {
      elementId,
      usageType: type,
      source,
      className,
      cssVarName
    };
    if (colorMap.has(mapKey)) {
      const entry = colorMap.get(mapKey);
      entry.count++;
      entry.usages.push(usage);
      if (!entry.usageTypes.includes(type)) entry.usageTypes.push(type);
      if (!entry.sources.includes(source)) entry.sources.push(source);
      if (className && source === 'tailwind' && !entry.tailwindClasses.includes(className)) entry.tailwindClasses.push(className);
      if (className && source === 'stylesheet' && !entry.selectorClasses.includes(className)) entry.selectorClasses.push(className);
      if (cssVarName && !entry.cssVarNames.includes(cssVarName)) entry.cssVarNames.push(cssVarName);
    } else {
      colorMap.set(mapKey, {
        key: mapKey,
        hex,
        initialHex: hex,
        original: raw,
        usageTypes: [type],
        usages: [usage],
        count: 1,
        opacity: a,
        sources: [source],
        cssVarNames: cssVarName ? [cssVarName] : [],
        tailwindClasses: className && source === 'tailwind' ? [className] : [],
        selectorClasses: className && source === 'stylesheet' ? [className] : []
      });
    }
  }
  getAllElements().forEach((htmlEl, idx) => {
    const elementId = `cl-${idx}`;
    htmlEl.dataset.colorlensId = elementId;
    const win = htmlEl.ownerDocument.defaultView ?? window;
    const cs = win.getComputedStyle(htmlEl);
    COLOR_PROP_DEFS.forEach(({
      prop,
      type
    }) => {
      const raw = cs.getPropertyValue(prop).trim();
      if (!raw || isTransparent(raw)) return;
      const parsed = parseColor(raw);
      if (!parsed) return;
      const [r, g, b, a] = parsed;
      const hex = toHex(r, g, b);

      // ─── 소스 감지 (개선된 우선순위) ────────────────────────────────
      let source = 'stylesheet';
      let className;
      let cssVarName;
      const inlineVal = htmlEl.style.getPropertyValue(prop).trim();
      const twClass = findTailwindClass(htmlEl, prop);
      if (inlineVal) {
        // 1순위: 인라인 스타일 — var() 사용 여부 확인
        const iVarMatch = inlineVal.match(/var\((--[^),\s]+)/);
        if (iVarMatch) {
          source = 'css-var';
          cssVarName = iVarMatch[1];
        } else {
          source = 'inline';
        }
      } else if (twClass) {
        // 2순위: Tailwind 클래스 (variant/arbitrary 포함)
        source = 'tailwind';
        className = twClass;
      } else {
        // 3순위: 스타일시트 규칙 매칭
        //   → 규칙에 var()가 있으면 css-var, 없으면 stylesheet
        const rules = sheetRuleMap.get(hex) ?? [];
        const matchedRule = rules.find(rule => {
          try {
            return htmlEl.matches(rule.selector);
          } catch {
            return false;
          }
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
          cssVarName = cssVarMap.get(hex)[0];
        }
      }
      addToMap(hex, raw, type, a, source, elementId, className, cssVarName);
    });

    // ─── background-image 그라디언트 컬러 추출 ────────────────────────
    const bgImg = cs.getPropertyValue('background-image').trim();
    if (bgImg && bgImg !== 'none' && /(linear|radial|conic)-gradient/.test(bgImg)) {
      parseColorsFromStr(bgImg).forEach(([r, g, b, a]) => {
        if (a === 0) return;
        addToMap(toHex(r, g, b), bgImg, 'background', a, 'stylesheet', elementId);
      });
    }

    // ─── box-shadow 컬러 추출 ─────────────────────────────────────────
    const boxShadow = cs.getPropertyValue('box-shadow').trim();
    if (boxShadow && boxShadow !== 'none') {
      parseColorsFromStr(boxShadow).forEach(([r, g, b, a]) => {
        if (a === 0) return;
        addToMap(toHex(r, g, b), boxShadow, 'other', a, 'stylesheet', elementId);
      });
    }

    // ─── 의사요소 (::before / ::after) ─────────────────────────────────
    for (const pseudo of ['::before', '::after']) {
      const pcs = win.getComputedStyle(htmlEl, pseudo);
      const content = pcs.getPropertyValue('content');
      // content가 none/normal이면 의사요소가 없는 것으로 간주
      if (!content || content === 'none' || content === 'normal') continue;
      const pseudoId = `${elementId}-${pseudo === '::before' ? 'pb' : 'pa'}`;
      COLOR_PROP_DEFS.forEach(({
        prop,
        type
      }) => {
        const raw = pcs.getPropertyValue(prop).trim();
        if (!raw || isTransparent(raw)) return;
        const parsed = parseColor(raw);
        if (!parsed) return;
        const [r, g, b, a] = parsed;
        addToMap(toHex(r, g, b), raw, type, a, 'stylesheet', pseudoId);
      });
    }
  });
  return Array.from(colorMap.values()).sort((a, b) => b.count - a.count);
}

// ─── 하이라이트 모드 ─────────────────────────────────────────────────────────

const HIGHLIGHT_CLASS = 'colorlens-highlight';
const HIGHLIGHT_STYLE_ID = 'colorlens-highlight-style';
function injectHighlightStyleInDoc(doc) {
  if (doc.getElementById(HIGHLIGHT_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = HIGHLIGHT_STYLE_ID;
  style.textContent = `.${HIGHLIGHT_CLASS}{outline:2px solid #f59e0b!important;outline-offset:2px!important;transition:outline .15s ease!important;}`;
  (doc.head ?? doc.documentElement).appendChild(style);
}
function highlightColor(hex) {
  clearHighlight();
  getAllDocuments().forEach(doc => {
    injectHighlightStyleInDoc(doc);
    // data-colorlens-id가 React re-render로 사라져도 computed color로 직접 비교
    doc.querySelectorAll('*').forEach(el => {
      const win = el.ownerDocument.defaultView ?? window;
      const cs = win.getComputedStyle(el);
      const matches = COLOR_PROP_DEFS.some(({
        prop
      }) => {
        const parsed = parseColor(cs.getPropertyValue(prop).trim());
        return parsed ? toHex(parsed[0], parsed[1], parsed[2]) === hex : false;
      });
      if (matches) el.classList.add(HIGHLIGHT_CLASS);
    });
  });

  // 하이라이트된 요소 중 뷰포트 밖에 있는 첫 번째 요소로 스크롤
  const highlighted = Array.from(document.querySelectorAll(`.${HIGHLIGHT_CLASS}`));
  if (highlighted.length === 0) return;
  const inViewport = el => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  };

  // 뷰포트 안에 있는 요소가 하나도 없을 때만 스크롤
  const anyVisible = highlighted.some(inViewport);
  if (!anyVisible) {
    highlighted[0].scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });
  }
}
function clearHighlight() {
  getAllDocuments().forEach(doc => {
    doc.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach(el => el.classList.remove(HIGHLIGHT_CLASS));
  });
}

// ─── HSL ↔ HEX 변환 (커스텀 피커용) ─────────────────────────────────────────

function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const ll = (max + min) / 2;
  if (max === min) return [0, 0, Math.round(ll * 100)];
  const d = max - min;
  const ss = ll > 0.5 ? d / (2 - max - min) : d / (max + min);
  let hh = 0;
  if (max === r) hh = (g - b) / d + (g < b ? 6 : 0);else if (max === g) hh = (b - r) / d + 2;else hh = (r - g) / d + 4;
  return [Math.round(hh * 60), Math.round(ss * 100), Math.round(ll * 100)];
}
function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => Math.round((l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))) * 255);
  return '#' + [f(0), f(8), f(4)].map(v => v.toString(16).padStart(2, '0')).join('');
}

// ─── 페이지 내 커스텀 컬러피커 (Shadow DOM, opencolor 디자인) ─────────────────

const PAGE_PICKER_ID = 'opencolor-picker-host';
const PAGE_PICKER_OVERLAY_ID = 'opencolor-picker-overlay';
function isPickerTarget(e) {
  const host = document.getElementById(PAGE_PICKER_ID);
  if (!host) return false;
  return e.composedPath().includes(host);
}
let pickerCancelFn = null;
function hidePagePicker() {
  pickerCancelFn = null;
  document.getElementById(PAGE_PICKER_ID)?.remove();
  document.getElementById(PAGE_PICKER_OVERLAY_ID)?.remove();
}
function showPagePicker(fromHex, cx, cy) {
  hidePagePicker();
  hideHoverMenu();

  // 배경 오버레이
  const overlay = document.createElement('div');
  overlay.id = PAGE_PICKER_OVERLAY_ID;
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.3);z-index:2147483646;pointer-events:auto;';
  overlay.addEventListener('click', () => hidePagePicker());
  document.body.appendChild(overlay);
  getAllDocuments().forEach(doc => {
    doc.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach(el => el.classList.remove(PICK_HOVER_CLASS));
  });

  // ── 로컬 HSV 변환 헬퍼 ──────────────────────────────────────────────────
  function hexToHsv(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255,
      g = parseInt(hex.slice(3, 5), 16) / 255,
      b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b),
      d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;else if (max === g) h = ((b - r) / d + 2) / 6;else h = ((r - g) / d + 4) / 6;
    }
    return [Math.round(h * 360), max === 0 ? 0 : Math.round(d / max * 100), Math.round(max * 100)];
  }
  function _hsvToHex(h, s, v) {
    h %= 360;
    s /= 100;
    v /= 100;
    const c = v * s,
      x = c * (1 - Math.abs(h / 60 % 2 - 1)),
      m = v - c;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) {
      r = c;
      g = x;
    } else if (h < 120) {
      r = x;
      g = c;
    } else if (h < 180) {
      g = c;
      b = x;
    } else if (h < 240) {
      g = x;
      b = c;
    } else if (h < 300) {
      r = x;
      b = c;
    } else {
      r = c;
      b = x;
    }
    return '#' + [r + m, g + m, b + m].map(n => Math.round(n * 255).toString(16).padStart(2, '0')).join('');
  }
  function _hsvToRgb(h, s, v) {
    h %= 360;
    s /= 100;
    v /= 100;
    const c = v * s,
      x = c * (1 - Math.abs(h / 60 % 2 - 1)),
      m = v - c;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) {
      r = c;
      g = x;
    } else if (h < 120) {
      r = x;
      g = c;
    } else if (h < 180) {
      g = c;
      b = x;
    } else if (h < 240) {
      g = x;
      b = c;
    } else if (h < 300) {
      r = x;
      b = c;
    } else {
      r = c;
      b = x;
    }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  const [initH, initS, initV] = hexToHsv(fromHex);
  let pH = initH,
    pS = initS,
    pV = initV;
  let colorFmt = 'hex';
  let currentHex = fromHex;
  const originalHex = fromHex;
  const PW = 260,
    PH_EST = 544;
  const px = Math.max(8, Math.min(cx + 12, window.innerWidth - PW - 8));
  const py = Math.max(8, Math.min(cy + 12, window.innerHeight - PH_EST - 8));
  const host = document.createElement('div');
  host.id = PAGE_PICKER_ID;
  host.style.cssText = `position:fixed;top:${py}px;left:${px}px;z-index:2147483647;`;
  const shadow = host.attachShadow({
    mode: 'open'
  });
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
  const palEl = shadow.getElementById('pal');
  const palSat = shadow.getElementById('pal-sat');
  const palCur = shadow.getElementById('pal-cur');
  const hueSl = shadow.getElementById('hue-sl');
  const hueT = shadow.getElementById('hue-t');
  const satSl = shadow.getElementById('sat-sl');
  const satT = shadow.getElementById('sat-t');
  const valSl = shadow.getElementById('val-sl');
  const valT = shadow.getElementById('val-t');
  const swEl = shadow.getElementById('sw');
  const fmtBtn = shadow.getElementById('fmt-btn');
  const fmtLbl = shadow.getElementById('fmt-lbl');
  const fmtDrop = shadow.getElementById('fmt-drop');
  const valWrap = shadow.getElementById('val-wrap');
  const valPfx = shadow.getElementById('val-pfx');
  const valInp = shadow.getElementById('val-inp');
  const triWrap = shadow.getElementById('tri-wrap');
  const tri0 = shadow.getElementById('tri-0');
  const tri1 = shadow.getElementById('tri-1');
  const tri2 = shadow.getElementById('tri-2');
  const triLbl0 = shadow.getElementById('tri-lbl-0');
  const triLbl1 = shadow.getElementById('tri-lbl-1');
  const triLbl2 = shadow.getElementById('tri-lbl-2');
  const btnC = shadow.getElementById('btn-c');
  const btnS = shadow.getElementById('btn-s');
  function syncUI() {
    const hex = _hsvToHex(pH, pS, pV);
    if (hex !== currentHex) {
      replaceColor(currentHex, hex);
      currentHex = hex;
    }
    palSat.style.background = `linear-gradient(to right,hsl(${pH},100%,100%),hsl(${pH},100%,50%))`;
    palCur.style.left = pS + '%';
    palCur.style.top = 100 - pV + '%';
    satSl.style.background = `linear-gradient(to right,hsl(${pH},0%,50%),hsl(${pH},100%,50%))`;
    valSl.style.background = `linear-gradient(to right,hsl(${pH},${pS}%,0%),hsl(${pH},${pS}%,100%))`;
    hueT.style.left = pH / 360 * 100 + '%';
    satT.style.left = pS + '%';
    valT.style.left = pV + '%';
    swEl.style.background = hex;
    swEl.style.border = hex.toLowerCase() === '#ffffff' ? '1px solid #ddd' : 'none';
    if (colorFmt === 'rgb') {
      valWrap.style.display = 'none';
      triWrap.style.display = 'flex';
      triLbl0.textContent = 'R';
      triLbl1.textContent = 'G';
      triLbl2.textContent = 'B';
      const [r, g, b] = _hsvToRgb(pH, pS, pV);
      if (shadow.activeElement !== tri0) tri0.value = String(r);
      if (shadow.activeElement !== tri1) tri1.value = String(g);
      if (shadow.activeElement !== tri2) tri2.value = String(b);
    } else if (colorFmt === 'hsv') {
      valWrap.style.display = 'none';
      triWrap.style.display = 'flex';
      triLbl0.textContent = 'H';
      triLbl1.textContent = 'S';
      triLbl2.textContent = 'V';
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
  let drag = null;
  function movePal(e) {
    const r = palEl.getBoundingClientRect();
    pS = Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 100);
    pV = Math.round(Math.max(0, Math.min(1 - (e.clientY - r.top) / r.height, 1)) * 100);
    syncUI();
  }
  function moveHue(e) {
    const r = hueSl.getBoundingClientRect();
    pH = Math.min(360, Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 360));
    syncUI();
  }
  function moveSat(e) {
    const r = satSl.getBoundingClientRect();
    pS = Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 100);
    syncUI();
  }
  function moveVal(e) {
    const r = valSl.getBoundingClientRect();
    pV = Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 100);
    syncUI();
  }
  palEl.addEventListener('mousedown', e => {
    drag = 'pal';
    movePal(e);
    e.stopPropagation();
  });
  hueSl.addEventListener('mousedown', e => {
    drag = 'hue';
    moveHue(e);
    e.stopPropagation();
  });
  satSl.addEventListener('mousedown', e => {
    drag = 'sat';
    moveSat(e);
    e.stopPropagation();
  });
  valSl.addEventListener('mousedown', e => {
    drag = 'val';
    moveVal(e);
    e.stopPropagation();
  });
  const onDocMove = e => {
    if (!drag) return;
    const me = e;
    if (drag === 'pal') movePal(me);else if (drag === 'hue') moveHue(me);else if (drag === 'sat') moveSat(me);else moveVal(me);
  };
  const onDocUp = () => {
    drag = null;
  };
  document.addEventListener('mousemove', onDocMove);
  document.addEventListener('mouseup', onDocUp);
  fmtBtn.addEventListener('click', e => {
    e.stopPropagation();
    fmtDrop.classList.toggle('open');
  });
  fmtDrop.addEventListener('click', e => {
    const opt = e.target.closest('[data-fmt]');
    if (!opt) return;
    colorFmt = opt.dataset.fmt;
    fmtLbl.textContent = colorFmt.toUpperCase();
    fmtDrop.classList.remove('open');
    syncUI();
  });
  valInp.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const v = valInp.value.trim();
      if (/^[0-9a-fA-F]{6}$/.test(v)) {
        [pH, pS, pV] = hexToHsv('#' + v);
        syncUI();
      }
    }
    e.stopPropagation();
  });
  valInp.addEventListener('click', e => e.stopPropagation());
  function applyTriInput() {
    const v0 = tri0.value.trim(),
      v1 = tri1.value.trim(),
      v2 = tri2.value.trim();
    const n0 = parseInt(v0),
      n1 = parseInt(v1),
      n2 = parseInt(v2);
    if (isNaN(n0) || isNaN(n1) || isNaN(n2)) return;
    if (colorFmt === 'rgb' && n0 <= 255 && n1 <= 255 && n2 <= 255) {
      [pH, pS, pV] = hexToHsv('#' + [n0, n1, n2].map(n => n.toString(16).padStart(2, '0')).join(''));
      syncUI();
    } else if (colorFmt === 'hsv' && n0 <= 360 && n1 <= 100 && n2 <= 100) {
      pH = n0;
      pS = n1;
      pV = n2;
      syncUI();
    }
  }
  [tri0, tri1, tri2].forEach(inp => {
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') applyTriInput();
      e.stopPropagation();
    });
    inp.addEventListener('change', () => applyTriInput());
    inp.addEventListener('focus', e => e.target.select());
    inp.addEventListener('click', e => e.stopPropagation());
  });
  shadow.addEventListener('click', e => e.stopPropagation());
  function cleanup() {
    document.removeEventListener('mousemove', onDocMove);
    document.removeEventListener('mouseup', onDocUp);
  }
  function doApply() {
    cleanup();
    try {
      chrome.runtime.sendMessage({
        type: 'COLOR_CHANGED',
        from: originalHex,
        to: currentHex
      }, () => {
        void chrome.runtime.lastError;
      });
    } catch (_) {/* extension context invalidated */}
    hidePagePicker();
  }
  function doCancel() {
    cleanup();
    if (currentHex !== originalHex) replaceColor(currentHex, originalHex);
    hidePagePicker();
  }
  pickerCancelFn = doCancel;
  btnC.addEventListener('click', doCancel);
  btnS.addEventListener('click', doApply);
  document.addEventListener('keydown', function onEsc(e) {
    if (e.key === 'Escape') {
      document.removeEventListener('keydown', onEsc, true);
      doCancel();
    }
  }, true);
}

// ─── 호버 컬러 선택 팝업

const HOVER_MENU_ID = 'opencolor-hover-menu';
const HOVER_OVERLAY_ID = 'opencolor-hover-overlay';
let isMouseOverHoverMenu = false;
let hoverMenuAnchorEl = null;
function isHoverMenuTarget(e) {
  const host = document.getElementById(HOVER_MENU_ID);
  if (!host) return false;
  return e.composedPath().includes(host);
}
function hideHoverMenu() {
  document.getElementById(HOVER_MENU_ID)?.remove();
  document.getElementById(HOVER_OVERLAY_ID)?.remove();
  isMouseOverHoverMenu = false;
  hoverMenuAnchorEl = null;
}

// 클릭 시 커러 선택 메뉴 (커러 2개 이상인 경우)
function isLightColor(hex) {
  const c = hex.replace('#', '');
  if (c.length < 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return r >= 243 && g >= 243 && b >= 243;
}
function showColorSelectMenu(hexList, el, cx, cy) {
  hideHoverMenu();
  hoverMenuAnchorEl = el;
  const ITEM_H = 40;
  const MENU_W = 176;
  const MENU_H = hexList.length * ITEM_H;
  let x = cx - MENU_W / 2;
  let y = cy + 16;
  x = Math.max(8, Math.min(x, window.innerWidth - MENU_W - 8));
  if (y + MENU_H > window.innerHeight) y = cy - MENU_H - 8;
  const overlay = document.createElement('div');
  overlay.id = HOVER_OVERLAY_ID;
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.3);z-index:2147483646;pointer-events:auto;';
  overlay.addEventListener('click', () => hideHoverMenu());
  document.body.appendChild(overlay);
  const host = document.createElement('div');
  host.id = HOVER_MENU_ID;
  host.style.cssText = `position:fixed;top:${y}px;left:${x}px;z-index:2147483647;pointer-events:auto;`;
  const shadow = host.attachShadow({
    mode: 'open'
  });
  const USAGE_LABEL = {
    'background-color': 'BG',
    color: 'TXT',
    'border-color': 'BD',
    'outline-color': 'OL',
    fill: 'Fill',
    stroke: 'Stk',
    'text-decoration-color': 'Dec'
  };
  const win2 = el.ownerDocument.defaultView ?? window;
  const cs2 = win2.getComputedStyle(el);
  const hexProps = new Map();
  for (const {
    prop
  } of COLOR_PROP_DEFS) {
    if (!isColorPropVisible(cs2, prop)) continue;
    const raw = cs2.getPropertyValue(prop).trim();
    if (!raw || isTransparent(raw)) continue;
    const parsed = parseColor(raw);
    if (!parsed) continue;
    const h = toHex(parsed[0], parsed[1], parsed[2]);
    if (!hexProps.has(h)) hexProps.set(h, []);
    const label = USAGE_LABEL[prop] ?? prop;
    if (!hexProps.get(h).includes(label)) hexProps.get(h).push(label);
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
  host.addEventListener('mouseenter', () => {
    isMouseOverHoverMenu = true;
  });
  host.addEventListener('mouseleave', () => {
    isMouseOverHoverMenu = false;
  });
  shadow.addEventListener('click', e => {
    const btn = e.composedPath().find(node => node instanceof HTMLElement && node.dataset.hex);
    if (!btn) return;
    const hex = btn.dataset.hex;
    e.stopPropagation();
    hideHoverMenu();
    try {
      chrome.storage.local.set({
        ocPicked: {
          hexList: [hex],
          ts: Date.now()
        }
      });
    } catch (_) {}
    const r2 = el.getBoundingClientRect();
    showPagePicker(hex, r2.left + r2.width / 2, r2.top + r2.height / 2);
  });
}

// ─── 색상 속성 가시성 체크 (outline/border가 실제로 표시될 때만 색상 포함) ────

function isColorPropVisible(cs, prop) {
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
  return true;
}

// ─── 요소 선택 모드 ──────────────────────────────────────────────────────────

const PICK_HOVER_CLASS = 'colorlens-pick-hover';
const PICK_STYLE_ID = 'colorlens-pick-style';
function injectPickStyleInDoc(doc) {
  if (doc.getElementById(PICK_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = PICK_STYLE_ID;
  style.textContent = `.${PICK_HOVER_CLASS}{outline:2px dashed #6366f1!important;outline-offset:2px!important;}*{user-select:none!important;cursor:crosshair!important;}`;
  (doc.head ?? doc.documentElement).appendChild(style);
}
let pickModeActive = false;
let pendingPickerHexList = [];
let pendingPickerEl = null; // 클릭한 요소
let pendingPickerX = 0;
let pendingPickerY = 0;
function onPickHover(e) {
  // 피커 또는 선택 메뉴가 열려 있으면 outline 잠금
  if (document.getElementById(PAGE_PICKER_ID)) return;
  if (document.getElementById(HOVER_MENU_ID)) return;
  const el = e.target;
  const doc = el.ownerDocument;
  doc.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach(h => h.classList.remove(PICK_HOVER_CLASS));
  el.classList.add(PICK_HOVER_CLASS);
}

// pointerdown: 이벤트 차단 + 클릭 요소의 hex/좌표 저장
function onPickDown(e) {
  // 피커 내부 클릭은 통과
  if (document.getElementById(PAGE_PICKER_ID)) {
    if (!isPickerTarget(e)) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      pickerCancelFn?.();
      pendingPickerHexList = [];
    }
    return;
  }

  // 커러 선택 메뉴가 열려 있음
  if (document.getElementById(HOVER_MENU_ID)) {
    if (isHoverMenuTarget(e)) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return;
    }
    // 메뉴 외부 클릭: 메뉴를 닫고 클릭한 요소 처리를 계속 진행 (return 안 함)
    hideHoverMenu();
  }
  const target = e.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.tagName === 'IFRAME') return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
  const el = target;
  pendingPickerEl = el;
  const win = el.ownerDocument.defaultView ?? window;
  const pe = e;
  pendingPickerX = pe.clientX;
  pendingPickerY = pe.clientY;

  // 클릭한 요소의 COLOR_PROP_DEFS 전체 속성에서 비투명 색상 수집 (중복 제거)
  // 호버 점선 outline 제거 후 스타일 수집 (hover outline 색상 제외)
  el.classList.remove(PICK_HOVER_CLASS);
  const cs = win.getComputedStyle(el);
  const hexList = [];
  for (const {
    prop
  } of COLOR_PROP_DEFS) {
    if (!isColorPropVisible(cs, prop)) continue;
    const raw = cs.getPropertyValue(prop).trim();
    if (!raw || isTransparent(raw)) continue;
    const parsed = parseColor(raw);
    if (!parsed) continue;
    const h = toHex(parsed[0], parsed[1], parsed[2]);
    if (!hexList.includes(h)) hexList.push(h);
  }

  // 모두 투명이면 부모 background-color fallback
  if (hexList.length === 0) {
    let parent = el.parentElement;
    while (parent) {
      const raw = win.getComputedStyle(parent).getPropertyValue('background-color').trim();
      if (!isTransparent(raw)) {
        const parsed = parseColor(raw);
        if (parsed) hexList.push(toHex(parsed[0], parsed[1], parsed[2]));
        break;
      }
      parent = parent.parentElement;
    }
  }
  if (hexList.length === 0) hexList.push('#000000');
  pendingPickerHexList = hexList;
}

// pointerup: 요소 선택 → inset 테두리 표시 + 사이드패널 카드 하이라이트
function onPickUp(e) {
  if (isHoverMenuTarget(e)) return;
  if (pendingPickerHexList.length === 0) return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
  const hexList = pendingPickerHexList;
  const el = pendingPickerEl;
  const cx = pendingPickerX;
  const cy = pendingPickerY;
  pendingPickerHexList = [];
  pendingPickerEl = null;

  // 사이드패널 카드 하이라이트
  try {
    chrome.storage.local.set({
      ocPicked: {
        hexList,
        ts: Date.now()
      }
    });
  } catch (_) {}

  // 컬러 피커 오픈 (1개일 때 직접, 2개 이상은 선택 메뉴 → 피커 순서)
  if (hexList.length === 1) {
    if (el) {
      const r = el.getBoundingClientRect();
      showPagePicker(hexList[0], r.left + r.width / 2, r.top + r.height / 2);
    } else {
      showPagePicker(hexList[0], cx, cy);
    }
  } else if (el) {
    showColorSelectMenu(hexList, el, cx, cy);
  }
}

// pick mode에서 click/contextmenu 이벤트의 기본 동작(링크 이동 등)을 차단
// 단, 페이지 피커·호버 메뉴 내부 이벤트는 통과시킴
function suppressEvent(e) {
  if (isPickerTarget(e)) return;
  if (isHoverMenuTarget(e)) return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
}
function setupPickInDoc(doc) {
  injectPickStyleInDoc(doc);
  const win = doc.defaultView ?? window;
  doc.addEventListener('mouseover', onPickHover);
  // pointerdown: 이벤트 차단 + hex 저장
  win.addEventListener('pointerdown', onPickDown, true);
  // pointerup: 새 유저 제스처로 컬러피커 오픈
  win.addEventListener('pointerup', onPickUp, true);
  // click/contextmenu: 링크 이동, 기본 메뉴 등 모두 차단
  win.addEventListener('click', suppressEvent, true);
  win.addEventListener('contextmenu', suppressEvent, true);
  if (doc.body) doc.body.style.cursor = 'crosshair';
}
function teardownPickInDoc(doc) {
  const win = doc.defaultView ?? window;
  doc.removeEventListener('mouseover', onPickHover);
  doc.querySelectorAll(`.${PICK_HOVER_CLASS}`).forEach(el => el.classList.remove(PICK_HOVER_CLASS));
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
let pickModeObserver = null;

// iframe이 로드된 후 pick mode 설정
function setupPickOnIframe(iframe) {
  const trySetup = () => {
    try {
      const doc = iframe.contentDocument;
      if (doc && !doc.getElementById(PICK_STYLE_ID)) setupPickInDoc(doc);
    } catch {} // cross-origin
  };
  trySetup();
  iframe.addEventListener('load', trySetup);
}
function enablePickMode() {
  if (pickModeActive) return;
  pickModeActive = true;
  extractColors(); // 빠른 재스캔으로 data-colorlens-id 최신화
  getAllDocuments().forEach(setupPickInDoc);

  // React가 나중에 추가하는 iframe도 감지해서 pick mode 적용
  pickModeObserver = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node instanceof HTMLIFrameElement) {
          setupPickOnIframe(node);
        }
      }
    }
  });
  pickModeObserver.observe(document.body, {
    childList: true,
    subtree: true
  });
}
function disablePickMode() {
  if (!pickModeActive) return;
  pickModeActive = false;
  pickModeObserver?.disconnect();
  pickModeObserver = null;
  getAllDocuments().forEach(teardownPickInDoc);
}

// ─── 색상 교체 ───────────────────────────────────────────────────────────────

// 원본 인라인 스타일 추적: 처음 override 하기 전 값을 저장
const originalStyleMap = new Map();
function saveOriginalStyle(el, prop) {
  if (!originalStyleMap.has(el)) originalStyleMap.set(el, new Map());
  const propMap = originalStyleMap.get(el);
  if (!propMap.has(prop)) {
    // override 전 원본 인라인 값 저장 (없으면 null)
    propMap.set(prop, el.style.getPropertyValue(prop) || null);
  }
}
function replaceColor(fromHex, toHexVal) {
  const r = parseInt(toHexVal.slice(1, 3), 16);
  const g = parseInt(toHexVal.slice(3, 5), 16);
  const b = parseInt(toHexVal.slice(5, 7), 16);
  // 피커/호버메뉴 Shadow DOM 내부 요소는 제외
  const pickerHost = document.getElementById(PAGE_PICKER_ID);
  const menuHost = document.getElementById(HOVER_MENU_ID);
  const excludedRoots = new Set();
  if (pickerHost?.shadowRoot) excludedRoots.add(pickerHost.shadowRoot);
  if (menuHost?.shadowRoot) excludedRoots.add(menuHost.shadowRoot);
  getAllElements().forEach(el => {
    const root = el.getRootNode();
    if (excludedRoots.has(root)) return; // 피커 UI 내부 스킵
    const win = el.ownerDocument.defaultView ?? window;
    COLOR_PROP_DEFS.forEach(({
      prop
    }) => {
      const parsed = parseColor(win.getComputedStyle(el).getPropertyValue(prop).trim());
      if (!parsed || toHex(parsed[0], parsed[1], parsed[2]) !== fromHex) return;
      saveOriginalStyle(el, prop);
      const newColor = parsed[3] < 1 ? `rgba(${r},${g},${b},${parsed[3]})` : `rgb(${r},${g},${b})`;
      el.style.setProperty(prop, newColor, 'important');
    });
  });
}
function resetAllColors() {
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
}

// ─── 스크롤 후 색상 추출 (lazy-loading SPA 대응) ─────────────────────────────

// DOM 변경이 멈출 때까지 최대 maxWait ms 대기 (API fetch + React render 완료 감지)
function waitForDomStable(quietMs = 400, maxWait = 3000) {
  return new Promise(resolve => {
    let timer;
    const done = () => {
      observer.disconnect();
      resolve();
    };
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(done, quietMs);
    };
    const observer = new MutationObserver(reset);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true
    });

    // 최대 대기 보장
    setTimeout(done, maxWait);
    reset(); // 초기 타이머 시작
  });
}
async function scrollContainer(el, viewportH) {
  let pos = 0;
  while (pos < el.scrollHeight) {
    el.scrollTop = pos;
    await waitForDomStable(200, 800); // 각 스크롤 위치에서 DOM 안정화 대기
    pos += viewportH * 0.75;
  }
  el.scrollTop = 0;
}
async function scrollAndExtract() {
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
  const scrollables = new Set();
  document.querySelectorAll('*').forEach(el => {
    const h = el;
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

try {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    try {
      // Background의 ping 응답 (content script 존재 확인용)
      if (message.type === 'PING') {
        sendResponse({
          ok: true
        });
        return true;
      }
      const msg = message;
      switch (msg.type) {
        case 'EXTRACT_COLORS':
          scrollAndExtract().then(colors => sendResponse({
            colors
          }));
          break;
        case 'HIGHLIGHT_COLOR':
          highlightColor(msg.hex);
          sendResponse({
            ok: true
          });
          break;
        case 'HIGHLIGHT_COLORS':
          {
            // pick 모드에서 요소의 모든 hex를 동시에 하이라이트
            clearHighlight();
            const hexSet = new Set(msg.hexList.map(h => h.toLowerCase()));
            getAllDocuments().forEach(doc => {
              injectHighlightStyleInDoc(doc);
              doc.querySelectorAll('*').forEach(el => {
                const win2 = el.ownerDocument.defaultView ?? window;
                const cs2 = win2.getComputedStyle(el);
                const hits = COLOR_PROP_DEFS.some(({
                  prop
                }) => {
                  const p = parseColor(cs2.getPropertyValue(prop).trim());
                  return p ? hexSet.has(toHex(p[0], p[1], p[2]).toLowerCase()) : false;
                });
                if (hits) el.classList.add(HIGHLIGHT_CLASS);
              });
            });
            sendResponse({
              ok: true
            });
            break;
          }
        case 'CLEAR_HIGHLIGHT':
          clearHighlight();
          sendResponse({
            ok: true
          });
          break;
        case 'ENABLE_PICK_MODE':
          enablePickMode();
          sendResponse({
            ok: true
          });
          break;
        case 'DISABLE_PICK_MODE':
          disablePickMode();
          sendResponse({
            ok: true
          });
          break;
        case 'REPLACE_COLOR':
          replaceColor(msg.from, msg.to);
          sendResponse({
            ok: true
          });
          break;
        case 'REPLACE_COLORS_BATCH':
          for (const {
            from,
            to
          } of msg.pairs) replaceColor(from, to);
          sendResponse({
            ok: true
          });
          break;
        case 'RESET_ALL':
          resetAllColors();
          sendResponse({
            ok: true
          });
          break;
      }
      return true;
    } catch (_) {
      return false; /* extension context invalidated */
    }
  });
} catch (_) {/* addListener failed — extension context invalidated */}

/******/ })()
;
//# sourceMappingURL=data:application/json;charset=utf-8;base64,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LENBQUMsQ0FBQyxDQUFDLEdBQUcsR0FBRztNQUFFdkIsQ0FBQyxHQUFHLENBQUN1QixJQUFJLENBQUMsQ0FBQyxDQUFDLEdBQUcsR0FBRztJQUM3RCxNQUFNRSxFQUFFLEdBQUdGLElBQUksQ0FBQyxDQUFDLENBQUMsS0FBS1QsU0FBUyxHQUMzQlMsSUFBSSxDQUFDLENBQUMsQ0FBQyxDQUFDUCxRQUFRLENBQUMsR0FBRyxDQUFDLEdBQUdDLFVBQVUsQ0FBQ00sSUFBSSxDQUFDLENBQUMsQ0FBQyxDQUFDLEdBQUcsR0FBRyxHQUFHLENBQUNBLElBQUksQ0FBQyxDQUFDLENBQUMsR0FDN0QsQ0FBQztJQUNMLE1BQU1HLENBQUMsR0FBSUMsQ0FBUyxJQUFLLENBQUNBLENBQUMsR0FBR0gsSUFBSSxHQUFHLEVBQUUsSUFBSSxFQUFFO0lBQzdDLE1BQU01QyxDQUFDLEdBQUdzQixDQUFDLEdBQUdwQixJQUFJLENBQUNFLEdBQUcsQ0FBQ2dCLENBQUMsRUFBRSxDQUFDLEdBQUdBLENBQUMsQ0FBQztJQUNoQyxNQUFNNEIsQ0FBQyxHQUFJRCxDQUFTLElBQ2xCN0MsSUFBSSxDQUFDd0IsS0FBSyxDQUFDLENBQUNOLENBQUMsR0FBR3BCLENBQUMsR0FBR0UsSUFBSSxDQUFDQyxHQUFHLENBQUMsQ0FBQyxDQUFDLEVBQUVELElBQUksQ0FBQ0UsR0FBRyxDQUFDMEMsQ0FBQyxDQUFDQyxDQUFDLENBQUMsR0FBRyxDQUFDLEVBQUU3QyxJQUFJLENBQUNFLEdBQUcsQ0FBQyxDQUFDLEdBQUcwQyxDQUFDLENBQUNDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLENBQUMsSUFBSSxHQUFHLENBQUM7SUFDckYsT0FBTyxDQUFDQyxDQUFDLENBQUMsQ0FBQyxDQUFDLEVBQUVBLENBQUMsQ0FBQyxDQUFDLENBQUMsRUFBRUEsQ0FBQyxDQUFDLENBQUMsQ0FBQyxFQUFFSCxFQUFFLENBQUM7RUFDL0I7O0VBRUE7RUFDQSxNQUFNSSxNQUFNLEdBQUdsQixLQUFLLENBQUNFLEtBQUssQ0FBQywwRUFBMEUsQ0FBQztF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T0FBT0EsQ0FBQyxFQUFFLENBQUUiLCJzb3VyY2VzIjpbIndlYnBhY2s6Ly9vcGVuY29sb3ItZXh0L3dlYnBhY2svYm9vdHN0cmFwIiwid2VicGFjazovL29wZW5jb2xvci1leHQvd2VicGFjay9ydW50aW1lL21ha2UgbmFtZXNwYWNlIG9iamVjdCIsIndlYnBhY2s6Ly9vcGVuY29sb3ItZXh0Ly4vc3JjL2NvbnRlbnQvaW5kZXgudHMiXSwic291cmNlc0NvbnRlbnQiOlsiLy8gVGhlIHJlcXVpcmUgc2NvcGVcbnZhciBfX3dlYnBhY2tfcmVxdWlyZV9fID0ge307XG5cbiIsIi8vIGRlZmluZSBfX2VzTW9kdWxlIG9uIGV4cG9ydHNcbl9fd2VicGFja19yZXF1aXJlX18uciA9IChleHBvcnRzKSA9PiB7XG5cdGlmKHR5cGVvZiBTeW1ib2wgIT09ICd1bmRlZmluZWQnICYmIFN5bWJvbC50b1N0cmluZ1RhZykge1xuXHRcdE9iamVjdC5kZWZpbmVQcm9wZXJ0eShleHBvcnRzLCBTeW1ib2wudG9TdHJpbmdUYWcsIHsgdmFsdWU6ICdNb2R1bGUnIH0pO1xuXHR9XG5cdE9iamVjdC5kZWZpbmVQcm9wZXJ0eShleHBvcnRzLCAnX19lc01vZHVsZScsIHsgdmFsdWU6IHRydWUgfSk7XG59OyIsImltcG9ydCB0eXBlIHsgQ29sb3JFbnRyeSwgQ29sb3JVc2FnZSwgQ29sb3JTb3VyY2UsIFVzYWdlVHlwZSB9IGZyb20gJy4uL3NoYXJlZC90eXBlcyc7XHJcbmltcG9ydCB0eXBlIHsgTWVzc2FnZVRvQ29udGVudCB9IGZyb20gJy4uL3NoYXJlZC9tZXNzYWdlcyc7XHJcblxyXG4vLyBjaHJvbWUucnVudGltZS5nZXRVUkzsnYAg7Luo7YWN7Iqk7Yq4IOustO2aqO2ZlCDsoITsl5Ag66+466asIOy6kOyLnFxyXG5sZXQgSUNPTl9DQU5DRUxfVVJMID0gJyc7XHJcbmxldCBJQ09OX09LX1VSTCA9ICcnO1xyXG50cnkge1xyXG4gIElDT05fQ0FOQ0VMX1VSTCA9IGNocm9tZS5ydW50aW1lLmdldFVSTCgnaWNvbi1waWNrZXItY2FuY2VsLnN2ZycpO1xyXG4gIElDT05fT0tfVVJMICAgICA9IGNocm9tZS5ydW50aW1lLmdldFVSTCgnaWNvbi1waWNrZXItb2suc3ZnJyk7XHJcbn0gY2F0Y2ggKF8pIHsgLyogZXh0ZW5zaW9uIGNvbnRleHQgaW52YWxpZGF0ZWQgKi8gfVxyXG5cclxuLy8g4pSA4pSA4pSAIOyDieyDgSDtjIzsi7Eg7Jyg7Yu4IOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgFxyXG5cclxuLyoqXHJcbiAqIHJnYigpL3JnYmEoKSwgI2hleCwgaHNsKCkvaHNsYSgpLCBva2xjaCgpLCBva2xhYigpLCBsY2goKSwgbGFiKCksIGNvbG9yKCkg7KeA7JuQXHJcbiAqIGdldENvbXB1dGVkU3R5bGUg67CY7ZmY6rCSKO2VreyDgSByZ2IvcmdiYSnsnYAg66y866GgIOyKpO2DgOydvOyLnO2KuCDshKDslrjqsJIoaGV4L2hzbCnrj4Qg7YyM7IuxXHJcbiAqL1xyXG5cclxuLy8gbGluZWFyIHNSR0Ig4oaSIHNSR0Ig6rCQ66eIIOyduOy9lOuUqVxyXG5mdW5jdGlvbiBsaW5lYXJUb1NyZ2IoYzogbnVtYmVyKTogbnVtYmVyIHtcclxuICBjb25zdCBjQyA9IE1hdGgubWF4KDAsIE1hdGgubWluKDEsIGMpKTtcclxuICByZXR1cm4gY0MgPD0gMC4wMDMxMzA4ID8gMTIuOTIgKiBjQyA6IDEuMDU1ICogTWF0aC5wb3coY0MsIDEgLyAyLjQpIC0gMC4wNTU7XHJcbn1cclxuLy8gc1JHQiDihpIgbGluZWFyIHNSR0Ig6rCQ66eIIOuUlOy9lOuUqVxyXG5mdW5jdGlvbiBzcmdiVG9MaW5lYXIoYzogbnVtYmVyKTogbnVtYmVyIHtcclxuICByZXR1cm4gYyA8PSAwLjA0MDQ1ID8gYyAvIDEyLjkyIDogTWF0aC5wb3coKGMgKyAwLjA1NSkgLyAxLjA1NSwgMi40KTtcclxufVxyXG4vLyBva2xjaChMIEMgSCkg4oaSIFtyLGcsYl0gMC0yNTVcclxuZnVuY3Rpb24gb2tsY2hUb1JnYjI1NShMOiBudW1iZXIsIEM6IG51bWJlciwgSDogbnVtYmVyKTogW251bWJlciwgbnVtYmVyLCBudW1iZXJdIHtcclxuICBjb25zdCBoUmFkID0gKEggKiBNYXRoLlBJKSAvIDE4MDtcclxuICBjb25zdCBhID0gQyAqIE1hdGguY29zKGhSYWQpLCBiID0gQyAqIE1hdGguc2luKGhSYWQpO1xyXG4gIGNvbnN0IGxfID0gTCArIDAuMzk2MzM3Nzc3NCAqIGEgKyAwLjIxNTgwMzc1NzMgKiBiO1xyXG4gIGNvbnN0IG1fID0gTCAtIDAuMTA1NTYxMzQ1OCAqIGEgLSAwLjA2Mzg1NDE3MjggKiBiO1xyXG4gIGNvbnN0IHNfID0gTCAtIDAuMDg5NDg0MTc3NSAqIGEgLSAxLjI5MTQ4NTU0ODAgKiBiO1xyXG4gIGNvbnN0IGwgPSBsXyAqKiAzLCBtID0gbV8gKiogMywgcyA9IHNfICoqIDM7XHJcbiAgY29uc3QgbHIgPSAgNC4wNzY3NDE2NjIxICogbCAtIDMuMzA3NzExNTkxMyAqIG0gKyAwLjIzMDk2OTkyOTIgKiBzO1xyXG4gIGNvbnN0IGxnID0gLTEuMjY4NDM4MDA0NiAqIGwgKyAyLjYwOTc1NzQwMTEgKiBtIC0gMC4zNDEzMTkzOTY1ICogcztcclxuICBjb25zdCBsYiA9IC0wLjAwNDE5NjA4NjMgKiBsIC0gMC43MDM0MTg2MTQ3ICogbSArIDEuNzA3NjE0NzAxMCAqIHM7XHJcbiAgcmV0dXJuIFtNYXRoLnJvdW5kKGxpbmVhclRvU3JnYihscikqMjU1KSwgTWF0aC5yb3VuZChsaW5lYXJUb1NyZ2IobGcpKjI1NSksIE1hdGgucm91bmQobGluZWFyVG9TcmdiKGxiKSoyNTUpXTtcclxufVxyXG4vLyBva2xhYihMIGEgYikg4oaSIFtyLGcsYl0gMC0yNTVcclxuZnVuY3Rpb24gb2tsYWJUb1JnYjI1NShMOiBudW1iZXIsIGE6IG51bWJlciwgYjogbnVtYmVyKTogW251bWJlciwgbnVtYmVyLCBudW1iZXJdIHtcclxuICByZXR1cm4gb2tsY2hUb1JnYjI1NShMLCBNYXRoLnNxcnQoYSphICsgYipiKSwgTWF0aC5hdGFuMihiLCBhKSAqIDE4MCAvIE1hdGguUEkpO1xyXG59XHJcblxyXG5mdW5jdGlvbiBwYXJzZUNvbG9yKGNvbG9yOiBzdHJpbmcpOiBbbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyXSB8IG51bGwge1xyXG4gIGlmICghY29sb3IgfHwgY29sb3IgPT09ICd0cmFuc3BhcmVudCcgfHwgY29sb3IgPT09ICdub25lJykgcmV0dXJuIG51bGw7XHJcblxyXG4gIC8vIHJnYigpIC8gcmdiYSgpIOKAlCDsibztkZwg6rWs67aEXHJcbiAgY29uc3QgcmdiQyA9IGNvbG9yLm1hdGNoKC9yZ2JhP1xcKFxccyooXFxkKylcXHMqLFxccyooXFxkKylcXHMqLFxccyooXFxkKykoPzpcXHMqLFxccyooW1xcZC5dKykpP1xccypcXCkvKTtcclxuICBpZiAocmdiQykgcmV0dXJuIFsrcmdiQ1sxXSwgK3JnYkNbMl0sICtyZ2JDWzNdLCByZ2JDWzRdICE9PSB1bmRlZmluZWQgPyArcmdiQ1s0XSA6IDFdO1xyXG5cclxuICAvLyByZ2IoKSBtb2Rlcm4gc3BhY2Utc3ludGF4OiByZ2IoUiBHIEIgLyBBKVxyXG4gIGNvbnN0IHJnYlMgPSBjb2xvci5tYXRjaCgvcmdiYT9cXChcXHMqKFxcZCspXFxzKyhcXGQrKVxccysoXFxkKykoPzpcXHMqXFwvXFxzKihbXFxkLl0rJT8pKT9cXHMqXFwpLyk7XHJcbiAgaWYgKHJnYlMpIHtcclxuICAgIGNvbnN0IGEgPSByZ2JTWzRdXHJcbiAgICAgID8gcmdiU1s0XS5lbmRzV2l0aCgnJScpID8gcGFyc2VGbG9hdChyZ2JTWzRdKSAvIDEwMCA6ICtyZ2JTWzRdXHJcbiAgICAgIDogMTtcclxuICAgIHJldHVybiBbK3JnYlNbMV0sICtyZ2JTWzJdLCArcmdiU1szXSwgYV07XHJcbiAgfVxyXG5cclxuICAvLyAjaGV4ICgjcmdiLCAjcmdiYSwgI3JyZ2diYiwgI3JyZ2diYmFhKVxyXG4gIGNvbnN0IGhleE0gPSBjb2xvci5tYXRjaCgvXiMoWzAtOWEtZkEtRl0rKSQvKTtcclxuICBpZiAoaGV4TSkge1xyXG4gICAgY29uc3QgaCA9IGhleE1bMV07XHJcbiAgICBpZiAoaC5sZW5ndGggPT09IDMpXHJcbiAgICAgIHJldHVybiBbcGFyc2VJbnQoaFswXStoWzBdLDE2KSwgcGFyc2VJbnQoaFsxXStoWzFdLDE2KSwgcGFyc2VJbnQoaFsyXStoWzJdLDE2KSwgMV07XHJcbiAgICBpZiAoaC5sZW5ndGggPT09IDQpXHJcbiAgICAgIHJldHVybiBbcGFyc2VJbnQoaFswXStoWzBdLDE2KSwgcGFyc2VJbnQoaFsxXStoWzFdLDE2KSwgcGFyc2VJbnQoaFsyXStoWzJdLDE2KSwgcGFyc2VJbnQoaFszXStoWzNdLDE2KS8yNTVdO1xyXG4gICAgaWYgKGgubGVuZ3RoID09PSA2KVxyXG4gICAgICByZXR1cm4gW3BhcnNlSW50KGguc2xpY2UoMCwyKSwxNiksIHBhcnNlSW50KGguc2xpY2UoMiw0KSwxNiksIHBhcnNlSW50KGguc2xpY2UoNCw2KSwxNiksIDFdO1xyXG4gICAgaWYgKGgubGVuZ3RoID09PSA4KVxyXG4gICAgICByZXR1cm4gW3BhcnNlSW50KGguc2xpY2UoMCwyKSwxNiksIHBhcnNlSW50KGguc2xpY2UoMiw0KSwxNiksIHBhcnNlSW50KGguc2xpY2UoNCw2KSwxNiksIHBhcnNlSW50KGguc2xpY2UoNiw4KSwxNikvMjU1XTtcclxuICB9XHJcblxyXG4gIC8vIGhzbCgpIC8gaHNsYSgpIOKAlCDsibztkZwg67CPIHNwYWNlIOq1rOusuCDrqqjrkZBcclxuICBjb25zdCBoc2xNID0gY29sb3IubWF0Y2goL2hzbGE/XFwoXFxzKihbXFxkLl0rKSg/OmRlZyk/XFxzKlssXFxzXVxccyooW1xcZC5dKyklXFxzKlssXFxzXVxccyooW1xcZC5dKyklKD86WyxcXC9dXFxzKihbXFxkLl0rJT8pKT9cXHMqXFwpLyk7XHJcbiAgaWYgKGhzbE0pIHtcclxuICAgIGNvbnN0IGhEZWcgPSAraHNsTVsxXSwgcyA9ICtoc2xNWzJdIC8gMTAwLCBsID0gK2hzbE1bM10gLyAxMDA7XHJcbiAgICBjb25zdCBhNCA9IGhzbE1bNF0gIT09IHVuZGVmaW5lZFxyXG4gICAgICA/IChoc2xNWzRdLmVuZHNXaXRoKCclJykgPyBwYXJzZUZsb2F0KGhzbE1bNF0pIC8gMTAwIDogK2hzbE1bNF0pXHJcbiAgICAgIDogMTtcclxuICAgIGNvbnN0IGsgPSAobjogbnVtYmVyKSA9PiAobiArIGhEZWcgLyAzMCkgJSAxMjtcclxuICAgIGNvbnN0IGMgPSBzICogTWF0aC5taW4obCwgMSAtIGwpO1xyXG4gICAgY29uc3QgZiA9IChuOiBudW1iZXIpID0+XHJcbiAgICAgIE1hdGgucm91bmQoKGwgLSBjICogTWF0aC5tYXgoLTEsIE1hdGgubWluKGsobikgLSAzLCBNYXRoLm1pbig5IC0gayhuKSwgMSkpKSkgKiAyNTUpO1xyXG4gICAgcmV0dXJuIFtmKDApLCBmKDgpLCBmKDQpLCBhNF07XHJcbiAgfVxyXG5cclxuICAvLyBva2xjaChMIEMgSCBbLyBBXSkgIOKAlCBMOiAwLTEg65iQ64qUIDAlLTEwMCUsIEM6IDAtMC41LCBIOiAwLTM2MFxyXG4gIGNvbnN0IG9rbGNoTSA9IGNvbG9yLm1hdGNoKC9va2xjaFxcKFxccyooW1xcZC5dKyU/KVxccysoW1xcZC5dKyU/KVxccysoW1xcZC5dKykoPzpcXHMqXFwvXFxzKihbXFxkLl0rJT8pKT9cXHMqXFwpLyk7XHJcbiAgaWYgKG9rbGNoTSkge1xyXG4gICAgY29uc3QgTHJhdyA9IG9rbGNoTVsxXSwgQ3JhdyA9IG9rbGNoTVsyXTtcclxuICAgIGNvbnN0IExMID0gTHJhdy5lbmRzV2l0aCgnJScpID8gcGFyc2VGbG9hdChMcmF3KS8xMDAgOiArTHJhdztcclxuICAgIGNvbnN0IENDID0gQ3Jhdy5lbmRzV2l0aCgnJScpID8gcGFyc2VGbG9hdChDcmF3KS8xMDAqMC40IDogK0NyYXc7XHJcbiAgICBjb25zdCBISCA9ICtva2xjaE1bM107XHJcbiAgICBjb25zdCBhYSA9IG9rbGNoTVs0XSAhPT0gdW5kZWZpbmVkXHJcbiAgICAgID8gKG9rbGNoTVs0XS5lbmRzV2l0aCgnJScpID8gcGFyc2VGbG9hdChva2xjaE1bNF0pLzEwMCA6ICtva2xjaE1bNF0pXHJcbiAgICAgIDogMTtcclxuICAgIGNvbnN0IFtyLGcsYl0gPSBva2xjaFRvUmdiMjU1KExMLCBDQywgSEgpO1xyXG4gICAgcmV0dXJuIFtyLCBnLCBiLCBhYV07XHJcbiAgfVxyXG5cclxuICAvLyBva2xhYihMIGEgYiBbLyBBXSlcclxuICBjb25zdCBva2xhYk0gPSBjb2xvci5tYXRjaCgvb2tsYWJcXChcXHMqKFtcXGQuXSslPylcXHMrKC0/W1xcZC5dKyU/KVxccysoLT9bXFxkLl0rJT8pKD86XFxzKlxcL1xccyooW1xcZC5dKyU/KSk/XFxzKlxcKS8pO1xyXG4gIGlmIChva2xhYk0pIHtcclxuICAgIGNvbnN0IExMID0gb2tsYWJNWzFdLmVuZHNXaXRoKCclJykgPyBwYXJzZUZsb2F0KG9rbGFiTVsxXSkvMTAwIDogK29rbGFiTVsxXTtcclxuICAgIGNvbnN0IEFBID0gb2tsYWJNWzJdLmVuZHNXaXRoKCclJykgPyBwYXJzZUZsb2F0KG9rbGFiTVsyXSkvMTAwKjAuNCA6ICtva2xhYk1bMl07XHJcbiAgICBjb25zdCBCQiA9IG9rbGFiTVszXS5lbmRzV2l0aCgnJScpID8gcGFyc2VGbG9hdChva2xhYk1bM10pLzEwMCowLjQgOiArb2tsYWJNWzNdO1xyXG4gICAgY29uc3QgYWEgPSBva2xhYk1bNF0gIT09IHVuZGVmaW5lZFxyXG4gICAgICA/IChva2xhYk1bNF0uZW5kc1dpdGgoJyUnKSA/IHBhcnNlRmxvYXQob2tsYWJNWzRdKS8xMDAgOiArb2tsYWJNWzRdKVxyXG4gICAgICA6IDE7XHJcbiAgICBjb25zdCBbcixnLGJdID0gb2tsYWJUb1JnYjI1NShMTCwgQUEsIEJCKTtcclxuICAgIHJldHVybiBbciwgZywgYiwgYWFdO1xyXG4gIH1cclxuXHJcbiAgLy8gY29sb3Ioc3JnYiBSIEcgQiBbLyBBXSkgIOuYkOuKlCBjb2xvcihzcmdiLWxpbmVhciAuLi4pICDigJQgMC0xIOuylOychFxyXG4gIGNvbnN0IGNvbG9yRm5NID0gY29sb3IubWF0Y2goL2NvbG9yXFwoXFxzKihbXFx3LV0rKVxccysoLT9bXFxkLl0rJT8pXFxzKygtP1tcXGQuXSslPylcXHMrKC0/W1xcZC5dKyU/KSg/OlxccypcXC9cXHMqKFtcXGQuXSslPykpP1xccypcXCkvKTtcclxuICBpZiAoY29sb3JGbk0pIHtcclxuICAgIGNvbnN0IHNwYWNlID0gY29sb3JGbk1bMV07XHJcbiAgICBsZXQgcnIgPSArY29sb3JGbk1bMl0sIGdnID0gK2NvbG9yRm5NWzNdLCBiYiA9ICtjb2xvckZuTVs0XTtcclxuICAgIGNvbnN0IGFhID0gY29sb3JGbk1bNV0gIT09IHVuZGVmaW5lZFxyXG4gICAgICA/IChjb2xvckZuTVs1XS5lbmRzV2l0aCgnJScpID8gcGFyc2VGbG9hdChjb2xvckZuTVs1XSkvMTAwIDogK2NvbG9yRm5NWzVdKVxyXG4gICAgICA6IDE7XHJcbiAgICBpZiAoc3BhY2UgPT09ICdzcmdiJykge1xyXG4gICAgICByZXR1cm4gW01hdGgucm91bmQoTWF0aC5tYXgoMCxNYXRoLm1pbigxLHJyKSkqMjU1KSwgTWF0aC5yb3VuZChNYXRoLm1heCgwLE1hdGgubWluKDEsZ2cpKSoyNTUpLCBNYXRoLnJvdW5kKE1hdGgubWF4KDAsTWF0aC5taW4oMSxiYikpKjI1NSksIGFhXTtcclxuICAgIH1cclxuICAgIGlmIChzcGFjZSA9PT0gJ3NyZ2ItbGluZWFyJykge1xyXG4gICAgICByZXR1cm4gW01hdGgucm91bmQobGluZWFyVG9TcmdiKHJyKSoyNTUpLCBNYXRoLnJvdW5kKGxpbmVhclRvU3JnYihnZykqMjU1KSwgTWF0aC5yb3VuZChsaW5lYXJUb1NyZ2IoYmIpKjI1NSksIGFhXTtcclxuICAgIH1cclxuICAgIGlmIChzcGFjZSA9PT0gJ2Rpc3BsYXktcDMnKSB7XHJcbiAgICAgIC8vIERpc3BsYXkgUDMg4oaSIGxpbmVhciBzUkdCIG1hdHJpeFxyXG4gICAgICBjb25zdCBsciA9IHNyZ2JUb0xpbmVhcihyciksIGxnID0gc3JnYlRvTGluZWFyKGdnKSwgbGIgPSBzcmdiVG9MaW5lYXIoYmIpO1xyXG4gICAgICBjb25zdCBsclMgPSAgMS4yMjQ5NDAxKmxyIC0gMC4yMjQ5NDAxKmxnO1xyXG4gICAgICBjb25zdCBsZ1MgPSAtMC4wNDIwNTc2KmxyICsgMS4wNDIwNTc2KmxnO1xyXG4gICAgICBjb25zdCBsYlMgPSAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDEuMCpsYjsgLy8gc2ltcGxpZmllZCAoUDMgYmx1ZSDiiYggc1JHQiBibHVlKVxyXG4gICAgICByZXR1cm4gW01hdGgucm91bmQobGluZWFyVG9TcmdiKGxyUykqMjU1KSwgTWF0aC5yb3VuZChsaW5lYXJUb1NyZ2IobGdTKSoyNTUpLCBNYXRoLnJvdW5kKGxpbmVhclRvU3JnYihsYlMpKjI1NSksIGFhXTtcclxuICAgIH1cclxuICB9XHJcblxyXG4gIHJldHVybiBudWxsO1xyXG59XHJcblxyXG4vKiog6re4652865SU7Ja47Yq4IC8gYm94LXNoYWRvdyDrrLjsnpDsl7Tsl5DshJwg7IOJ7IOBIO2MjOyLsSAocmdiLCBva2xjaCDrk7Eg7Y+s7ZWoKSAqL1xyXG5mdW5jdGlvbiBwYXJzZUNvbG9yc0Zyb21TdHIoc3RyOiBzdHJpbmcpOiBBcnJheTxbbnVtYmVyLG51bWJlcixudW1iZXIsbnVtYmVyXT4ge1xyXG4gIGNvbnN0IHJlc3VsdHM6IEFycmF5PFtudW1iZXIsbnVtYmVyLG51bWJlcixudW1iZXJdPiA9IFtdO1xyXG4gIC8vIHJnYigpL3JnYmEoKVxyXG4gIGNvbnN0IHJnYlBhdCA9IC9yZ2JhP1xcKFteKV0rXFwpL2c7XHJcbiAgbGV0IG06IFJlZ0V4cEV4ZWNBcnJheSB8IG51bGw7XHJcbiAgd2hpbGUgKChtID0gcmdiUGF0LmV4ZWMoc3RyKSkgIT09IG51bGwpIHtcclxuICAgIGNvbnN0IHAgPSBwYXJzZUNvbG9yKG1bMF0pOyBpZiAocCkgcmVzdWx0cy5wdXNoKHApO1xyXG4gIH1cclxuICAvLyBva2xjaCgpL29rbGFiKCkvaHNsKCkg4oCUIOydtOuvuCBnZXRDb21wdXRlZFN0eWxl7J20IHJnYuuhnCDrs4DtmZjtlZjripQg6rK97Jqw6rCAIOuMgOu2gOu2hOydtOuCmCDtmLnsi5wg66qo66W064uIIOyymOumrFxyXG4gIGNvbnN0IG1vZGVyblBhdCA9IC8oPzpva2xjaHxva2xhYnxoc2x8aHNsYXxjb2xvcilcXChbXildK1xcKS9nO1xyXG4gIHdoaWxlICgobSA9IG1vZGVyblBhdC5leGVjKHN0cikpICE9PSBudWxsKSB7XHJcbiAgICBjb25zdCBwID0gcGFyc2VDb2xvcihtWzBdKTsgaWYgKHApIHJlc3VsdHMucHVzaChwKTtcclxuICB9XHJcbiAgcmV0dXJuIHJlc3VsdHM7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIHRvSGV4KHI6IG51bWJlciwgZzogbnVtYmVyLCBiOiBudW1iZXIpOiBzdHJpbmcge1xyXG4gIHJldHVybiAnIycgKyBbciwgZywgYl0ubWFwKCh2KSA9PiB2LnRvU3RyaW5nKDE2KS5wYWRTdGFydCgyLCAnMCcpKS5qb2luKCcnKTtcclxufVxyXG5cclxuZnVuY3Rpb24gaXNUcmFuc3BhcmVudChjb2xvcjogc3RyaW5nKTogYm9vbGVhbiB7XHJcbiAgaWYgKCFjb2xvciB8fCBjb2xvciA9PT0gJ3RyYW5zcGFyZW50JyB8fCBjb2xvciA9PT0gJ25vbmUnKSByZXR1cm4gdHJ1ZTtcclxuICBjb25zdCBwYXJzZWQgPSBwYXJzZUNvbG9yKGNvbG9yKTtcclxuICByZXR1cm4gcGFyc2VkICE9PSBudWxsICYmIHBhcnNlZFszXSA9PT0gMDtcclxufVxyXG5cclxuLy8g4pSA4pSA4pSAIOyKpO2DgOydvOyLnO2KuCDrp7UgKOuLqOydvCDsiJztmowg7Ya17ZWpKSDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIBcclxuLy8gY3NzVmFyTWFwICA6IGhleCDihpIgQ1NTIOuzgOyImOuqhVtdICAoLS1jdXN0b20tcHJvcGVydHkg7ISg7Ja4IOyXreunpO2VkSlcclxuLy8gc2hlZXRSdWxlTWFwOiBoZXgg4oaSIO2VtOuLuSDsg4nsg4HsnYQg7IKs7Jqp7ZWY64qUIENTUyDshKDtg53snpAv7IaN7ISxIOuqqeuhnVxyXG5cclxuaW50ZXJmYWNlIFNoZWV0UnVsZSB7XHJcbiAgc2VsZWN0b3I6IHN0cmluZztcclxuICBwcm9wOiBzdHJpbmc7XHJcbiAgdXNlc1ZhcjogYm9vbGVhbjtcclxuICB2YXJOYW1lPzogc3RyaW5nO1xyXG59XHJcblxyXG5pbnRlcmZhY2UgU2hlZXRNYXBzIHtcclxuICBjc3NWYXJNYXA6IE1hcDxzdHJpbmcsIHN0cmluZ1tdPjtcclxuICBzaGVldFJ1bGVNYXA6IE1hcDxzdHJpbmcsIFNoZWV0UnVsZVtdPjtcclxufVxyXG5cclxuY29uc3QgQ09MT1JfUFJPUFNfQ1NTID0gW1xyXG4gICdiYWNrZ3JvdW5kLWNvbG9yJywgJ2NvbG9yJywgJ2JvcmRlci1jb2xvcicsICdvdXRsaW5lLWNvbG9yJyxcclxuICAnZmlsbCcsICdzdHJva2UnLCAndGV4dC1kZWNvcmF0aW9uLWNvbG9yJyxcclxuXTtcclxuXHJcbmZ1bmN0aW9uIGJ1aWxkU2hlZXRNYXBzKCk6IFNoZWV0TWFwcyB7XHJcbiAgY29uc3QgY3NzVmFyTWFwICAgID0gbmV3IE1hcDxzdHJpbmcsIHN0cmluZ1tdPigpO1xyXG4gIGNvbnN0IHNoZWV0UnVsZU1hcCA9IG5ldyBNYXA8c3RyaW5nLCBTaGVldFJ1bGVbXT4oKTtcclxuICBjb25zdCByb290Q29tcHV0ZWQgPSBnZXRDb21wdXRlZFN0eWxlKGRvY3VtZW50LmRvY3VtZW50RWxlbWVudCk7XHJcblxyXG4gIEFycmF5LmZyb20oZG9jdW1lbnQuc3R5bGVTaGVldHMpLmZvckVhY2goKHNoZWV0KSA9PiB7XHJcbiAgICB0cnkge1xyXG4gICAgICBBcnJheS5mcm9tKHNoZWV0LmNzc1J1bGVzIHx8IFtdKS5mb3JFYWNoKChydWxlKSA9PiB7XHJcbiAgICAgICAgaWYgKCEocnVsZSBpbnN0YW5jZW9mIENTU1N0eWxlUnVsZSkpIHJldHVybjtcclxuICAgICAgICBjb25zdCBzdHlsZSA9IHJ1bGUuc3R5bGU7XHJcblxyXG4gICAgICAgIC8vIOKRoCBDU1Mg67OA7IiYIOyEoOyWuCDsiJjsp5EgKC0teHh4OiA8Y29sb3I+KVxyXG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc3R5bGUubGVuZ3RoOyBpKyspIHtcclxuICAgICAgICAgIGNvbnN0IHAgPSBzdHlsZVtpXTtcclxuICAgICAgICAgIGlmICghcC5zdGFydHNXaXRoKCctLScpKSBjb250aW51ZTtcclxuICAgICAgICAgIGxldCB2YWwgPSByb290Q29tcHV0ZWQuZ2V0UHJvcGVydHlWYWx1ZShwKS50cmltKCk7XHJcbiAgICAgICAgICBpZiAoIXZhbCkgdmFsID0gc3R5bGUuZ2V0UHJvcGVydHlWYWx1ZShwKS50cmltKCk7XHJcbiAgICAgICAgICBpZiAoIXZhbCkgY29udGludWU7XHJcbiAgICAgICAgICBjb25zdCBwYXJzZWQgPSBwYXJzZUNvbG9yKHZhbCk7XHJcbiAgICAgICAgICBpZiAoIXBhcnNlZCkgY29udGludWU7XHJcbiAgICAgICAgICBjb25zdCBoZXggPSB0b0hleChwYXJzZWRbMF0sIHBhcnNlZFsxXSwgcGFyc2VkWzJdKTtcclxuICAgICAgICAgIGNvbnN0IGV4aXN0aW5nID0gY3NzVmFyTWFwLmdldChoZXgpID8/IFtdO1xyXG4gICAgICAgICAgaWYgKCFleGlzdGluZy5pbmNsdWRlcyhwKSkgY3NzVmFyTWFwLnNldChoZXgsIFsuLi5leGlzdGluZywgcF0pO1xyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8g4pGhIOyDieyDgSDsho3shLEg6rec7LmZIOyImOynkVxyXG4gICAgICAgIENPTE9SX1BST1BTX0NTUy5mb3JFYWNoKChwcm9wKSA9PiB7XHJcbiAgICAgICAgICBjb25zdCB2YWwgPSBzdHlsZS5nZXRQcm9wZXJ0eVZhbHVlKHByb3ApLnRyaW0oKTtcclxuICAgICAgICAgIGlmICghdmFsKSByZXR1cm47XHJcblxyXG4gICAgICAgICAgY29uc3QgdXNlc1ZhciA9IC92YXJcXCgtLVteKV0rXFwpLy50ZXN0KHZhbCk7XHJcbiAgICAgICAgICBjb25zdCB2YXJNYXRjaCA9IHZhbC5tYXRjaCgvdmFyXFwoKC0tW14pLFxcc10rKS8pO1xyXG4gICAgICAgICAgY29uc3QgdmFyTmFtZSA9IHZhck1hdGNoPy5bMV07XHJcblxyXG4gICAgICAgICAgLy8gdmFyKCkg7ISg7Ja47J2AIGNvbXB1dGVkU3R5bGXroZwg6rCS7J2EIOyVjCDsiJgg7JeG7Jy866+A66GcIOq3nOy5meunjCDquLDroZ1cclxuICAgICAgICAgIC8vICjsi6TsoJwgaGV4IOqwkuydgCDsmpTshozsnZggZ2V0Q29tcHV0ZWRTdHlsZSDsi5zsoJDsl5Ag7ZmV7J24KVxyXG4gICAgICAgICAgaWYgKHVzZXNWYXIpIHtcclxuICAgICAgICAgICAgLy8gdmFyKCkg6rec7LmZ7J2AIGhleCDsl4bsnbQgc2VsZWN0b3Ig66ek7ZWRIO2FjOydtOu4lOyXkCDrlLDroZwg67O06rSAXHJcbiAgICAgICAgICAgIC8vIOKGkiBzaGVldFJ1bGVNYXDsl5DripQgaGV4ICcnIOuhnCDsoIDsnqUgKOyalOyGjCDrp6Tsua0g7IucIOyCrOyaqSlcclxuICAgICAgICAgICAgY29uc3Qga2V5ID0gYHZhcjoke3J1bGUuc2VsZWN0b3JUZXh0fToke3Byb3B9YDtcclxuICAgICAgICAgICAgc2hlZXRSdWxlTWFwLnNldChrZXksIFt7IHNlbGVjdG9yOiBydWxlLnNlbGVjdG9yVGV4dCwgcHJvcCwgdXNlc1ZhcjogdHJ1ZSwgdmFyTmFtZSB9XSk7XHJcbiAgICAgICAgICAgIHJldHVybjtcclxuICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICBjb25zdCBwYXJzZWQgPSBwYXJzZUNvbG9yKHZhbCk7XHJcbiAgICAgICAgICBpZiAoIXBhcnNlZCkgcmV0dXJuO1xyXG4gICAgICAgICAgY29uc3QgaGV4ID0gdG9IZXgocGFyc2VkWzBdLCBwYXJzZWRbMV0sIHBhcnNlZFsyXSk7XHJcbiAgICAgICAgICBjb25zdCBleGlzdGluZyA9IHNoZWV0UnVsZU1hcC5nZXQoaGV4KSA/PyBbXTtcclxuICAgICAgICAgIGV4aXN0aW5nLnB1c2goeyBzZWxlY3RvcjogcnVsZS5zZWxlY3RvclRleHQsIHByb3AsIHVzZXNWYXI6IGZhbHNlLCB2YXJOYW1lOiB1bmRlZmluZWQgfSk7XHJcbiAgICAgICAgICBzaGVldFJ1bGVNYXAuc2V0KGhleCwgZXhpc3RpbmcpO1xyXG4gICAgICAgIH0pO1xyXG4gICAgICB9KTtcclxuICAgIH0gY2F0Y2gge1xyXG4gICAgICAvLyBjcm9zcy1vcmlnaW4gc3R5bGVzaGVldFxyXG4gICAgfVxyXG4gIH0pO1xyXG5cclxuICByZXR1cm4geyBjc3NWYXJNYXAsIHNoZWV0UnVsZU1hcCB9O1xyXG59XHJcblxyXG4vLyDilIDilIDilIAgVGFpbHdpbmQg7YG0656Y7IqkIOqwkOyngCDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIBcclxuXHJcbmNvbnN0IFRXX1BST1BfUFJFRklYRVM6IFJlY29yZDxzdHJpbmcsIHN0cmluZ1tdPiA9IHtcclxuICAnYmFja2dyb3VuZC1jb2xvcic6IFsnYmctJ10sXHJcbiAgJ2NvbG9yJzogWyd0ZXh0LScsICdkZWNvcmF0aW9uLScsICdwbGFjZWhvbGRlci0nLCAnY2FyZXQtJywgJ2FjY2VudC0nXSxcclxuICAnYm9yZGVyLWNvbG9yJzogWydib3JkZXItJywgJ2JvcmRlci10LScsICdib3JkZXItci0nLCAnYm9yZGVyLWItJywgJ2JvcmRlci1sLScsICdkaXZpZGUtJywgJ3JpbmctJ10sXHJcbiAgJ291dGxpbmUtY29sb3InOiBbJ291dGxpbmUtJywgJ3JpbmctJ10sXHJcbn07XHJcblxyXG4vLyDtkZzspIAgVGFpbHdpbmQg7YG0656Y7Iqk66qFIO2MqO2EtCAoZS5nLiBiZy1ibHVlLTUwMCwgdGV4dC13aGl0ZSlcclxuY29uc3QgVFdfQ0xBU1NfQkFTRV9QQVRURVJOID1cclxuICAvXihiZ3x0ZXh0fGJvcmRlcnxib3JkZXItW3RyYmxdfGRpdmlkZXxyaW5nfG91dGxpbmV8ZGVjb3JhdGlvbnxwbGFjZWhvbGRlcnxjYXJldHxhY2NlbnR8ZmlsbHxzdHJva2V8ZnJvbXx0b3x2aWEpLSh0cmFuc3BhcmVudHxibGFja3x3aGl0ZXxpbmhlcml0fGN1cnJlbnR8W2Etel0rLSg/OlxcZHsxLDN9fERFRkFVTFQpfFthLXpdKykoXFwvW1xcZC5dKyk/JC87XHJcblxyXG4vLyBhcmJpdHJhcnkg6rCSIO2MqO2EtCAoZS5nLiBiZy1bI2ZmZl0sIHRleHQtW3JnYigxLDIsMyldKVxyXG5jb25zdCBUV19BUkJJVFJBUllfUEFUVEVSTiA9XHJcbiAgL14oYmd8dGV4dHxib3JkZXJ8ZmlsbHxzdHJva2V8ZGVjb3JhdGlvbnxjYXJldHxhY2NlbnR8b3V0bGluZXxyaW5nfGRpdmlkZXxmcm9tfHRvfHZpYSktXFxbLitcXF0kKFxcL1tcXGQuXSspPy87XHJcblxyXG4vLyB2YXJpYW50IHByZWZpeCBzdHJpcHBlciAoZS5nLiBcImRhcms6XCIsIFwiaG92ZXI6c206XCIg4oaSIGJhc2UgY2xhc3MpXHJcbmNvbnN0IFRXX1ZBUklBTlRfUkUgPSAvXig/OltcXHctXSs6KSsvO1xyXG5cclxuZnVuY3Rpb24gZmluZFRhaWx3aW5kQ2xhc3MoZWw6IEVsZW1lbnQsIHByb3A6IHN0cmluZyk6IHN0cmluZyB8IHVuZGVmaW5lZCB7XHJcbiAgY29uc3QgcHJlZml4ZXMgPSBUV19QUk9QX1BSRUZJWEVTW3Byb3BdO1xyXG4gIGlmICghcHJlZml4ZXMpIHJldHVybiB1bmRlZmluZWQ7XHJcbiAgcmV0dXJuIEFycmF5LmZyb20oZWwuY2xhc3NMaXN0KS5maW5kKChjbHMpID0+IHtcclxuICAgIGNvbnN0IGJhc2UgPSBjbHMucmVwbGFjZShUV19WQVJJQU5UX1JFLCAnJyk7IC8vIHZhcmlhbnQg7KCc6rGwXHJcbiAgICByZXR1cm4gKFxyXG4gICAgICBwcmVmaXhlcy5zb21lKChwKSA9PiBiYXNlLnN0YXJ0c1dpdGgocCkpICYmXHJcbiAgICAgIChUV19DTEFTU19CQVNFX1BBVFRFUk4udGVzdChiYXNlKSB8fCBUV19BUkJJVFJBUllfUEFUVEVSTi50ZXN0KGJhc2UpKVxyXG4gICAgKTtcclxuICB9KTtcclxufVxyXG5cclxuZnVuY3Rpb24gZXh0cmFjdENsYXNzZXNGcm9tU2VsZWN0b3Ioc2VsZWN0b3I6IHN0cmluZyk6IHN0cmluZ1tdIHtcclxuICByZXR1cm4gc2VsZWN0b3IubWF0Y2goL1xcLltcXHctXSsvZykgPz8gW107XHJcbn1cclxuXHJcbi8vIOKUgOKUgOKUgCDrqZTsnbgg7IOJ7IOBIOy2lOy2nCDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIBcclxuXHJcbmNvbnN0IENPTE9SX1BST1BfREVGUzogeyBwcm9wOiBzdHJpbmc7IHR5cGU6IFVzYWdlVHlwZSB9W10gPSBbXHJcbiAgeyBwcm9wOiAnYmFja2dyb3VuZC1jb2xvcicsICAgICAgdHlwZTogJ2JhY2tncm91bmQnIH0sXHJcbiAgeyBwcm9wOiAnY29sb3InLCAgICAgICAgICAgICAgICAgdHlwZTogJ3RleHQnIH0sXHJcbiAgeyBwcm9wOiAnYm9yZGVyLWNvbG9yJywgICAgICAgICAgdHlwZTogJ2JvcmRlcicgfSxcclxuICB7IHByb3A6ICdvdXRsaW5lLWNvbG9yJywgICAgICAgICB0eXBlOiAnYm9yZGVyJyB9LFxyXG4gIHsgcHJvcDogJ3RleHQtZGVjb3JhdGlvbi1jb2xvcicsIHR5cGU6ICd0ZXh0JyB9LFxyXG4gIHsgcHJvcDogJ2NhcmV0LWNvbG9yJywgICAgICAgICAgIHR5cGU6ICd0ZXh0JyB9LCAgIC8vIO2FjeyKpO2KuCDsnoXroKUg7Luk7IScXHJcbiAgeyBwcm9wOiAnYWNjZW50LWNvbG9yJywgICAgICAgICAgdHlwZTogJ290aGVyJyB9LCAgLy8g7Y+8L+yytO2BrOuwleyKpCDqsJXsobDsg4lcclxuICB7IHByb3A6ICdmaWxsJywgICAgICAgICAgICAgICAgICB0eXBlOiAnb3RoZXInIH0sICAvLyBTVkdcclxuICB7IHByb3A6ICdzdHJva2UnLCAgICAgICAgICAgICAgICB0eXBlOiAnb3RoZXInIH0sICAvLyBTVkdcclxuICB7IHByb3A6ICdjb2x1bW4tcnVsZS1jb2xvcicsICAgICB0eXBlOiAnYm9yZGVyJyB9LCAvLyDri6Tri6gg6rWs67aE7ISgXHJcbl07XHJcblxyXG4vLyDilIDilIDilIAg64+E7YGQ66i87Yq4IOycoO2LuCAoaWZyYW1lICsgU2hhZG93IERPTSDsp4Dsm5ApIOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgFxyXG5cclxuLy8g7KCR6re8IOqwgOuKpe2VnCDrqqjrk6AgRG9jdW1lbnQgKHRvcCArIOuPmeydvCDstpzsspggaWZyYW1lKVxyXG5mdW5jdGlvbiBnZXRBbGxEb2N1bWVudHMoKTogRG9jdW1lbnRbXSB7XHJcbiAgY29uc3QgZG9jczogRG9jdW1lbnRbXSA9IFtkb2N1bWVudF07XHJcbiAgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnaWZyYW1lJykuZm9yRWFjaCgoaWZyYW1lKSA9PiB7XHJcbiAgICB0cnkge1xyXG4gICAgICBjb25zdCBkb2MgPSAoaWZyYW1lIGFzIEhUTUxJRnJhbWVFbGVtZW50KS5jb250ZW50RG9jdW1lbnQ7XHJcbiAgICAgIGlmIChkb2MgJiYgZG9jICE9PSBkb2N1bWVudCkgZG9jcy5wdXNoKGRvYyk7XHJcbiAgICB9IGNhdGNoIHt9IC8vIGNyb3NzLW9yaWdpblxyXG4gIH0pO1xyXG4gIHJldHVybiBkb2NzO1xyXG59XHJcblxyXG4vLyBTaGFkb3cgRE9NICsg64+Z7J28IOy2nOyymCBpZnJhbWUg7Y+s7ZWoIOuqqOuToCDsmpTshowg7IiY7KeRXHJcbmZ1bmN0aW9uIGdldEFsbEVsZW1lbnRzKCk6IEhUTUxFbGVtZW50W10ge1xyXG4gIGNvbnN0IHJlc3VsdDogSFRNTEVsZW1lbnRbXSA9IFtdO1xyXG4gIGNvbnN0IHZpc2l0ZWREb2NzID0gbmV3IFNldDxEb2N1bWVudD4oKTtcclxuXHJcbiAgZnVuY3Rpb24gdHJhdmVyc2Uocm9vdDogRG9jdW1lbnQgfCBTaGFkb3dSb290KSB7XHJcbiAgICBpZiAocm9vdCBpbnN0YW5jZW9mIERvY3VtZW50KSB7XHJcbiAgICAgIGlmICh2aXNpdGVkRG9jcy5oYXMocm9vdCkpIHJldHVybjtcclxuICAgICAgdmlzaXRlZERvY3MuYWRkKHJvb3QpO1xyXG4gICAgfVxyXG4gICAgKHJvb3QucXVlcnlTZWxlY3RvckFsbCgnKicpIGFzIE5vZGVMaXN0T2Y8SFRNTEVsZW1lbnQ+KS5mb3JFYWNoKChlbCkgPT4ge1xyXG4gICAgICByZXN1bHQucHVzaChlbCk7XHJcbiAgICAgIGlmIChlbC5zaGFkb3dSb290KSB0cmF2ZXJzZShlbC5zaGFkb3dSb290KTtcclxuICAgICAgaWYgKGVsLnRhZ05hbWUgPT09ICdJRlJBTUUnKSB7XHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgIGNvbnN0IGRvYyA9IChlbCBhcyBIVE1MSUZyYW1lRWxlbWVudCkuY29udGVudERvY3VtZW50O1xyXG4gICAgICAgICAgaWYgKGRvYykgdHJhdmVyc2UoZG9jKTtcclxuICAgICAgICB9IGNhdGNoIHt9IC8vIGNyb3NzLW9yaWdpblxyXG4gICAgICB9XHJcbiAgICB9KTtcclxuICB9XHJcbiAgdHJhdmVyc2UoZG9jdW1lbnQpO1xyXG4gIHJldHVybiByZXN1bHQ7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGV4dHJhY3RDb2xvcnMoKTogQ29sb3JFbnRyeVtdIHtcclxuICBjb25zdCB7IGNzc1Zhck1hcCwgc2hlZXRSdWxlTWFwIH0gPSBidWlsZFNoZWV0TWFwcygpO1xyXG4gIC8vIO2CpDogaGV4IOKGkiDrj5nsnbwg7IOJ7IOB7J2AIOyaqeuPhChCRy9UWFQvQkQp7JmAIOustOq0gO2VmOqyjCDtlZjrgpjsnZgg7Lm065Oc66GcIO2Vqey5qFxyXG4gIGNvbnN0IGNvbG9yTWFwID0gbmV3IE1hcDxzdHJpbmcsIENvbG9yRW50cnk+KCk7XHJcblxyXG4gIC8vIGNvbG9yTWFwIOyXkCDtla3rqqkg7IOd7ISxL+uIhOyggeydhCDri7Tri7ntlZjripQg7Zes7Y28XHJcbiAgZnVuY3Rpb24gYWRkVG9NYXAoXHJcbiAgICBoZXg6IHN0cmluZywgcmF3OiBzdHJpbmcsIHR5cGU6IFVzYWdlVHlwZSwgYTogbnVtYmVyLFxyXG4gICAgc291cmNlOiBDb2xvclNvdXJjZSwgZWxlbWVudElkOiBzdHJpbmcsXHJcbiAgICBjbGFzc05hbWU/OiBzdHJpbmcsIGNzc1Zhck5hbWU/OiBzdHJpbmdcclxuICApIHtcclxuICAgIGNvbnN0IG1hcEtleSA9IGhleDsgLy8g64+Z7J28IOyDieyDgeydgCDtlZjrgpjroZwg7ZWp7LmoXHJcbiAgICBjb25zdCB1c2FnZTogQ29sb3JVc2FnZSA9IHsgZWxlbWVudElkLCB1c2FnZVR5cGU6IHR5cGUsIHNvdXJjZSwgY2xhc3NOYW1lLCBjc3NWYXJOYW1lIH07XHJcbiAgICBpZiAoY29sb3JNYXAuaGFzKG1hcEtleSkpIHtcclxuICAgICAgY29uc3QgZW50cnkgPSBjb2xvck1hcC5nZXQobWFwS2V5KSE7XHJcbiAgICAgIGVudHJ5LmNvdW50Kys7XHJcbiAgICAgIGVudHJ5LnVzYWdlcy5wdXNoKHVzYWdlKTtcclxuICAgICAgaWYgKCFlbnRyeS51c2FnZVR5cGVzLmluY2x1ZGVzKHR5cGUpKSBlbnRyeS51c2FnZVR5cGVzLnB1c2godHlwZSk7XHJcbiAgICAgIGlmICghZW50cnkuc291cmNlcy5pbmNsdWRlcyhzb3VyY2UpKSBlbnRyeS5zb3VyY2VzLnB1c2goc291cmNlKTtcclxuICAgICAgaWYgKGNsYXNzTmFtZSAmJiBzb3VyY2UgPT09ICd0YWlsd2luZCcgJiYgIWVudHJ5LnRhaWx3aW5kQ2xhc3Nlcy5pbmNsdWRlcyhjbGFzc05hbWUpKVxyXG4gICAgICAgIGVudHJ5LnRhaWx3aW5kQ2xhc3Nlcy5wdXNoKGNsYXNzTmFtZSk7XHJcbiAgICAgIGlmIChjbGFzc05hbWUgJiYgc291cmNlID09PSAnc3R5bGVzaGVldCcgJiYgIWVudHJ5LnNlbGVjdG9yQ2xhc3Nlcy5pbmNsdWRlcyhjbGFzc05hbWUpKVxyXG4gICAgICAgIGVudHJ5LnNlbGVjdG9yQ2xhc3Nlcy5wdXNoKGNsYXNzTmFtZSk7XHJcbiAgICAgIGlmIChjc3NWYXJOYW1lICYmICFlbnRyeS5jc3NWYXJOYW1lcy5pbmNsdWRlcyhjc3NWYXJOYW1lKSlcclxuICAgICAgICBlbnRyeS5jc3NWYXJOYW1lcy5wdXNoKGNzc1Zhck5hbWUpO1xyXG4gICAgfSBlbHNlIHtcclxuICAgICAgY29sb3JNYXAuc2V0KG1hcEtleSwge1xyXG4gICAgICAgIGtleTogbWFwS2V5LCBoZXgsIGluaXRpYWxIZXg6IGhleCwgb3JpZ2luYWw6IHJhdywgdXNhZ2VUeXBlczogW3R5cGVdLFxyXG4gICAgICAgIHVzYWdlczogW3VzYWdlXSwgY291bnQ6IDEsIG9wYWNpdHk6IGEsXHJcbiAgICAgICAgc291cmNlczogW3NvdXJjZV0sXHJcbiAgICAgICAgY3NzVmFyTmFtZXM6ICAgICBjc3NWYXJOYW1lICA/IFtjc3NWYXJOYW1lXSAgOiBbXSxcclxuICAgICAgICB0YWlsd2luZENsYXNzZXM6IGNsYXNzTmFtZSAmJiBzb3VyY2UgPT09ICd0YWlsd2luZCcgICAgPyBbY2xhc3NOYW1lXSA6IFtdLFxyXG4gICAgICAgIHNlbGVjdG9yQ2xhc3NlczogY2xhc3NOYW1lICYmIHNvdXJjZSA9PT0gJ3N0eWxlc2hlZXQnICAgPyBbY2xhc3NOYW1lXSA6IFtdLFxyXG4gICAgICB9KTtcclxuICAgIH1cclxuICB9XHJcblxyXG4gIGdldEFsbEVsZW1lbnRzKCkuZm9yRWFjaCgoaHRtbEVsLCBpZHgpID0+IHtcclxuICAgIGNvbnN0IGVsZW1lbnRJZCA9IGBjbC0ke2lkeH1gO1xyXG4gICAgaHRtbEVsLmRhdGFzZXQuY29sb3JsZW5zSWQgPSBlbGVtZW50SWQ7XHJcblxyXG4gICAgY29uc3Qgd2luID0gaHRtbEVsLm93bmVyRG9jdW1lbnQuZGVmYXVsdFZpZXcgPz8gd2luZG93O1xyXG4gICAgY29uc3QgY3MgID0gd2luLmdldENvbXB1dGVkU3R5bGUoaHRtbEVsKTtcclxuXHJcbiAgICBDT0xPUl9QUk9QX0RFRlMuZm9yRWFjaCgoeyBwcm9wLCB0eXBlIH0pID0+IHtcclxuICAgICAgY29uc3QgcmF3ID0gY3MuZ2V0UHJvcGVydHlWYWx1ZShwcm9wKS50cmltKCk7XHJcbiAgICAgIGlmICghcmF3IHx8IGlzVHJhbnNwYXJlbnQocmF3KSkgcmV0dXJuO1xyXG5cclxuICAgICAgY29uc3QgcGFyc2VkID0gcGFyc2VDb2xvcihyYXcpO1xyXG4gICAgICBpZiAoIXBhcnNlZCkgcmV0dXJuO1xyXG5cclxuICAgICAgY29uc3QgW3IsIGcsIGIsIGFdID0gcGFyc2VkO1xyXG4gICAgICBjb25zdCBoZXggPSB0b0hleChyLCBnLCBiKTtcclxuXHJcbiAgICAgIC8vIOKUgOKUgOKUgCDshozsiqQg6rCQ7KeAICjqsJzshKDrkJwg7Jqw7ISg7Iic7JyEKSDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIBcclxuICAgICAgbGV0IHNvdXJjZTogQ29sb3JTb3VyY2UgPSAnc3R5bGVzaGVldCc7XHJcbiAgICAgIGxldCBjbGFzc05hbWU6IHN0cmluZyB8IHVuZGVmaW5lZDtcclxuICAgICAgbGV0IGNzc1Zhck5hbWU6IHN0cmluZyB8IHVuZGVmaW5lZDtcclxuXHJcbiAgICAgIGNvbnN0IGlubGluZVZhbCA9IGh0bWxFbC5zdHlsZS5nZXRQcm9wZXJ0eVZhbHVlKHByb3ApLnRyaW0oKTtcclxuICAgICAgY29uc3QgdHdDbGFzcyAgID0gZmluZFRhaWx3aW5kQ2xhc3MoaHRtbEVsLCBwcm9wKTtcclxuXHJcbiAgICAgIGlmIChpbmxpbmVWYWwpIHtcclxuICAgICAgICAvLyAx7Iic7JyEOiDsnbjrnbzsnbgg7Iqk7YOA7J28IOKAlCB2YXIoKSDsgqzsmqkg7Jes67aAIO2ZleyduFxyXG4gICAgICAgIGNvbnN0IGlWYXJNYXRjaCA9IGlubGluZVZhbC5tYXRjaCgvdmFyXFwoKC0tW14pLFxcc10rKS8pO1xyXG4gICAgICAgIGlmIChpVmFyTWF0Y2gpIHsgc291cmNlID0gJ2Nzcy12YXInOyBjc3NWYXJOYW1lID0gaVZhck1hdGNoWzFdOyB9XHJcbiAgICAgICAgZWxzZSB7IHNvdXJjZSA9ICdpbmxpbmUnOyB9XHJcbiAgICAgIH0gZWxzZSBpZiAodHdDbGFzcykge1xyXG4gICAgICAgIC8vIDLsiJzsnIQ6IFRhaWx3aW5kIO2BtOuemOyKpCAodmFyaWFudC9hcmJpdHJhcnkg7Y+s7ZWoKVxyXG4gICAgICAgIHNvdXJjZSA9ICd0YWlsd2luZCc7XHJcbiAgICAgICAgY2xhc3NOYW1lID0gdHdDbGFzcztcclxuICAgICAgfSBlbHNlIHtcclxuICAgICAgICAvLyAz7Iic7JyEOiDsiqTtg4Dsnbzsi5ztirgg6rec7LmZIOunpOy5rVxyXG4gICAgICAgIC8vICAg4oaSIOq3nOy5meyXkCB2YXIoKeqwgCDsnojsnLzrqbQgY3NzLXZhciwg7JeG7Jy866m0IHN0eWxlc2hlZXRcclxuICAgICAgICBjb25zdCBydWxlcyA9IHNoZWV0UnVsZU1hcC5nZXQoaGV4KSA/PyBbXTtcclxuICAgICAgICBjb25zdCBtYXRjaGVkUnVsZSA9IHJ1bGVzLmZpbmQoKHJ1bGUpID0+IHtcclxuICAgICAgICAgIHRyeSB7IHJldHVybiBodG1sRWwubWF0Y2hlcyhydWxlLnNlbGVjdG9yKTsgfSBjYXRjaCB7IHJldHVybiBmYWxzZTsgfVxyXG4gICAgICAgIH0pO1xyXG4gICAgICAgIGlmIChtYXRjaGVkUnVsZT8udXNlc1ZhciAmJiBtYXRjaGVkUnVsZS52YXJOYW1lKSB7XHJcbiAgICAgICAgICBzb3VyY2UgPSAnY3NzLXZhcic7XHJcbiAgICAgICAgICBjc3NWYXJOYW1lID0gbWF0Y2hlZFJ1bGUudmFyTmFtZTtcclxuICAgICAgICB9IGVsc2UgaWYgKG1hdGNoZWRSdWxlKSB7XHJcbiAgICAgICAgICBzb3VyY2UgPSAnc3R5bGVzaGVldCc7XHJcbiAgICAgICAgICBjb25zdCBjbGFzc2VzID0gZXh0cmFjdENsYXNzZXNGcm9tU2VsZWN0b3IobWF0Y2hlZFJ1bGUuc2VsZWN0b3IpO1xyXG4gICAgICAgICAgY2xhc3NOYW1lID0gY2xhc3Nlc1tjbGFzc2VzLmxlbmd0aCAtIDFdO1xyXG4gICAgICAgIH0gZWxzZSBpZiAoY3NzVmFyTWFwLmhhcyhoZXgpKSB7XHJcbiAgICAgICAgICAvLyA07Iic7JyEOiBoZXgg4oaSIENTUyDrs4DsiJjrqoUgZmFsbGJhY2tcclxuICAgICAgICAgIHNvdXJjZSA9ICdjc3MtdmFyJztcclxuICAgICAgICAgIGNzc1Zhck5hbWUgPSBjc3NWYXJNYXAuZ2V0KGhleCkhWzBdO1xyXG4gICAgICAgIH1cclxuICAgICAgfVxyXG5cclxuICAgICAgYWRkVG9NYXAoaGV4LCByYXcsIHR5cGUsIGEsIHNvdXJjZSwgZWxlbWVudElkLCBjbGFzc05hbWUsIGNzc1Zhck5hbWUpO1xyXG4gICAgfSk7XHJcblxyXG4gICAgLy8g4pSA4pSA4pSAIGJhY2tncm91bmQtaW1hZ2Ug6re4652865SU7Ja47Yq4IOy7rOufrCDstpTstpwg4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSAXHJcbiAgICBjb25zdCBiZ0ltZyA9IGNzLmdldFByb3BlcnR5VmFsdWUoJ2JhY2tncm91bmQtaW1hZ2UnKS50cmltKCk7XHJcbiAgICBpZiAoYmdJbWcgJiYgYmdJbWcgIT09ICdub25lJyAmJiAvKGxpbmVhcnxyYWRpYWx8Y29uaWMpLWdyYWRpZW50Ly50ZXN0KGJnSW1nKSkge1xyXG4gICAgICBwYXJzZUNvbG9yc0Zyb21TdHIoYmdJbWcpLmZvckVhY2goKFtyLCBnLCBiLCBhXSkgPT4ge1xyXG4gICAgICAgIGlmIChhID09PSAwKSByZXR1cm47XHJcbiAgICAgICAgYWRkVG9NYXAodG9IZXgocixnLGIpLCBiZ0ltZywgJ2JhY2tncm91bmQnLCBhLCAnc3R5bGVzaGVldCcsIGVsZW1lbnRJZCk7XHJcbiAgICAgIH0pO1xyXG4gICAgfVxyXG5cclxuICAgIC8vIOKUgOKUgOKUgCBib3gtc2hhZG93IOy7rOufrCDstpTstpwg4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSAXHJcbiAgICBjb25zdCBib3hTaGFkb3cgPSBjcy5nZXRQcm9wZXJ0eVZhbHVlKCdib3gtc2hhZG93JykudHJpbSgpO1xyXG4gICAgaWYgKGJveFNoYWRvdyAmJiBib3hTaGFkb3cgIT09ICdub25lJykge1xyXG4gICAgICBwYXJzZUNvbG9yc0Zyb21TdHIoYm94U2hhZG93KS5mb3JFYWNoKChbciwgZywgYiwgYV0pID0+IHtcclxuICAgICAgICBpZiAoYSA9PT0gMCkgcmV0dXJuO1xyXG4gICAgICAgIGFkZFRvTWFwKHRvSGV4KHIsZyxiKSwgYm94U2hhZG93LCAnb3RoZXInLCBhLCAnc3R5bGVzaGVldCcsIGVsZW1lbnRJZCk7XHJcbiAgICAgIH0pO1xyXG4gICAgfVxyXG5cclxuICAgIC8vIOKUgOKUgOKUgCDsnZjsgqzsmpTshowgKDo6YmVmb3JlIC8gOjphZnRlcikg4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSAXHJcbiAgICBmb3IgKGNvbnN0IHBzZXVkbyBvZiBbJzo6YmVmb3JlJywgJzo6YWZ0ZXInXSBhcyBjb25zdCkge1xyXG4gICAgICBjb25zdCBwY3MgICAgID0gd2luLmdldENvbXB1dGVkU3R5bGUoaHRtbEVsLCBwc2V1ZG8pO1xyXG4gICAgICBjb25zdCBjb250ZW50ID0gcGNzLmdldFByb3BlcnR5VmFsdWUoJ2NvbnRlbnQnKTtcclxuICAgICAgLy8gY29udGVudOqwgCBub25lL25vcm1hbOydtOuptCDsnZjsgqzsmpTshozqsIAg7JeG64qUIOqyg+ycvOuhnCDqsITso7xcclxuICAgICAgaWYgKCFjb250ZW50IHx8IGNvbnRlbnQgPT09ICdub25lJyB8fCBjb250ZW50ID09PSAnbm9ybWFsJykgY29udGludWU7XHJcbiAgICAgIGNvbnN0IHBzZXVkb0lkID0gYCR7ZWxlbWVudElkfS0ke3BzZXVkbyA9PT0gJzo6YmVmb3JlJyA/ICdwYicgOiAncGEnfWA7XHJcbiAgICAgIENPTE9SX1BST1BfREVGUy5mb3JFYWNoKCh7IHByb3AsIHR5cGUgfSkgPT4ge1xyXG4gICAgICAgIGNvbnN0IHJhdyA9IHBjcy5nZXRQcm9wZXJ0eVZhbHVlKHByb3ApLnRyaW0oKTtcclxuICAgICAgICBpZiAoIXJhdyB8fCBpc1RyYW5zcGFyZW50KHJhdykpIHJldHVybjtcclxuICAgICAgICBjb25zdCBwYXJzZWQgPSBwYXJzZUNvbG9yKHJhdyk7XHJcbiAgICAgICAgaWYgKCFwYXJzZWQpIHJldHVybjtcclxuICAgICAgICBjb25zdCBbciwgZywgYiwgYV0gPSBwYXJzZWQ7XHJcbiAgICAgICAgYWRkVG9NYXAodG9IZXgociwgZywgYiksIHJhdywgdHlwZSwgYSwgJ3N0eWxlc2hlZXQnLCBwc2V1ZG9JZCk7XHJcbiAgICAgIH0pO1xyXG4gICAgfVxyXG4gIH0pO1xyXG5cclxuICByZXR1cm4gQXJyYXkuZnJvbShjb2xvck1hcC52YWx1ZXMoKSkuc29ydCgoYSwgYikgPT4gYi5jb3VudCAtIGEuY291bnQpO1xyXG59XHJcblxyXG4vLyDilIDilIDilIAg7ZWY7J2065287J207Yq4IOuqqOuTnCDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIBcclxuXHJcbmNvbnN0IEhJR0hMSUdIVF9DTEFTUyA9ICdjb2xvcmxlbnMtaGlnaGxpZ2h0JztcclxuY29uc3QgSElHSExJR0hUX1NUWUxFX0lEID0gJ2NvbG9ybGVucy1oaWdobGlnaHQtc3R5bGUnO1xyXG5cclxuZnVuY3Rpb24gaW5qZWN0SGlnaGxpZ2h0U3R5bGVJbkRvYyhkb2M6IERvY3VtZW50KTogdm9pZCB7XHJcbiAgaWYgKGRvYy5nZXRFbGVtZW50QnlJZChISUdITElHSFRfU1RZTEVfSUQpKSByZXR1cm47XHJcbiAgY29uc3Qgc3R5bGUgPSBkb2MuY3JlYXRlRWxlbWVudCgnc3R5bGUnKTtcclxuICBzdHlsZS5pZCA9IEhJR0hMSUdIVF9TVFlMRV9JRDtcclxuICBzdHlsZS50ZXh0Q29udGVudCA9IGAuJHtISUdITElHSFRfQ0xBU1N9e291dGxpbmU6MnB4IHNvbGlkICNmNTllMGIhaW1wb3J0YW50O291dGxpbmUtb2Zmc2V0OjJweCFpbXBvcnRhbnQ7dHJhbnNpdGlvbjpvdXRsaW5lIC4xNXMgZWFzZSFpbXBvcnRhbnQ7fWA7XHJcbiAgKGRvYy5oZWFkID8/IGRvYy5kb2N1bWVudEVsZW1lbnQpLmFwcGVuZENoaWxkKHN0eWxlKTtcclxufVxyXG5cclxuZnVuY3Rpb24gaGlnaGxpZ2h0Q29sb3IoaGV4OiBzdHJpbmcpOiB2b2lkIHtcclxuICBjbGVhckhpZ2hsaWdodCgpO1xyXG4gIGdldEFsbERvY3VtZW50cygpLmZvckVhY2goKGRvYykgPT4ge1xyXG4gICAgaW5qZWN0SGlnaGxpZ2h0U3R5bGVJbkRvYyhkb2MpO1xyXG4gICAgLy8gZGF0YS1jb2xvcmxlbnMtaWTqsIAgUmVhY3QgcmUtcmVuZGVy66GcIOyCrOudvOyguOuPhCBjb21wdXRlZCBjb2xvcuuhnCDsp4HsoJEg67mE6rWQXHJcbiAgICAoZG9jLnF1ZXJ5U2VsZWN0b3JBbGwoJyonKSBhcyBOb2RlTGlzdE9mPEhUTUxFbGVtZW50PikuZm9yRWFjaCgoZWwpID0+IHtcclxuICAgICAgY29uc3Qgd2luID0gZWwub3duZXJEb2N1bWVudC5kZWZhdWx0VmlldyA/PyB3aW5kb3c7XHJcbiAgICAgIGNvbnN0IGNzID0gd2luLmdldENvbXB1dGVkU3R5bGUoZWwpO1xyXG4gICAgICBjb25zdCBtYXRjaGVzID0gQ09MT1JfUFJPUF9ERUZTLnNvbWUoKHsgcHJvcCB9KSA9PiB7XHJcbiAgICAgICAgY29uc3QgcGFyc2VkID0gcGFyc2VDb2xvcihjcy5nZXRQcm9wZXJ0eVZhbHVlKHByb3ApLnRyaW0oKSk7XHJcbiAgICAgICAgcmV0dXJuIHBhcnNlZCA/IHRvSGV4KHBhcnNlZFswXSwgcGFyc2VkWzFdLCBwYXJzZWRbMl0pID09PSBoZXggOiBmYWxzZTtcclxuICAgICAgfSk7XHJcbiAgICAgIGlmIChtYXRjaGVzKSBlbC5jbGFzc0xpc3QuYWRkKEhJR0hMSUdIVF9DTEFTUyk7XHJcbiAgICB9KTtcclxuICB9KTtcclxuXHJcbiAgLy8g7ZWY7J2065287J207Yq465CcIOyalOyGjCDspJEg67ew7Y+s7Yq4IOuwluyXkCDsnojripQg7LKrIOuyiOynuCDsmpTshozroZwg7Iqk7YGs66GkXHJcbiAgY29uc3QgaGlnaGxpZ2h0ZWQgPSBBcnJheS5mcm9tKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGw8SFRNTEVsZW1lbnQ+KGAuJHtISUdITElHSFRfQ0xBU1N9YCkpO1xyXG4gIGlmIChoaWdobGlnaHRlZC5sZW5ndGggPT09IDApIHJldHVybjtcclxuXHJcbiAgY29uc3QgaW5WaWV3cG9ydCA9IChlbDogSFRNTEVsZW1lbnQpOiBib29sZWFuID0+IHtcclxuICAgIGNvbnN0IHIgPSBlbC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcclxuICAgIHJldHVybiByLmJvdHRvbSA+IDAgJiYgci50b3AgPCB3aW5kb3cuaW5uZXJIZWlnaHQgJiYgci5yaWdodCA+IDAgJiYgci5sZWZ0IDwgd2luZG93LmlubmVyV2lkdGg7XHJcbiAgfTtcclxuXHJcbiAgLy8g67ew7Y+s7Yq4IOyViOyXkCDsnojripQg7JqU7IaM6rCAIO2VmOuCmOuPhCDsl4bsnYQg65WM66eMIOyKpO2BrOuhpFxyXG4gIGNvbnN0IGFueVZpc2libGUgPSBoaWdobGlnaHRlZC5zb21lKGluVmlld3BvcnQpO1xyXG4gIGlmICghYW55VmlzaWJsZSkge1xyXG4gICAgaGlnaGxpZ2h0ZWRbMF0uc2Nyb2xsSW50b1ZpZXcoeyBiZWhhdmlvcjogJ3Ntb290aCcsIGJsb2NrOiAnY2VudGVyJyB9KTtcclxuICB9XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGNsZWFySGlnaGxpZ2h0KCk6IHZvaWQge1xyXG4gIGdldEFsbERvY3VtZW50cygpLmZvckVhY2goKGRvYykgPT4ge1xyXG4gICAgZG9jLnF1ZXJ5U2VsZWN0b3JBbGwoYC4ke0hJR0hMSUdIVF9DTEFTU31gKS5mb3JFYWNoKChlbCkgPT4gZWwuY2xhc3NMaXN0LnJlbW92ZShISUdITElHSFRfQ0xBU1MpKTtcclxuICB9KTtcclxufVxyXG5cclxuLy8g4pSA4pSA4pSAIEhTTCDihpQgSEVYIOuzgO2ZmCAo7Luk7Iqk7YWAIO2UvOy7pOyaqSkg4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSAXHJcblxyXG5mdW5jdGlvbiBoZXhUb0hzbChoZXg6IHN0cmluZyk6IFtudW1iZXIsIG51bWJlciwgbnVtYmVyXSB7XHJcbiAgY29uc3QgciA9IHBhcnNlSW50KGhleC5zbGljZSgxLCAzKSwgMTYpIC8gMjU1O1xyXG4gIGNvbnN0IGcgPSBwYXJzZUludChoZXguc2xpY2UoMywgNSksIDE2KSAvIDI1NTtcclxuICBjb25zdCBiID0gcGFyc2VJbnQoaGV4LnNsaWNlKDUsIDcpLCAxNikgLyAyNTU7XHJcbiAgY29uc3QgbWF4ID0gTWF0aC5tYXgociwgZywgYiksIG1pbiA9IE1hdGgubWluKHIsIGcsIGIpO1xyXG4gIGNvbnN0IGxsID0gKG1heCArIG1pbikgLyAyO1xyXG4gIGlmIChtYXggPT09IG1pbikgcmV0dXJuIFswLCAwLCBNYXRoLnJvdW5kKGxsICogMTAwKV07XHJcbiAgY29uc3QgZCA9IG1heCAtIG1pbjtcclxuICBjb25zdCBzcyA9IGxsID4gMC41ID8gZCAvICgyIC0gbWF4IC0gbWluKSA6IGQgLyAobWF4ICsgbWluKTtcclxuICBsZXQgaGggPSAwO1xyXG4gIGlmIChtYXggPT09IHIpIGhoID0gKGcgLSBiKSAvIGQgKyAoZyA8IGIgPyA2IDogMCk7XHJcbiAgZWxzZSBpZiAobWF4ID09PSBnKSBoaCA9IChiIC0gcikgLyBkICsgMjtcclxuICBlbHNlIGhoID0gKHIgLSBnKSAvIGQgKyA0O1xyXG4gIHJldHVybiBbTWF0aC5yb3VuZChoaCAqIDYwKSwgTWF0aC5yb3VuZChzcyAqIDEwMCksIE1hdGgucm91bmQobGwgKiAxMDApXTtcclxufVxyXG5cclxuZnVuY3Rpb24gaHNsVG9IZXgoaDogbnVtYmVyLCBzOiBudW1iZXIsIGw6IG51bWJlcik6IHN0cmluZyB7XHJcbiAgcyAvPSAxMDA7IGwgLz0gMTAwO1xyXG4gIGNvbnN0IGsgPSAobjogbnVtYmVyKSA9PiAobiArIGggLyAzMCkgJSAxMjtcclxuICBjb25zdCBhID0gcyAqIE1hdGgubWluKGwsIDEgLSBsKTtcclxuICBjb25zdCBmID0gKG46IG51bWJlcikgPT5cclxuICAgIE1hdGgucm91bmQoKGwgLSBhICogTWF0aC5tYXgoLTEsIE1hdGgubWluKGsobikgLSAzLCBNYXRoLm1pbig5IC0gayhuKSwgMSkpKSkgKiAyNTUpO1xyXG4gIHJldHVybiAnIycgKyBbZigwKSwgZig4KSwgZig0KV0ubWFwKCh2KSA9PiB2LnRvU3RyaW5nKDE2KS5wYWRTdGFydCgyLCAnMCcpKS5qb2luKCcnKTtcclxufVxyXG5cclxuLy8g4pSA4pSA4pSAIO2OmOydtOyngCDrgrQg7Luk7Iqk7YWAIOy7rOufrO2UvOy7pCAoU2hhZG93IERPTSwgb3BlbmNvbG9yIOuUlOyekOyduCkg4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSAXHJcblxyXG5jb25zdCBQQUdFX1BJQ0tFUl9JRCA9ICdvcGVuY29sb3ItcGlja2VyLWhvc3QnO1xyXG5jb25zdCBQQUdFX1BJQ0tFUl9PVkVSTEFZX0lEID0gJ29wZW5jb2xvci1waWNrZXItb3ZlcmxheSc7XHJcblxyXG5mdW5jdGlvbiBpc1BpY2tlclRhcmdldChlOiBFdmVudCk6IGJvb2xlYW4ge1xyXG4gIGNvbnN0IGhvc3QgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZChQQUdFX1BJQ0tFUl9JRCk7XHJcbiAgaWYgKCFob3N0KSByZXR1cm4gZmFsc2U7XHJcbiAgcmV0dXJuIGUuY29tcG9zZWRQYXRoKCkuaW5jbHVkZXMoaG9zdCk7XHJcbn1cclxuXHJcbmxldCBwaWNrZXJDYW5jZWxGbjogKCgpID0+IHZvaWQpIHwgbnVsbCA9IG51bGw7XHJcblxyXG5mdW5jdGlvbiBoaWRlUGFnZVBpY2tlcigpOiB2b2lkIHtcclxuICBwaWNrZXJDYW5jZWxGbiA9IG51bGw7XHJcbiAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoUEFHRV9QSUNLRVJfSUQpPy5yZW1vdmUoKTtcclxuICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZChQQUdFX1BJQ0tFUl9PVkVSTEFZX0lEKT8ucmVtb3ZlKCk7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIHNob3dQYWdlUGlja2VyKGZyb21IZXg6IHN0cmluZywgY3g6IG51bWJlciwgY3k6IG51bWJlcik6IHZvaWQge1xyXG4gIGhpZGVQYWdlUGlja2VyKCk7XHJcbiAgaGlkZUhvdmVyTWVudSgpO1xyXG5cclxuICAvLyDrsLDqsr0g7Jik67KE66CI7J20XHJcbiAgY29uc3Qgb3ZlcmxheSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpO1xyXG4gIG92ZXJsYXkuaWQgPSBQQUdFX1BJQ0tFUl9PVkVSTEFZX0lEO1xyXG4gIG92ZXJsYXkuc3R5bGUuY3NzVGV4dCA9ICdwb3NpdGlvbjpmaXhlZDtpbnNldDowO2JhY2tncm91bmQ6cmdiYSgwLDAsMCwwLjMpO3otaW5kZXg6MjE0NzQ4MzY0Njtwb2ludGVyLWV2ZW50czphdXRvOyc7XHJcbiAgb3ZlcmxheS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IGhpZGVQYWdlUGlja2VyKCkpO1xyXG4gIGRvY3VtZW50LmJvZHkuYXBwZW5kQ2hpbGQob3ZlcmxheSk7XHJcblxyXG4gIGdldEFsbERvY3VtZW50cygpLmZvckVhY2goKGRvYykgPT4ge1xyXG4gICAgZG9jLnF1ZXJ5U2VsZWN0b3JBbGwoYC4ke1BJQ0tfSE9WRVJfQ0xBU1N9YCkuZm9yRWFjaCgoZWwpID0+IGVsLmNsYXNzTGlzdC5yZW1vdmUoUElDS19IT1ZFUl9DTEFTUykpO1xyXG4gIH0pO1xyXG5cclxuICAvLyDilIDilIAg66Gc7LusIEhTViDrs4DtmZgg7Zes7Y28IOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgFxyXG4gIGZ1bmN0aW9uIGhleFRvSHN2KGhleDogc3RyaW5nKTogW251bWJlciwgbnVtYmVyLCBudW1iZXJdIHtcclxuICAgIGNvbnN0IHIgPSBwYXJzZUludChoZXguc2xpY2UoMSwzKSwxNikvMjU1LCBnID0gcGFyc2VJbnQoaGV4LnNsaWNlKDMsNSksMTYpLzI1NSwgYiA9IHBhcnNlSW50KGhleC5zbGljZSg1LDcpLDE2KS8yNTU7XHJcbiAgICBjb25zdCBtYXggPSBNYXRoLm1heChyLGcsYiksIG1pbiA9IE1hdGgubWluKHIsZyxiKSwgZCA9IG1heC1taW47XHJcbiAgICBsZXQgaCA9IDA7XHJcbiAgICBpZiAoZCAhPT0gMCkge1xyXG4gICAgICBpZiAobWF4PT09cikgaCA9ICgoZy1iKS9kKyhnPGI/NjowKSkvNjtcclxuICAgICAgZWxzZSBpZiAobWF4PT09ZykgaCA9ICgoYi1yKS9kKzIpLzY7XHJcbiAgICAgIGVsc2UgaCA9ICgoci1nKS9kKzQpLzY7XHJcbiAgICB9XHJcbiAgICByZXR1cm4gW01hdGgucm91bmQoaCozNjApLCBtYXg9PT0wPzA6TWF0aC5yb3VuZChkL21heCoxMDApLCBNYXRoLnJvdW5kKG1heCoxMDApXTtcclxuICB9XHJcbiAgZnVuY3Rpb24gX2hzdlRvSGV4KGg6IG51bWJlciwgczogbnVtYmVyLCB2OiBudW1iZXIpOiBzdHJpbmcge1xyXG4gICAgaCU9MzYwOyBzLz0xMDA7IHYvPTEwMDtcclxuICAgIGNvbnN0IGM9dipzLCB4PWMqKDEtTWF0aC5hYnMoKChoLzYwKSUyKS0xKSksIG09di1jO1xyXG4gICAgbGV0IHI9MCxnPTAsYj0wO1xyXG4gICAgaWYoaDw2MCl7cj1jO2c9eDt9ZWxzZSBpZihoPDEyMCl7cj14O2c9Yzt9ZWxzZSBpZihoPDE4MCl7Zz1jO2I9eDt9ZWxzZSBpZihoPDI0MCl7Zz14O2I9Yzt9ZWxzZSBpZihoPDMwMCl7cj14O2I9Yzt9ZWxzZXtyPWM7Yj14O31cclxuICAgIHJldHVybiAnIycrW3IrbSxnK20sYittXS5tYXAobj0+TWF0aC5yb3VuZChuKjI1NSkudG9TdHJpbmcoMTYpLnBhZFN0YXJ0KDIsJzAnKSkuam9pbignJyk7XHJcbiAgfVxyXG4gIGZ1bmN0aW9uIF9oc3ZUb1JnYihoOiBudW1iZXIsIHM6IG51bWJlciwgdjogbnVtYmVyKTogW251bWJlcixudW1iZXIsbnVtYmVyXSB7XHJcbiAgICBoJT0zNjA7IHMvPTEwMDsgdi89MTAwO1xyXG4gICAgY29uc3QgYz12KnMsIHg9YyooMS1NYXRoLmFicygoKGgvNjApJTIpLTEpKSwgbT12LWM7XHJcbiAgICBsZXQgcj0wLGc9MCxiPTA7XHJcbiAgICBpZihoPDYwKXtyPWM7Zz14O31lbHNlIGlmKGg8MTIwKXtyPXg7Zz1jO31lbHNlIGlmKGg8MTgwKXtnPWM7Yj14O31lbHNlIGlmKGg8MjQwKXtnPXg7Yj1jO31lbHNlIGlmKGg8MzAwKXtyPXg7Yj1jO31lbHNle3I9YztiPXg7fVxyXG4gICAgcmV0dXJuIFtNYXRoLnJvdW5kKChyK20pKjI1NSksTWF0aC5yb3VuZCgoZyttKSoyNTUpLE1hdGgucm91bmQoKGIrbSkqMjU1KV07XHJcbiAgfVxyXG5cclxuICBjb25zdCBbaW5pdEgsIGluaXRTLCBpbml0Vl0gPSBoZXhUb0hzdihmcm9tSGV4KTtcclxuICBsZXQgcEggPSBpbml0SCwgcFMgPSBpbml0UywgcFYgPSBpbml0VjtcclxuICBsZXQgY29sb3JGbXQ6ICdoZXgnfCdyZ2InfCdoc3YnID0gJ2hleCc7XHJcbiAgbGV0IGN1cnJlbnRIZXggPSBmcm9tSGV4O1xyXG4gIGNvbnN0IG9yaWdpbmFsSGV4ID0gZnJvbUhleDtcclxuXHJcbiAgY29uc3QgUFcgPSAyNjAsIFBIX0VTVCA9IDU0NDtcclxuICBjb25zdCBweCA9IE1hdGgubWF4KDgsIE1hdGgubWluKGN4ICsgMTIsIHdpbmRvdy5pbm5lcldpZHRoICAtIFBXIC0gOCkpO1xyXG4gIGNvbnN0IHB5ID0gTWF0aC5tYXgoOCwgTWF0aC5taW4oY3kgKyAxMiwgd2luZG93LmlubmVySGVpZ2h0IC0gUEhfRVNUIC0gOCkpO1xyXG5cclxuICBjb25zdCBob3N0ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XHJcbiAgaG9zdC5pZCA9IFBBR0VfUElDS0VSX0lEO1xyXG4gIGhvc3Quc3R5bGUuY3NzVGV4dCA9IGBwb3NpdGlvbjpmaXhlZDt0b3A6JHtweX1weDtsZWZ0OiR7cHh9cHg7ei1pbmRleDoyMTQ3NDgzNjQ3O2A7XHJcbiAgY29uc3Qgc2hhZG93ID0gaG9zdC5hdHRhY2hTaGFkb3coeyBtb2RlOiAnb3BlbicgfSk7XHJcblxyXG4gIHNoYWRvdy5pbm5lckhUTUwgPSBgPHN0eWxlPlxyXG4qe2JveC1zaXppbmc6Ym9yZGVyLWJveDttYXJnaW46MDtwYWRkaW5nOjA7fVxyXG4ucHtiYWNrZ3JvdW5kOiNmZmY7d2lkdGg6MjYwcHg7ZGlzcGxheTpmbGV4O2ZsZXgtZGlyZWN0aW9uOmNvbHVtbjtib3gtc2hhZG93OjAgMTBweCA0MHB4IHJnYmEoMCwwLDAsLjM1KTt1c2VyLXNlbGVjdDpub25lO31cclxuLnBhbHtwb3NpdGlvbjpyZWxhdGl2ZTt3aWR0aDoyNjBweDtoZWlnaHQ6MjYwcHg7Y3Vyc29yOmNyb3NzaGFpcjtvdmVyZmxvdzpoaWRkZW47fVxyXG4ucGFsLXNhdHtwb3NpdGlvbjphYnNvbHV0ZTtpbnNldDowO31cclxuLnBhbC1kYXJre3Bvc2l0aW9uOmFic29sdXRlO2luc2V0OjA7YmFja2dyb3VuZDpsaW5lYXItZ3JhZGllbnQodG8gdG9wLCMwMDAsdHJhbnNwYXJlbnQpO31cclxuLnBhbC1jdXJ7cG9zaXRpb246YWJzb2x1dGU7d2lkdGg6OHB4O2hlaWdodDo4cHg7Ym9yZGVyOjJweCBzb2xpZCAjZmZmO2JveC1zaGFkb3c6MCAwIDAgMXB4IHJnYmEoMCwwLDAsLjMpO3BvaW50ZXItZXZlbnRzOm5vbmU7dHJhbnNmb3JtOnRyYW5zbGF0ZSgtNTAlLC01MCUpO31cclxuLnNse3Bvc2l0aW9uOnJlbGF0aXZlO3dpZHRoOjI2MHB4O2hlaWdodDoyNHB4O2N1cnNvcjpwb2ludGVyO31cclxuLnNsLXR7cG9zaXRpb246YWJzb2x1dGU7dG9wOjA7d2lkdGg6M3B4O2hlaWdodDoyNHB4O2JhY2tncm91bmQ6I2ZmZjtwb2ludGVyLWV2ZW50czpub25lO3RyYW5zZm9ybTp0cmFuc2xhdGVYKC01MCUpO31cclxuLnByZXYtcm93e2Rpc3BsYXk6ZmxleDtnYXA6MjBweDthbGlnbi1pdGVtczpjZW50ZXI7cGFkZGluZzoyMHB4O31cclxuLnN3e3dpZHRoOjgwcHg7aGVpZ2h0OjgwcHg7ZmxleC1zaHJpbms6MDt9XHJcbi5mbXQtYXJlYXtmbGV4OjE7ZGlzcGxheTpmbGV4O2ZsZXgtZGlyZWN0aW9uOmNvbHVtbjthbGlnbi1pdGVtczpjZW50ZXI7fVxyXG4uZm10LXNlbHtwb3NpdGlvbjpyZWxhdGl2ZTt3aWR0aDoxMjBweDt9XHJcbi5mbXQtYnRue2JhY2tncm91bmQ6I2ZmZjtib3JkZXI6MXB4IHNvbGlkICNiMWI2YmY7ZGlzcGxheTpmbGV4O2FsaWduLWl0ZW1zOmNlbnRlcjtoZWlnaHQ6MzBweDtwYWRkaW5nOjAgOHB4O3dpZHRoOjEyMHB4O2N1cnNvcjpwb2ludGVyO2ZvbnQ6NTAwIDE0cHgvMSBzeXN0ZW0tdWksc2Fucy1zZXJpZjtjb2xvcjojMDEwODE0O2JveC1zaGFkb3c6MCAxcHggMnB4IHJnYmEoNSwzMiw4MSwuMDUpO2dhcDo0cHg7fVxyXG4uZm10LWJ0biBzcGFue2ZsZXg6MTt9XHJcbi5mbXQtZHJvcHtwb3NpdGlvbjphYnNvbHV0ZTt0b3A6MTAwJTtsZWZ0OjA7d2lkdGg6MTIwcHg7YmFja2dyb3VuZDojZmZmO2JvcmRlcjoxcHggc29saWQgI2IxYjZiZjtib3JkZXItdG9wOm5vbmU7Ym94LXNoYWRvdzowIDFweCAycHggcmdiYSg1LDMyLDgxLC4wNSk7ei1pbmRleDo5OTtkaXNwbGF5Om5vbmU7fVxyXG4uZm10LWRyb3Aub3BlbntkaXNwbGF5OmJsb2NrO31cclxuLmZtdC1vcHR7cGFkZGluZzo4cHg7Zm9udDo1MDAgMTRweC8xIHN5c3RlbS11aSxzYW5zLXNlcmlmO2NvbG9yOiMwMTA4MTQ7Y3Vyc29yOnBvaW50ZXI7fVxyXG4uZm10LW9wdDpob3ZlcntiYWNrZ3JvdW5kOiNmM2Y0ZjY7fVxyXG4udmFsLXdyYXB7YmFja2dyb3VuZDojZTZlN2VhO2Rpc3BsYXk6ZmxleDthbGlnbi1pdGVtczpjZW50ZXI7d2lkdGg6MTIwcHg7aGVpZ2h0OjMycHg7cGFkZGluZzowIDRweDttYXJnaW4tdG9wOjEwcHg7fVxyXG4udmFsLXBmeHtmb250OjUwMCAxNHB4LzEgc3lzdGVtLXVpLHNhbnMtc2VyaWY7Y29sb3I6IzM1NDI1OTttYXJnaW4tbGVmdDo0cHg7bWFyZ2luLXJpZ2h0Oi0ycHg7ZmxleC1zaHJpbms6MDt9XHJcbi52YWwtaW5we2JhY2tncm91bmQ6dHJhbnNwYXJlbnQ7dGV4dC1hbGlnbjpjZW50ZXI7Zm9udDo1MDAgMTRweC8xIHN5c3RlbS11aSxzYW5zLXNlcmlmO2NvbG9yOiMzNTQyNTk7Ym9yZGVyOm5vbmU7b3V0bGluZTpub25lO3dpZHRoOjEwMCU7fVxyXG4udHJpLXdyYXB7ZGlzcGxheTpmbGV4O2dhcDo0cHg7bWFyZ2luLXRvcDoxMHB4O31cclxuLnRyaS1maWVsZHtkaXNwbGF5OmZsZXg7ZmxleC1kaXJlY3Rpb246Y29sdW1uO2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6MnB4O31cclxuLnRyaS1pbnB7d2lkdGg6MzRweDtoZWlnaHQ6MzJweDt0ZXh0LWFsaWduOmNlbnRlcjtiYWNrZ3JvdW5kOiNlNmU3ZWE7Ym9yZGVyOm5vbmU7b3V0bGluZTpub25lO2ZvbnQ6NTAwIDEzcHgvMSBzeXN0ZW0tdWksc2Fucy1zZXJpZjtjb2xvcjojMzU0MjU5O31cclxuLnRyaS1sYmx7Zm9udDo1MDAgMTFweC8xIHN5c3RlbS11aSxzYW5zLXNlcmlmO2NvbG9yOiM4ODg7fVxyXG4uYnRuc3tkaXNwbGF5OmZsZXg7d2lkdGg6MjYwcHg7fVxyXG4uYnRue2ZsZXg6MTtoZWlnaHQ6NTBweDtib3JkZXI6bm9uZTtjdXJzb3I6cG9pbnRlcjtkaXNwbGF5OmZsZXg7YWxpZ24taXRlbXM6Y2VudGVyO2p1c3RpZnktY29udGVudDpjZW50ZXI7fVxyXG4uYnRuIGltZ3t0cmFuc2l0aW9uOnRyYW5zZm9ybSAuMTVzIGVhc2U7fVxyXG4uYnRuOmhvdmVyIGltZ3t0cmFuc2Zvcm06c2NhbGUoMS4xNSk7fVxyXG4uYnRuLWN7YmFja2dyb3VuZDojNzc3O30uYnRuLXN7YmFja2dyb3VuZDojOTk5O31cclxuPC9zdHlsZT48ZGl2IGNsYXNzPVwicFwiPlxyXG48ZGl2IGNsYXNzPVwicGFsXCIgaWQ9XCJwYWxcIj48ZGl2IGNsYXNzPVwicGFsLXNhdFwiIGlkPVwicGFsLXNhdFwiPjwvZGl2PjxkaXYgY2xhc3M9XCJwYWwtZGFya1wiPjwvZGl2PjxkaXYgY2xhc3M9XCJwYWwtY3VyXCIgaWQ9XCJwYWwtY3VyXCI+PC9kaXY+PC9kaXY+XHJcbjxkaXYgY2xhc3M9XCJzbFwiIGlkPVwiaHVlLXNsXCIgc3R5bGU9XCJiYWNrZ3JvdW5kOmxpbmVhci1ncmFkaWVudCh0byByaWdodCxoc2woMCwxMDAlLDUwJSkgMCUsaHNsKDYwLDEwMCUsNTAlKSAxNi42NyUsaHNsKDEyMCwxMDAlLDUwJSkgMzMuMzMlLGhzbCgxODAsMTAwJSw1MCUpIDUwJSxoc2woMjQwLDEwMCUsNTAlKSA2Ni42NyUsaHNsKDMwMCwxMDAlLDUwJSkgODMuMzMlLGhzbCgzNjAsMTAwJSw1MCUpIDEwMCUpXCI+PGRpdiBjbGFzcz1cInNsLXRcIiBpZD1cImh1ZS10XCI+PC9kaXY+PC9kaXY+XHJcbjxkaXYgY2xhc3M9XCJzbFwiIGlkPVwic2F0LXNsXCI+PGRpdiBjbGFzcz1cInNsLXRcIiBpZD1cInNhdC10XCI+PC9kaXY+PC9kaXY+XHJcbjxkaXYgY2xhc3M9XCJzbFwiIGlkPVwidmFsLXNsXCI+PGRpdiBjbGFzcz1cInNsLXRcIiBpZD1cInZhbC10XCI+PC9kaXY+PC9kaXY+XHJcbjxkaXYgY2xhc3M9XCJwcmV2LXJvd1wiPlxyXG4gIDxkaXYgY2xhc3M9XCJzd1wiIGlkPVwic3dcIj48L2Rpdj5cclxuICA8ZGl2IGNsYXNzPVwiZm10LWFyZWFcIj5cclxuICAgIDxkaXYgY2xhc3M9XCJmbXQtc2VsXCI+XHJcbiAgICAgIDxkaXYgY2xhc3M9XCJmbXQtYnRuXCIgaWQ9XCJmbXQtYnRuXCI+PHNwYW4gaWQ9XCJmbXQtbGJsXCI+SEVYPC9zcGFuPjxzdmcgd2lkdGg9XCIxMFwiIGhlaWdodD1cIjZcIiB2aWV3Qm94PVwiMCAwIDEwIDZcIiBmaWxsPVwibm9uZVwiPjxwYXRoIGQ9XCJNMSAxTDUgNUw5IDFcIiBzdHJva2U9XCIjODg4XCIgc3Ryb2tlLXdpZHRoPVwiMS41XCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiIHN0cm9rZS1saW5lam9pbj1cInJvdW5kXCIvPjwvc3ZnPjwvZGl2PlxyXG4gICAgICA8ZGl2IGNsYXNzPVwiZm10LWRyb3BcIiBpZD1cImZtdC1kcm9wXCI+PGRpdiBjbGFzcz1cImZtdC1vcHRcIiBkYXRhLWZtdD1cImhleFwiPkhFWDwvZGl2PjxkaXYgY2xhc3M9XCJmbXQtb3B0XCIgZGF0YS1mbXQ9XCJyZ2JcIj5SR0I8L2Rpdj48ZGl2IGNsYXNzPVwiZm10LW9wdFwiIGRhdGEtZm10PVwiaHN2XCI+SFNWPC9kaXY+PC9kaXY+XHJcbiAgICA8L2Rpdj5cclxuICAgIDxkaXYgY2xhc3M9XCJ2YWwtd3JhcFwiIGlkPVwidmFsLXdyYXBcIj48c3BhbiBjbGFzcz1cInZhbC1wZnhcIiBpZD1cInZhbC1wZnhcIj4jPC9zcGFuPjxpbnB1dCBjbGFzcz1cInZhbC1pbnBcIiBpZD1cInZhbC1pbnBcIiB0eXBlPVwidGV4dFwiIG1heGxlbmd0aD1cIjlcIj48L2Rpdj5cclxuICAgIDxkaXYgY2xhc3M9XCJ0cmktd3JhcFwiIGlkPVwidHJpLXdyYXBcIiBzdHlsZT1cImRpc3BsYXk6bm9uZVwiPlxyXG4gICAgICA8ZGl2IGNsYXNzPVwidHJpLWZpZWxkXCI+PGlucHV0IGNsYXNzPVwidHJpLWlucFwiIGlkPVwidHJpLTBcIiB0eXBlPVwidGV4dFwiIG1heGxlbmd0aD1cIjNcIj48c3BhbiBjbGFzcz1cInRyaS1sYmxcIiBpZD1cInRyaS1sYmwtMFwiPlI8L3NwYW4+PC9kaXY+XHJcbiAgICAgIDxkaXYgY2xhc3M9XCJ0cmktZmllbGRcIj48aW5wdXQgY2xhc3M9XCJ0cmktaW5wXCIgaWQ9XCJ0cmktMVwiIHR5cGU9XCJ0ZXh0XCIgbWF4bGVuZ3RoPVwiM1wiPjxzcGFuIGNsYXNzPVwidHJpLWxibFwiIGlkPVwidHJpLWxibC0xXCI+Rzwvc3Bhbj48L2Rpdj5cclxuICAgICAgPGRpdiBjbGFzcz1cInRyaS1maWVsZFwiPjxpbnB1dCBjbGFzcz1cInRyaS1pbnBcIiBpZD1cInRyaS0yXCIgdHlwZT1cInRleHRcIiBtYXhsZW5ndGg9XCIzXCI+PHNwYW4gY2xhc3M9XCJ0cmktbGJsXCIgaWQ9XCJ0cmktbGJsLTJcIj5CPC9zcGFuPjwvZGl2PlxyXG4gICAgPC9kaXY+XHJcbiAgPC9kaXY+XHJcbjwvZGl2PlxyXG48ZGl2IGNsYXNzPVwiYnRuc1wiPlxyXG4gIDxidXR0b24gY2xhc3M9XCJidG4gYnRuLWNcIiBpZD1cImJ0bi1jXCI+PGltZyBzcmM9XCIke0lDT05fQ0FOQ0VMX1VSTH1cIiB3aWR0aD1cIjQwXCIgaGVpZ2h0PVwiNDBcIiBhbHQ9XCJDYW5jZWxcIj48L2J1dHRvbj5cclxuICA8YnV0dG9uIGNsYXNzPVwiYnRuIGJ0bi1zXCIgaWQ9XCJidG4tc1wiPjxpbWcgc3JjPVwiJHtJQ09OX09LX1VSTH1cIiB3aWR0aD1cIjQwXCIgaGVpZ2h0PVwiNDBcIiBhbHQ9XCJPS1wiPjwvYnV0dG9uPlxyXG48L2Rpdj48L2Rpdj5gO1xyXG5cclxuICBkb2N1bWVudC5ib2R5LmFwcGVuZENoaWxkKGhvc3QpO1xyXG5cclxuICBjb25zdCBwYWxFbCAgID0gc2hhZG93LmdldEVsZW1lbnRCeUlkKCdwYWwnKSE7XHJcbiAgY29uc3QgcGFsU2F0ICA9IHNoYWRvdy5nZXRFbGVtZW50QnlJZCgncGFsLXNhdCcpISBhcyBIVE1MRWxlbWVudDtcclxuICBjb25zdCBwYWxDdXIgID0gc2hhZG93LmdldEVsZW1lbnRCeUlkKCdwYWwtY3VyJykhIGFzIEhUTUxFbGVtZW50O1xyXG4gIGNvbnN0IGh1ZVNsICAgPSBzaGFkb3cuZ2V0RWxlbWVudEJ5SWQoJ2h1ZS1zbCcpISBhcyBIVE1MRWxlbWVudDtcclxuICBjb25zdCBodWVUICAgID0gc2hhZG93LmdldEVsZW1lbnRCeUlkKCdodWUtdCcpISAgYXMgSFRNTEVsZW1lbnQ7XHJcbiAgY29uc3Qgc2F0U2wgICA9IHNoYWRvdy5nZXRFbGVtZW50QnlJZCgnc2F0LXNsJykhIGFzIEhUTUxFbGVtZW50O1xyXG4gIGNvbnN0IHNhdFQgICAgPSBzaGFkb3cuZ2V0RWxlbWVudEJ5SWQoJ3NhdC10JykhICBhcyBIVE1MRWxlbWVudDtcclxuICBjb25zdCB2YWxTbCAgID0gc2hhZG93LmdldEVsZW1lbnRCeUlkKCd2YWwtc2wnKSEgYXMgSFRNTEVsZW1lbnQ7XHJcbiAgY29uc3QgdmFsVCAgICA9IHNoYWRvdy5nZXRFbGVtZW50QnlJZCgndmFsLXQnKSEgIGFzIEhUTUxFbGVtZW50O1xyXG4gIGNvbnN0IHN3RWwgICAgPSBzaGFkb3cuZ2V0RWxlbWVudEJ5SWQoJ3N3JykhICAgICBhcyBIVE1MRWxlbWVudDtcclxuICBjb25zdCBmbXRCdG4gID0gc2hhZG93LmdldEVsZW1lbnRCeUlkKCdmbXQtYnRuJykhIGFzIEhUTUxFbGVtZW50O1xyXG4gIGNvbnN0IGZtdExibCAgPSBzaGFkb3cuZ2V0RWxlbWVudEJ5SWQoJ2ZtdC1sYmwnKSEgYXMgSFRNTEVsZW1lbnQ7XHJcbiAgY29uc3QgZm10RHJvcCA9IHNoYWRvdy5nZXRFbGVtZW50QnlJZCgnZm10LWRyb3AnKSEgYXMgSFRNTEVsZW1lbnQ7XHJcbiAgY29uc3QgdmFsV3JhcCA9IHNoYWRvdy5nZXRFbGVtZW50QnlJZCgndmFsLXdyYXAnKSEgYXMgSFRNTEVsZW1lbnQ7XHJcbiAgY29uc3QgdmFsUGZ4ICA9IHNoYWRvdy5nZXRFbGVtZW50QnlJZCgndmFsLXBmeCcpISBhcyBIVE1MRWxlbWVudDtcclxuICBjb25zdCB2YWxJbnAgID0gc2hhZG93LmdldEVsZW1lbnRCeUlkKCd2YWwtaW5wJykhIGFzIEhUTUxJbnB1dEVsZW1lbnQ7XHJcbiAgY29uc3QgdHJpV3JhcCA9IHNoYWRvdy5nZXRFbGVtZW50QnlJZCgndHJpLXdyYXAnKSEgYXMgSFRNTEVsZW1lbnQ7XHJcbiAgY29uc3QgdHJpMCAgICA9IHNoYWRvdy5nZXRFbGVtZW50QnlJZCgndHJpLTAnKSEgYXMgSFRNTElucHV0RWxlbWVudDtcclxuICBjb25zdCB0cmkxICAgID0gc2hhZG93LmdldEVsZW1lbnRCeUlkKCd0cmktMScpISBhcyBIVE1MSW5wdXRFbGVtZW50O1xyXG4gIGNvbnN0IHRyaTIgICAgPSBzaGFkb3cuZ2V0RWxlbWVudEJ5SWQoJ3RyaS0yJykhIGFzIEhUTUxJbnB1dEVsZW1lbnQ7XHJcbiAgY29uc3QgdHJpTGJsMCA9IHNoYWRvdy5nZXRFbGVtZW50QnlJZCgndHJpLWxibC0wJykhIGFzIEhUTUxFbGVtZW50O1xyXG4gIGNvbnN0IHRyaUxibDEgPSBzaGFkb3cuZ2V0RWxlbWVudEJ5SWQoJ3RyaS1sYmwtMScpISBhcyBIVE1MRWxlbWVudDtcclxuICBjb25zdCB0cmlMYmwyID0gc2hhZG93LmdldEVsZW1lbnRCeUlkKCd0cmktbGJsLTInKSEgYXMgSFRNTEVsZW1lbnQ7XHJcbiAgY29uc3QgYnRuQyAgICA9IHNoYWRvdy5nZXRFbGVtZW50QnlJZCgnYnRuLWMnKSEgIGFzIEhUTUxCdXR0b25FbGVtZW50O1xyXG4gIGNvbnN0IGJ0blMgICAgPSBzaGFkb3cuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1zJykhICBhcyBIVE1MQnV0dG9uRWxlbWVudDtcclxuXHJcbiAgZnVuY3Rpb24gc3luY1VJKCkge1xyXG4gICAgY29uc3QgaGV4ID0gX2hzdlRvSGV4KHBILCBwUywgcFYpO1xyXG4gICAgaWYgKGhleCAhPT0gY3VycmVudEhleCkgeyByZXBsYWNlQ29sb3IoY3VycmVudEhleCwgaGV4KTsgY3VycmVudEhleCA9IGhleDsgfVxyXG4gICAgcGFsU2F0LnN0eWxlLmJhY2tncm91bmQgPSBgbGluZWFyLWdyYWRpZW50KHRvIHJpZ2h0LGhzbCgke3BIfSwxMDAlLDEwMCUpLGhzbCgke3BIfSwxMDAlLDUwJSkpYDtcclxuICAgIHBhbEN1ci5zdHlsZS5sZWZ0ID0gcFMgKyAnJSc7XHJcbiAgICBwYWxDdXIuc3R5bGUudG9wICA9ICgxMDAgLSBwVikgKyAnJSc7XHJcbiAgICBzYXRTbC5zdHlsZS5iYWNrZ3JvdW5kID0gYGxpbmVhci1ncmFkaWVudCh0byByaWdodCxoc2woJHtwSH0sMCUsNTAlKSxoc2woJHtwSH0sMTAwJSw1MCUpKWA7XHJcbiAgICB2YWxTbC5zdHlsZS5iYWNrZ3JvdW5kID0gYGxpbmVhci1ncmFkaWVudCh0byByaWdodCxoc2woJHtwSH0sJHtwU30lLDAlKSxoc2woJHtwSH0sJHtwU30lLDEwMCUpKWA7XHJcbiAgICBodWVULnN0eWxlLmxlZnQgPSAocEggLyAzNjAgKiAxMDApICsgJyUnO1xyXG4gICAgc2F0VC5zdHlsZS5sZWZ0ID0gcFMgKyAnJSc7XHJcbiAgICB2YWxULnN0eWxlLmxlZnQgPSBwViArICclJztcclxuICAgIHN3RWwuc3R5bGUuYmFja2dyb3VuZCA9IGhleDtcclxuICAgIHN3RWwuc3R5bGUuYm9yZGVyID0gaGV4LnRvTG93ZXJDYXNlKCkgPT09ICcjZmZmZmZmJyA/ICcxcHggc29saWQgI2RkZCcgOiAnbm9uZSc7XHJcbiAgICBpZiAoY29sb3JGbXQgPT09ICdyZ2InKSB7XHJcbiAgICAgIHZhbFdyYXAuc3R5bGUuZGlzcGxheSA9ICdub25lJztcclxuICAgICAgdHJpV3JhcC5zdHlsZS5kaXNwbGF5ID0gJ2ZsZXgnO1xyXG4gICAgICB0cmlMYmwwLnRleHRDb250ZW50ID0gJ1InOyB0cmlMYmwxLnRleHRDb250ZW50ID0gJ0cnOyB0cmlMYmwyLnRleHRDb250ZW50ID0gJ0InO1xyXG4gICAgICBjb25zdCBbcixnLGJdID0gX2hzdlRvUmdiKHBILCBwUywgcFYpO1xyXG4gICAgICBpZiAoc2hhZG93LmFjdGl2ZUVsZW1lbnQgIT09IHRyaTApIHRyaTAudmFsdWUgPSBTdHJpbmcocik7XHJcbiAgICAgIGlmIChzaGFkb3cuYWN0aXZlRWxlbWVudCAhPT0gdHJpMSkgdHJpMS52YWx1ZSA9IFN0cmluZyhnKTtcclxuICAgICAgaWYgKHNoYWRvdy5hY3RpdmVFbGVtZW50ICE9PSB0cmkyKSB0cmkyLnZhbHVlID0gU3RyaW5nKGIpO1xyXG4gICAgfSBlbHNlIGlmIChjb2xvckZtdCA9PT0gJ2hzdicpIHtcclxuICAgICAgdmFsV3JhcC5zdHlsZS5kaXNwbGF5ID0gJ25vbmUnO1xyXG4gICAgICB0cmlXcmFwLnN0eWxlLmRpc3BsYXkgPSAnZmxleCc7XHJcbiAgICAgIHRyaUxibDAudGV4dENvbnRlbnQgPSAnSCc7IHRyaUxibDEudGV4dENvbnRlbnQgPSAnUyc7IHRyaUxibDIudGV4dENvbnRlbnQgPSAnVic7XHJcbiAgICAgIGlmIChzaGFkb3cuYWN0aXZlRWxlbWVudCAhPT0gdHJpMCkgdHJpMC52YWx1ZSA9IFN0cmluZyhwSCk7XHJcbiAgICAgIGlmIChzaGFkb3cuYWN0aXZlRWxlbWVudCAhPT0gdHJpMSkgdHJpMS52YWx1ZSA9IFN0cmluZyhwUyk7XHJcbiAgICAgIGlmIChzaGFkb3cuYWN0aXZlRWxlbWVudCAhPT0gdHJpMikgdHJpMi52YWx1ZSA9IFN0cmluZyhwVik7XHJcbiAgICB9IGVsc2Uge1xyXG4gICAgICB2YWxXcmFwLnN0eWxlLmRpc3BsYXkgPSAnJztcclxuICAgICAgdHJpV3JhcC5zdHlsZS5kaXNwbGF5ID0gJ25vbmUnO1xyXG4gICAgICB2YWxQZnguc3R5bGUuZGlzcGxheSA9ICcnO1xyXG4gICAgICB2YWxJbnAudmFsdWUgPSBoZXguc2xpY2UoMSkudG9VcHBlckNhc2UoKTtcclxuICAgIH1cclxuICB9XHJcbiAgc3luY1VJKCk7XHJcblxyXG4gIGxldCBkcmFnOiAncGFsJ3wnaHVlJ3wnc2F0J3wndmFsJ3xudWxsID0gbnVsbDtcclxuICBmdW5jdGlvbiBtb3ZlUGFsKGU6IE1vdXNlRXZlbnQpIHtcclxuICAgIGNvbnN0IHIgPSBwYWxFbC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcclxuICAgIHBTID0gTWF0aC5yb3VuZChNYXRoLm1heCgwLCBNYXRoLm1pbigoZS5jbGllbnRYIC0gci5sZWZ0KSAvIHIud2lkdGgsICAxKSkgKiAxMDApO1xyXG4gICAgcFYgPSBNYXRoLnJvdW5kKE1hdGgubWF4KDAsIE1hdGgubWluKDEgLSAoZS5jbGllbnRZIC0gci50b3ApIC8gci5oZWlnaHQsIDEpKSAqIDEwMCk7XHJcbiAgICBzeW5jVUkoKTtcclxuICB9XHJcbiAgZnVuY3Rpb24gbW92ZUh1ZShlOiBNb3VzZUV2ZW50KSB7XHJcbiAgICBjb25zdCByID0gaHVlU2wuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XHJcbiAgICBwSCA9IE1hdGgubWluKDM2MCwgTWF0aC5yb3VuZChNYXRoLm1heCgwLCBNYXRoLm1pbigoZS5jbGllbnRYIC0gci5sZWZ0KSAvIHIud2lkdGgsIDEpKSAqIDM2MCkpO1xyXG4gICAgc3luY1VJKCk7XHJcbiAgfVxyXG4gIGZ1bmN0aW9uIG1vdmVTYXQoZTogTW91c2VFdmVudCkge1xyXG4gICAgY29uc3QgciA9IHNhdFNsLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xyXG4gICAgcFMgPSBNYXRoLnJvdW5kKE1hdGgubWF4KDAsIE1hdGgubWluKChlLmNsaWVudFggLSByLmxlZnQpIC8gci53aWR0aCwgMSkpICogMTAwKTtcclxuICAgIHN5bmNVSSgpO1xyXG4gIH1cclxuICBmdW5jdGlvbiBtb3ZlVmFsKGU6IE1vdXNlRXZlbnQpIHtcclxuICAgIGNvbnN0IHIgPSB2YWxTbC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcclxuICAgIHBWID0gTWF0aC5yb3VuZChNYXRoLm1heCgwLCBNYXRoLm1pbigoZS5jbGllbnRYIC0gci5sZWZ0KSAvIHIud2lkdGgsIDEpKSAqIDEwMCk7XHJcbiAgICBzeW5jVUkoKTtcclxuICB9XHJcblxyXG4gIHBhbEVsLmFkZEV2ZW50TGlzdGVuZXIoJ21vdXNlZG93bicsICAoZTogRXZlbnQpID0+IHsgZHJhZyA9ICdwYWwnOyBtb3ZlUGFsKGUgYXMgTW91c2VFdmVudCk7IGUuc3RvcFByb3BhZ2F0aW9uKCk7IH0pO1xyXG4gIGh1ZVNsLmFkZEV2ZW50TGlzdGVuZXIoJ21vdXNlZG93bicsICAoZTogRXZlbnQpID0+IHsgZHJhZyA9ICdodWUnOyBtb3ZlSHVlKGUgYXMgTW91c2VFdmVudCk7IGUuc3RvcFByb3BhZ2F0aW9uKCk7IH0pO1xyXG4gIHNhdFNsLmFkZEV2ZW50TGlzdGVuZXIoJ21vdXNlZG93bicsICAoZTogRXZlbnQpID0+IHsgZHJhZyA9ICdzYXQnOyBtb3ZlU2F0KGUgYXMgTW91c2VFdmVudCk7IGUuc3RvcFByb3BhZ2F0aW9uKCk7IH0pO1xyXG4gIHZhbFNsLmFkZEV2ZW50TGlzdGVuZXIoJ21vdXNlZG93bicsICAoZTogRXZlbnQpID0+IHsgZHJhZyA9ICd2YWwnOyBtb3ZlVmFsKGUgYXMgTW91c2VFdmVudCk7IGUuc3RvcFByb3BhZ2F0aW9uKCk7IH0pO1xyXG5cclxuICBjb25zdCBvbkRvY01vdmUgPSAoZTogRXZlbnQpID0+IHtcclxuICAgIGlmICghZHJhZykgcmV0dXJuO1xyXG4gICAgY29uc3QgbWUgPSBlIGFzIE1vdXNlRXZlbnQ7XHJcbiAgICBpZiAoZHJhZyA9PT0gJ3BhbCcpIG1vdmVQYWwobWUpOyBlbHNlIGlmIChkcmFnID09PSAnaHVlJykgbW92ZUh1ZShtZSk7IGVsc2UgaWYgKGRyYWcgPT09ICdzYXQnKSBtb3ZlU2F0KG1lKTsgZWxzZSBtb3ZlVmFsKG1lKTtcclxuICB9O1xyXG4gIGNvbnN0IG9uRG9jVXAgPSAoKSA9PiB7IGRyYWcgPSBudWxsOyB9O1xyXG4gIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ21vdXNlbW92ZScsIG9uRG9jTW92ZSk7XHJcbiAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignbW91c2V1cCcsICAgb25Eb2NVcCk7XHJcblxyXG4gIGZtdEJ0bi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIChlOiBFdmVudCkgPT4geyBlLnN0b3BQcm9wYWdhdGlvbigpOyBmbXREcm9wLmNsYXNzTGlzdC50b2dnbGUoJ29wZW4nKTsgfSk7XHJcbiAgZm10RHJvcC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIChlOiBFdmVudCkgPT4ge1xyXG4gICAgY29uc3Qgb3B0ID0gKGUudGFyZ2V0IGFzIEhUTUxFbGVtZW50KS5jbG9zZXN0KCdbZGF0YS1mbXRdJykgYXMgSFRNTEVsZW1lbnQgfCBudWxsO1xyXG4gICAgaWYgKCFvcHQpIHJldHVybjtcclxuICAgIGNvbG9yRm10ID0gb3B0LmRhdGFzZXQuZm10IGFzICdoZXgnfCdyZ2InfCdoc3YnO1xyXG4gICAgZm10TGJsLnRleHRDb250ZW50ID0gY29sb3JGbXQudG9VcHBlckNhc2UoKTtcclxuICAgIGZtdERyb3AuY2xhc3NMaXN0LnJlbW92ZSgnb3BlbicpO1xyXG4gICAgc3luY1VJKCk7XHJcbiAgfSk7XHJcblxyXG4gIHZhbElucC5hZGRFdmVudExpc3RlbmVyKCdrZXlkb3duJywgKGU6IEtleWJvYXJkRXZlbnQpID0+IHtcclxuICAgIGlmIChlLmtleSA9PT0gJ0VudGVyJykge1xyXG4gICAgICBjb25zdCB2ID0gdmFsSW5wLnZhbHVlLnRyaW0oKTtcclxuICAgICAgaWYgKC9eWzAtOWEtZkEtRl17Nn0kLy50ZXN0KHYpKSB7XHJcbiAgICAgICAgW3BILCBwUywgcFZdID0gaGV4VG9Ic3YoJyMnICsgdik7IHN5bmNVSSgpO1xyXG4gICAgICB9XHJcbiAgICB9XHJcbiAgICBlLnN0b3BQcm9wYWdhdGlvbigpO1xyXG4gIH0pO1xyXG4gIHZhbElucC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIChlOiBFdmVudCkgPT4gZS5zdG9wUHJvcGFnYXRpb24oKSk7XHJcblxyXG4gIGZ1bmN0aW9uIGFwcGx5VHJpSW5wdXQoKSB7XHJcbiAgICBjb25zdCB2MCA9IHRyaTAudmFsdWUudHJpbSgpLCB2MSA9IHRyaTEudmFsdWUudHJpbSgpLCB2MiA9IHRyaTIudmFsdWUudHJpbSgpO1xyXG4gICAgY29uc3QgbjAgPSBwYXJzZUludCh2MCksIG4xID0gcGFyc2VJbnQodjEpLCBuMiA9IHBhcnNlSW50KHYyKTtcclxuICAgIGlmIChpc05hTihuMCkgfHwgaXNOYU4objEpIHx8IGlzTmFOKG4yKSkgcmV0dXJuO1xyXG4gICAgaWYgKGNvbG9yRm10ID09PSAncmdiJyAmJiBuMCA8PSAyNTUgJiYgbjEgPD0gMjU1ICYmIG4yIDw9IDI1NSkge1xyXG4gICAgICBbcEgsIHBTLCBwVl0gPSBoZXhUb0hzdignIycgKyBbbjAsbjEsbjJdLm1hcChuID0+IG4udG9TdHJpbmcoMTYpLnBhZFN0YXJ0KDIsJzAnKSkuam9pbignJykpOyBzeW5jVUkoKTtcclxuICAgIH0gZWxzZSBpZiAoY29sb3JGbXQgPT09ICdoc3YnICYmIG4wIDw9IDM2MCAmJiBuMSA8PSAxMDAgJiYgbjIgPD0gMTAwKSB7XHJcbiAgICAgIHBIID0gbjA7IHBTID0gbjE7IHBWID0gbjI7IHN5bmNVSSgpO1xyXG4gICAgfVxyXG4gIH1cclxuICBbdHJpMCwgdHJpMSwgdHJpMl0uZm9yRWFjaCgoaW5wKSA9PiB7XHJcbiAgICBpbnAuYWRkRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsIChlOiBLZXlib2FyZEV2ZW50KSA9PiB7IGlmIChlLmtleSA9PT0gJ0VudGVyJykgYXBwbHlUcmlJbnB1dCgpOyBlLnN0b3BQcm9wYWdhdGlvbigpOyB9KTtcclxuICAgIGlucC5hZGRFdmVudExpc3RlbmVyKCdjaGFuZ2UnLCAoKSA9PiBhcHBseVRyaUlucHV0KCkpO1xyXG4gICAgaW5wLmFkZEV2ZW50TGlzdGVuZXIoJ2ZvY3VzJywgKGU6IEV2ZW50KSA9PiAoZS50YXJnZXQgYXMgSFRNTElucHV0RWxlbWVudCkuc2VsZWN0KCkpO1xyXG4gICAgaW5wLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKGU6IEV2ZW50KSA9PiBlLnN0b3BQcm9wYWdhdGlvbigpKTtcclxuICB9KTtcclxuXHJcbiAgc2hhZG93LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgIChlOiBFdmVudCkgPT4gZS5zdG9wUHJvcGFnYXRpb24oKSk7XHJcblxyXG4gIGZ1bmN0aW9uIGNsZWFudXAoKSB7XHJcbiAgICBkb2N1bWVudC5yZW1vdmVFdmVudExpc3RlbmVyKCdtb3VzZW1vdmUnLCBvbkRvY01vdmUpO1xyXG4gICAgZG9jdW1lbnQucmVtb3ZlRXZlbnRMaXN0ZW5lcignbW91c2V1cCcsICAgb25Eb2NVcCk7XHJcbiAgfVxyXG4gIGZ1bmN0aW9uIGRvQXBwbHkoKSB7XHJcbiAgICBjbGVhbnVwKCk7XHJcbiAgICB0cnkge1xyXG4gICAgICBjaHJvbWUucnVudGltZS5zZW5kTWVzc2FnZSh7IHR5cGU6ICdDT0xPUl9DSEFOR0VEJywgZnJvbTogb3JpZ2luYWxIZXgsIHRvOiBjdXJyZW50SGV4IH0sICgpID0+IHsgdm9pZCBjaHJvbWUucnVudGltZS5sYXN0RXJyb3I7IH0pO1xyXG4gICAgfSBjYXRjaCAoXykgeyAvKiBleHRlbnNpb24gY29udGV4dCBpbnZhbGlkYXRlZCAqLyB9XHJcbiAgICBoaWRlUGFnZVBpY2tlcigpO1xyXG4gIH1cclxuICBmdW5jdGlvbiBkb0NhbmNlbCgpIHtcclxuICAgIGNsZWFudXAoKTtcclxuICAgIGlmIChjdXJyZW50SGV4ICE9PSBvcmlnaW5hbEhleCkgcmVwbGFjZUNvbG9yKGN1cnJlbnRIZXgsIG9yaWdpbmFsSGV4KTtcclxuICAgIGhpZGVQYWdlUGlja2VyKCk7XHJcbiAgfVxyXG4gIHBpY2tlckNhbmNlbEZuID0gZG9DYW5jZWw7XHJcbiAgYnRuQy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGRvQ2FuY2VsKTtcclxuICBidG5TLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZG9BcHBseSk7XHJcbiAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsIGZ1bmN0aW9uIG9uRXNjKGU6IEtleWJvYXJkRXZlbnQpIHtcclxuICAgIGlmIChlLmtleSA9PT0gJ0VzY2FwZScpIHsgZG9jdW1lbnQucmVtb3ZlRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsIG9uRXNjLCB0cnVlKTsgZG9DYW5jZWwoKTsgfVxyXG4gIH0sIHRydWUpO1xyXG59XHJcblxyXG4vLyDilIDilIDilIAg7Zi467KEIOy7rOufrCDshKDtg50g7Yyd7JeFXHJcblxyXG5jb25zdCBIT1ZFUl9NRU5VX0lEID0gJ29wZW5jb2xvci1ob3Zlci1tZW51JztcclxuY29uc3QgSE9WRVJfT1ZFUkxBWV9JRCA9ICdvcGVuY29sb3ItaG92ZXItb3ZlcmxheSc7XHJcbmxldCBpc01vdXNlT3ZlckhvdmVyTWVudSA9IGZhbHNlO1xyXG5sZXQgaG92ZXJNZW51QW5jaG9yRWw6IEhUTUxFbGVtZW50IHwgbnVsbCA9IG51bGw7XHJcblxyXG5mdW5jdGlvbiBpc0hvdmVyTWVudVRhcmdldChlOiBFdmVudCk6IGJvb2xlYW4ge1xyXG4gIGNvbnN0IGhvc3QgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZChIT1ZFUl9NRU5VX0lEKTtcclxuICBpZiAoIWhvc3QpIHJldHVybiBmYWxzZTtcclxuICByZXR1cm4gZS5jb21wb3NlZFBhdGgoKS5pbmNsdWRlcyhob3N0KTtcclxufVxyXG5cclxuZnVuY3Rpb24gaGlkZUhvdmVyTWVudSgpOiB2b2lkIHtcclxuICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZChIT1ZFUl9NRU5VX0lEKT8ucmVtb3ZlKCk7XHJcbiAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoSE9WRVJfT1ZFUkxBWV9JRCk/LnJlbW92ZSgpO1xyXG4gIGlzTW91c2VPdmVySG92ZXJNZW51ID0gZmFsc2U7XHJcbiAgaG92ZXJNZW51QW5jaG9yRWwgPSBudWxsO1xyXG59XHJcblxyXG4vLyDtgbTrpq0g7IucIOy7pOufrCDshKDtg50g66mU64m0ICjsu6Trn6wgMuqwnCDsnbTsg4Hsnbgg6rK97JqwKVxyXG5mdW5jdGlvbiBpc0xpZ2h0Q29sb3IoaGV4OiBzdHJpbmcpOiBib29sZWFuIHtcclxuICBjb25zdCBjID0gaGV4LnJlcGxhY2UoJyMnLCAnJyk7XHJcbiAgaWYgKGMubGVuZ3RoIDwgNikgcmV0dXJuIGZhbHNlO1xyXG4gIGNvbnN0IHIgPSBwYXJzZUludChjLnNsaWNlKDAsIDIpLCAxNik7XHJcbiAgY29uc3QgZyA9IHBhcnNlSW50KGMuc2xpY2UoMiwgNCksIDE2KTtcclxuICBjb25zdCBiID0gcGFyc2VJbnQoYy5zbGljZSg0LCA2KSwgMTYpO1xyXG4gIHJldHVybiByID49IDI0MyAmJiBnID49IDI0MyAmJiBiID49IDI0MztcclxufVxyXG5cclxuZnVuY3Rpb24gc2hvd0NvbG9yU2VsZWN0TWVudShoZXhMaXN0OiBzdHJpbmdbXSwgZWw6IEhUTUxFbGVtZW50LCBjeDogbnVtYmVyLCBjeTogbnVtYmVyKTogdm9pZCB7XHJcbiAgaGlkZUhvdmVyTWVudSgpO1xyXG4gIGhvdmVyTWVudUFuY2hvckVsID0gZWw7XHJcblxyXG4gIGNvbnN0IElURU1fSCA9IDQwO1xyXG4gIGNvbnN0IE1FTlVfVyA9IDE3NjtcclxuICBjb25zdCBNRU5VX0ggPSBoZXhMaXN0Lmxlbmd0aCAqIElURU1fSDtcclxuICBsZXQgeCA9IGN4IC0gTUVOVV9XIC8gMjtcclxuICBsZXQgeSA9IGN5ICsgMTY7XHJcbiAgeCA9IE1hdGgubWF4KDgsIE1hdGgubWluKHgsIHdpbmRvdy5pbm5lcldpZHRoICAtIE1FTlVfVyAtIDgpKTtcclxuICBpZiAoeSArIE1FTlVfSCA+IHdpbmRvdy5pbm5lckhlaWdodCkgeSA9IGN5IC0gTUVOVV9IIC0gODtcclxuXHJcbiAgY29uc3Qgb3ZlcmxheSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpO1xyXG4gIG92ZXJsYXkuaWQgPSBIT1ZFUl9PVkVSTEFZX0lEO1xyXG4gIG92ZXJsYXkuc3R5bGUuY3NzVGV4dCA9ICdwb3NpdGlvbjpmaXhlZDtpbnNldDowO2JhY2tncm91bmQ6cmdiYSgwLDAsMCwwLjMpO3otaW5kZXg6MjE0NzQ4MzY0Njtwb2ludGVyLWV2ZW50czphdXRvOyc7XHJcbiAgb3ZlcmxheS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IGhpZGVIb3Zlck1lbnUoKSk7XHJcbiAgZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChvdmVybGF5KTtcclxuXHJcbiAgY29uc3QgaG9zdCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpO1xyXG4gIGhvc3QuaWQgPSBIT1ZFUl9NRU5VX0lEO1xyXG4gIGhvc3Quc3R5bGUuY3NzVGV4dCA9IGBwb3NpdGlvbjpmaXhlZDt0b3A6JHt5fXB4O2xlZnQ6JHt4fXB4O3otaW5kZXg6MjE0NzQ4MzY0Nztwb2ludGVyLWV2ZW50czphdXRvO2A7XHJcblxyXG4gIGNvbnN0IHNoYWRvdyA9IGhvc3QuYXR0YWNoU2hhZG93KHsgbW9kZTogJ29wZW4nIH0pO1xyXG4gIGNvbnN0IFVTQUdFX0xBQkVMOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+ID0ge1xyXG4gICAgJ2JhY2tncm91bmQtY29sb3InOiAnQkcnLCBjb2xvcjogJ1RYVCcsXHJcbiAgICAnYm9yZGVyLWNvbG9yJzogJ0JEJywgJ291dGxpbmUtY29sb3InOiAnT0wnLFxyXG4gICAgZmlsbDogJ0ZpbGwnLCBzdHJva2U6ICdTdGsnLCAndGV4dC1kZWNvcmF0aW9uLWNvbG9yJzogJ0RlYycsXHJcbiAgfTtcclxuICBjb25zdCB3aW4yID0gZWwub3duZXJEb2N1bWVudC5kZWZhdWx0VmlldyA/PyB3aW5kb3c7XHJcbiAgY29uc3QgY3MyID0gd2luMi5nZXRDb21wdXRlZFN0eWxlKGVsKTtcclxuICBjb25zdCBoZXhQcm9wcyA9IG5ldyBNYXA8c3RyaW5nLCBzdHJpbmdbXT4oKTtcclxuICBmb3IgKGNvbnN0IHsgcHJvcCB9IG9mIENPTE9SX1BST1BfREVGUykge1xyXG4gICAgaWYgKCFpc0NvbG9yUHJvcFZpc2libGUoY3MyLCBwcm9wKSkgY29udGludWU7XHJcbiAgICBjb25zdCByYXcgPSBjczIuZ2V0UHJvcGVydHlWYWx1ZShwcm9wKS50cmltKCk7XHJcbiAgICBpZiAoIXJhdyB8fCBpc1RyYW5zcGFyZW50KHJhdykpIGNvbnRpbnVlO1xyXG4gICAgY29uc3QgcGFyc2VkID0gcGFyc2VDb2xvcihyYXcpO1xyXG4gICAgaWYgKCFwYXJzZWQpIGNvbnRpbnVlO1xyXG4gICAgY29uc3QgaCA9IHRvSGV4KHBhcnNlZFswXSwgcGFyc2VkWzFdLCBwYXJzZWRbMl0pO1xyXG4gICAgaWYgKCFoZXhQcm9wcy5oYXMoaCkpIGhleFByb3BzLnNldChoLCBbXSk7XHJcbiAgICBjb25zdCBsYWJlbCA9IFVTQUdFX0xBQkVMW3Byb3BdID8/IHByb3A7XHJcbiAgICBpZiAoIWhleFByb3BzLmdldChoKSEuaW5jbHVkZXMobGFiZWwpKSBoZXhQcm9wcy5nZXQoaCkhLnB1c2gobGFiZWwpO1xyXG4gIH1cclxuXHJcbiAgY29uc3Qgc3dhdGNoZXMgPSBoZXhMaXN0Lm1hcCgoaGV4LCBpKSA9PiB7XHJcbiAgICBjb25zdCBsYWJlbHMgPSAoaGV4UHJvcHMuZ2V0KGhleCkgPz8gW10pLmpvaW4oJyDCtyAnKTtcclxuICAgIGNvbnN0IGlzTGFzdCA9IGkgPT09IGhleExpc3QubGVuZ3RoIC0gMTtcclxuICAgIHJldHVybiBgPGJ1dHRvbiBjbGFzcz1cInN3JHtpc0xhc3QgPyAnIGxhc3QnIDogJyd9XCIgZGF0YS1oZXg9XCIke2hleH1cIiB0aXRsZT1cIiR7aGV4fVwiPlxyXG4gICAgICA8c3BhbiBjbGFzcz1cImRvdFwiIHN0eWxlPVwiYmFja2dyb3VuZDoke2hleH0ke2lzTGlnaHRDb2xvcihoZXgpID8gJztib3gtc2hhZG93Omluc2V0IDAgMCAwIDFweCAjZGRkZGRkJyA6ICcnfVwiPjwvc3Bhbj5cclxuICAgICAgPHNwYW4gY2xhc3M9XCJpbmZvXCI+XHJcbiAgICAgICAgPHNwYW4gY2xhc3M9XCJ0aXRsZVwiPiR7bGFiZWxzIHx8IGhleC5zbGljZSgxKS50b1VwcGVyQ2FzZSgpfTwvc3Bhbj5cclxuICAgICAgICA8c3BhbiBjbGFzcz1cImhleHZhbFwiPiR7aGV4LnRvVXBwZXJDYXNlKCl9PC9zcGFuPlxyXG4gICAgICA8L3NwYW4+XHJcbiAgICA8L2J1dHRvbj5gO1xyXG4gIH0pLmpvaW4oJycpO1xyXG5cclxuICBzaGFkb3cuaW5uZXJIVE1MID0gYDxzdHlsZT5cclxuKntib3gtc2l6aW5nOmJvcmRlci1ib3g7bWFyZ2luOjA7cGFkZGluZzowO31cclxuLndyYXB7YmFja2dyb3VuZDojZmZmO2JvcmRlci1yYWRpdXM6MDtvdmVyZmxvdzpoaWRkZW47Ym94LXNoYWRvdzowIDEwcHggMjBweCByZ2JhKDAsMCwwLC4xKTtwYWRkaW5nOjEwcHggMDt9XHJcbi5zd3tkaXNwbGF5OmZsZXg7YWxpZ24taXRlbXM6Y2VudGVyO2dhcDoxMHB4O3BhZGRpbmc6MCAxNXB4O2hlaWdodDoke0lURU1fSH1weDt3aWR0aDoxMDAlO2JhY2tncm91bmQ6bm9uZTtib3JkZXI6bm9uZTtjdXJzb3I6cG9pbnRlcjt0cmFuc2l0aW9uOmJhY2tncm91bmQgLjFzO3RleHQtYWxpZ246bGVmdDt9XHJcbi5zdzpob3ZlcntiYWNrZ3JvdW5kOiNmNWY1ZmY7fVxyXG4uZG90e3dpZHRoOjMwcHg7aGVpZ2h0OjMwcHg7Ym9yZGVyLXJhZGl1czo1MCU7ZmxleC1zaHJpbms6MDtkaXNwbGF5OmJsb2NrO31cclxuLmluZm97ZGlzcGxheTpmbGV4O2ZsZXgtZGlyZWN0aW9uOmNvbHVtbjtnYXA6MnB4O21pbi13aWR0aDowO31cclxuLnRpdGxle2NvbG9yOiMzMzM7Zm9udDo2MDAgMTBweC8xIHN5c3RlbS11aSxzYW5zLXNlcmlmO3doaXRlLXNwYWNlOm5vd3JhcDtvdmVyZmxvdzpoaWRkZW47dGV4dC1vdmVyZmxvdzplbGxpcHNpczt9XHJcbi5oZXh2YWx7Y29sb3I6IzY2Njtmb250OjUwMCA5cHgvMSBtb25vc3BhY2U7fVxyXG48L3N0eWxlPjxkaXYgY2xhc3M9XCJ3cmFwXCI+JHtzd2F0Y2hlc308L2Rpdj5gO1xyXG5cclxuICBkb2N1bWVudC5ib2R5LmFwcGVuZENoaWxkKGhvc3QpO1xyXG5cclxuICBob3N0LmFkZEV2ZW50TGlzdGVuZXIoJ21vdXNlZW50ZXInLCAoKSA9PiB7IGlzTW91c2VPdmVySG92ZXJNZW51ID0gdHJ1ZTsgfSk7XHJcbiAgaG9zdC5hZGRFdmVudExpc3RlbmVyKCdtb3VzZWxlYXZlJywgKCkgPT4geyBpc01vdXNlT3ZlckhvdmVyTWVudSA9IGZhbHNlOyB9KTtcclxuXHJcbiAgc2hhZG93LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKGU6IEV2ZW50KSA9PiB7XHJcbiAgICBjb25zdCBidG4gPSAoZS5jb21wb3NlZFBhdGgoKSBhcyBFbGVtZW50W10pLmZpbmQoXHJcbiAgICAgIChub2RlKSA9PiBub2RlIGluc3RhbmNlb2YgSFRNTEVsZW1lbnQgJiYgKG5vZGUgYXMgSFRNTEVsZW1lbnQpLmRhdGFzZXQuaGV4XHJcbiAgICApIGFzIEhUTUxFbGVtZW50IHwgdW5kZWZpbmVkO1xyXG4gICAgaWYgKCFidG4pIHJldHVybjtcclxuICAgIGNvbnN0IGhleCA9IGJ0bi5kYXRhc2V0LmhleCE7XHJcbiAgICBlLnN0b3BQcm9wYWdhdGlvbigpO1xyXG4gICAgaGlkZUhvdmVyTWVudSgpO1xyXG4gICAgdHJ5IHsgY2hyb21lLnN0b3JhZ2UubG9jYWwuc2V0KHsgb2NQaWNrZWQ6IHsgaGV4TGlzdDogW2hleF0sIHRzOiBEYXRlLm5vdygpIH0gfSk7IH0gY2F0Y2ggKF8pIHt9XHJcbiAgICBjb25zdCByMiA9IGVsLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xyXG4gICAgc2hvd1BhZ2VQaWNrZXIoaGV4LCByMi5sZWZ0ICsgcjIud2lkdGggLyAyLCByMi50b3AgKyByMi5oZWlnaHQgLyAyKTtcclxuICB9KTtcclxufVxyXG5cclxuLy8g4pSA4pSA4pSAIOyDieyDgSDsho3shLEg6rCA7Iuc7ISxIOyytO2BrCAob3V0bGluZS9ib3JkZXLqsIAg7Iuk7KCc66GcIO2RnOyLnOuQoCDrlYzrp4wg7IOJ7IOBIO2PrO2VqCkg4pSA4pSA4pSA4pSAXHJcblxyXG5mdW5jdGlvbiBpc0NvbG9yUHJvcFZpc2libGUoY3M6IENTU1N0eWxlRGVjbGFyYXRpb24sIHByb3A6IHN0cmluZyk6IGJvb2xlYW4ge1xyXG4gIGlmIChwcm9wID09PSAnb3V0bGluZS1jb2xvcicpIHtcclxuICAgIGNvbnN0IHN0eWxlID0gY3MuZ2V0UHJvcGVydHlWYWx1ZSgnb3V0bGluZS1zdHlsZScpLnRyaW0oKTtcclxuICAgIHJldHVybiAhIXN0eWxlICYmIHN0eWxlICE9PSAnbm9uZSc7XHJcbiAgfVxyXG4gIGlmIChwcm9wID09PSAnYm9yZGVyLWNvbG9yJykge1xyXG4gICAgY29uc3Qgc3R5bGUgPSBjcy5nZXRQcm9wZXJ0eVZhbHVlKCdib3JkZXItc3R5bGUnKS50cmltKCk7XHJcbiAgICBpZiAoIXN0eWxlIHx8IHN0eWxlID09PSAnbm9uZScgfHwgc3R5bGUgPT09ICdoaWRkZW4nKSByZXR1cm4gZmFsc2U7XHJcbiAgICBjb25zdCB3aWR0aCA9IGNzLmdldFByb3BlcnR5VmFsdWUoJ2JvcmRlci13aWR0aCcpLnRyaW0oKTtcclxuICAgIHJldHVybiB3aWR0aCAhPT0gJzBweCc7XHJcbiAgfVxyXG4gIHJldHVybiB0cnVlO1xyXG59XHJcblxyXG4vLyDilIDilIDilIAg7JqU7IaMIOyEoO2DnSDrqqjrk5wg4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSAXHJcblxyXG5jb25zdCBQSUNLX0hPVkVSX0NMQVNTID0gJ2NvbG9ybGVucy1waWNrLWhvdmVyJztcclxuY29uc3QgUElDS19TVFlMRV9JRCA9ICdjb2xvcmxlbnMtcGljay1zdHlsZSc7XHJcblxyXG5mdW5jdGlvbiBpbmplY3RQaWNrU3R5bGVJbkRvYyhkb2M6IERvY3VtZW50KTogdm9pZCB7XHJcbiAgaWYgKGRvYy5nZXRFbGVtZW50QnlJZChQSUNLX1NUWUxFX0lEKSkgcmV0dXJuO1xyXG4gIGNvbnN0IHN0eWxlID0gZG9jLmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJyk7XHJcbiAgc3R5bGUuaWQgPSBQSUNLX1NUWUxFX0lEO1xyXG4gIHN0eWxlLnRleHRDb250ZW50ID0gYC4ke1BJQ0tfSE9WRVJfQ0xBU1N9e291dGxpbmU6MnB4IGRhc2hlZCAjNjM2NmYxIWltcG9ydGFudDtvdXRsaW5lLW9mZnNldDoycHghaW1wb3J0YW50O30qe3VzZXItc2VsZWN0Om5vbmUhaW1wb3J0YW50O2N1cnNvcjpjcm9zc2hhaXIhaW1wb3J0YW50O31gO1xyXG4gIChkb2MuaGVhZCA/PyBkb2MuZG9jdW1lbnRFbGVtZW50KS5hcHBlbmRDaGlsZChzdHlsZSk7XHJcbn1cclxuXHJcbmxldCBwaWNrTW9kZUFjdGl2ZSA9IGZhbHNlO1xyXG5sZXQgcGVuZGluZ1BpY2tlckhleExpc3Q6IHN0cmluZ1tdID0gW107XHJcbmxldCBwZW5kaW5nUGlja2VyRWw6IEhUTUxFbGVtZW50IHwgbnVsbCA9IG51bGw7IC8vIO2BtOumre2VnCDsmpTshoxcclxubGV0IHBlbmRpbmdQaWNrZXJYID0gMDtcclxubGV0IHBlbmRpbmdQaWNrZXJZID0gMDtcclxuXHJcblxyXG5mdW5jdGlvbiBvblBpY2tIb3ZlcihlOiBNb3VzZUV2ZW50KTogdm9pZCB7XHJcbiAgLy8g7ZS87LukIOuYkOuKlCDshKDtg50g66mU64m06rCAIOyXtOugpCDsnojsnLzrqbQgb3V0bGluZSDsnqDquIhcclxuICBpZiAoZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoUEFHRV9QSUNLRVJfSUQpKSByZXR1cm47XHJcbiAgaWYgKGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKEhPVkVSX01FTlVfSUQpKSByZXR1cm47XHJcbiAgY29uc3QgZWwgPSBlLnRhcmdldCBhcyBIVE1MRWxlbWVudDtcclxuICBjb25zdCBkb2MgPSBlbC5vd25lckRvY3VtZW50O1xyXG4gIGRvYy5xdWVyeVNlbGVjdG9yQWxsKGAuJHtQSUNLX0hPVkVSX0NMQVNTfWApLmZvckVhY2goKGgpID0+IGguY2xhc3NMaXN0LnJlbW92ZShQSUNLX0hPVkVSX0NMQVNTKSk7XHJcbiAgZWwuY2xhc3NMaXN0LmFkZChQSUNLX0hPVkVSX0NMQVNTKTtcclxufVxyXG5cclxuLy8gcG9pbnRlcmRvd246IOydtOuypO2KuCDssKjri6ggKyDtgbTrpq0g7JqU7IaM7J2YIGhleC/sooztkZwg7KCA7J6lXHJcbmZ1bmN0aW9uIG9uUGlja0Rvd24oZTogRXZlbnQpOiB2b2lkIHtcclxuICAvLyDtlLzsu6Qg64K067aAIO2BtOumreydgCDthrXqs7xcclxuICBpZiAoZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoUEFHRV9QSUNLRVJfSUQpKSB7XHJcbiAgICBpZiAoIWlzUGlja2VyVGFyZ2V0KGUpKSB7XHJcbiAgICAgIGUucHJldmVudERlZmF1bHQoKTsgZS5zdG9wUHJvcGFnYXRpb24oKTsgZS5zdG9wSW1tZWRpYXRlUHJvcGFnYXRpb24oKTtcclxuICAgICAgcGlja2VyQ2FuY2VsRm4/LigpO1xyXG4gICAgICBwZW5kaW5nUGlja2VySGV4TGlzdCA9IFtdO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuO1xyXG4gIH1cclxuXHJcbiAgLy8g7Luk65+sIOyEoO2DnSDrqZTribTqsIAg7Je066CkIOyeiOydjFxyXG4gIGlmIChkb2N1bWVudC5nZXRFbGVtZW50QnlJZChIT1ZFUl9NRU5VX0lEKSkge1xyXG4gICAgaWYgKGlzSG92ZXJNZW51VGFyZ2V0KGUpKSB7XHJcbiAgICAgIGUucHJldmVudERlZmF1bHQoKTsgZS5zdG9wUHJvcGFnYXRpb24oKTsgZS5zdG9wSW1tZWRpYXRlUHJvcGFnYXRpb24oKTtcclxuICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgLy8g66mU64m0IOyZuOu2gCDtgbTrpq06IOuplOuJtOulvCDri6vqs6Ag7YG066at7ZWcIOyalOyGjCDsspjrpqzrpbwg6rOE7IaNIOynhO2WiSAocmV0dXJuIOyViCDtlagpXHJcbiAgICBoaWRlSG92ZXJNZW51KCk7XHJcbiAgfVxyXG5cclxuICBjb25zdCB0YXJnZXQgPSBlLnRhcmdldDtcclxuICBpZiAoISh0YXJnZXQgaW5zdGFuY2VvZiBIVE1MRWxlbWVudCkpIHJldHVybjtcclxuICBpZiAodGFyZ2V0LnRhZ05hbWUgPT09ICdJRlJBTUUnKSByZXR1cm47XHJcblxyXG4gIGUucHJldmVudERlZmF1bHQoKTtcclxuICBlLnN0b3BQcm9wYWdhdGlvbigpO1xyXG4gIGUuc3RvcEltbWVkaWF0ZVByb3BhZ2F0aW9uKCk7XHJcblxyXG4gIGNvbnN0IGVsID0gdGFyZ2V0O1xyXG4gIHBlbmRpbmdQaWNrZXJFbCA9IGVsO1xyXG4gIGNvbnN0IHdpbiA9IGVsLm93bmVyRG9jdW1lbnQuZGVmYXVsdFZpZXcgPz8gd2luZG93O1xyXG4gIGNvbnN0IHBlID0gZSBhcyBQb2ludGVyRXZlbnQ7XHJcbiAgcGVuZGluZ1BpY2tlclggPSBwZS5jbGllbnRYO1xyXG4gIHBlbmRpbmdQaWNrZXJZID0gcGUuY2xpZW50WTtcclxuXHJcbiAgLy8g7YG066at7ZWcIOyalOyGjOydmCBDT0xPUl9QUk9QX0RFRlMg7KCE7LK0IOyGjeyEseyXkOyEnCDruYTtiKzrqoUg7IOJ7IOBIOyImOynkSAo7KSR67O1IOygnOqxsClcclxuICAvLyDtmLjrsoQg7KCQ7ISgIG91dGxpbmUg7KCc6rGwIO2bhCDsiqTtg4Dsnbwg7IiY7KeRIChob3ZlciBvdXRsaW5lIOyDieyDgSDsoJzsmbgpXHJcbiAgZWwuY2xhc3NMaXN0LnJlbW92ZShQSUNLX0hPVkVSX0NMQVNTKTtcclxuICBjb25zdCBjcyA9IHdpbi5nZXRDb21wdXRlZFN0eWxlKGVsKTtcclxuICBjb25zdCBoZXhMaXN0OiBzdHJpbmdbXSA9IFtdO1xyXG4gIGZvciAoY29uc3QgeyBwcm9wIH0gb2YgQ09MT1JfUFJPUF9ERUZTKSB7XHJcbiAgICBpZiAoIWlzQ29sb3JQcm9wVmlzaWJsZShjcywgcHJvcCkpIGNvbnRpbnVlO1xyXG4gICAgY29uc3QgcmF3ID0gY3MuZ2V0UHJvcGVydHlWYWx1ZShwcm9wKS50cmltKCk7XHJcbiAgICBpZiAoIXJhdyB8fCBpc1RyYW5zcGFyZW50KHJhdykpIGNvbnRpbnVlO1xyXG4gICAgY29uc3QgcGFyc2VkID0gcGFyc2VDb2xvcihyYXcpO1xyXG4gICAgaWYgKCFwYXJzZWQpIGNvbnRpbnVlO1xyXG4gICAgY29uc3QgaCA9IHRvSGV4KHBhcnNlZFswXSwgcGFyc2VkWzFdLCBwYXJzZWRbMl0pO1xyXG4gICAgaWYgKCFoZXhMaXN0LmluY2x1ZGVzKGgpKSBoZXhMaXN0LnB1c2goaCk7XHJcbiAgfVxyXG5cclxuICAvLyDrqqjrkZAg7Yis66qF7J2066m0IOu2gOuqqCBiYWNrZ3JvdW5kLWNvbG9yIGZhbGxiYWNrXHJcbiAgaWYgKGhleExpc3QubGVuZ3RoID09PSAwKSB7XHJcbiAgICBsZXQgcGFyZW50ID0gZWwucGFyZW50RWxlbWVudDtcclxuICAgIHdoaWxlIChwYXJlbnQpIHtcclxuICAgICAgY29uc3QgcmF3ID0gd2luLmdldENvbXB1dGVkU3R5bGUocGFyZW50KS5nZXRQcm9wZXJ0eVZhbHVlKCdiYWNrZ3JvdW5kLWNvbG9yJykudHJpbSgpO1xyXG4gICAgICBpZiAoIWlzVHJhbnNwYXJlbnQocmF3KSkge1xyXG4gICAgICAgIGNvbnN0IHBhcnNlZCA9IHBhcnNlQ29sb3IocmF3KTtcclxuICAgICAgICBpZiAocGFyc2VkKSBoZXhMaXN0LnB1c2godG9IZXgocGFyc2VkWzBdLCBwYXJzZWRbMV0sIHBhcnNlZFsyXSkpO1xyXG4gICAgICAgIGJyZWFrO1xyXG4gICAgICB9XHJcbiAgICAgIHBhcmVudCA9IHBhcmVudC5wYXJlbnRFbGVtZW50O1xyXG4gICAgfVxyXG4gIH1cclxuXHJcbiAgaWYgKGhleExpc3QubGVuZ3RoID09PSAwKSBoZXhMaXN0LnB1c2goJyMwMDAwMDAnKTtcclxuICBwZW5kaW5nUGlja2VySGV4TGlzdCA9IGhleExpc3Q7XHJcbn1cclxuXHJcbi8vIHBvaW50ZXJ1cDog7JqU7IaMIOyEoO2DnSDihpIgaW5zZXQg7YWM65GQ66asIO2RnOyLnCArIOyCrOydtOuTnO2MqOuEkCDsubTrk5wg7ZWY7J2065287J207Yq4XHJcbmZ1bmN0aW9uIG9uUGlja1VwKGU6IEV2ZW50KTogdm9pZCB7XHJcbiAgaWYgKGlzSG92ZXJNZW51VGFyZ2V0KGUpKSByZXR1cm47XHJcbiAgaWYgKHBlbmRpbmdQaWNrZXJIZXhMaXN0Lmxlbmd0aCA9PT0gMCkgcmV0dXJuO1xyXG5cclxuICBlLnByZXZlbnREZWZhdWx0KCk7XHJcbiAgZS5zdG9wUHJvcGFnYXRpb24oKTtcclxuICBlLnN0b3BJbW1lZGlhdGVQcm9wYWdhdGlvbigpO1xyXG5cclxuICBjb25zdCBoZXhMaXN0ID0gcGVuZGluZ1BpY2tlckhleExpc3Q7XHJcbiAgY29uc3QgZWwgICAgICA9IHBlbmRpbmdQaWNrZXJFbDtcclxuICBjb25zdCBjeCAgICAgID0gcGVuZGluZ1BpY2tlclg7XHJcbiAgY29uc3QgY3kgICAgICA9IHBlbmRpbmdQaWNrZXJZO1xyXG4gIHBlbmRpbmdQaWNrZXJIZXhMaXN0ID0gW107XHJcbiAgcGVuZGluZ1BpY2tlckVsID0gbnVsbDtcclxuXHJcbiAgLy8g7IKs7J2065Oc7Yyo64SQIOy5tOuTnCDtlZjsnbTrnbzsnbTtirhcclxuICB0cnkgeyBjaHJvbWUuc3RvcmFnZS5sb2NhbC5zZXQoeyBvY1BpY2tlZDogeyBoZXhMaXN0LCB0czogRGF0ZS5ub3coKSB9IH0pOyB9IGNhdGNoIChfKSB7fVxyXG5cclxuICAvLyDsu6zrn6wg7ZS87LukIOyYpO2UiCAoMeqwnOydvCDrlYwg7KeB7KCRLCAy6rCcIOydtOyDgeydgCDshKDtg50g66mU64m0IOKGkiDtlLzsu6Qg7Iic7IScKVxyXG4gIGlmIChoZXhMaXN0Lmxlbmd0aCA9PT0gMSkge1xyXG4gICAgaWYgKGVsKSB7XHJcbiAgICAgIGNvbnN0IHIgPSBlbC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcclxuICAgICAgc2hvd1BhZ2VQaWNrZXIoaGV4TGlzdFswXSwgci5sZWZ0ICsgci53aWR0aCAvIDIsIHIudG9wICsgci5oZWlnaHQgLyAyKTtcclxuICAgIH0gZWxzZSB7XHJcbiAgICAgIHNob3dQYWdlUGlja2VyKGhleExpc3RbMF0sIGN4LCBjeSk7XHJcbiAgICB9XHJcbiAgfSBlbHNlIGlmIChlbCkge1xyXG4gICAgc2hvd0NvbG9yU2VsZWN0TWVudShoZXhMaXN0LCBlbCwgY3gsIGN5KTtcclxuICB9XHJcbn1cclxuXHJcbi8vIHBpY2sgbW9kZeyXkOyEnCBjbGljay9jb250ZXh0bWVudSDsnbTrsqTtirjsnZgg6riw67O4IOuPmeyekSjrp4Htgawg7J2064+ZIOuTsSnsnYQg7LCo64uoXHJcbi8vIOuLqCwg7Y6Y7J207KeAIO2UvOy7pMK37Zi467KEIOuplOuJtCDrgrTrtoAg7J2067Kk7Yq464qUIO2GteqzvOyLnO2CtFxyXG5mdW5jdGlvbiBzdXBwcmVzc0V2ZW50KGU6IEV2ZW50KTogdm9pZCB7XHJcbiAgaWYgKGlzUGlja2VyVGFyZ2V0KGUpKSByZXR1cm47XHJcbiAgaWYgKGlzSG92ZXJNZW51VGFyZ2V0KGUpKSByZXR1cm47XHJcbiAgZS5wcmV2ZW50RGVmYXVsdCgpO1xyXG4gIGUuc3RvcFByb3BhZ2F0aW9uKCk7XHJcbiAgZS5zdG9wSW1tZWRpYXRlUHJvcGFnYXRpb24oKTtcclxufVxyXG5cclxuZnVuY3Rpb24gc2V0dXBQaWNrSW5Eb2MoZG9jOiBEb2N1bWVudCk6IHZvaWQge1xyXG4gIGluamVjdFBpY2tTdHlsZUluRG9jKGRvYyk7XHJcbiAgY29uc3Qgd2luID0gZG9jLmRlZmF1bHRWaWV3ID8/IHdpbmRvdztcclxuICBkb2MuYWRkRXZlbnRMaXN0ZW5lcignbW91c2VvdmVyJywgb25QaWNrSG92ZXIpO1xyXG4gIC8vIHBvaW50ZXJkb3duOiDsnbTrsqTtirgg7LCo64uoICsgaGV4IOyggOyepVxyXG4gIHdpbi5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsIG9uUGlja0Rvd24sIHRydWUpO1xyXG4gIC8vIHBvaW50ZXJ1cDog7IOIIOycoOyggCDsoJzsiqTsspjroZwg7Lus65+s7ZS87LukIOyYpO2UiFxyXG4gIHdpbi5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVydXAnLCBvblBpY2tVcCwgdHJ1ZSk7XHJcbiAgLy8gY2xpY2svY29udGV4dG1lbnU6IOunge2BrCDsnbTrj5ksIOq4sOuzuCDrqZTribQg65OxIOuqqOuRkCDssKjri6hcclxuICB3aW4uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBzdXBwcmVzc0V2ZW50LCB0cnVlKTtcclxuICB3aW4uYWRkRXZlbnRMaXN0ZW5lcignY29udGV4dG1lbnUnLCBzdXBwcmVzc0V2ZW50LCB0cnVlKTtcclxuICBpZiAoZG9jLmJvZHkpIGRvYy5ib2R5LnN0eWxlLmN1cnNvciA9ICdjcm9zc2hhaXInO1xyXG59XHJcblxyXG5mdW5jdGlvbiB0ZWFyZG93blBpY2tJbkRvYyhkb2M6IERvY3VtZW50KTogdm9pZCB7XHJcbiAgY29uc3Qgd2luID0gZG9jLmRlZmF1bHRWaWV3ID8/IHdpbmRvdztcclxuICBkb2MucmVtb3ZlRXZlbnRMaXN0ZW5lcignbW91c2VvdmVyJywgb25QaWNrSG92ZXIpO1xyXG4gIGRvYy5xdWVyeVNlbGVjdG9yQWxsKGAuJHtQSUNLX0hPVkVSX0NMQVNTfWApLmZvckVhY2goKGVsKSA9PiBlbC5jbGFzc0xpc3QucmVtb3ZlKFBJQ0tfSE9WRVJfQ0xBU1MpKTtcclxuICB3aW4ucmVtb3ZlRXZlbnRMaXN0ZW5lcigncG9pbnRlcmRvd24nLCBvblBpY2tEb3duLCB0cnVlKTtcclxuICB3aW4ucmVtb3ZlRXZlbnRMaXN0ZW5lcigncG9pbnRlcnVwJywgb25QaWNrVXAsIHRydWUpO1xyXG4gIHdpbi5yZW1vdmVFdmVudExpc3RlbmVyKCdjbGljaycsIHN1cHByZXNzRXZlbnQsIHRydWUpO1xyXG4gIHdpbi5yZW1vdmVFdmVudExpc3RlbmVyKCdjb250ZXh0bWVudScsIHN1cHByZXNzRXZlbnQsIHRydWUpO1xyXG4gIGlmIChkb2MuYm9keSkgZG9jLmJvZHkuc3R5bGUuY3Vyc29yID0gJyc7XHJcbiAgZG9jLmdldEVsZW1lbnRCeUlkKFBJQ0tfU1RZTEVfSUQpPy5yZW1vdmUoKTtcclxuICBwZW5kaW5nUGlja2VySGV4TGlzdCA9IFtdO1xyXG4gIGhpZGVQYWdlUGlja2VyKCk7XHJcbiAgaGlkZUhvdmVyTWVudSgpO1xyXG59XHJcblxyXG5sZXQgcGlja01vZGVPYnNlcnZlcjogTXV0YXRpb25PYnNlcnZlciB8IG51bGwgPSBudWxsO1xyXG5cclxuLy8gaWZyYW1l7J20IOuhnOuTnOuQnCDtm4QgcGljayBtb2RlIOyEpOyglVxyXG5mdW5jdGlvbiBzZXR1cFBpY2tPbklmcmFtZShpZnJhbWU6IEhUTUxJRnJhbWVFbGVtZW50KTogdm9pZCB7XHJcbiAgY29uc3QgdHJ5U2V0dXAgPSAoKSA9PiB7XHJcbiAgICB0cnkge1xyXG4gICAgICBjb25zdCBkb2MgPSBpZnJhbWUuY29udGVudERvY3VtZW50O1xyXG4gICAgICBpZiAoZG9jICYmICFkb2MuZ2V0RWxlbWVudEJ5SWQoUElDS19TVFlMRV9JRCkpIHNldHVwUGlja0luRG9jKGRvYyk7XHJcbiAgICB9IGNhdGNoIHt9IC8vIGNyb3NzLW9yaWdpblxyXG4gIH07XHJcbiAgdHJ5U2V0dXAoKTtcclxuICBpZnJhbWUuYWRkRXZlbnRMaXN0ZW5lcignbG9hZCcsIHRyeVNldHVwKTtcclxufVxyXG5cclxuZnVuY3Rpb24gZW5hYmxlUGlja01vZGUoKTogdm9pZCB7XHJcbiAgaWYgKHBpY2tNb2RlQWN0aXZlKSByZXR1cm47XHJcbiAgcGlja01vZGVBY3RpdmUgPSB0cnVlO1xyXG4gIGV4dHJhY3RDb2xvcnMoKTsgLy8g67mg66W4IOyerOyKpOy6lOycvOuhnCBkYXRhLWNvbG9ybGVucy1pZCDstZzsi6DtmZRcclxuICBnZXRBbGxEb2N1bWVudHMoKS5mb3JFYWNoKHNldHVwUGlja0luRG9jKTtcclxuXHJcbiAgLy8gUmVhY3TqsIAg64KY7KSR7JeQIOy2lOqwgO2VmOuKlCBpZnJhbWXrj4Qg6rCQ7KeA7ZW07IScIHBpY2sgbW9kZSDsoIHsmqlcclxuICBwaWNrTW9kZU9ic2VydmVyID0gbmV3IE11dGF0aW9uT2JzZXJ2ZXIoKG11dGF0aW9ucykgPT4ge1xyXG4gICAgZm9yIChjb25zdCBtdXRhdGlvbiBvZiBtdXRhdGlvbnMpIHtcclxuICAgICAgZm9yIChjb25zdCBub2RlIG9mIG11dGF0aW9uLmFkZGVkTm9kZXMpIHtcclxuICAgICAgICBpZiAobm9kZSBpbnN0YW5jZW9mIEhUTUxJRnJhbWVFbGVtZW50KSB7XHJcbiAgICAgICAgICBzZXR1cFBpY2tPbklmcmFtZShub2RlKTtcclxuICAgICAgICB9XHJcbiAgICAgIH1cclxuICAgIH1cclxuICB9KTtcclxuICBwaWNrTW9kZU9ic2VydmVyLm9ic2VydmUoZG9jdW1lbnQuYm9keSwgeyBjaGlsZExpc3Q6IHRydWUsIHN1YnRyZWU6IHRydWUgfSk7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGRpc2FibGVQaWNrTW9kZSgpOiB2b2lkIHtcclxuICBpZiAoIXBpY2tNb2RlQWN0aXZlKSByZXR1cm47XHJcbiAgcGlja01vZGVBY3RpdmUgPSBmYWxzZTtcclxuICBwaWNrTW9kZU9ic2VydmVyPy5kaXNjb25uZWN0KCk7XHJcbiAgcGlja01vZGVPYnNlcnZlciA9IG51bGw7XHJcbiAgZ2V0QWxsRG9jdW1lbnRzKCkuZm9yRWFjaCh0ZWFyZG93blBpY2tJbkRvYyk7XHJcbn1cclxuXHJcbi8vIOKUgOKUgOKUgCDsg4nsg4Eg6rWQ7LK0IOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgFxyXG5cclxuLy8g7JuQ67O4IOyduOudvOyduCDsiqTtg4Dsnbwg7LaU7KCBOiDsspjsnYwgb3ZlcnJpZGUg7ZWY6riwIOyghCDqsJLsnYQg7KCA7J6lXHJcbmNvbnN0IG9yaWdpbmFsU3R5bGVNYXAgPSBuZXcgTWFwPEhUTUxFbGVtZW50LCBNYXA8c3RyaW5nLCBzdHJpbmcgfCBudWxsPj4oKTtcclxuXHJcbmZ1bmN0aW9uIHNhdmVPcmlnaW5hbFN0eWxlKGVsOiBIVE1MRWxlbWVudCwgcHJvcDogc3RyaW5nKTogdm9pZCB7XHJcbiAgaWYgKCFvcmlnaW5hbFN0eWxlTWFwLmhhcyhlbCkpIG9yaWdpbmFsU3R5bGVNYXAuc2V0KGVsLCBuZXcgTWFwKCkpO1xyXG4gIGNvbnN0IHByb3BNYXAgPSBvcmlnaW5hbFN0eWxlTWFwLmdldChlbCkhO1xyXG4gIGlmICghcHJvcE1hcC5oYXMocHJvcCkpIHtcclxuICAgIC8vIG92ZXJyaWRlIOyghCDsm5Drs7gg7J2465287J24IOqwkiDsoIDsnqUgKOyXhuycvOuptCBudWxsKVxyXG4gICAgcHJvcE1hcC5zZXQocHJvcCwgZWwuc3R5bGUuZ2V0UHJvcGVydHlWYWx1ZShwcm9wKSB8fCBudWxsKTtcclxuICB9XHJcbn1cclxuXHJcbmZ1bmN0aW9uIHJlcGxhY2VDb2xvcihmcm9tSGV4OiBzdHJpbmcsIHRvSGV4VmFsOiBzdHJpbmcpOiB2b2lkIHtcclxuICBjb25zdCByID0gcGFyc2VJbnQodG9IZXhWYWwuc2xpY2UoMSwgMyksIDE2KTtcclxuICBjb25zdCBnID0gcGFyc2VJbnQodG9IZXhWYWwuc2xpY2UoMywgNSksIDE2KTtcclxuICBjb25zdCBiID0gcGFyc2VJbnQodG9IZXhWYWwuc2xpY2UoNSwgNyksIDE2KTtcclxuICAvLyDtlLzsu6Qv7Zi467KE66mU64m0IFNoYWRvdyBET00g64K067aAIOyalOyGjOuKlCDsoJzsmbhcclxuICBjb25zdCBwaWNrZXJIb3N0ICA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKFBBR0VfUElDS0VSX0lEKTtcclxuICBjb25zdCBtZW51SG9zdCAgICA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKEhPVkVSX01FTlVfSUQpO1xyXG4gIGNvbnN0IGV4Y2x1ZGVkUm9vdHMgPSBuZXcgU2V0PFNoYWRvd1Jvb3Q+KCk7XHJcbiAgaWYgKHBpY2tlckhvc3Q/LnNoYWRvd1Jvb3QpIGV4Y2x1ZGVkUm9vdHMuYWRkKHBpY2tlckhvc3Quc2hhZG93Um9vdCk7XHJcbiAgaWYgKG1lbnVIb3N0Py5zaGFkb3dSb290KSAgIGV4Y2x1ZGVkUm9vdHMuYWRkKG1lbnVIb3N0LnNoYWRvd1Jvb3QpO1xyXG5cclxuICBnZXRBbGxFbGVtZW50cygpLmZvckVhY2goKGVsKSA9PiB7XHJcbiAgICBjb25zdCByb290ID0gZWwuZ2V0Um9vdE5vZGUoKTtcclxuICAgIGlmIChleGNsdWRlZFJvb3RzLmhhcyhyb290IGFzIFNoYWRvd1Jvb3QpKSByZXR1cm47IC8vIO2UvOy7pCBVSSDrgrTrtoAg7Iqk7YK1XHJcbiAgICBjb25zdCB3aW4gPSBlbC5vd25lckRvY3VtZW50LmRlZmF1bHRWaWV3ID8/IHdpbmRvdztcclxuICAgIENPTE9SX1BST1BfREVGUy5mb3JFYWNoKCh7IHByb3AgfSkgPT4ge1xyXG4gICAgICBjb25zdCBwYXJzZWQgPSBwYXJzZUNvbG9yKHdpbi5nZXRDb21wdXRlZFN0eWxlKGVsKS5nZXRQcm9wZXJ0eVZhbHVlKHByb3ApLnRyaW0oKSk7XHJcbiAgICAgIGlmICghcGFyc2VkIHx8IHRvSGV4KHBhcnNlZFswXSwgcGFyc2VkWzFdLCBwYXJzZWRbMl0pICE9PSBmcm9tSGV4KSByZXR1cm47XHJcbiAgICAgIHNhdmVPcmlnaW5hbFN0eWxlKGVsLCBwcm9wKTtcclxuICAgICAgY29uc3QgbmV3Q29sb3IgPSBwYXJzZWRbM10gPCAxID8gYHJnYmEoJHtyfSwke2d9LCR7Yn0sJHtwYXJzZWRbM119KWAgOiBgcmdiKCR7cn0sJHtnfSwke2J9KWA7XHJcbiAgICAgIGVsLnN0eWxlLnNldFByb3BlcnR5KHByb3AsIG5ld0NvbG9yLCAnaW1wb3J0YW50Jyk7XHJcbiAgICB9KTtcclxuICB9KTtcclxufVxyXG5cclxuZnVuY3Rpb24gcmVzZXRBbGxDb2xvcnMoKTogdm9pZCB7XHJcbiAgb3JpZ2luYWxTdHlsZU1hcC5mb3JFYWNoKChwcm9wTWFwLCBlbCkgPT4ge1xyXG4gICAgcHJvcE1hcC5mb3JFYWNoKChvcmlnaW5hbFZhbHVlLCBwcm9wKSA9PiB7XHJcbiAgICAgIGlmIChvcmlnaW5hbFZhbHVlID09PSBudWxsIHx8IG9yaWdpbmFsVmFsdWUgPT09ICcnKSB7XHJcbiAgICAgICAgZWwuc3R5bGUucmVtb3ZlUHJvcGVydHkocHJvcCk7XHJcbiAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgZWwuc3R5bGUuc2V0UHJvcGVydHkocHJvcCwgb3JpZ2luYWxWYWx1ZSk7XHJcbiAgICAgIH1cclxuICAgIH0pO1xyXG4gIH0pO1xyXG4gIG9yaWdpbmFsU3R5bGVNYXAuY2xlYXIoKTtcclxufVxyXG5cclxuLy8g4pSA4pSA4pSAIOyKpO2BrOuhpCDtm4Qg7IOJ7IOBIOy2lOy2nCAobGF6eS1sb2FkaW5nIFNQQSDrjIDsnZEpIOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgOKUgFxyXG5cclxuLy8gRE9NIOuzgOqyveydtCDrqYjstpwg65WM6rmM7KeAIOy1nOuMgCBtYXhXYWl0IG1zIOuMgOq4sCAoQVBJIGZldGNoICsgUmVhY3QgcmVuZGVyIOyZhOujjCDqsJDsp4ApXHJcbmZ1bmN0aW9uIHdhaXRGb3JEb21TdGFibGUocXVpZXRNcyA9IDQwMCwgbWF4V2FpdCA9IDMwMDApOiBQcm9taXNlPHZvaWQ+IHtcclxuICByZXR1cm4gbmV3IFByb21pc2U8dm9pZD4oKHJlc29sdmUpID0+IHtcclxuICAgIGxldCB0aW1lcjogUmV0dXJuVHlwZTx0eXBlb2Ygc2V0VGltZW91dD47XHJcbiAgICBjb25zdCBkb25lID0gKCkgPT4geyBvYnNlcnZlci5kaXNjb25uZWN0KCk7IHJlc29sdmUoKTsgfTtcclxuICAgIGNvbnN0IHJlc2V0ID0gKCkgPT4geyBjbGVhclRpbWVvdXQodGltZXIpOyB0aW1lciA9IHNldFRpbWVvdXQoZG9uZSwgcXVpZXRNcyk7IH07XHJcblxyXG4gICAgY29uc3Qgb2JzZXJ2ZXIgPSBuZXcgTXV0YXRpb25PYnNlcnZlcihyZXNldCk7XHJcbiAgICBvYnNlcnZlci5vYnNlcnZlKGRvY3VtZW50LmJvZHksIHsgY2hpbGRMaXN0OiB0cnVlLCBzdWJ0cmVlOiB0cnVlLCBhdHRyaWJ1dGVzOiB0cnVlIH0pO1xyXG5cclxuICAgIC8vIOy1nOuMgCDrjIDquLAg67O07J6lXHJcbiAgICBzZXRUaW1lb3V0KGRvbmUsIG1heFdhaXQpO1xyXG4gICAgcmVzZXQoKTsgLy8g7LSI6riwIO2DgOydtOuouCDsi5zsnpFcclxuICB9KTtcclxufVxyXG5cclxuYXN5bmMgZnVuY3Rpb24gc2Nyb2xsQ29udGFpbmVyKGVsOiBIVE1MRWxlbWVudCwgdmlld3BvcnRIOiBudW1iZXIpOiBQcm9taXNlPHZvaWQ+IHtcclxuICBsZXQgcG9zID0gMDtcclxuICB3aGlsZSAocG9zIDwgZWwuc2Nyb2xsSGVpZ2h0KSB7XHJcbiAgICBlbC5zY3JvbGxUb3AgPSBwb3M7XHJcbiAgICBhd2FpdCB3YWl0Rm9yRG9tU3RhYmxlKDIwMCwgODAwKTsgLy8g6rCBIOyKpO2BrOuhpCDsnITsuZjsl5DshJwgRE9NIOyViOygle2ZlCDrjIDquLBcclxuICAgIHBvcyArPSB2aWV3cG9ydEggKiAwLjc1O1xyXG4gIH1cclxuICBlbC5zY3JvbGxUb3AgPSAwO1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBzY3JvbGxBbmRFeHRyYWN0KCk6IFByb21pc2U8Q29sb3JFbnRyeVtdPiB7XHJcbiAgY29uc3Qgd2luSCA9IHdpbmRvdy5pbm5lckhlaWdodCB8fCA4MDA7XHJcblxyXG4gIC8vIDEuIHdpbmRvdyDsiqTtgazroaQgKyBET00g7JWI7KCV7ZmUIOuMgOq4sFxyXG4gIGxldCB3aW5Qb3MgPSAwO1xyXG4gIHdoaWxlICh3aW5Qb3MgPCBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQuc2Nyb2xsSGVpZ2h0KSB7XHJcbiAgICB3aW5kb3cuc2Nyb2xsVG8oMCwgd2luUG9zKTtcclxuICAgIGF3YWl0IHdhaXRGb3JEb21TdGFibGUoMjAwLCA4MDApO1xyXG4gICAgd2luUG9zICs9IHdpbkggKiAwLjc1O1xyXG4gIH1cclxuICB3aW5kb3cuc2Nyb2xsVG8oMCwgMCk7XHJcblxyXG4gIC8vIDIuIO2OmOydtOyngCDrgrQg64+F66a9IOyKpO2BrOuhpCDsu6jthYzsnbTrhIgg7YOQ7IOJIOuwjyDsiqTtgazroaRcclxuICBjb25zdCBzY3JvbGxhYmxlcyA9IG5ldyBTZXQ8SFRNTEVsZW1lbnQ+KCk7XHJcbiAgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnKicpLmZvckVhY2goKGVsKSA9PiB7XHJcbiAgICBjb25zdCBoID0gZWwgYXMgSFRNTEVsZW1lbnQ7XHJcbiAgICBjb25zdCBvdiA9IGdldENvbXB1dGVkU3R5bGUoaCkub3ZlcmZsb3dZO1xyXG4gICAgaWYgKC8oYXV0b3xzY3JvbGwpLy50ZXN0KG92KSAmJiBoLnNjcm9sbEhlaWdodCA+IGguY2xpZW50SGVpZ2h0ICsgMTApIHtcclxuICAgICAgc2Nyb2xsYWJsZXMuYWRkKGgpO1xyXG4gICAgfVxyXG4gIH0pO1xyXG5cclxuICBmb3IgKGNvbnN0IGVsIG9mIHNjcm9sbGFibGVzKSB7XHJcbiAgICBhd2FpdCBzY3JvbGxDb250YWluZXIoZWwsIGVsLmNsaWVudEhlaWdodCB8fCA0MDApO1xyXG4gIH1cclxuXHJcbiAgLy8gMy4g7LWc7KKFIOyViOygle2ZlFxyXG4gIGF3YWl0IHdhaXRGb3JEb21TdGFibGUoNTAwLCAyMDAwKTtcclxuXHJcbiAgcmV0dXJuIGV4dHJhY3RDb2xvcnMoKTtcclxufVxyXG5cclxuLy8g4pSA4pSA4pSAIOuplOyLnOyngCDrpqzsiqTrhIgg4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSA4pSAXHJcblxyXG50cnkge1xyXG5jaHJvbWUucnVudGltZS5vbk1lc3NhZ2UuYWRkTGlzdGVuZXIoKG1lc3NhZ2U6IGFueSwgX3NlbmRlciwgc2VuZFJlc3BvbnNlKSA9PiB7XHJcbiAgdHJ5IHtcclxuICAvLyBCYWNrZ3JvdW5k7J2YIHBpbmcg7J2R64u1IChjb250ZW50IHNjcmlwdCDsobTsnqwg7ZmV7J247JqpKVxyXG4gIGlmIChtZXNzYWdlLnR5cGUgPT09ICdQSU5HJykge1xyXG4gICAgc2VuZFJlc3BvbnNlKHsgb2s6IHRydWUgfSk7XHJcbiAgICByZXR1cm4gdHJ1ZTtcclxuICB9XHJcblxyXG4gIGNvbnN0IG1zZyA9IG1lc3NhZ2UgYXMgTWVzc2FnZVRvQ29udGVudDtcclxuICBzd2l0Y2ggKG1zZy50eXBlKSB7XHJcbiAgICBjYXNlICdFWFRSQUNUX0NPTE9SUyc6XHJcbiAgICAgIHNjcm9sbEFuZEV4dHJhY3QoKS50aGVuKChjb2xvcnMpID0+IHNlbmRSZXNwb25zZSh7IGNvbG9ycyB9KSk7XHJcbiAgICAgIGJyZWFrO1xyXG4gICAgY2FzZSAnSElHSExJR0hUX0NPTE9SJzogaGlnaGxpZ2h0Q29sb3IobXNnLmhleCk7IHNlbmRSZXNwb25zZSh7IG9rOiB0cnVlIH0pOyBicmVhaztcclxuICAgIGNhc2UgJ0hJR0hMSUdIVF9DT0xPUlMnOiB7XHJcbiAgICAgIC8vIHBpY2sg66qo65Oc7JeQ7IScIOyalOyGjOydmCDrqqjrk6AgaGV466W8IOuPmeyLnOyXkCDtlZjsnbTrnbzsnbTtirhcclxuICAgICAgY2xlYXJIaWdobGlnaHQoKTtcclxuICAgICAgY29uc3QgaGV4U2V0ID0gbmV3IFNldChtc2cuaGV4TGlzdC5tYXAoKGg6IHN0cmluZykgPT4gaC50b0xvd2VyQ2FzZSgpKSk7XHJcbiAgICAgIGdldEFsbERvY3VtZW50cygpLmZvckVhY2goKGRvYykgPT4ge1xyXG4gICAgICAgIGluamVjdEhpZ2hsaWdodFN0eWxlSW5Eb2MoZG9jKTtcclxuICAgICAgICAoZG9jLnF1ZXJ5U2VsZWN0b3JBbGwoJyonKSBhcyBOb2RlTGlzdE9mPEhUTUxFbGVtZW50PikuZm9yRWFjaCgoZWwpID0+IHtcclxuICAgICAgICAgIGNvbnN0IHdpbjIgPSBlbC5vd25lckRvY3VtZW50LmRlZmF1bHRWaWV3ID8/IHdpbmRvdztcclxuICAgICAgICAgIGNvbnN0IGNzMiAgPSB3aW4yLmdldENvbXB1dGVkU3R5bGUoZWwpO1xyXG4gICAgICAgICAgY29uc3QgaGl0cyA9IENPTE9SX1BST1BfREVGUy5zb21lKCh7IHByb3AgfSkgPT4ge1xyXG4gICAgICAgICAgICBjb25zdCBwID0gcGFyc2VDb2xvcihjczIuZ2V0UHJvcGVydHlWYWx1ZShwcm9wKS50cmltKCkpO1xyXG4gICAgICAgICAgICByZXR1cm4gcCA/IGhleFNldC5oYXModG9IZXgocFswXSwgcFsxXSwgcFsyXSkudG9Mb3dlckNhc2UoKSkgOiBmYWxzZTtcclxuICAgICAgICAgIH0pO1xyXG4gICAgICAgICAgaWYgKGhpdHMpIGVsLmNsYXNzTGlzdC5hZGQoSElHSExJR0hUX0NMQVNTKTtcclxuICAgICAgICB9KTtcclxuICAgICAgfSk7XHJcbiAgICAgIHNlbmRSZXNwb25zZSh7IG9rOiB0cnVlIH0pO1xyXG4gICAgICBicmVhaztcclxuICAgIH1cclxuICAgIGNhc2UgJ0NMRUFSX0hJR0hMSUdIVCc6IGNsZWFySGlnaGxpZ2h0KCk7IHNlbmRSZXNwb25zZSh7IG9rOiB0cnVlIH0pOyBicmVhaztcclxuICAgIGNhc2UgJ0VOQUJMRV9QSUNLX01PREUnOiBlbmFibGVQaWNrTW9kZSgpOyBzZW5kUmVzcG9uc2UoeyBvazogdHJ1ZSB9KTsgYnJlYWs7XHJcbiAgICBjYXNlICdESVNBQkxFX1BJQ0tfTU9ERSc6IGRpc2FibGVQaWNrTW9kZSgpOyBzZW5kUmVzcG9uc2UoeyBvazogdHJ1ZSB9KTsgYnJlYWs7XHJcbiAgICBjYXNlICdSRVBMQUNFX0NPTE9SJzogcmVwbGFjZUNvbG9yKG1zZy5mcm9tLCBtc2cudG8pOyBzZW5kUmVzcG9uc2UoeyBvazogdHJ1ZSB9KTsgYnJlYWs7XHJcbiAgICBjYXNlICdSRVBMQUNFX0NPTE9SU19CQVRDSCc6XHJcbiAgICAgIGZvciAoY29uc3QgeyBmcm9tLCB0byB9IG9mIG1zZy5wYWlycykgcmVwbGFjZUNvbG9yKGZyb20sIHRvKTtcclxuICAgICAgc2VuZFJlc3BvbnNlKHsgb2s6IHRydWUgfSk7XHJcbiAgICAgIGJyZWFrO1xyXG4gICAgY2FzZSAnUkVTRVRfQUxMJzogcmVzZXRBbGxDb2xvcnMoKTsgc2VuZFJlc3BvbnNlKHsgb2s6IHRydWUgfSk7IGJyZWFrO1xyXG4gIH1cclxuICByZXR1cm4gdHJ1ZTtcclxuICB9IGNhdGNoIChfKSB7IHJldHVybiBmYWxzZTsgLyogZXh0ZW5zaW9uIGNvbnRleHQgaW52YWxpZGF0ZWQgKi8gfVxyXG59KTtcclxufSBjYXRjaCAoXykgeyAvKiBhZGRMaXN0ZW5lciBmYWlsZWQg4oCUIGV4dGVuc2lvbiBjb250ZXh0IGludmFsaWRhdGVkICovIH1cclxuIl0sIm5hbWVzIjpbIklDT05fQ0FOQ0VMX1VSTCIsIklDT05fT0tfVVJMIiwiY2hyb21lIiwicnVudGltZSIsImdldFVSTCIsIl8iLCJsaW5lYXJUb1NyZ2IiLCJjIiwiY0MiLCJNYXRoIiwibWF4IiwibWluIiwicG93Iiwic3JnYlRvTGluZWFyIiwib2tsY2hUb1JnYjI1NSIsIkwiLCJDIiwiSCIsImhSYWQiLCJQSSIsImEiLCJjb3MiLCJiIiwic2luIiwibF8iLCJtXyIsInNfIiwibCIsIm0iLCJzIiwibHIiLCJsZyIsImxiIiwicm91bmQiLCJva2xhYlRvUmdiMjU1Iiwic3FydCIsImF0YW4yIiwicGFyc2VDb2xvciIsImNvbG9yIiwicmdiQyIsIm1hdGNoIiwidW5kZWZpbmVkIiwicmdiUyIsImVuZHNXaXRoIiwicGFyc2VGbG9hdCIsImhleE0iLCJoIiwibGVuZ3RoIiwicGFyc2VJbnQiLCJzbGljZSIsImhzbE0iLCJoRGVnIiwiYTQiLCJrIiwibiIsImYiLCJva2xjaE0iLCJMcmF3IiwiQ3JhdyIsIkxMIiwiQ0MiLCJISCIsImFhIiwiciIsImciLCJva2xhYk0iLCJBQSIsIkJCIiwiY29sb3JGbk0iLCJzcGFjZSIsInJyIiwiZ2ciLCJiYiIsImxyUyIsImxnUyIsImxiUyIsInBhcnNlQ29sb3JzRnJvbVN0ciIsInN0ciIsInJlc3VsdHMiLCJyZ2JQYXQiLCJleGVjIiwicCIsInB1c2giLCJtb2Rlcm5QYXQiLCJ0b0hleCIsIm1hcCIsInYiLCJ0b1N0cmluZyIsInBhZFN0YXJ0Iiwiam9pbiIsImlzVHJhbnNwYXJlbnQiLCJwYXJzZWQiLCJDT0xPUl9QUk9QU19DU1MiLCJidWlsZFNoZWV0TWFwcyIsImNzc1Zhck1hcCIsIk1hcCIsInNoZWV0UnVsZU1hcCIsInJvb3RDb21wdXRlZCIsImdldENvbXB1dGVkU3R5bGUiLCJkb2N1bWVudCIsImRvY3VtZW50RWxlbWVudCIsIkFycmF5IiwiZnJvbSIsInN0eWxlU2hlZXRzIiwiZm9yRWFjaCIsInNoZWV0IiwiY3NzUnVsZXMiLCJydWxlIiwiQ1NTU3R5bGVSdWxlIiwic3R5bGUiLCJpIiwic3RhcnRzV2l0aCIsInZhbCIsImdldFByb3BlcnR5VmFsdWUiLCJ0cmltIiwiaGV4IiwiZXhpc3RpbmciLCJnZXQiLCJpbmNsdWRlcyIsInNldCIsInByb3AiLCJ1c2VzVmFyIiwidGVzdCIsInZhck1hdGNoIiwidmFyTmFtZSIsImtleSIsInNlbGVjdG9yVGV4dCIsInNlbGVjdG9yIiwiVFdfUFJPUF9QUkVGSVhFUyIsIlRXX0NMQVNTX0JBU0VfUEFUVEVSTiIsIlRXX0FSQklUUkFSWV9QQVRURVJOIiwiVFdfVkFSSUFOVF9SRSIsImZpbmRUYWlsd2luZENsYXNzIiwiZWwiLCJwcmVmaXhlcyIsImNsYXNzTGlzdCIsImZpbmQiLCJjbHMiLCJiYXNlIiwicmVwbGFjZSIsInNvbWUiLCJleHRyYWN0Q2xhc3Nlc0Zyb21TZWxlY3RvciIsIkNPTE9SX1BST1BfREVGUyIsInR5cGUiLCJnZXRBbGxEb2N1bWVudHMiLCJkb2NzIiwicXVlcnlTZWxlY3RvckFsbCIsImlmcmFtZSIsImRvYyIsImNvbnRlbnREb2N1bWVudCIsImdldEFsbEVsZW1lbnRzIiwicmVzdWx0IiwidmlzaXRlZERvY3MiLCJTZXQiLCJ0cmF2ZXJzZSIsInJvb3QiLCJEb2N1bWVudCIsImhhcyIsImFkZCIsInNoYWRvd1Jvb3QiLCJ0YWdOYW1lIiwiZXh0cmFjdENvbG9ycyIsImNvbG9yTWFwIiwiYWRkVG9NYXAiLCJyYXciLCJzb3VyY2UiLCJlbGVtZW50SWQiLCJjbGFzc05hbWUiLCJjc3NWYXJOYW1lIiwibWFwS2V5IiwidXNhZ2UiLCJ1c2FnZVR5cGUiLCJlbnRyeSIsImNvdW50IiwidXNhZ2VzIiwidXNhZ2VUeXBlcyIsInNvdXJjZXMiLCJ0YWlsd2luZENsYXNzZXMiLCJzZWxlY3RvckNsYXNzZXMiLCJjc3NWYXJOYW1lcyIsImluaXRpYWxIZXgiLCJvcmlnaW5hbCIsIm9wYWNpdHkiLCJodG1sRWwiLCJpZHgiLCJkYXRhc2V0IiwiY29sb3JsZW5zSWQiLCJ3aW4iLCJvd25lckRvY3VtZW50IiwiZGVmYXVsdFZpZXciLCJ3aW5kb3ciLCJjcyIsImlubGluZVZhbCIsInR3Q2xhc3MiLCJpVmFyTWF0Y2giLCJydWxlcyIsIm1hdGNoZWRSdWxlIiwibWF0Y2hlcyIsImNsYXNzZXMiLCJiZ0ltZyIsImJveFNoYWRvdyIsInBzZXVkbyIsInBjcyIsImNvbnRlbnQiLCJwc2V1ZG9JZCIsInZhbHVlcyIsInNvcnQiLCJISUdITElHSFRfQ0xBU1MiLCJISUdITElHSFRfU1RZTEVfSUQiLCJpbmplY3RIaWdobGlnaHRTdHlsZUluRG9jIiwiZ2V0RWxlbWVudEJ5SWQiLCJjcmVhdGVFbGVtZW50IiwiaWQiLCJ0ZXh0Q29udGVudCIsImhlYWQiLCJhcHBlbmRDaGlsZCIsImhpZ2hsaWdodENvbG9yIiwiY2xlYXJIaWdobGlnaHQiLCJoaWdobGlnaHRlZCIsImluVmlld3BvcnQiLCJnZXRCb3VuZGluZ0NsaWVudFJlY3QiLCJib3R0b20iLCJ0b3AiLCJpbm5lckhlaWdodCIsInJpZ2h0IiwibGVmdCIsImlubmVyV2lkdGgiLCJhbnlWaXNpYmxlIiwic2Nyb2xsSW50b1ZpZXciLCJiZWhhdmlvciIsImJsb2NrIiwicmVtb3ZlIiwiaGV4VG9Ic2wiLCJsbCIsImQiLCJzcyIsImhoIiwiaHNsVG9IZXgiLCJQQUdFX1BJQ0tFUl9JRCIsIlBBR0VfUElDS0VSX09WRVJMQVlfSUQiLCJpc1BpY2tlclRhcmdldCIsImUiLCJob3N0IiwiY29tcG9zZWRQYXRoIiwicGlja2VyQ2FuY2VsRm4iLCJoaWRlUGFnZVBpY2tlciIsInNob3dQYWdlUGlja2VyIiwiZnJvbUhleCIsImN4IiwiY3kiLCJoaWRlSG92ZXJNZW51Iiwib3ZlcmxheSIsImNzc1RleHQiLCJhZGRFdmVudExpc3RlbmVyIiwiYm9keSIsIlBJQ0tfSE9WRVJfQ0xBU1MiLCJoZXhUb0hzdiIsIl9oc3ZUb0hleCIsIngiLCJhYnMiLCJfaHN2VG9SZ2IiLCJpbml0SCIsImluaXRTIiwiaW5pdFYiLCJwSCIsInBTIiwicFYiLCJjb2xvckZtdCIsImN1cnJlbnRIZXgiLCJvcmlnaW5hbEhleCIsIlBXIiwiUEhfRVNUIiwicHgiLCJweSIsInNoYWRvdyIsImF0dGFjaFNoYWRvdyIsIm1vZGUiLCJpbm5lckhUTUwiLCJwYWxFbCIsInBhbFNhdCIsInBhbEN1ciIsImh1ZVNsIiwiaHVlVCIsInNhdFNsIiwic2F0VCIsInZhbFNsIiwidmFsVCIsInN3RWwiLCJmbXRCdG4iLCJmbXRMYmwiLCJmbXREcm9wIiwidmFsV3JhcCIsInZhbFBmeCIsInZhbElucCIsInRyaVdyYXAiLCJ0cmkwIiwidHJpMSIsInRyaTIiLCJ0cmlMYmwwIiwidHJpTGJsMSIsInRyaUxibDIiLCJidG5DIiwiYnRuUyIsInN5bmNVSSIsInJlcGxhY2VDb2xvciIsImJhY2tncm91bmQiLCJib3JkZXIiLCJ0b0xvd2VyQ2FzZSIsImRpc3BsYXkiLCJhY3RpdmVFbGVtZW50IiwidmFsdWUiLCJTdHJpbmciLCJ0b1VwcGVyQ2FzZSIsImRyYWciLCJtb3ZlUGFsIiwiY2xpZW50WCIsIndpZHRoIiwiY2xpZW50WSIsImhlaWdodCIsIm1vdmVIdWUiLCJtb3ZlU2F0IiwibW92ZVZhbCIsInN0b3BQcm9wYWdhdGlvbiIsIm9uRG9jTW92ZSIsIm1lIiwib25Eb2NVcCIsInRvZ2dsZSIsIm9wdCIsInRhcmdldCIsImNsb3Nlc3QiLCJmbXQiLCJhcHBseVRyaUlucHV0IiwidjAiLCJ2MSIsInYyIiwibjAiLCJuMSIsIm4yIiwiaXNOYU4iLCJpbnAiLCJzZWxlY3QiLCJjbGVhbnVwIiwicmVtb3ZlRXZlbnRMaXN0ZW5lciIsImRvQXBwbHkiLCJzZW5kTWVzc2FnZSIsInRvIiwibGFzdEVycm9yIiwiZG9DYW5jZWwiLCJvbkVzYyIsIkhPVkVSX01FTlVfSUQiLCJIT1ZFUl9PVkVSTEFZX0lEIiwiaXNNb3VzZU92ZXJIb3Zlck1lbnUiLCJob3Zlck1lbnVBbmNob3JFbCIsImlzSG92ZXJNZW51VGFyZ2V0IiwiaXNMaWdodENvbG9yIiwic2hvd0NvbG9yU2VsZWN0TWVudSIsImhleExpc3QiLCJJVEVNX0giLCJNRU5VX1ciLCJNRU5VX0giLCJ5IiwiVVNBR0VfTEFCRUwiLCJmaWxsIiwic3Ryb2tlIiwid2luMiIsImNzMiIsImhleFByb3BzIiwiaXNDb2xvclByb3BWaXNpYmxlIiwibGFiZWwiLCJzd2F0Y2hlcyIsImxhYmVscyIsImlzTGFzdCIsImJ0biIsIm5vZGUiLCJIVE1MRWxlbWVudCIsInN0b3JhZ2UiLCJsb2NhbCIsIm9jUGlja2VkIiwidHMiLCJEYXRlIiwibm93IiwicjIiLCJQSUNLX1NUWUxFX0lEIiwiaW5qZWN0UGlja1N0eWxlSW5Eb2MiLCJwaWNrTW9kZUFjdGl2ZSIsInBlbmRpbmdQaWNrZXJIZXhMaXN0IiwicGVuZGluZ1BpY2tlckVsIiwicGVuZGluZ1BpY2tlclgiLCJwZW5kaW5nUGlja2VyWSIsIm9uUGlja0hvdmVyIiwib25QaWNrRG93biIsInByZXZlbnREZWZhdWx0Iiwic3RvcEltbWVkaWF0ZVByb3BhZ2F0aW9uIiwicGUiLCJwYXJlbnQiLCJwYXJlbnRFbGVtZW50Iiwib25QaWNrVXAiLCJzdXBwcmVzc0V2ZW50Iiwic2V0dXBQaWNrSW5Eb2MiLCJjdXJzb3IiLCJ0ZWFyZG93blBpY2tJbkRvYyIsInBpY2tNb2RlT2JzZXJ2ZXIiLCJzZXR1cFBpY2tPbklmcmFtZSIsInRyeVNldHVwIiwiZW5hYmxlUGlja01vZGUiLCJNdXRhdGlvbk9ic2VydmVyIiwibXV0YXRpb25zIiwibXV0YXRpb24iLCJhZGRlZE5vZGVzIiwiSFRNTElGcmFtZUVsZW1lbnQiLCJvYnNlcnZlIiwiY2hpbGRMaXN0Iiwic3VidHJlZSIsImRpc2FibGVQaWNrTW9kZSIsImRpc2Nvbm5lY3QiLCJvcmlnaW5hbFN0eWxlTWFwIiwic2F2ZU9yaWdpbmFsU3R5bGUiLCJwcm9wTWFwIiwidG9IZXhWYWwiLCJwaWNrZXJIb3N0IiwibWVudUhvc3QiLCJleGNsdWRlZFJvb3RzIiwiZ2V0Um9vdE5vZGUiLCJuZXdDb2xvciIsInNldFByb3BlcnR5IiwicmVzZXRBbGxDb2xvcnMiLCJvcmlnaW5hbFZhbHVlIiwicmVtb3ZlUHJvcGVydHkiLCJjbGVhciIsIndhaXRGb3JEb21TdGFibGUiLCJxdWlldE1zIiwibWF4V2FpdCIsIlByb21pc2UiLCJyZXNvbHZlIiwidGltZXIiLCJkb25lIiwib2JzZXJ2ZXIiLCJyZXNldCIsImNsZWFyVGltZW91dCIsInNldFRpbWVvdXQiLCJhdHRyaWJ1dGVzIiwic2Nyb2xsQ29udGFpbmVyIiwidmlld3BvcnRIIiwicG9zIiwic2Nyb2xsSGVpZ2h0Iiwic2Nyb2xsVG9wIiwic2Nyb2xsQW5kRXh0cmFjdCIsIndpbkgiLCJ3aW5Qb3MiLCJzY3JvbGxUbyIsInNjcm9sbGFibGVzIiwib3YiLCJvdmVyZmxvd1kiLCJjbGllbnRIZWlnaHQiLCJvbk1lc3NhZ2UiLCJhZGRMaXN0ZW5lciIsIm1lc3NhZ2UiLCJfc2VuZGVyIiwic2VuZFJlc3BvbnNlIiwib2siLCJtc2ciLCJ0aGVuIiwiY29sb3JzIiwiaGV4U2V0IiwiaGl0cyIsInBhaXJzIl0sInNvdXJjZVJvb3QiOiIifQ==