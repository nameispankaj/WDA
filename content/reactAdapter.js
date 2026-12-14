(function exposeReactAdapter(root) {
  "use strict";

  function setValue(element, value) {
    const prototype = element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : element instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    if (!setter) {
      throw new Error("The control does not expose a safe native value setter.");
    }
    setter.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }

  async function waitForRender() {
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 40)));
  }

  root.ReactAdapter = { setValue, waitForRender };
})(window);
