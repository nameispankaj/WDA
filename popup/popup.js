"use strict";

const CONTENT_FILES = [
  "modules/nad/arrival.js",
  "modules/nad/nadValidator.js",
  "content/reactAdapter.js",
  "content/dropdownHandler.js",
  "content/datePickerHandler.js",
  "content/formDetector.js",
  "content/formFiller.js",
  "content/content.js"
];
const $ = (selector) => document.querySelector(selector);
let detectedForm = null;
let previewValues = null;
let busy = false;

async function loadSettings() {
  const settings = await chrome.storage.local.get(["jotOrigin", "apiKey", "model"]);
  $("#originInput").value = settings.jotOrigin || "";
  $("#apiKeyInput").value = settings.apiKey || "";
  $("#modelInput").value = settings.model || "";
  updateGenerateAvailability();
}

function parseOrigin(value) {
  let url;
  try {
    url = new URL(value.trim());
  } catch (_error) {
    throw new Error("Enter a valid Jot ERP origin, such as https://erp.example.com.");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Use an HTTPS origin only (scheme and hostname, with no path or credentials).");
  }
  return url.origin;
}

function setMessage(selector, text, kind = "") {
  const element = $(selector);
  element.textContent = text;
  element.className = `message ${kind}`.trim();
}

function setBusy(value) {
  busy = value;
  for (const id of ["detectButton", "generateButton", "fillButton", "clearButton", "saveSettingsButton", "testConnectionButton"]) {
    const element = document.getElementById(id);
    if (element) element.disabled = value || element.dataset.locked === "true";
  }
}

function updateGenerateAvailability() {
  $("#generateButton").disabled = busy || !detectedForm?.supported || !$("#metadataConsent").checked;
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) throw new Error("No active browser tab was found.");
  return tab;
}

async function approvedTab() {
  const settings = await chrome.storage.local.get("jotOrigin");
  if (!settings.jotOrigin) throw new Error("Save the exact Jot ERP HTTPS origin first.");
  const origin = parseOrigin(settings.jotOrigin);
  const tab = await activeTab();
  let tabOrigin;
  try {
    tabOrigin = new URL(tab.url).origin;
  } catch (_error) {
    throw new Error("The current tab is not an accessible web page.");
  }
  if (tabOrigin !== origin) {
    throw new Error(`Not connected: current page origin does not match ${origin}.`);
  }
  return tab;
}

async function ensureBridge(tab) {
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: CONTENT_FILES
  });
}

async function sendToPage(type, payload) {
  const tab = await approvedTab();
  await ensureBridge(tab);
  const response = await chrome.tabs.sendMessage(tab.id, { type, payload });
  if (!response?.ok) throw new Error(response?.error || "The page operation failed.");
  return response.result;
}

function renderDetection(form) {
  detectedForm = form;
  previewValues = null;
  $("#formName").textContent = form.supported ? `Module: NAD Report · Form: Arrival – Main` : "";
  $("#connectionBadge").textContent = form.supported ? "Connected" : "Unsupported";
  $("#connectionBadge").className = `badge ${form.supported ? "good" : "bad"}`;
  $("#pageStatus").textContent = form.supported
    ? "Supported form detected. Review the fields before generating."
    : form.reason || "This page is not supported.";
  $("#generateButton").disabled = !form.supported || !$("#metadataConsent").checked;
  renderPreview();
}

function validatePreview(field, value) {
  const messages = [];
  if (field.required && !String(value).trim()) messages.push("Required value is empty.");
  if (field.type === "number" && String(value).trim() && !Number.isFinite(Number(value))) {
    messages.push("Invalid numeric value.");
  }
  if (field.type === "date" && value) {
    const format = (field.placeholder || "").replace(/\s/g, "").toUpperCase();
    const patterns = {
      "DD-MMM-YYYY": /^\d{2}-[A-Z]{3}-\d{4}$/i,
      "DD/MM/YYYY": /^\d{2}\/\d{2}\/\d{4}$/,
      "MM/DD/YYYY": /^\d{2}\/\d{2}\/\d{4}$/,
      "YYYY-MM-DD": /^\d{4}-\d{2}-\d{2}$/
    };
    const pattern = field.inputType === "date" ? patterns["YYYY-MM-DD"] : patterns[format];
    if (!pattern) messages.push("Date format is unknown.");
    else if (!pattern.test(value)) messages.push("Date does not match the date control format.");
  }
  if (field.maxLength && value.length > field.maxLength) messages.push(`Exceeds ${field.maxLength} characters.`);
  if (field.type === "dropdown" && value && field.options.length &&
    !field.options.some((option) => option.toLocaleLowerCase() === value.toLocaleLowerCase())) {
    messages.push("Not an available option.");
  }
  return messages;
}

function renderPreview() {
  const container = $("#preview");
  container.replaceChildren();
  const count = previewValues?.length || 0;
  $("#previewCount").textContent = count ? `${count} fields` : "";
  $("#fillButton").disabled = busy || !previewValues?.some((item) => item.fillable) || !detectedForm?.supported;
  $("#clearButton").disabled = busy || !count;
  if (!count) {
    container.className = "preview empty";
    container.textContent = detectedForm?.supported
      ? "Generate data to preview detected fields. Nothing on the form has been changed."
      : "Detect a supported form to begin.";
    return;
  }
  container.className = "preview";
  for (const item of previewValues) {
    const card = document.createElement("article");
    card.className = "field-card";
    const heading = document.createElement("div");
    heading.className = "field-heading";
    const name = document.createElement("strong");
    name.textContent = item.field.label || item.field.key;
    const required = document.createElement("span");
    required.className = "subtle";
    required.textContent = item.field.required ? "Required" : "Optional";
    heading.append(name, required);
    const meta = document.createElement("p");
    meta.className = "field-meta";
    meta.textContent = `Type: ${item.field.type} · ${item.field.options.length ? `${item.field.options.length} UI options` : "No options"} · ${item.field.maxLength ? `Max ${item.field.maxLength} chars` : "Business limits unverified"}${item.fillable ? "" : ` · Unsupported: ${item.unsupportedReason}`}`;
    const input = document.createElement(item.field.type === "textarea" ? "textarea" : "input");
    if (input instanceof HTMLInputElement) input.type = "text";
    input.className = "field-value";
    input.value = item.value;
    input.disabled = !item.fillable;
    input.setAttribute("aria-label", `${item.field.label} generated value`);
    input.addEventListener("input", () => {
      item.value = input.value;
      renderFieldValidation(card, item);
    });
    const actions = document.createElement("div");
    actions.className = "field-actions";
    const regenerate = document.createElement("button");
    regenerate.className = "button tertiary regenerate-field";
    regenerate.textContent = "Regenerate";
    regenerate.disabled = !item.fillable || !$("#metadataConsent").checked;
    regenerate.addEventListener("click", () => regenerateField(item));
    actions.append(regenerate);
    card.append(heading, meta, input, actions);
    renderFieldValidation(card, item);
    container.append(card);
  }
}

function renderFieldValidation(card, item) {
  const old = card.querySelector(".field-warning");
  if (old) old.remove();
  const messages = validatePreview(item.field, item.value);
  if (messages.length) {
    const warning = document.createElement("p");
    warning.className = "field-warning";
    warning.textContent = messages.join(" ");
    card.append(warning);
  } else {
    const status = document.createElement("p");
    status.className = "field-meta";
    status.textContent = "Basic checks passed; business constraints are unverified.";
    card.append(status);
  }
}

function editableFields(form) {
  return form.fields.filter((field) =>
    field.key && !["readonly", "unsupported", "checkbox"].includes(field.type) &&
    !field.disabled && !field.readOnly &&
    (field.type !== "dropdown" || field.options.length > 0) &&
    (field.type !== "date" || field.inputType === "date" || /^(DD-MMM-YYYY|DD\/MM\/YYYY|MM\/DD\/YYYY|YYYY-MM-DD)$/i.test((field.placeholder || "").replace(/\s/g, ""))) &&
    !["vessel"].includes(field.key));
}

async function detect() {
  setBusy(true);
  $("#connectionBadge").textContent = "Checking";
  $("#connectionBadge").className = "badge muted";
  try {
    const form = await sendToPage("DETECT_FORM");
    renderDetection(form);
  } catch (error) {
    renderDetection({ supported: false, reason: error.message, fields: [] });
    $("#connectionBadge").textContent = "Disconnected";
    setMessage("#fillStatus", error.message, "error");
  } finally {
    setBusy(false);
    updateGenerateAvailability();
  }
}

async function saveSettings() {
  setBusy(true);
  try {
    const jotOrigin = parseOrigin($("#originInput").value);
    const apiKey = $("#apiKeyInput").value.trim();
    const model = $("#modelInput").value.trim();
    await chrome.storage.local.set({ jotOrigin, apiKey, model });
    $("#originInput").value = jotOrigin;
    setMessage("#settingsStatus", "Settings saved locally.", "success");
  } catch (error) {
    setMessage("#settingsStatus", error.message, "error");
  } finally {
    setBusy(false);
    updateGenerateAvailability();
  }
}

async function testConnection() {
  setBusy(true);
  setMessage("#settingsStatus", "Checking available Gemini models…");
  try {
    const response = await chrome.runtime.sendMessage({ type: "TEST_GEMINI_CONNECTION" });
    if (!response?.ok) throw new Error(response?.error || "Gemini connection failed.");
    setMessage("#settingsStatus", `Connected. ${response.result.availableModels} generation-capable model(s) available.`, "success");
  } catch (error) {
    setMessage("#settingsStatus", error.message, "error");
  } finally {
    setBusy(false);
    updateGenerateAvailability();
  }
}

async function generate() {
  if (!detectedForm?.supported || !$("#metadataConsent").checked) return;
  setBusy(true);
  setMessage("#fillStatus", "Generating synthetic values…");
  try {
    const fields = editableFields(detectedForm);
    if (!fields.length) throw new Error("No supported editable fields with readable options were found.");
    const response = await chrome.runtime.sendMessage({
      type: "GENERATE_TEST_DATA",
      payload: {
        formName: detectedForm.name,
        profile: $("#profileSelect").value,
        fields: fields.map(({ key, label, type, inputType, required, options, maxLength, placeholder }) => ({
          key, label, type, inputType, required, options, maxLength, placeholder
        }))
      }
    });
    if (!response?.ok) throw new Error(response?.error || "Gemini generation failed.");
    const generated = response.result.fields;
    previewValues = detectedForm.fields.map((field) => {
      const fillable = fields.some((candidate) => candidate.key === field.key && candidate.label === field.label);
      let unsupportedReason = "";
      if (field.ambiguous) unsupportedReason = "multiple controls have the same label";
      else if (!field.key) unsupportedReason = "label is not confidently mapped";
      else if (field.type === "readonly" || field.readOnly) unsupportedReason = "read-only";
      else if (field.disabled || field.type === "unsupported" || field.type === "checkbox") unsupportedReason = "control is disabled or unsupported";
      else if (field.type === "dropdown" && !field.options.length) unsupportedReason = "visible options could not be read";
      else if (field.type === "date" && field.inputType !== "date" &&
        !/^(DD-MMM-YYYY|DD\/MM\/YYYY|MM\/DD\/YYYY|YYYY-MM-DD)$/i.test((field.placeholder || "").replace(/\s/g, ""))) {
        unsupportedReason = "date format could not be verified";
      }
      else if (field.key === "vessel") unsupportedReason = "vessel field is deliberately not changed";
      return {
        field,
        fillable,
        unsupportedReason,
        value: fillable && Object.prototype.hasOwnProperty.call(generated, field.key) ? generated[field.key] : ""
      };
    });
    renderPreview();
    const warning = $("#profileSelect").value === "Negative Data"
      ? " Negative Data is intentionally invalid where possible; review validation warnings and do not submit automatically."
      : "";
    setMessage("#fillStatus", `Generated with ${response.result.model}. Review and edit every value before filling.${warning}`);
  } catch (error) {
    setMessage("#fillStatus", error.message, "error");
  } finally {
    setBusy(false);
    updateGenerateAvailability();
    renderPreview();
  }
}

async function regenerateField(item) {
  if (!detectedForm?.supported || !item.fillable || !$("#metadataConsent").checked) return;
  setBusy(true);
  setMessage("#fillStatus", `Regenerating ${item.field.label}…`);
  try {
    const current = await sendToPage("DETECT_FORM");
    if (!current.supported || current.fingerprint !== detectedForm.fingerprint) {
      throw new Error("The form changed since preview. Detect the form again before regenerating.");
    }
    const response = await chrome.runtime.sendMessage({
      type: "GENERATE_TEST_DATA",
      payload: {
        formName: detectedForm.name,
        profile: $("#profileSelect").value,
        fields: [{
          key: item.field.key,
          label: item.field.label,
          type: item.field.type,
          inputType: item.field.inputType,
          required: item.field.required,
          options: item.field.options,
          maxLength: item.field.maxLength,
          placeholder: item.field.placeholder
        }]
      }
    });
    if (!response?.ok) throw new Error(response?.error || "Field regeneration failed.");
    if (Object.prototype.hasOwnProperty.call(response.result.fields, item.field.key)) {
      item.value = response.result.fields[item.field.key];
    } else {
      throw new Error("Gemini did not return a value for this field.");
    }
    setMessage("#fillStatus", `${item.field.label} regenerated. Review it before filling.`);
    renderPreview();
  } catch (error) {
    setMessage("#fillStatus", error.message, "error");
  } finally {
    setBusy(false);
    updateGenerateAvailability();
    renderPreview();
  }
}

async function fill() {
  if (!previewValues?.length || !detectedForm?.supported) return;
  const replaceExisting = $("#replaceExisting").checked;
  if (replaceExisting && !window.confirm("Replace existing form values, including clearing values for Missing Data? This does not save or submit the record.")) {
    return;
  }
  if (!window.confirm("Fill the visible fields with the reviewed preview values? The extension will not save or submit the form.")) {
    return;
  }
  setBusy(true);
  setMessage("#fillStatus", "Filling and verifying fields…");
  try {
    const fillable = previewValues.filter((item) => item.fillable);
    if (!fillable.length) throw new Error("No confidently identified editable fields are available to fill.");
    const results = await sendToPage("FILL_FORM", {
      fields: fillable.map((item) => ({
        key: item.field.key,
        label: item.field.label,
        value: item.value
      })),
      expectedFingerprint: detectedForm.fingerprint,
      expectedStateFingerprint: detectedForm.stateFingerprint,
      pageUrl: detectedForm.pageUrl,
      replaceExisting,
      profile: $("#profileSelect").value
    });
    const counts = results.reduce((summary, item) => {
      summary[item.status] = (summary[item.status] || 0) + 1;
      return summary;
    }, {});
    const summary = Object.entries(counts).map(([status, count]) => `${count} ${status}`).join(", ");
    const details = results.map((item) => `${item.label}: ${item.status}${item.message ? ` — ${item.message}` : ""}`).join("\n");
    const failed = results.some((item) => ["validation failed", "unsupported"].includes(item.status));
    setMessage("#fillStatus", `${summary || "No fields processed"}.\n${details}`, failed ? "error" : "success");
  } catch (error) {
    setMessage("#fillStatus", error.message, "error");
  } finally {
    setBusy(false);
    renderPreview();
  }
}

$("#detectButton").addEventListener("click", detect);
$("#saveSettingsButton").addEventListener("click", saveSettings);
$("#testConnectionButton").addEventListener("click", testConnection);
$("#generateButton").addEventListener("click", generate);
$("#fillButton").addEventListener("click", fill);
$("#clearButton").addEventListener("click", () => {
  previewValues = null;
  setMessage("#fillStatus", "Generated preview cleared. Nothing on the form was changed.");
  renderPreview();
});
$("#metadataConsent").addEventListener("change", () => {
  updateGenerateAvailability();
  renderPreview();
});
loadSettings().catch((error) => setMessage("#settingsStatus", error.message, "error"));
