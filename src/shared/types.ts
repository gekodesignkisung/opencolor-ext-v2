export type UsageType = 'background' | 'text' | 'border' | 'other';
export type ColorSource = 'css-var' | 'tailwind' | 'inline' | 'stylesheet';
export type Mode = 'view' | 'pick';

export interface ColorUsage {
  elementId: string;
  usageType: UsageType;
  source: ColorSource;
  className?: string;   // Tailwind 클래스명 또는 CSS 선택자의 클래스
  cssVarName?: string;  // --variable-name
}

export interface ColorEntry {
  key: string;          // '${hex}:${usageType}' - 고유 식별자
  hex: string;
  original: string;
  usageType: UsageType; // 이 카드의 단일 사용 유형
  usages: ColorUsage[];
  count: number;
  label?: string;
  opacity?: number;
  // 소스 요약 (카드 UI용)
  sources: ColorSource[];
  cssVarNames: string[];      // 고유 CSS 변수명 목록
  tailwindClasses: string[];  // 고유 Tailwind 클래스 목록
  selectorClasses: string[];  // 고유 stylesheet 클래스 목록
}
