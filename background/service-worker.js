importScripts("../services/promptBuilder.js", "../services/geminiService.js");

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !["GENERATE_TEST_DATA", "TEST_GEMINI_CONNECTION"].includes(message.type)) {
    return false;
  }

  const task = message.type === "TEST_GEMINI_CONNECTION"
    ? testGeminiConnection()
    : generateTestData(message.payload);
  task
    .then((result) => sendResponse({ ok: true, result }))
    .catch((error) => sendResponse({
      ok: false,
      error: error instanceof Error ? error.message : "Generation failed."
    }));
  return true;
});
