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
/*!*********************************!*\
  !*** ./src/background/index.ts ***!
  \*********************************/
__webpack_require__.r(__webpack_exports__);
// Extension 아이콘 클릭 시 Side Panel 열기
chrome.action.onClicked.addListener(tab => {
  if (tab.id) {
    chrome.sidePanel.open({
      tabId: tab.id
    });
  }
});

// Side Panel이 닫힐 때 pick mode 자동 해제
// Side Panel은 마운트 시 'sidepanel' 포트를 연결하고, 닫힐 때 Chrome이 자동으로 포트를 끊음
chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'sidepanel') return;
  port.onDisconnect.addListener(async () => {
    try {
      // 마지막으로 라우팅했던 탭에 DISABLE_PICK_MODE 전송
      const {
        ocLastTabId
      } = await chrome.storage.session.get('ocLastTabId');
      if (ocLastTabId) {
        chrome.tabs.sendMessage(ocLastTabId, {
          type: 'DISABLE_PICK_MODE'
        }).catch(() => {});
      }
    } catch {}
  });
});

// Content Script가 탭에 주입되어 있는지 확인 후, 없으면 주입
async function ensureContentScript(tabId) {
  try {
    // ping으로 content script 존재 확인
    await chrome.tabs.sendMessage(tabId, {
      type: 'PING'
    });
    return true;
  } catch {
    // content script 없음 → 직접 주입
    try {
      await chrome.scripting.executeScript({
        target: {
          tabId
        },
        files: ['content.js']
      });
      // 주입 후 초기화 대기
      await new Promise(r => setTimeout(r, 300));
      return true;
    } catch {
      return false; // chrome://, chrome-extension:// 등 접근 불가 페이지
    }
  }
}

// 메시지 라우팅:
//   Content Script → (sender.tab 있음) → Background가 Side Panel로 포워딩
//   Side Panel     → (sender.tab 없음) → Background가 Content Script로 전달
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.tab) {
    // content script 발신 메시지 (ELEMENT_PICKED 등) — storage.session으로 처리하므로 여기서는 무시
    sendResponse(null);
    return true;
  }
  (async () => {
    // 활성 탭 조회
    const tabs = await chrome.tabs.query({
      active: true,
      currentWindow: true
    });
    const tab = tabs[0];
    if (!tab?.id) {
      sendResponse(null);
      return;
    }

    // 탭 새로고침 요청은 content script 전달 없이 바로 처리
    if (message.type === 'RELOAD_TAB') {
      chrome.tabs.reload(tab.id);
      sendResponse({
        ok: true
      });
      return;
    }

    // 마지막으로 서비스한 탭 ID 저장 (side panel 닫힘 감지 시 pick mode 해제용)
    chrome.storage.session.set({
      ocLastTabId: tab.id
    }).catch(() => {});

    // content script 확인/주입
    const ready = await ensureContentScript(tab.id);
    if (!ready) {
      sendResponse({
        error: 'unsupported_page'
      });
      return;
    }

    // 메시지 전달
    chrome.tabs.sendMessage(tab.id, message, response => {
      if (chrome.runtime.lastError) {
        sendResponse({
          error: chrome.runtime.lastError.message
        });
        return;
      }
      sendResponse(response);
    });
  })();
  return true; // async response
});

/******/ })()
;
//# sourceMappingURL=data:application/json;charset=utf-8;base64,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Q0FBQ21CLE1BQU0sQ0FBQ2pDLEdBQUcsQ0FBQ0MsRUFBRSxDQUFDO01BQzFCNEIsWUFBWSxDQUFDO1FBQUVLLEVBQUUsRUFBRTtNQUFLLENBQUMsQ0FBQztNQUMxQjtJQUNGOztJQUVBO0lBQ0F0QyxNQUFNLENBQUNlLE9BQU8sQ0FBQ0MsT0FBTyxDQUFDdUIsR0FBRyxDQUFDO01BQUV6QixXQUFXLEVBQUVWLEdBQUcsQ0FBQ0M7SUFBRyxDQUFDLENBQUMsQ0FBQ2dCLEtBQUssQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDOztJQUVuRTtJQUNBLE1BQU1tQixLQUFLLEdBQUcsTUFBTWxCLG1CQUFtQixDQUFDbEIsR0FBRyxDQUFDQyxFQUFFLENBQUM7SUFDL0MsSUFBSSxDQUFDbUMsS0FBSyxFQUFFO01BQ1ZQLFlBQVksQ0FBQztRQUFFUSxLQUFLLEVBQUU7TUFBbUIsQ0FBQyxDQUFDO01BQzNDO0lBQ0Y7O0lBRUE7SUFDQXpDLE1BQU0sQ0FBQ2tCLElBQUksQ0FBQ0MsV0FBVyxDQUFDZixHQUFHLENBQUNDLEVBQUUsRUFBRTBCLE9BQU8sRUFBR1csUUFBUSxJQUFLO01BQ3JELElBQUkxQyxNQUFNLENBQUNTLE9BQU8sQ0FBQ2tDLFNBQVMsRUFBRTtRQUM1QlYsWUFBWSxDQUFDO1VBQUVRLEtBQUssRUFBRXpDLE1BQU0sQ0FBQ1MsT0FBTyxDQUFDa0MsU0FBUyxDQUFDWjtRQUFRLENBQUMsQ0FBQztRQUN6RDtNQUNGO01BQ0FFLFlBQVksQ0FBQ1MsUUFBUSxDQUFDO0lBQ3hCLENBQUMsQ0FBQztFQUNKLENBQUMsRUFBRSxDQUFDO0VBRUosT0FBTyxJQUFJLENBQUMsQ0FBQztBQUNmLENBQ0YsQ0FBQyIsInNvdXJjZXMiOlsid2VicGFjazovL29wZW5jb2xvci1leHQvd2VicGFjay9ib290c3RyYXAiLCJ3ZWJwYWNrOi8vb3BlbmNvbG9yLWV4dC93ZWJwYWNrL3J1bnRpbWUvbWFrZSBuYW1lc3BhY2Ugb2JqZWN0Iiwid2VicGFjazovL29wZW5jb2xvci1leHQvLi9zcmMvYmFja2dyb3VuZC9pbmRleC50cyJdLCJzb3VyY2VzQ29udGVudCI6WyIvLyBUaGUgcmVxdWlyZSBzY29wZVxudmFyIF9fd2VicGFja19yZXF1aXJlX18gPSB7fTtcblxuIiwiLy8gZGVmaW5lIF9fZXNNb2R1bGUgb24gZXhwb3J0c1xuX193ZWJwYWNrX3JlcXVpcmVfXy5yID0gKGV4cG9ydHMpID0+IHtcblx0aWYodHlwZW9mIFN5bWJvbCAhPT0gJ3VuZGVmaW5lZCcgJiYgU3ltYm9sLnRvU3RyaW5nVGFnKSB7XG5cdFx0T2JqZWN0LmRlZmluZVByb3BlcnR5KGV4cG9ydHMsIFN5bWJvbC50b1N0cmluZ1RhZywgeyB2YWx1ZTogJ01vZHVsZScgfSk7XG5cdH1cblx0T2JqZWN0LmRlZmluZVByb3BlcnR5KGV4cG9ydHMsICdfX2VzTW9kdWxlJywgeyB2YWx1ZTogdHJ1ZSB9KTtcbn07IiwiaW1wb3J0IHR5cGUgeyBNZXNzYWdlVG9Db250ZW50IH0gZnJvbSAnLi4vc2hhcmVkL21lc3NhZ2VzJztcclxuXHJcbi8vIEV4dGVuc2lvbiDslYTsnbTsvZgg7YG066atIOyLnCBTaWRlIFBhbmVsIOyXtOq4sFxyXG5jaHJvbWUuYWN0aW9uLm9uQ2xpY2tlZC5hZGRMaXN0ZW5lcigodGFiKSA9PiB7XHJcbiAgaWYgKHRhYi5pZCkge1xyXG4gICAgY2hyb21lLnNpZGVQYW5lbC5vcGVuKHsgdGFiSWQ6IHRhYi5pZCB9KTtcclxuICB9XHJcbn0pO1xyXG5cclxuLy8gU2lkZSBQYW5lbOydtCDri6vtnpAg65WMIHBpY2sgbW9kZSDsnpDrj5kg7ZW07KCcXHJcbi8vIFNpZGUgUGFuZWzsnYAg66eI7Jq07Yq4IOyLnCAnc2lkZXBhbmVsJyDtj6ztirjrpbwg7Jew6rKw7ZWY6rOgLCDri6vtnpAg65WMIENocm9tZeydtCDsnpDrj5nsnLzroZwg7Y+s7Yq466W8IOuBiuydjFxyXG5jaHJvbWUucnVudGltZS5vbkNvbm5lY3QuYWRkTGlzdGVuZXIoKHBvcnQpID0+IHtcclxuICBpZiAocG9ydC5uYW1lICE9PSAnc2lkZXBhbmVsJykgcmV0dXJuO1xyXG4gIHBvcnQub25EaXNjb25uZWN0LmFkZExpc3RlbmVyKGFzeW5jICgpID0+IHtcclxuICAgIHRyeSB7XHJcbiAgICAgIC8vIOuniOyngOunieycvOuhnCDrnbzsmrDtjIXtlojrjZgg7YOt7JeQIERJU0FCTEVfUElDS19NT0RFIOyghOyGoVxyXG4gICAgICBjb25zdCB7IG9jTGFzdFRhYklkIH0gPSBhd2FpdCBjaHJvbWUuc3RvcmFnZS5zZXNzaW9uLmdldCgnb2NMYXN0VGFiSWQnKSBhcyB7IG9jTGFzdFRhYklkPzogbnVtYmVyIH07XHJcbiAgICAgIGlmIChvY0xhc3RUYWJJZCkge1xyXG4gICAgICAgIGNocm9tZS50YWJzLnNlbmRNZXNzYWdlKG9jTGFzdFRhYklkLCB7IHR5cGU6ICdESVNBQkxFX1BJQ0tfTU9ERScgfSkuY2F0Y2goKCkgPT4ge30pO1xyXG4gICAgICB9XHJcbiAgICB9IGNhdGNoIHt9XHJcbiAgfSk7XHJcbn0pO1xyXG5cclxuLy8gQ29udGVudCBTY3JpcHTqsIAg7YOt7JeQIOyjvOyeheuQmOyWtCDsnojripTsp4Ag7ZmV7J24IO2bhCwg7JeG7Jy866m0IOyjvOyehVxyXG5hc3luYyBmdW5jdGlvbiBlbnN1cmVDb250ZW50U2NyaXB0KHRhYklkOiBudW1iZXIpOiBQcm9taXNlPGJvb2xlYW4+IHtcclxuICB0cnkge1xyXG4gICAgLy8gcGluZ+ycvOuhnCBjb250ZW50IHNjcmlwdCDsobTsnqwg7ZmV7J24XHJcbiAgICBhd2FpdCBjaHJvbWUudGFicy5zZW5kTWVzc2FnZSh0YWJJZCwgeyB0eXBlOiAnUElORycgfSk7XHJcbiAgICByZXR1cm4gdHJ1ZTtcclxuICB9IGNhdGNoIHtcclxuICAgIC8vIGNvbnRlbnQgc2NyaXB0IOyXhuydjCDihpIg7KeB7KCRIOyjvOyehVxyXG4gICAgdHJ5IHtcclxuICAgICAgYXdhaXQgY2hyb21lLnNjcmlwdGluZy5leGVjdXRlU2NyaXB0KHtcclxuICAgICAgICB0YXJnZXQ6IHsgdGFiSWQgfSxcclxuICAgICAgICBmaWxlczogWydjb250ZW50LmpzJ10sXHJcbiAgICAgIH0pO1xyXG4gICAgICAvLyDso7zsnoUg7ZuEIOy0iOq4sO2ZlCDrjIDquLBcclxuICAgICAgYXdhaXQgbmV3IFByb21pc2UoKHIpID0+IHNldFRpbWVvdXQociwgMzAwKSk7XHJcbiAgICAgIHJldHVybiB0cnVlO1xyXG4gICAgfSBjYXRjaCB7XHJcbiAgICAgIHJldHVybiBmYWxzZTsgLy8gY2hyb21lOi8vLCBjaHJvbWUtZXh0ZW5zaW9uOi8vIOuTsSDsoJHqt7wg67aI6rCAIO2OmOydtOyngFxyXG4gICAgfVxyXG4gIH1cclxufVxyXG5cclxuLy8g66mU7Iuc7KeAIOudvOyasO2MhTpcclxuLy8gICBDb250ZW50IFNjcmlwdCDihpIgKHNlbmRlci50YWIg7J6I7J2MKSDihpIgQmFja2dyb3VuZOqwgCBTaWRlIFBhbmVs66GcIO2PrOybjOuUqVxyXG4vLyAgIFNpZGUgUGFuZWwgICAgIOKGkiAoc2VuZGVyLnRhYiDsl4bsnYwpIOKGkiBCYWNrZ3JvdW5k6rCAIENvbnRlbnQgU2NyaXB066GcIOyghOuLrFxyXG5jaHJvbWUucnVudGltZS5vbk1lc3NhZ2UuYWRkTGlzdGVuZXIoXHJcbiAgKG1lc3NhZ2U6IE1lc3NhZ2VUb0NvbnRlbnQsIHNlbmRlciwgc2VuZFJlc3BvbnNlKSA9PiB7XHJcbiAgICBpZiAoc2VuZGVyLnRhYikge1xyXG4gICAgICAvLyBjb250ZW50IHNjcmlwdCDrsJzsi6Ag66mU7Iuc7KeAIChFTEVNRU5UX1BJQ0tFRCDrk7EpIOKAlCBzdG9yYWdlLnNlc3Npb27snLzroZwg7LKY66as7ZWY66+A66GcIOyXrOq4sOyEnOuKlCDrrLTsi5xcclxuICAgICAgc2VuZFJlc3BvbnNlKG51bGwpO1xyXG4gICAgICByZXR1cm4gdHJ1ZTtcclxuICAgIH1cclxuICAgIChhc3luYyAoKSA9PiB7XHJcbiAgICAgIC8vIO2ZnOyEsSDtg60g7KGw7ZqMXHJcbiAgICAgIGNvbnN0IHRhYnMgPSBhd2FpdCBjaHJvbWUudGFicy5xdWVyeSh7IGFjdGl2ZTogdHJ1ZSwgY3VycmVudFdpbmRvdzogdHJ1ZSB9KTtcclxuICAgICAgY29uc3QgdGFiID0gdGFic1swXTtcclxuXHJcbiAgICAgIGlmICghdGFiPy5pZCkge1xyXG4gICAgICAgIHNlbmRSZXNwb25zZShudWxsKTtcclxuICAgICAgICByZXR1cm47XHJcbiAgICAgIH1cclxuXHJcbiAgICAgIC8vIO2DrSDsg4jroZzqs6Dsuagg7JqU7LKt7J2AIGNvbnRlbnQgc2NyaXB0IOyghOuLrCDsl4bsnbQg67CU66GcIOyymOumrFxyXG4gICAgICBpZiAoKG1lc3NhZ2UgYXMgYW55KS50eXBlID09PSAnUkVMT0FEX1RBQicpIHtcclxuICAgICAgICBjaHJvbWUudGFicy5yZWxvYWQodGFiLmlkKTtcclxuICAgICAgICBzZW5kUmVzcG9uc2UoeyBvazogdHJ1ZSB9KTtcclxuICAgICAgICByZXR1cm47XHJcbiAgICAgIH1cclxuXHJcbiAgICAgIC8vIOuniOyngOunieycvOuhnCDshJzruYTsiqTtlZwg7YOtIElEIOyggOyepSAoc2lkZSBwYW5lbCDri6vtnpgg6rCQ7KeAIOyLnCBwaWNrIG1vZGUg7ZW07KCc7JqpKVxyXG4gICAgICBjaHJvbWUuc3RvcmFnZS5zZXNzaW9uLnNldCh7IG9jTGFzdFRhYklkOiB0YWIuaWQgfSkuY2F0Y2goKCkgPT4ge30pO1xyXG5cclxuICAgICAgLy8gY29udGVudCBzY3JpcHQg7ZmV7J24L+yjvOyehVxyXG4gICAgICBjb25zdCByZWFkeSA9IGF3YWl0IGVuc3VyZUNvbnRlbnRTY3JpcHQodGFiLmlkKTtcclxuICAgICAgaWYgKCFyZWFkeSkge1xyXG4gICAgICAgIHNlbmRSZXNwb25zZSh7IGVycm9yOiAndW5zdXBwb3J0ZWRfcGFnZScgfSk7XHJcbiAgICAgICAgcmV0dXJuO1xyXG4gICAgICB9XHJcblxyXG4gICAgICAvLyDrqZTsi5zsp4Ag7KCE64usXHJcbiAgICAgIGNocm9tZS50YWJzLnNlbmRNZXNzYWdlKHRhYi5pZCwgbWVzc2FnZSwgKHJlc3BvbnNlKSA9PiB7XHJcbiAgICAgICAgaWYgKGNocm9tZS5ydW50aW1lLmxhc3RFcnJvcikge1xyXG4gICAgICAgICAgc2VuZFJlc3BvbnNlKHsgZXJyb3I6IGNocm9tZS5ydW50aW1lLmxhc3RFcnJvci5tZXNzYWdlIH0pO1xyXG4gICAgICAgICAgcmV0dXJuO1xyXG4gICAgICAgIH1cclxuICAgICAgICBzZW5kUmVzcG9uc2UocmVzcG9uc2UpO1xyXG4gICAgICB9KTtcclxuICAgIH0pKCk7XHJcblxyXG4gICAgcmV0dXJuIHRydWU7IC8vIGFzeW5jIHJlc3BvbnNlXHJcbiAgfVxyXG4pO1xyXG4iXSwibmFtZXMiOlsiY2hyb21lIiwiYWN0aW9uIiwib25DbGlja2VkIiwiYWRkTGlzdGVuZXIiLCJ0YWIiLCJpZCIsInNpZGVQYW5lbCIsIm9wZW4iLCJ0YWJJZCIsInJ1bnRpbWUiLCJvbkNvbm5lY3QiLCJwb3J0IiwibmFtZSIsIm9uRGlzY29ubmVjdCIsIm9jTGFzdFRhYklkIiwic3RvcmFnZSIsInNlc3Npb24iLCJnZXQiLCJ0YWJzIiwic2VuZE1lc3NhZ2UiLCJ0eXBlIiwiY2F0Y2giLCJlbnN1cmVDb250ZW50U2NyaXB0Iiwic2NyaXB0aW5nIiwiZXhlY3V0ZVNjcmlwdCIsInRhcmdldCIsImZpbGVzIiwiUHJvbWlzZSIsInIiLCJzZXRUaW1lb3V0Iiwib25NZXNzYWdlIiwibWVzc2FnZSIsInNlbmRlciIsInNlbmRSZXNwb25zZSIsInF1ZXJ5IiwiYWN0aXZlIiwiY3VycmVudFdpbmRvdyIsInJlbG9hZCIsIm9rIiwic2V0IiwicmVhZHkiLCJlcnJvciIsInJlc3BvbnNlIiwibGFzdEVycm9yIl0sInNvdXJjZVJvb3QiOiIifQ==