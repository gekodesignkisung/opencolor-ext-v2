import type { MessageToContent } from '../shared/messages';

// Extension 아이콘 클릭 시 Side Panel 열기
chrome.action.onClicked.addListener((tab) => {
  if (tab.id) {
    chrome.sidePanel.open({ tabId: tab.id });
  }
});

// Content Script가 탭에 주입되어 있는지 확인 후, 없으면 주입
async function ensureContentScript(tabId: number): Promise<boolean> {
  try {
    // ping으로 content script 존재 확인
    await chrome.tabs.sendMessage(tabId, { type: 'PING' });
    return true;
  } catch {
    // content script 없음 → 직접 주입
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['content.js'],
      });
      // 주입 후 초기화 대기
      await new Promise((r) => setTimeout(r, 300));
      return true;
    } catch {
      return false; // chrome://, chrome-extension:// 등 접근 불가 페이지
    }
  }
}

// Side Panel에서 오는 메시지를 현재 탭의 Content Script로 전달
chrome.runtime.onMessage.addListener(
  (message: MessageToContent, _sender, sendResponse) => {
    (async () => {
      // 활성 탭 조회
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];

      if (!tab?.id) {
        sendResponse(null);
        return;
      }

      // content script 확인/주입
      const ready = await ensureContentScript(tab.id);
      if (!ready) {
        sendResponse({ error: 'unsupported_page' });
        return;
      }

      // 메시지 전달
      chrome.tabs.sendMessage(tab.id, message, (response) => {
        if (chrome.runtime.lastError) {
          sendResponse({ error: chrome.runtime.lastError.message });
          return;
        }
        sendResponse(response);
      });
    })();

    return true; // async response
  }
);
