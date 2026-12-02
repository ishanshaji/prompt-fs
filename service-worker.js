'use strict';

// Chat sites the bridge can open on. Each host must match exactly; subdomains
// and look-alike domains are refused.
const SUPPORTED_HOSTS = new Set([
  'aistudio.google.com',   // Google AI Studio
  'gemini.google.com',     // Gemini
  'chatgpt.com',           // ChatGPT
  'chat.openai.com',       // ChatGPT (older address)
  'claude.ai',             // Claude
  'chat.deepseek.com',     // DeepSeek
  'copilot.microsoft.com', // Microsoft Copilot
  'chat.mistral.ai',       // Mistral Le Chat
  'grok.com',              // Grok
  'www.perplexity.ai'      // Perplexity
]);
// Loaded in this order into the tab's isolated extension world.
const BRIDGE_FILES = ['src/styles.js', 'src/diff.js', 'src/replies.js', 'src/edits.js', 'src/context.js', 'src/panel.js'];
const UNSUPPORTED_TITLE = 'Open an AI chat (AI Studio, Gemini, ChatGPT, Claude, DeepSeek, Copilot, Le Chat, Grok or Perplexity), then click prompt-fs.';

// The toolbar action grants temporary access to this tab. No all-sites access.
chrome.action.onClicked.addListener(async tab => {
  if (!Number.isInteger(tab.id)) return;
  const tabId = tab.id;
  try {
    const url = new URL(tab.url || '');
    if (url.protocol !== 'https:' || !SUPPORTED_HOSTS.has(url.hostname)) {
      await showStatus(tabId, '!', UNSUPPORTED_TITLE);
      return;
    }
    await chrome.scripting.executeScript({
      target: { tabId },
      files: BRIDGE_FILES,
      world: 'ISOLATED'
    });
    await showStatus(tabId, '', 'Open or restore prompt-fs');
  } catch (error) {
    console.warn('prompt-fs could not open:', error.message);
    await showStatus(tabId, '!', 'prompt-fs could not open. Reload the chat page and click again.');
  }
});

async function showStatus(tabId, text, title) {
  // A tab may close during injection; do not leave rejected promises behind.
  await Promise.allSettled([
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#b53a12' }),
    chrome.action.setTitle({ tabId, title })
  ]);
}
