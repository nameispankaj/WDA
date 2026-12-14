/* global chrome, buildPrompt */
(function exposeGeminiService(root) {
  "use strict";

  const API_ROOT = "https://generativelanguage.googleapis.com/v1beta";
  const DEFAULT_TIMEOUT_MS = 25000;

  async function fetchApi(url, options) {
    try {
      return await fetch(url, options);
    } catch (error) {
      if (error && error.name === "TimeoutError") {
        throw new Error("Gemini request timed out. Check connectivity and try again.");
      }
      if (error && error.name === "AbortError") {
        throw new Error("Gemini request was cancelled.");
      }
      throw new Error("Gemini could not be reached. Check the network connection and try again.");
    }
  }

  async function getConfig() {
    const stored = await chrome.storage.local.get(["apiKey", "model"]);
    if (!stored.apiKey) {
      throw new Error("Add and save your Gemini API key in Settings first.");
    }
    return stored;
  }

  async function listModels(apiKey) {
    const response = await fetchApi(`${API_ROOT}/models?pageSize=100`, {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS)
    });

    if (!response.ok) {
      throw await responseError(response);
    }
    let body;
    try {
      body = await response.json();
    } catch (_error) {
      throw new Error("Gemini returned an unreadable model-list response.");
    }
    return Array.isArray(body.models)
      ? body.models.filter((model) =>
        Array.isArray(model.supportedGenerationMethods) &&
        model.supportedGenerationMethods.includes("generateContent"))
      : [];
  }

  async function resolveModel(apiKey, configuredModel) {
    const models = await listModels(apiKey);
    const normalized = (name) => String(name || "").replace(/^models\//, "");
    if (configuredModel) {
      const selected = models.find((model) => normalized(model.name) === normalized(configuredModel));
      if (!selected) {
        throw new Error("The configured model is unavailable for this API key or does not support generation.");
      }
      return normalized(selected.name);
    }
    const flash = models.find((model) => /flash/i.test(model.name || ""));
    const selected = flash || models[0];
    if (!selected) {
      throw new Error("No model supporting content generation is available to this API key.");
    }
    return normalized(selected.name);
  }

  async function responseError(response) {
    if (response.status === 401 || response.status === 403) {
      return new Error("Gemini rejected the API key. Check the key and API access.");
    }
    if (response.status === 429) {
      return new Error("Gemini quota or rate limit reached. Wait and try again.");
    }
    if (response.status === 404) {
      return new Error("The requested Gemini model is unavailable.");
    }
    if (response.status === 400) {
      return new Error("Gemini rejected the request. Check the selected model and generation settings.");
    }
    if (response.status >= 500) {
      return new Error("Gemini is temporarily unavailable. Try again later.");
    }
    return new Error(`Gemini API request failed (${response.status}).`);
  }

  async function testConnection() {
    const config = await getConfig();
    const models = await listModels(config.apiKey);
    if (!models.length) {
      throw new Error("The API key is valid, but no generation-capable model is available.");
    }
    if (config.model) {
      await resolveModel(config.apiKey, config.model);
    }
    return { availableModels: models.length };
  }

  async function generateTestData(payload) {
    const config = await getConfig();
    const model = await resolveModel(config.apiKey, config.model);
    const prompt = buildPrompt(payload);
    const response = await fetchApi(
      `${API_ROOT}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": config.apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.6
          }
        }),
        signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS)
      }
    );

    if (!response.ok) {
      throw await responseError(response);
    }

    let result;
    try {
      result = await response.json();
    } catch (_error) {
      throw new Error("Gemini returned an unreadable response. No form fields were changed.");
    }
    const text = result && result.candidates && result.candidates[0] &&
      result.candidates[0].content && result.candidates[0].content.parts &&
      result.candidates[0].content.parts[0] && result.candidates[0].content.parts[0].text;
    if (typeof text !== "string") {
      throw new Error("Gemini returned no structured text. Try generating again.");
    }

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_error) {
      throw new Error("Gemini returned invalid JSON. No form fields were changed.");
    }
    if (!parsed || typeof parsed.fields !== "object" || Array.isArray(parsed.fields)) {
      throw new Error("Gemini response did not contain a valid fields object.");
    }

    const requested = new Set(payload.fields.map((field) => field.key));
    const safeFields = {};
    for (const [key, value] of Object.entries(parsed.fields)) {
      if (requested.has(key) && typeof value === "string") {
        safeFields[key] = value.slice(0, 2000);
      }
    }
    return { fields: safeFields, model };
  }

  root.testGeminiConnection = testConnection;
  root.generateTestData = generateTestData;
})(globalThis);
