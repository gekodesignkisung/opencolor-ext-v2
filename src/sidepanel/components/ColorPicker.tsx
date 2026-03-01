import { useState, useRef, useEffect } from 'react';
import { hexToHSL, hslToHex, hslToHSV, hsvToHSL, hsvToHex, rgbToHsl } from '../../shared/pickerUtils';

interface ColorPickerProps {
  color: string;
  onChange: (color: string) => void;
  onClose: (savedColor?: string) => void;
  propertyName?: string;
}

export default function ColorPicker({ color, onChange, onClose, propertyName = 'Color' }: ColorPickerProps) {
  const initialHsl = hexToHSL(color);
  const initialHsv = hslToHSV(initialHsl.h, initialHsl.s, initialHsl.l);
  const [tempHsv, setTempHsv] = useState(initialHsv);
  const [tempRgb, setTempRgb] = useState<{ r: number; g: number; b: number }>({ r: 0, g: 0, b: 0 });
  const [isDraggingPalette, setIsDraggingPalette] = useState(false);
  const [isDraggingHue, setIsDraggingHue] = useState(false);
  const [isDraggingSaturation, setIsDraggingSaturation] = useState(false);
  const [isDraggingValue, setIsDraggingValue] = useState(false);
  const [colorFormat, setColorFormat] = useState<'hex' | 'rgb' | 'hsv'>('hex');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  const paletteRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const saturationRef = useRef<HTMLDivElement>(null);
  const valueRef = useRef<HTMLDivElement>(null);
  const tempRgbRef = useRef(tempRgb);

  const getCurrentRgb = () => {
    if (colorFormat === 'rgb') return tempRgb;
    const h = tempHsv.h % 360;
    const s = tempHsv.s / 100;
    const v = tempHsv.v / 100;
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (0 <= h && h < 60)        { r = c; g = x; b = 0; }
    else if (60 <= h && h < 120) { r = x; g = c; b = 0; }
    else if (120 <= h && h < 180){ r = 0; g = c; b = x; }
    else if (180 <= h && h < 240){ r = 0; g = x; b = c; }
    else if (240 <= h && h < 300){ r = x; g = 0; b = c; }
    else if (300 <= h && h < 360){ r = c; g = 0; b = x; }
    return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
  };

  const updateRedHorizontal = (e: MouseEvent | React.MouseEvent) => {
    if (!hueRef.current) return;
    const rect = hueRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const r = Math.round((x / rect.width) * 255);
    setTempRgb({ ...tempRgbRef.current, r });
  };
  const updateGreenHorizontal = (e: MouseEvent | React.MouseEvent) => {
    if (!saturationRef.current) return;
    const rect = saturationRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const g = Math.round((x / rect.width) * 255);
    setTempRgb({ ...tempRgbRef.current, g });
  };
  const updateBlueHorizontal = (e: MouseEvent | React.MouseEvent) => {
    if (!valueRef.current) return;
    const rect = valueRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const b = Math.round((x / rect.width) * 255);
    setTempRgb({ ...tempRgbRef.current, b });
  };

  const updatePalettePosition = (e: MouseEvent | React.MouseEvent) => {
    if (!paletteRef.current) return;
    const rect = paletteRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const y = Math.max(0, Math.min(e.clientY - rect.top, rect.height));
    setTempHsv({ ...tempHsv, s: Math.round((x / rect.width) * 100), v: Math.round(100 - (y / rect.height) * 100) });
  };
  const updateHuePosition = (e: MouseEvent | React.MouseEvent) => {
    if (!hueRef.current) return;
    const rect = hueRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    setTempHsv({ ...tempHsv, h: Math.min(Math.round((x / rect.width) * 360), 360) });
  };
  const updateSaturationPosition = (e: MouseEvent | React.MouseEvent) => {
    if (!saturationRef.current) return;
    const rect = saturationRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    setTempHsv({ ...tempHsv, s: Math.round((x / rect.width) * 100) });
  };
  const updateValuePosition = (e: MouseEvent | React.MouseEvent) => {
    if (!valueRef.current) return;
    const rect = valueRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    setTempHsv({ ...tempHsv, v: Math.round((x / rect.width) * 100) });
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingPalette && colorFormat !== 'rgb') updatePalettePosition(e);
      if (colorFormat === 'rgb') {
        if (isDraggingHue) updateRedHorizontal(e);
        if (isDraggingSaturation) updateGreenHorizontal(e);
        if (isDraggingValue) updateBlueHorizontal(e);
      } else {
        if (isDraggingHue) updateHuePosition(e);
        if (isDraggingSaturation) updateSaturationPosition(e);
        if (isDraggingValue) updateValuePosition(e);
      }
    };
    const handleMouseUp = () => {
      setIsDraggingPalette(false);
      setIsDraggingHue(false);
      setIsDraggingSaturation(false);
      setIsDraggingValue(false);
    };
    if (isDraggingPalette || isDraggingHue || isDraggingSaturation || isDraggingValue) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDraggingPalette, isDraggingHue, isDraggingSaturation, isDraggingValue, tempHsv, colorFormat, tempRgb]);

  useEffect(() => {
    if (colorFormat === 'rgb') {
      const h = tempHsv.h % 360; const s = tempHsv.s / 100; const v = tempHsv.v / 100;
      const c = v * s; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = v - c;
      let r = 0, g = 0, b = 0;
      if (0 <= h && h < 60)        { r = c; g = x; b = 0; }
      else if (60 <= h && h < 120) { r = x; g = c; b = 0; }
      else if (120 <= h && h < 180){ r = 0; g = c; b = x; }
      else if (180 <= h && h < 240){ r = 0; g = x; b = c; }
      else if (240 <= h && h < 300){ r = x; g = 0; b = c; }
      else if (300 <= h && h < 360){ r = c; g = 0; b = x; }
      setTempRgb({ r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) });
    }
  }, [colorFormat]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (isDropdownOpen && !(event.target as Element).closest('.dropdown-container')) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isDropdownOpen]);

  const handleCancel = () => onClose();
  const handleSave = () => {
    const hslColor = hsvToHSL(tempHsv.h, tempHsv.s, tempHsv.v);
    onClose(hslToHex(hslColor.h, hslColor.s, hslColor.l));
  };

  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  useEffect(() => {
    const hslColor = hsvToHSL(tempHsv.h, tempHsv.s, tempHsv.v);
    onChangeRef.current(hslToHex(hslColor.h, hslColor.s, hslColor.l));
  }, [tempHsv.h, tempHsv.s, tempHsv.v]);

  useEffect(() => { tempRgbRef.current = tempRgb; }, [tempRgb]);

  useEffect(() => {
    if (colorFormat === 'rgb') {
      const hex = `#${((tempRgb.r << 16) | (tempRgb.g << 8) | tempRgb.b).toString(16).padStart(6, '0').toUpperCase()}`;
      onChangeRef.current(hex);
    }
  }, [tempRgb, colorFormat]);

  const channelFields = colorFormat === 'rgb'
    ? [
        { label: 'R', value: tempRgb.r, max: 255, onChange: (v: number) => setTempRgb({ ...tempRgb, r: v }) },
        { label: 'G', value: tempRgb.g, max: 255, onChange: (v: number) => setTempRgb({ ...tempRgb, g: v }) },
        { label: 'B', value: tempRgb.b, max: 255, onChange: (v: number) => setTempRgb({ ...tempRgb, b: v }) },
      ]
    : colorFormat === 'hsv'
    ? [
        { label: 'H', value: Math.round(tempHsv.h), max: 360, onChange: (v: number) => setTempHsv({ ...tempHsv, h: v }) },
        { label: 'S', value: Math.round(tempHsv.s), max: 100,  onChange: (v: number) => setTempHsv({ ...tempHsv, s: v }) },
        { label: 'V', value: Math.round(tempHsv.v), max: 100,  onChange: (v: number) => setTempHsv({ ...tempHsv, v: v }) },
      ]
    : null;

  const currentColor = colorFormat === 'rgb'
    ? `#${((tempRgb.r << 16) | (tempRgb.g << 8) | tempRgb.b).toString(16).padStart(6, '0').toUpperCase()}`
    : hsvToHex(tempHsv.h, tempHsv.s, tempHsv.v);

  const getDisplayValue = () => {
    if (colorFormat === 'hex') return currentColor.toUpperCase().replace('#', '');
    if (colorFormat === 'rgb') return `R${tempRgb.r} G${tempRgb.g} B${tempRgb.b}`;
    return `hsv(${Math.round(tempHsv.h)}, ${Math.round(tempHsv.s)}%, ${Math.round(tempHsv.v)}%)`;
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 bg-black/50">
      <div className="bg-white w-[260px] flex flex-col overflow-visible shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{ paddingLeft: 20, paddingTop: 10, paddingBottom: 10 }}>
          <p className="text-[15px] font-bold" style={{ color: '#777' }}>{propertyName}</p>
        </div>

        {/* 1. 2D ?�레??or RGB ?�라?�더 */}
        {colorFormat === 'rgb' ? (
          <div className="flex flex-col w-[260px]">
            <div ref={hueRef} className="relative w-full h-[80px] cursor-pointer" style={{ background: 'linear-gradient(to right, #000000, #ff0000)' }}
              onMouseDown={() => setIsDraggingHue(true)}>
              <div className="absolute top-0 bottom-0 w-[3px] bg-white pointer-events-none z-50"
                style={{ left: `${(getCurrentRgb().r / 255) * 100}%`, transform: 'translateX(-50%)' }} />
            </div>
            <div ref={saturationRef} className="relative w-full h-[80px] cursor-pointer" style={{ background: 'linear-gradient(to right, #000000, #00ff00)' }}
              onMouseDown={() => setIsDraggingSaturation(true)}>
              <div className="absolute top-0 bottom-0 w-[3px] bg-white pointer-events-none z-50"
                style={{ left: `${(getCurrentRgb().g / 255) * 100}%`, transform: 'translateX(-50%)' }} />
            </div>
            <div ref={valueRef} className="relative w-full h-[80px] cursor-pointer" style={{ background: 'linear-gradient(to right, #000000, #0000ff)' }}
              onMouseDown={() => setIsDraggingValue(true)}>
              <div className="absolute top-0 bottom-0 w-[3px] bg-white pointer-events-none z-50"
                style={{ left: `${(getCurrentRgb().b / 255) * 100}%`, transform: 'translateX(-50%)' }} />
            </div>
          </div>
        ) : (
          <div ref={paletteRef} className="relative w-[260px] h-[260px] overflow-visible"
            onMouseDown={(e) => { setIsDraggingPalette(true); updatePalettePosition(e); }}>
            <div className="absolute inset-0" style={{ background: `linear-gradient(to right, hsl(${tempHsv.h}, 100%, 100%), hsl(${tempHsv.h}, 100%, 50%))` }} />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, hsl(0, 0%, 0%), transparent)' }} />
            <div className="absolute w-[8px] h-[8px] border-[2px] border-white pointer-events-none z-50"
              style={{ left: `${tempHsv.s}%`, top: `${100 - tempHsv.v}%`, transform: 'translate(-50%, -50%)' }} />
          </div>
        )}

        {/* 2~4. HSV ?�라?�더 */}
        {colorFormat !== 'rgb' && (
          <>
            <div ref={hueRef} className="relative w-[260px] h-[24px]"
              style={{ background: 'linear-gradient(to right, hsl(0,100%,50%) 0%, hsl(60,100%,50%) 16.67%, hsl(120,100%,50%) 33.33%, hsl(180,100%,50%) 50%, hsl(240,100%,50%) 66.67%, hsl(300,100%,50%) 83.33%, hsl(360,100%,50%) 100%)' }}
              onMouseDown={(e) => { setIsDraggingHue(true); updateHuePosition(e); }}>
              <div className="absolute w-[3px] h-[24px] bg-white pointer-events-none z-50"
                style={{ left: `${(tempHsv.h / 360) * 100}%`, transform: 'translateX(-50%)' }} />
            </div>
            <div ref={saturationRef} className="relative w-[260px] h-[24px]"
              style={{ background: `linear-gradient(to right, hsl(${tempHsv.h}, 0%, 50%), hsl(${tempHsv.h}, 100%, 50%))` }}
              onMouseDown={(e) => { setIsDraggingSaturation(true); updateSaturationPosition(e); }}>
              <div className="absolute w-[3px] h-[24px] bg-white pointer-events-none z-50"
                style={{ left: `${tempHsv.s}%`, transform: 'translateX(-50%)' }} />
            </div>
            <div ref={valueRef} className="relative w-[260px] h-[24px]"
              style={{ background: `linear-gradient(to right, hsl(${tempHsv.h}, ${tempHsv.s}%, 0%), hsl(${tempHsv.h}, ${tempHsv.s}%, 100%))` }}
              onMouseDown={(e) => { setIsDraggingValue(true); updateValuePosition(e); }}>
              <div className="absolute w-[3px] h-[24px] bg-white pointer-events-none z-50"
                style={{ left: `${tempHsv.v}%`, transform: 'translateX(-50%)' }} />
            </div>
          </>
        )}

        {/* 5. 컬러 박스 + ?�맷 ?�롭?�운 */}
        <div className="w-[260px] flex gap-[20px] items-center justify-center p-[20px]">
          <div className="shrink-0 size-[80px]" style={{
            backgroundColor: currentColor,
            border: currentColor.toLowerCase() === '#ffffff' ? '1px solid #dddddd' : 'none'
          }} />
          <div className="flex flex-[1_0_0] flex-row items-center self-stretch">
            <div className="flex flex-[1_0_0] flex-col gap-[10px] h-full items-center min-h-px min-w-px relative overflow-visible">
              <div className="relative dropdown-container">
                <div
                  className="bg-white border border-[#b1b6bf] border-solid flex gap-[4px] h-[30px] items-center overflow-clip p-[8px] relative shadow-[0px_1px_2px_0px_rgba(5,32,81,0.05)] w-[120px] cursor-pointer"
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                >
                  <span className="flex-[1_0_0] font-medium text-[#010814] text-[14px]">{colorFormat.toUpperCase()}</span>
                  <svg width="10" height="6" viewBox="0 0 10 6" fill="none" className="shrink-0 ml-1">
                    <path d="M1 1L5 5L9 1" stroke="#888" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
                {isDropdownOpen && (
                  <div className="absolute top-full left-0 w-[120px] bg-white border border-[#b1b6bf] border-t-0 shadow-[0px_1px_2px_0px_rgba(5,32,81,0.05)] z-50">
                    {(['hex', 'rgb', 'hsv'] as const).map((fmt) => (
                      <div key={fmt} className="p-[8px] hover:bg-gray-100 cursor-pointer font-medium text-[#010814] text-[14px]"
                        onClick={() => { setColorFormat(fmt); setIsDropdownOpen(false); }}>
                        {fmt.toUpperCase()}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className={`bg-[#e6e7ea] flex items-center justify-center overflow-clip px-[4px] relative w-[120px] gap-0 mt-[4px] ${colorFormat === 'hex' ? 'h-[36px]' : 'h-[28px]'}`}>
                {colorFormat === 'hex' && <span className="font-medium text-[14px] text-[#354259] ml-[4px] mr-[-2px]">#</span>}
                <input
                  type="text"
                  value={isEditing ? inputValue : getDisplayValue()}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (colorFormat === 'hex' && /^[0-9A-Fa-f]*$/.test(value) && value.length <= 6) setInputValue(value);
                    else if (colorFormat !== 'hex') setInputValue(value);
                  }}
                  onFocus={() => { setIsEditing(true); setInputValue(getDisplayValue()); }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const value = inputValue.trim();
                      if (colorFormat === 'hex' && /^[0-9A-Fa-f]{6}$/i.test(value)) {
                        const hsl = hexToHSL('#' + value);
                        setTempHsv(hslToHSV(hsl.h, hsl.s, hsl.l));
                      } else if (colorFormat === 'rgb') {
                        const match = value.match(/^R?\s*(\d{1,3})\s+G?\s*(\d{1,3})\s+B?\s*(\d{1,3})$/i);
                        if (match) {
                          const [, rr, gg, bb] = match.map(Number);
                          if (rr <= 255 && gg <= 255 && bb <= 255) {
                            const hsl = rgbToHsl(rr, gg, bb);
                            setTempHsv(hslToHSV(hsl.h, hsl.s, hsl.l));
                          }
                        }
                      } else if (colorFormat === 'hsv') {
                        const match = value.match(/^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})$/);
                        if (match) {
                          const [, hh, ss, vv] = match.map(Number);
                          if (hh <= 360 && ss <= 100 && vv <= 100) setTempHsv({ h: hh, s: ss, v: vv });
                        }
                      }
                      setIsEditing(false);
                      e.currentTarget.blur();
                    }
                  }}
                  onBlur={() => setIsEditing(false)}
                  className="bg-transparent text-center font-medium text-[14px] text-[#354259] border-none outline-none w-full"
                  placeholder={colorFormat === 'hex' ? 'FFFFFF' : ''}
                />
              </div>
            </div>
          </div>
        </div>

        {/* 채널 입력창 (RGB / HSV 모드) */}
        {channelFields && (
          <div className="flex px-[20px] pb-[16px] gap-[8px]">
            {channelFields.map(({ label, value, max, onChange }) => (
              <div key={label} className="flex-1 flex flex-col items-center gap-[4px]">
                <span className="text-[11px] font-medium text-[#888]">{label}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={value}
                  onChange={(e) => {
                    const v = parseInt(e.target.value);
                    if (!isNaN(v)) onChange(Math.max(0, Math.min(max, v)));
                  }}
                  title={label}
                  className="w-full text-center text-[11px] font-medium bg-[#f0f0f0] outline-none h-[18px] p-0 leading-[18px]"
                />
              </div>
            ))}
          </div>
        )}

        {/* 취소 / 저장 버튼 */}
        <div className="flex w-[260px]">
          <button type="button" onClick={handleCancel}
            className="w-[130px] h-[50px] hover:bg-gray-700 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 text-white text-sm font-medium"
            style={{ backgroundColor: '#777' }}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M5 5L15 15M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
            Cancel
          </button>
          <button type="button" onClick={handleSave}
            className="w-[130px] h-[50px] hover:bg-gray-700 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 text-white text-sm font-medium"
            style={{ backgroundColor: '#999' }}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M4 10L8.5 14.5L16 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
