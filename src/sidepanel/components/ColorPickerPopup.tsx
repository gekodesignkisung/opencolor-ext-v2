import React, { useEffect, useRef } from 'react';
import { HexColorPicker } from 'react-colorful';

interface Props {
  color: string;
  onChange: (hex: string) => void;
  onClose: () => void;
}

export default function ColorPickerPopup({ color, onChange, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  return (
    <div
      ref={ref}
      onClick={(e) => e.stopPropagation()}
      className="absolute z-50 left-0 mt-1 p-2 bg-neutral-900 border border-neutral-700 rounded-xl shadow-2xl"
    >
      <HexColorPicker color={color} onChange={onChange} />
      <div className="mt-2 text-center text-xs text-neutral-400 font-mono uppercase">{color}</div>
    </div>
  );
}
