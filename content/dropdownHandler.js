(function exposeDropdownHandler(root) {
  "use strict";

  const OPTION_SELECTOR = '[role="option"], [role="menuitem"], option';
  const normalize = (text) => String(text || "").replace(/\s+/g, " ").trim().toLocaleLowerCase();

  function isVisible(element) {
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden" &&
      Number(style.opacity) !== 0 && element.getClientRects().length > 0;
  }

  function optionElements(field) {
    const combo = field.element;
    const controlledIds = `${combo?.getAttribute("aria-controls") || ""} ${combo?.getAttribute("aria-owns") || ""}`
      .split(/\s+/).filter(Boolean);
    let scope = controlledIds.map((id) => document.getElementById(id)).find(Boolean);
    if (!scope) {
      const listboxes = [...document.querySelectorAll('[role="listbox"]')].filter(isVisible);
      if (listboxes.length === 1) {
        scope = listboxes[0];
      } else if (combo?.id) {
        scope = listboxes.find((listbox) =>
          (listbox.getAttribute("aria-labelledby") || "").split(/\s+/).includes(combo.id));
      }
    }
    if (!scope || !isVisible(scope)) return [];
    return [...scope.querySelectorAll(OPTION_SELECTOR)]
      .filter(isVisible)
      .filter((option, index, list) => list.findIndex((other) =>
        normalize(other.innerText || other.textContent) === normalize(option.innerText || option.textContent)) === index);
  }

  function renderedOptions(field) {
    return optionElements(field)
      .map((option) => (option.innerText || option.textContent || "").trim())
      .filter(Boolean);
  }

  function closeDropdown(field) {
    field.element.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true
    }));
    if (optionElements(field).some(isVisible)) {
      field.element.click();
    }
  }

  async function inspect(field) {
    if (field.element instanceof HTMLSelectElement) {
      field.options = [...field.element.options]
        .filter((option) => option.value && !option.disabled)
        .map((option) => (option.textContent || "").trim())
        .filter(Boolean);
      return;
    }

    field.options = renderedOptions(field);
    if (field.options.length || !field.element) {
      return;
    }

    const wasExpanded = field.element.getAttribute("aria-expanded") === "true";
    if (wasExpanded) {
      field.options = renderedOptions(field);
      return;
    }
    field.element.click();
    await new Promise((resolve) => setTimeout(resolve, 120));
    field.options = renderedOptions(field);
    closeDropdown(field);
  }

  async function select(field, requestedValue) {
    const target = normalize(requestedValue);
    if (field.element instanceof HTMLSelectElement) {
      if (target === "") {
        const blankOption = [...field.element.options].find((item) => !item.disabled && item.value === "");
        if (!blankOption) {
          return { status: "unsupported", message: "The native dropdown has no empty option to select." };
        }
        root.ReactAdapter.setValue(field.element, "");
        await root.ReactAdapter.waitForRender();
        return field.element.value === ""
          ? { status: "successfully filled" }
          : { status: "validation failed", message: "The application did not retain the empty selection." };
      }
      const option = [...field.element.options].find((item) =>
        !item.disabled && normalize(item.textContent) === target);
      if (!option) {
        return { status: "validation failed", message: "Value is not an available dropdown option." };
      }
      root.ReactAdapter.setValue(field.element, option.value);
      await root.ReactAdapter.waitForRender();
      const selected = field.element.selectedOptions[0]?.textContent?.trim() || "";
      return normalize(selected) === target
        ? { status: "successfully filled" }
        : { status: "validation failed", message: "The application did not retain the selected option." };
    }

    const combo = field.element;
    if (target === "") {
      return { status: "unsupported", message: "This custom dropdown cannot be safely cleared through a verified empty option." };
    }
    if (!combo || !isVisible(combo)) {
      return { status: "unsupported", message: "Custom dropdown is no longer visible." };
    }
    combo.click();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const option = optionElements(field).find((item) =>
      isVisible(item) && normalize(item.innerText || item.textContent) === target);
    if (!option) {
      closeDropdown(field);
      return { status: "validation failed", message: "Matching option is not currently rendered." };
    }
    option.click();
    await root.ReactAdapter.waitForRender();
    const visibleText = normalize(combo.innerText || combo.textContent || combo.value);
    return visibleText.includes(target)
      ? { status: "successfully filled" }
      : { status: "validation failed", message: "The application did not retain the selected option." };
  }

  root.DropdownHandler = { inspect, select, renderedOptions };
})(window);
