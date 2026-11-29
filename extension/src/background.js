// 서비스 워커: 표현 저장 (우클릭 메뉴, 단축키)과 퀴즈 페이지 열기.
//
// 저장은 사용자가 메뉴를 누르거나 단축키를 눌렀을 때만 일어난다.
// 저장은 즉시 끝나야 하므로 여기서는 LLM 을 부르지 않는다.

import { appendEvent } from "./lib/db.js";
import { isSavable, makeCapture } from "./lib/events.js";
import { getSettings } from "./lib/settings.js";

const MENU_ID = "save-selection";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_ID, title: '"%s" 저장', contexts: ["selection"] });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  saveSelection({ tab, frameId: info.frameId, selectionText: info.selectionText, source: "context-menu" });
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== "save-selection") return;
  saveSelection({ tab, frameId: 0, selectionText: undefined, source: "shortcut" });
});

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("quiz.html") });
});

async function saveSelection({ tab, frameId, selectionText, source }) {
  try {
    const { collectContext } = await getSettings();

    // 페이지에 스크립트를 넣는 것은 필요할 때만: 단축키라 선택 텍스트를 모를 때, 또는 문맥 수집에 동의했을 때.
    let grabbed;
    if (tab?.id != null && (selectionText === undefined || collectContext)) {
      grabbed = await grabFromPage(tab.id, frameId ?? 0, collectContext);
    }

    const text = selectionText ?? grabbed?.text;
    if (!isSavable(text)) {
      await flashBadge(tab, "!", "#b3261e");
      return;
    }

    const context = collectContext
      ? { ...grabbed?.context, url: tab?.url, title: tab?.title }
      : undefined;

    await appendEvent(makeCapture({ text, source: `browser:${source}`, context }));
    await flashBadge(tab, "✓", "#1b6e3a");
  } catch (err) {
    console.error("표현 저장 실패", err);
    await flashBadge(tab, "!", "#b3261e");
  }
}

async function grabFromPage(tabId, frameId, withContext) {
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      func: grabSelection,
      args: [withContext],
    });
    return result?.result;
  } catch (err) {
    // chrome:// 페이지, PDF 뷰어 등에는 스크립트를 넣을 수 없다. 선택 텍스트만으로 저장한다.
    console.warn("페이지에서 선택 정보를 가져오지 못함", err);
    return undefined;
  }
}

// 페이지 안에서 실행된다. 바깥 변수를 참조하면 안 된다.
function grabSelection(withContext) {
  const sel = window.getSelection();
  const text = sel ? sel.toString() : "";
  if (!withContext || !sel || sel.rangeCount === 0) return { text };

  let el = sel.getRangeAt(0).commonAncestorContainer;
  if (el.nodeType !== Node.ELEMENT_NODE) el = el.parentElement;
  while (el && el.parentElement && el !== document.body && getComputedStyle(el).display.startsWith("inline")) {
    el = el.parentElement;
  }
  const block = (el?.innerText ?? "").replace(/\s+/g, " ").trim();
  const needle = text.replace(/\s+/g, " ").trim();
  const radius = 300;
  let surrounding = block;
  if (block.length > 2 * radius + needle.length) {
    const i = needle ? block.indexOf(needle) : -1;
    surrounding = i >= 0 ? block.slice(Math.max(0, i - radius), i + needle.length + radius) : block.slice(0, 2 * radius);
  }

  const context = { surrounding };
  const video = document.querySelector("video");
  if (video && video.currentTime > 0) context.mediaTime = Math.floor(video.currentTime);
  return { text, context };
}

async function flashBadge(tab, text, color) {
  const tabId = tab?.id;
  if (tabId == null) return;
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    await chrome.action.setBadgeText({ tabId, text });
    setTimeout(() => chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {}), 1500);
  } catch {
    // 탭이 이미 닫혔으면 무시한다.
  }
}
