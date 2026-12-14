(function installContentBridge() {
  "use strict";

  if (window.__jotTestDataBridgeInstalled) return;
  window.__jotTestDataBridgeInstalled = true;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !["DETECT_FORM", "FILL_FORM"].includes(message.type)) {
      return false;
    }
    const task = message.type === "DETECT_FORM"
      ? window.FormDetector.detect()
      : window.FormFiller.fill(message.payload);
    Promise.resolve(task)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "The page operation failed."
      }));
    return true;
  });
})();
