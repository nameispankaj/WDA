/* global NadArrival */
(function exposeFormDetector(root) {
  "use strict";

  const CONTROL_SELECTOR = 'input:not([type="hidden"]), textarea, select, [role="combobox"]';

  function visible(element) {
    if (!element || !element.isConnected || element.getClientRects().length === 0) {
      return false;
    }
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0;
  }

  function textFor(element) {
    const labelledBy = (element.getAttribute("aria-labelledby") || "")
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.innerText || "")
      .join(" ");
    const associated = element.id
      ? [...document.querySelectorAll("label[for]")].find((label) => label.htmlFor === element.id)
      : null;
    const wrapping = element.closest("label");
    const parentLabel = element.parentElement?.querySelector(":scope > label");
    const nearby = nearbyMappedLabel(element);
    return [
      associated?.innerText,
      wrapping?.innerText,
      element.getAttribute("aria-label"),
      labelledBy,
      element.getAttribute("placeholder"),
      parentLabel?.innerText,
      element.getAttribute("title"),
      nearby
    ].find((candidate) => candidate && candidate.trim())?.replace(/\s+/g, " ").trim() || "";
  }

  function nearbyMappedLabel(element) {
    let node = element;
    for (let depth = 0; depth < 2 && node.parentElement; depth += 1) {
      const siblings = [...node.parentElement.children];
      const index = siblings.indexOf(node);
      for (const sibling of siblings.slice(0, index).reverse()) {
        if (!visible(sibling) || sibling.querySelector(CONTROL_SELECTOR)) continue;
        const text = (sibling.innerText || sibling.textContent || "").replace(/\s+/g, " ").trim();
        if (text.length <= 120 && root.NadArrival.mapLabel(text)) return text;
      }
      node = node.parentElement;
    }
    return "";
  }

  function typeFor(element) {
    if (element.readOnly || element.getAttribute("aria-readonly") === "true") return "readonly";
    if (element.disabled || element.getAttribute("aria-disabled") === "true") return "unsupported";
    if (element instanceof HTMLSelectElement || element.getAttribute("role") === "combobox") return "dropdown";
    if (element instanceof HTMLTextAreaElement) return "textarea";
    if (element instanceof HTMLInputElement) {
      if (element.type === "radio") return "radio";
      if (element.type === "checkbox") return "checkbox";
      if (element.type === "date" || /date/i.test(element.getAttribute("placeholder") || "")) return "date";
      if (element.type === "number" || ["waterDensity", "draftFwd", "draftMid", "draftAft", "tugsUsageNumber"].includes(
        root.NadArrival.mapLabel(textFor(element))?.key
      )) return "number";
      if (["button", "submit", "reset", "file"].includes(element.type)) return "unsupported";
      return "text";
    }
    return "dropdown";
  }

  function controlsWithin(container) {
    const all = [...container.querySelectorAll(CONTROL_SELECTOR)].filter(visible);
    const seen = new Set();
    return all.filter((element) => {
      const combo = element.closest('[role="combobox"]');
      const identity = combo || element;
      if (element !== identity && element.tagName === "INPUT") return false;
      if (seen.has(identity)) return false;
      seen.add(identity);
      return true;
    });
  }

  function controls() {
    const forms = [...document.querySelectorAll("form")].filter(visible);
    if (forms.length) {
      const ranked = forms.map((form) => {
        const fields = controlsWithin(form);
        const score = fields.reduce((count, element) => count + Number(Boolean(root.NadArrival.mapLabel(textFor(element)))), 0);
        return { fields, score };
      }).sort((left, right) => right.score - left.score);
      if (ranked[0]?.score) return ranked[0].fields;
    }

    const mains = [...document.querySelectorAll("main,[role=main]")].filter(visible);
    if (mains.length) {
      const ranked = mains.map((main) => {
        const fields = controlsWithin(main);
        const score = fields.reduce((count, element) => count + Number(Boolean(root.NadArrival.mapLabel(textFor(element)))), 0);
        return { fields, score };
      }).sort((left, right) => right.score - left.score);
      if (ranked[0]?.score) return ranked[0].fields;
    }
    return controlsWithin(document.body);
  }

  function makeField(element) {
    const label = textFor(element);
    const mapping = root.NadArrival.mapLabel(label);
    const type = typeFor(element);
    const required = Boolean(element.required || element.getAttribute("aria-required") === "true");
    const value = element instanceof HTMLSelectElement
      ? element.selectedOptions[0]?.textContent?.trim() || ""
      : element.value ?? element.innerText?.trim() ?? "";
    const hasValue = element instanceof HTMLSelectElement
      ? Boolean(element.value)
      : String(value).trim().length > 0;
    return {
      key: mapping?.key || "",
      label,
      type,
      inputType: element instanceof HTMLInputElement ? element.type : "",
      required,
      options: element instanceof HTMLSelectElement ? [] : [],
      currentValue: String(value),
      hasValue,
      placeholder: element.getAttribute("placeholder") || "",
      maxLength: Number.isInteger(element.maxLength) && element.maxLength >= 0 ? element.maxLength : null,
      readOnly: Boolean(element.readOnly || element.getAttribute("aria-readonly") === "true"),
      disabled: Boolean(element.disabled || element.getAttribute("aria-disabled") === "true"),
      visible: true,
      element,
      members: null
    };
  }

  function groupRadios(fields) {
    const grouped = new Map();
    for (const field of fields.filter((item) => item.type === "radio")) {
      const name = field.element.name;
      const groupKey = name || field.key || field.label;
      const group = grouped.get(groupKey) || [];
      group.push(field);
      grouped.set(groupKey, group);
    }
    const radioFields = new Set(fields.filter((field) => field.type === "radio"));
    const groups = [];
    for (const [name, members] of grouped) {
      const fieldset = members[0].element.closest("fieldset");
      const legend = fieldset?.querySelector("legend")?.innerText?.trim();
      const groupLabelId = members[0].element.closest('[role="radiogroup"]')?.getAttribute("aria-labelledby");
      const groupLabel = groupLabelId ? document.getElementById(groupLabelId)?.innerText?.trim() : "";
      const label = groupLabel || legend ||
        members.map((member) => root.NadArrival.mapLabel(member.label)?.label || member.label)
          .find((text) => !/^(yes|no)$/i.test(text)) || name;
      const mapping = root.NadArrival.mapLabel(label);
      const options = members.map((member) => {
        const labelElement = member.element.id
          ? document.querySelector(`label[for="${CSS.escape(member.element.id)}"]`)
          : member.element.closest("label");
        return (labelElement?.innerText || member.element.value || "").trim();
      }).filter(Boolean);
      groups.push({
        ...members[0],
        key: mapping?.key || members[0].key,
        label,
        type: "radio",
        options,
        currentValue: members.find((member) => member.element.checked)?.element.value || "",
        hasValue: members.some((member) => member.element.checked),
        members: members.map((member, index) => ({
          element: member.element,
          label: options[index] || member.element.value
        }))
      });
    }
    return [...fields.filter((field) => !radioFields.has(field)), ...groups];
  }

  function valueFingerprint(fields) {
    const snapshot = fields
      .map((field) => `${field.key || field.label}\u0000${field.type}\u0000${field.currentValue}`)
      .sort()
      .join("\u0001");
    let hash = 2166136261;
    for (let index = 0; index < snapshot.length; index += 1) {
      hash ^= snapshot.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return `${fields.length}:${(hash >>> 0).toString(16)}`;
  }

  async function detect(readDropdownOptions = true) {
    const extracted = controls().map(makeField);
    const fields = groupRadios(extracted);
    if (readDropdownOptions) {
      for (const field of fields) {
        if (field.type === "dropdown") {
          await root.DropdownHandler.inspect(field);
        }
      }
    }

    const headings = [...document.querySelectorAll("h1,h2,h3,[role=heading]")]
      .filter(visible)
      .map((element) => element.innerText || element.textContent || "");
    const mainTabs = [...document.querySelectorAll('[role=tab],button,a')]
      .filter(visible)
      .filter((element) => /^main$/i.test((element.innerText || "").trim()));
    const mainTabActive = mainTabs.some((tab) =>
      tab.getAttribute("aria-selected") === "true" ||
      tab.getAttribute("aria-current") === "page" ||
      tab.getAttribute("aria-pressed") === "true");
    const pageText = `${headings.join(" ")} ${mainTabs.map((tab) => tab.innerText).join(" ")} ${(document.body.innerText || "").slice(0, 5000)}`;
    const identification = root.NadArrival.identifyForm({ pageText, fields, mainTabActive });
    const stateFingerprint = valueFingerprint(fields);
    const mappedFields = fields.map((field) => ({
      ...field,
      key: field.key || root.NadArrival.mapLabel(field.label)?.key || "",
      currentValue: undefined,
      element: undefined,
      members: undefined
    }));
    const keyCounts = new Map();
    for (const field of mappedFields) {
      if (field.key) keyCounts.set(field.key, (keyCounts.get(field.key) || 0) + 1);
    }
    for (const field of mappedFields) {
      if (field.key && keyCounts.get(field.key) > 1) {
        field.key = "";
        field.ambiguous = true;
      }
    }
    const uniqueFields = mappedFields.filter((field, index) =>
      !field.key || mappedFields.findIndex((candidate) => candidate.key === field.key) === index);
    const fingerprint = uniqueFields
      .map((field) => `${field.key || field.label}:${field.type}`)
      .sort()
      .join("|");
    return {
      ...identification,
      fields: uniqueFields,
      fingerprint,
      stateFingerprint,
      pageUrl: location.href
    };
  }

  function liveFields() {
    return groupRadios(controls().map(makeField));
  }

  root.FormDetector = { detect, liveFields, visible, textFor };
})(window);
