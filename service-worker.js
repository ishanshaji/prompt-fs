'use strict';
importScripts('src/sites.js');
const sites = globalThis.promptFsSites;

// Clicking the toolbar icon (or Alt+Shift+P) opens the side panel. On a
// supported chat it also starts the small helper in that tab, using the
// one-tab access the click grants. No all-sites access is requested here.
chrome.action.onClicked.addListener(tab => {
  if (!Number.isInteger(tab.id)) return;
  // sidePanel.open must be called straight from the click, before any await.
  const opening = Number.isInteger(tab.windowId)
    ? chrome.sidePanel.open({ windowId: tab.windowId }).catch(error => console.warn('prompt-fs could not open its side panel:', error.message))
    : Promise.resolve();
  return opening.then(() => connect(tab));
});

async function connect(tab) {
  const tabId = tab.id;
  if (!tab.url || !sites.isSupported(tab.url)) {
    await showStatus(tabId, '!', 'prompt-fs is open in the side panel. Switch this tab to a supported AI chat (AI Studio, Gemini, ChatGPT, Claude, DeepSeek, Copilot, Le Chat, Grok or Perplexity) to send files.');
    return;
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: [...sites.agentFiles], world: 'ISOLATED' });
    await showStatus(tabId, '', 'Open prompt-fs');
  } catch (error) {
    console.warn('prompt-fs could not connect to the chat tab:', error.message);
    await showStatus(tabId, '!', 'prompt-fs could not connect to this chat. Reload the page and click again.');
  }
}

async function showStatus(tabId, text, title) {
  // A tab may close during injection; do not leave rejected promises behind.
  await Promise.allSettled([
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#b53a12' }),
    chrome.action.setTitle({ tabId, title })
  ]);
}
