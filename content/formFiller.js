/* global NadValidator */
(function exposeFormFiller(root) {
  "use strict";

  function result(field, status, message = "") {
    return { key: field.key, label: field.label, status, message };
  }

  async function fillOne(field, value, replaceExisting, profile) {
    if (!field.key || !field.label) return result(field, "unsupported", "Field could not be identified confidently.");
    if (!field.element || !root.FormDetector.visible(field.element)) {
      return result(field, "unsupported", "Field is no longer visible.");
    }
    if (field.disabled) return result(field, "skipped", "Field is disabled.");
    if (field.readOnly || field.type === "readonly") return result(field, "skipped", "Field is read-only.");
    if (field.hasValue && !replaceExisting) return result(field, "skipped", "Existing value preserved.");
    if (profile === "Missing Data" && String(value) === "") {
      if (!field.hasValue) {
        return result(field, "skipped", "Already empty for the Missing Data profile.");
      }
      if (field.type === "dropdown") {
        await root.DropdownHandler.inspect(field);
        const selection = await root.DropdownHandler.select(field, "");
        return result(field, selection.status, selection.message || "");
      }
      if (field.type === "radio") {
        return result(field, "unsupported", "A selected radio option cannot be safely cleared through the visible UI.");
      }
    }
    if (field.type === "unsupported" || field.type === "checkbox") {
      return result(field, "unsupported", "Control type is not supported for safe filling.");
    }
    const validation = NadValidator.validateValue(field, value);
    const intentionallyInvalid = profile === "Negative Data" || profile === "Missing Data";
    if (!validation.valid && !intentionallyInvalid) {
      return result(field, "validation failed", validation.messages.join(" "));
    }
    if (field.type === "dropdown") {
      await root.DropdownHandler.inspect(field);
      if (!field.options.length) {
        return result(field, "unsupported", "Dropdown options could not be read from the visible UI.");
      }
      if (validation.messages.length && profile !== "Missing Data") {
        return result(field, "validation failed", validation.messages.join(" "));
      }
      const selection = await root.DropdownHandler.select(field, value);
      return result(field, selection.status, selection.message || "");
    }
    if (field.type === "radio") {
      const match = (field.members || []).find((member) =>
        member.label.toLocaleLowerCase() === String(value).toLocaleLowerCase());
      if (!match) return result(field, "validation failed", "Value is not an available radio option.");
      match.element.click();
      await root.ReactAdapter.waitForRender();
      return match.element.checked
        ? result(field, "successfully filled")
        : result(field, "validation failed", "The application did not retain the selected radio option.");
    }
    if (field.type === "date") {
      const response = await root.DatePickerHandler.setDate(field.element, String(value));
      return result(field, response.status, response.message || "");
    }
    if (field.type === "number" && profile !== "Negative Data" &&
      String(value).trim() && !Number.isFinite(Number(value))) {
      return result(field, "validation failed", "Invalid numeric value.");
    }

    try {
      root.ReactAdapter.setValue(field.element, String(value));
      await root.ReactAdapter.waitForRender();
      const accepted = String(field.element.value ?? "") === String(value);
      return accepted
        ? result(field, "successfully filled")
        : result(field, "validation failed", "The application reverted or changed the value.");
    } catch (error) {
      return result(field, "unsupported", error.message);
    }
  }

  async function fill({
    fields: requested,
    expectedFingerprint,
    expectedStateFingerprint,
    pageUrl,
    replaceExisting,
    profile
  }) {
    if (location.href !== pageUrl) {
      throw new Error("The page navigated since detection. Detect the form again before filling.");
    }
    const initial = await root.FormDetector.detect(false);
    if (!initial.supported || initial.fingerprint !== expectedFingerprint ||
      initial.stateFingerprint !== expectedStateFingerprint) {
      throw new Error("The form changed since preview. Detect the form and generate a new preview.");
    }

    const results = [];
    for (const item of requested) {
      const current = await root.FormDetector.detect(false);
      if (!current.supported || current.fingerprint !== expectedFingerprint ||
        current.stateFingerprint !== expectedStateFingerprint) {
        results.push({
          key: item.key,
          label: item.label || item.key,
          status: "skipped",
          message: "Form changed during filling; remaining fields were not touched."
        });
        break;
      }
      const field = root.FormDetector.liveFields().find((candidate) => candidate.key === item.key);
      if (!field) {
        results.push({ key: item.key, label: item.label || item.key, status: "unsupported", message: "Field is no longer present." });
        continue;
      }
      results.push(await fillOne(field, item.value, replaceExisting, profile));
      const after = await root.FormDetector.detect(false);
      if (!after.supported || after.fingerprint !== expectedFingerprint) {
        results.push({
          key: item.key,
          label: item.label || item.key,
          status: "skipped",
          message: "Form changed during filling; remaining fields were not touched."
        });
        break;
      }
      expectedStateFingerprint = after.stateFingerprint;
    }
    return results;
  }

  root.FormFiller = { fill };
})(window);
