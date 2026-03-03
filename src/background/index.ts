import type { MessageToContent } from '../shared/messages';

// Extension 아이콘 클릭 시 Side Panel 열기
chrome.action.onClicked.addListener((tab) => {
  if (tab.id) {
    chrome.sidePanel.open({ tabId: tab.id });
  }
});

// Side Panel이 닫힐 때 pick mode 자동 해제
// Side Panel은 마운트 시 'sidepanel' 포트를 연결하고, 닫힐 때 Chrome이 자동으로 포트를 끊음
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'sidepanel') return;
  port.onDisconnect.addListener(async () => {
    try {
      // 마지막으로 라우팅했던 탭에 DISABLE_PICK_MODE 전송
      const { ocLastTabId } = await chrome.storage.session.get('ocLastTabId') as { ocLastTabId?: number };
      if (ocLastTabId) {
        chrome.tabs.sendMessage(ocLastTabId, { type: 'DISABLE_PICK_MODE' }).catch(() => {});
      }
    } catch {}
  });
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

// 메시지 라우팅:
//   Content Script → (sender.tab 있음) → Background가 Side Panel로 포워딩
//   Side Panel     → (sender.tab 없음) → Background가 Content Script로 전달
chrome.runtime.onMessage.addListener(
  (message: MessageToContent, sender, sendResponse) => {
    if (sender.tab) {
      // content script → background 직접 메시지
      if ((message as any).type === 'FETCH_STYLESHEET') {
        // CORS 없이 외부 stylesheet fetch (background service worker는 CORS 제한 없음)
        fetch((message as any).url as string, { cache: 'default' })
          .then((r) => (r.ok ? r.text() : ''))
          .catch(() => '')
          .then((text) => sendResponse({ text }));
        return true; // async response
      }
      // 그 외 content script 메시지 (storage.session으로 처리) — 무시
      sendResponse(null);
      return true;
    }
    (async () => {
      // 활성 탭 조회
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];

      if (!tab?.id) {
        sendResponse(null);
        return;
      }

      // 탭 새로고침 요청은 content script 전달 없이 바로 처리
      if ((message as any).type === 'RELOAD_TAB') {
        chrome.tabs.reload(tab.id);
        sendResponse({ ok: true });
        return;
      }

      // chrome:// 페이지 → 지정 URL로 이동 후 로딩 완료까지 대기
      if ((message as any).type === 'NAVIGATE_AND_WAIT') {
        const targetUrl = (message as any).url as string;
        const tabId = tab.id;
        await chrome.tabs.update(tabId, { url: targetUrl });
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(resolve, 15000);
          function listener(updatedTabId: number, info: chrome.tabs.TabChangeInfo) {
            if (updatedTabId === tabId && info.status === 'complete') {
              clearTimeout(timeout);
              chrome.tabs.onUpdated.removeListener(listener);
              resolve();
            }
          }
          chrome.tabs.onUpdated.addListener(listener);
        });
        sendResponse({ ok: true });
        return;
      }

      // 마지막으로 서비스한 탭 ID 저장 (side panel 닫힘 감지 시 pick mode 해제용)
      chrome.storage.session.set({ ocLastTabId: tab.id }).catch(() => {});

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
