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
  key: string;           // hex - 고유 식별자 (동일 색상은 사용 유형과 무관하게 하나의 카드)
  hex: string;           // 현재 색상 (edited 후 변경됨)
  initialHex: string;    // 추출 시 원본 hex (reset에 사용)
  original: string;
  usageTypes: UsageType[]; // 이 카드에 포함된 사용 유형 목록 (BG/TXT/BD 등)
  usages: ColorUsage[];
  count: number;
  label?: string;
  opacity?: number;
  // 소스 요약 (카드 UI용)
  sources: ColorSource[];
  cssVarNames: string[];      // 고유 CSS 변수명 목록
  tailwindClasses: string[];  // 고유 Tailwind 클래스 목록
  selectorClasses: string[];  // 고유 stylesheet 클래스 목록
  // DEV 모드에서 raw CSS 맵으로만 채워진 카드(화면에 렌더링되지 않은 토큰 등)
  devOnly?: boolean;
}
