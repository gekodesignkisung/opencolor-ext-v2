import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useColorStore } from '../store/colorStore';
import { t } from '../../i18n';

interface Props {
  color: string;
  onChange: (hex: string) => void;
  onClose: () => void;
  onCancel: () => void;
}

// ── HSV helpers ──────────────────────────────────────────────────────────────
function hexToHsv(hex: string): [number, number, number] {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return [0, 0, 50];
  const r = parseInt(hex.slice(1,3),16)/255;
  const g = parseInt(hex.slice(3,5),16)/255;
  const b = parseInt(hex.slice(5,7),16)/255;
  const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max===r) h = ((g-b)/d + (g<b?6:0))/6;
    else if (max===g) h = ((b-r)/d+2)/6;
    else h = ((r-g)/d+4)/6;
  }
  return [Math.round(h*360), max===0?0:Math.round(d/max*100), Math.round(max*100)];
}

function hsvToHex(h: number, s: number, v: number): string {
  h%=360; s/=100; v/=100;
  const c=v*s, x=c*(1-Math.abs(((h/60)%2)-1)), m=v-c;
  let r=0,g=0,b=0;
  if(h<60){r=c;g=x;}else if(h<120){r=x;g=c;}else if(h<180){g=c;b=x;}
  else if(h<240){g=x;b=c;}else if(h<300){r=x;b=c;}else{r=c;b=x;}
  return '#'+[r+m,g+m,b+m].map(n=>Math.round(n*255).toString(16).padStart(2,'0')).join('');
}

function hsvToRgb(h: number, s: number, v: number): [number,number,number] {
  h%=360; s/=100; v/=100;
  const c=v*s, x=c*(1-Math.abs(((h/60)%2)-1)), m=v-c;
  let r=0,g=0,b=0;
  if(h<60){r=c;g=x;}else if(h<120){r=x;g=c;}else if(h<180){g=c;b=x;}
  else if(h<240){g=x;b=c;}else if(h<300){r=x;b=c;}else{r=c;b=x;}
  return [Math.round((r+m)*255),Math.round((g+m)*255),Math.round((b+m)*255)];
}

type ColorFmt = 'hex' | 'rgb' | 'hsv';

export default function ColorPickerPopup({ color, onChange, onClose, onCancel }: Props) {
  const { language } = useColorStore();
  const [pH, setPH] = useState<number>(() => hexToHsv(color)[0]);
  const [pS, setPS] = useState<number>(() => hexToHsv(color)[1]);
  const [pV, setPV] = useState<number>(() => hexToHsv(color)[2]);
  const [colorFmt, setColorFmt] = useState<ColorFmt>('hex');
  const [fmtOpen, setFmtOpen] = useState(false);
  const [valInput, setValInput] = useState(color.slice(1).toUpperCase());
  const [rgbVals, setRgbVals] = useState<[string, string, string]>(() => {
    const [r, g, b] = hsvToRgb(...hexToHsv(color));
    return [String(r), String(g), String(b)];
  });
  const [hsvVals, setHsvVals] = useState<[string, string, string]>(() => {
    const [h, s, v] = hexToHsv(color);
    return [String(h), String(s), String(v)];
  });

  const palRef  = useRef<HTMLDivElement>(null);
  const hueRef  = useRef<HTMLDivElement>(null);
  const satRef  = useRef<HTMLDivElement>(null);
  const valRef  = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<'pal'|'hue'|'sat'|'val'|null>(null);
  const prevHexRef = useRef(color);

  const currentHex = hsvToHex(pH, pS, pV);

  // Sync val input when format or HSV changes
  useEffect(() => {
    if (colorFmt === 'hex') {
      setValInput(currentHex.slice(1).toUpperCase());
    } else if (colorFmt === 'rgb') {
      const [r, g, b] = hsvToRgb(pH, pS, pV);
      setRgbVals([String(r), String(g), String(b)]);
    } else if (colorFmt === 'hsv') {
      setHsvVals([String(pH), String(pS), String(pV)]);
    }
  }, [pH, pS, pV, colorFmt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fire onChange on every HSV change
  useEffect(() => {
    if (currentHex !== prevHexRef.current) {
      prevHexRef.current = currentHex;
      onChange(currentHex);
    }
  }, [currentHex, onChange]);

  // Drag move handlers
  const handlePalMove = useCallback((e: MouseEvent) => {
    if (!palRef.current) return;
    const r = palRef.current.getBoundingClientRect();
    setPS(Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 100));
    setPV(Math.round(Math.max(0, Math.min(1 - (e.clientY - r.top) / r.height, 1)) * 100));
  }, []);
  const handleHueMove = useCallback((e: MouseEvent) => {
    if (!hueRef.current) return;
    const r = hueRef.current.getBoundingClientRect();
    setPH(Math.min(360, Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 360)));
  }, []);
  const handleSatMove = useCallback((e: MouseEvent) => {
    if (!satRef.current) return;
    const r = satRef.current.getBoundingClientRect();
    setPS(Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 100));
  }, []);
  const handleValMove = useCallback((e: MouseEvent) => {
    if (!valRef.current) return;
    const r = valRef.current.getBoundingClientRect();
    setPV(Math.round(Math.max(0, Math.min((e.clientX - r.left) / r.width, 1)) * 100));
  }, []);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (dragRef.current === 'pal') handlePalMove(e);
      else if (dragRef.current === 'hue') handleHueMove(e);
      else if (dragRef.current === 'sat') handleSatMove(e);
      else if (dragRef.current === 'val') handleValMove(e);
    };
    const onUp = () => { dragRef.current = null; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [handlePalMove, handleHueMove, handleSatMove, handleValMove]);

  // Outside click → cancel
  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        onCancel();
      }
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [onCancel]);

  function handleValInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    const v = valInput.trim();
    if (colorFmt === 'hex' && /^[0-9a-fA-F]{6}$/.test(v)) {
      const [h,s,vv] = hexToHsv('#'+v); setPH(h); setPS(s); setPV(vv);
    }
  }

  function handleHsvChange(ch: 0 | 1 | 2, raw: string) {
    const cleaned = raw.replace(/\D/g, '').slice(0, 3);
    const next: [string, string, string] = [...hsvVals] as [string, string, string];
    next[ch] = cleaned;
    setHsvVals(next);
    const h = Math.min(360, parseInt(next[0] || '0', 10));
    const s = Math.min(100, parseInt(next[1] || '0', 10));
    const v = Math.min(100, parseInt(next[2] || '0', 10));
    setPH(h); setPS(s); setPV(v);
  }

  function handleRgbChange(ch: 0 | 1 | 2, raw: string) {
    // Allow typing: only digits, max 3 chars
    const cleaned = raw.replace(/\D/g, '').slice(0, 3);
    const next: [string, string, string] = [...rgbVals] as [string, string, string];
    next[ch] = cleaned;
    setRgbVals(next);
    const r = Math.min(255, parseInt(next[0] || '0', 10));
    const g = Math.min(255, parseInt(next[1] || '0', 10));
    const b = Math.min(255, parseInt(next[2] || '0', 10));
    const hex = '#' + [r, g, b].map(n => n.toString(16).padStart(2, '0')).join('');
    const [h, s, vv] = hexToHsv(hex);
    setPH(h); setPS(s); setPV(vv);
  }

  // Gradient values
  const palSatBg    = `linear-gradient(to right, hsl(${pH},100%,100%), hsl(${pH},100%,50%))`;
  const satSlBg     = `linear-gradient(to right, hsl(${pH},0%,50%), hsl(${pH},100%,50%))`;
  const valSlBg     = `linear-gradient(to right, hsl(${pH},${pS}%,0%), hsl(${pH},${pS}%,100%))`;
  const hueGradient = 'linear-gradient(to right,hsl(0,100%,50%) 0%,hsl(60,100%,50%) 16.67%,hsl(120,100%,50%) 33.33%,hsl(180,100%,50%) 50%,hsl(240,100%,50%) 66.67%,hsl(300,100%,50%) 83.33%,hsl(360,100%,50%) 100%)';

  const sliderThumb: React.CSSProperties = {
    position: 'absolute', top: 0, width: 3, height: 24,
    background: '#fff', pointerEvents: 'none', transform: 'translateX(-50%)',
  };

  return (
    <div
      ref={wrapRef}
      onClick={e => e.stopPropagation()}
      className="absolute z-50 left-0 mt-1"
      style={{ width: 260, background: '#fff', boxShadow: '0 10px 40px rgba(0,0,0,0.35)', userSelect: 'none' }}
    >
      {/* Palette (Saturation + Value) */}
      <div
        ref={palRef}
        onMouseDown={e => { dragRef.current = 'pal'; handlePalMove(e.nativeEvent); e.stopPropagation(); }}
        style={{ position: 'relative', width: 260, height: 260, cursor: 'crosshair', overflow: 'hidden' }}
      >
        <div style={{ position: 'absolute', inset: 0, background: palSatBg }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top,#000,transparent)' }} />
        <div style={{
          position: 'absolute', width: 8, height: 8,
          // always fill with current color and choose a border that contrasts
          background: currentHex,
          border: `2px solid ${(() => {
            const c = currentHex.replace('#','');
            if (c.length !== 6) return '#fff';
            const r = parseInt(c.slice(0,2),16);
            const g = parseInt(c.slice(2,4),16);
            const b = parseInt(c.slice(4,6),16);
            // light if average > 200
            return (r + g + b) / 3 > 200 ? '#000' : '#fff';
          })()}`,
          boxShadow: '0 0 0 1px rgba(0,0,0,0.3)',
          pointerEvents: 'none', transform: 'translate(-50%,-50%)',
          left: pS + '%', top: (100 - pV) + '%',
        }} />
      </div>

      {/* Hue slider */}
      <div
        ref={hueRef}
        onMouseDown={e => { dragRef.current = 'hue'; handleHueMove(e.nativeEvent); e.stopPropagation(); }}
        style={{ position: 'relative', width: 260, height: 24, cursor: 'pointer', background: hueGradient }}
      >
        <div style={{ ...sliderThumb, left: (pH / 360 * 100) + '%' }} />
      </div>

      {/* Saturation slider */}
      <div
        ref={satRef}
        onMouseDown={e => { dragRef.current = 'sat'; handleSatMove(e.nativeEvent); e.stopPropagation(); }}
        style={{ position: 'relative', width: 260, height: 24, cursor: 'pointer', background: satSlBg }}
      >
        <div style={{ ...sliderThumb, left: pS + '%' }} />
      </div>

      {/* Value slider */}
      <div
        ref={valRef}
        onMouseDown={e => { dragRef.current = 'val'; handleValMove(e.nativeEvent); e.stopPropagation(); }}
        style={{ position: 'relative', width: 260, height: 24, cursor: 'pointer', background: valSlBg }}
      >
        <div style={{ ...sliderThumb, left: pV + '%' }} />
      </div>

      {/* Preview row */}
      <div style={{ display: 'flex', gap: 20, alignItems: 'center', padding: 20 }}>
        {/* Swatch */}
        <div style={{
          width: 80, height: 80, flexShrink: 0, background: currentHex,
          border: currentHex.toLowerCase() === '#ffffff' ? '1px solid #ddd' : 'none',
        }} />

        {/* Format selector + input */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          {/* Dropdown */}
          <div style={{ position: 'relative', width: 120 }}>
            <div
              onClick={e => { e.stopPropagation(); setFmtOpen(v => !v); }}
              style={{
                background: '#fff', border: '1px solid #b1b6bf',
                display: 'flex', alignItems: 'center', height: 30,
                padding: '0 8px', width: 120, cursor: 'pointer',
                font: '500 14px/1 system-ui,sans-serif', color: '#010814',
                boxShadow: '0 1px 2px rgba(5,32,81,0.05)', gap: 4,
              }}
            >
              <span style={{ flex: 1 }}>{colorFmt.toUpperCase()}</span>
              <svg width="10" height="6" viewBox="0 0 10 6" fill="none">
                <path d="M1 1L5 5L9 1" stroke="#888" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            {fmtOpen && (
              <div style={{
                position: 'absolute', top: '100%', left: 0, width: 120,
                background: '#fff', border: '1px solid #b1b6bf', borderTop: 'none',
                boxShadow: '0 1px 2px rgba(5,32,81,0.05)', zIndex: 99,
              }}>
                {(['hex','rgb','hsv'] as ColorFmt[]).map(f => (
                  <div
                    key={f}
                    onClick={e => { e.stopPropagation(); setColorFmt(f); setFmtOpen(false); }}
                    onMouseEnter={e => (e.currentTarget.style.background = '#f3f4f6')}
                    onMouseLeave={e => (e.currentTarget.style.background = '')}
                    style={{ padding: 8, font: '500 14px/1 system-ui,sans-serif', color: '#010814', cursor: 'pointer' }}
                  >
                    {f.toUpperCase()}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Value input */}
          {colorFmt === 'rgb' ? (
            <div style={{ display: 'flex', gap: 4, marginTop: 10 }}>
              {(['R','G','B'] as const).map((label, i) => (
                <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                  <input
                    value={rgbVals[i]}
                    onChange={e => handleRgbChange(i as 0|1|2, e.target.value)}
                    onFocus={e => e.target.select()}
                    onClick={e => e.stopPropagation()}
                    type="text"
                    inputMode="numeric"
                    style={{
                      width: 34, height: 32, textAlign: 'center',
                      background: '#e6e7ea', border: 'none', outline: 'none',
                      font: '500 13px/1 system-ui,sans-serif', color: '#354259',
                    }}
                  />
                  <span style={{ font: '500 11px/1 system-ui,sans-serif', color: '#888' }}>{label}</span>
                </div>
              ))}
            </div>
          ) : colorFmt === 'hsv' ? (
            <div style={{ display: 'flex', gap: 4, marginTop: 10 }}>
              {(['H','S','V'] as const).map((label, i) => (
                <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                  <input
                    value={hsvVals[i]}
                    onChange={e => handleHsvChange(i as 0|1|2, e.target.value)}
                    onFocus={e => e.target.select()}
                    onClick={e => e.stopPropagation()}
                    type="text"
                    inputMode="numeric"
                    style={{
                      width: 34, height: 32, textAlign: 'center',
                      background: '#e6e7ea', border: 'none', outline: 'none',
                      font: '500 13px/1 system-ui,sans-serif', color: '#354259',
                    }}
                  />
                  <span style={{ font: '500 11px/1 system-ui,sans-serif', color: '#888' }}>{label}</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{
              background: '#e6e7ea', display: 'flex', alignItems: 'center',
              width: 120, height: 32, padding: '0 4px', marginTop: 10,
            }}>
              {colorFmt === 'hex' && (
                <span style={{ font: '500 14px/1 system-ui,sans-serif', color: '#354259', marginLeft: 4, marginRight: -2, flexShrink: 0 }}>#</span>
              )}
              <input
                value={valInput}
                onChange={e => setValInput(e.target.value)}
                onKeyDown={handleValInputKeyDown}
                onClick={e => e.stopPropagation()}
                type="text"
                maxLength={9}
                style={{
                  background: 'transparent', textAlign: 'center',
                  font: '500 14px/1 system-ui,sans-serif', color: '#354259',
                  border: 'none', outline: 'none', width: '100%',
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Cancel / OK buttons */}
      <div style={{ display: 'flex', width: 260 }}>
        <button
          type="button"
          onClick={onCancel}
          onMouseEnter={e => { const img = e.currentTarget.querySelector('img') as HTMLImageElement; if (img) img.style.transform = 'scale(1.2)'; }}
          onMouseLeave={e => { const img = e.currentTarget.querySelector('img') as HTMLImageElement; if (img) img.style.transform = ''; }}
          style={{ flex: 1, height: 50, border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#777' }}
        >
          <img src="icon-picker-cancel.svg" width={40} height={40} alt={t(language,'cancel')} style={{ transition: 'transform 0.15s ease' }} />
        </button>
        <button
          type="button"
          onClick={onClose}
          onMouseEnter={e => { const img = e.currentTarget.querySelector('img') as HTMLImageElement; if (img) img.style.transform = 'scale(1.2)'; }}
          onMouseLeave={e => { const img = e.currentTarget.querySelector('img') as HTMLImageElement; if (img) img.style.transform = ''; }}
          style={{ flex: 1, height: 50, border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#999' }}
        >
          <img src="icon-picker-ok.svg" width={40} height={40} alt={t(language,'ok')} style={{ transition: 'transform 0.15s ease' }} />
        </button>
      </div>
    </div>
  );
}
