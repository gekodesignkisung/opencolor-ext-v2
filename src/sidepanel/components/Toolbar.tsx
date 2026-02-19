import React from 'react';
import { useColorStore } from '../store/colorStore';

function sendToContent(message: object) {
  chrome.runtime.sendMessage(message);
}

export default function Toolbar({ onExtract }: { onExtract: () => void }) {
  const { mode, setMode } = useColorStore();
  const isPick = mode === 'pick';

  function togglePickMode() {
    if (isPick) {
      setMode('view');
      sendToContent({ type: 'DISABLE_PICK_MODE' });
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
    } else {
      setMode('pick');
      sendToContent({ type: 'ENABLE_PICK_MODE' });
      sendToContent({ type: 'CLEAR_HIGHLIGHT' });
    }
  }

  return (
    <div className="flex items-center gap-2 px-3 py-2 border-b border-neutral-800">
      {/* 추출 버튼 */}
      <button
        type="button"
        onClick={onExtract}
        title="색상 다시 추출"
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white text-xs font-medium transition-colors"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M23 4v6h-6M1 20v-6h6" />
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
        </svg>
        Scan Colors
      </button>

      <div className="w-px h-4 bg-neutral-700" />

      {/* 요소 선택 모드 */}
      <button
        type="button"
        onClick={togglePickMode}
        title="선택 모드: 페이지 요소 클릭 시 해당 색상 표시"
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
          isPick
            ? 'bg-indigo-500 text-white'
            : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white'
        }`}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M12 2L8 8H4l4 4-2 6 6-4 6 4-2-6 4-4h-4z" />
        </svg>
        Select object
      </button>
    </div>
  );
}
