(function exposeDatePickerHandler(root) {
  "use strict";

  async function setDate(element, value) {
    if (!(element instanceof HTMLInputElement) || element.readOnly || element.disabled) {
      return { status: "unsupported", message: "Date control does not accept direct text entry." };
    }
    const field = {
      type: "date",
      inputType: element.type,
      placeholder: element.getAttribute("placeholder") || ""
    };
    if (value && !root.NadValidator.datePattern(field)) {
      return { status: "unsupported", message: "Date format is unknown; calendar interaction was not attempted." };
    }
    if (value && !root.NadValidator.datePattern(field).test(value)) {
      return { status: "validation failed", message: "Date does not match the visible control format." };
    }
    root.ReactAdapter.setValue(element, value);
    await root.ReactAdapter.waitForRender();
    return element.value === value
      ? { status: "successfully filled" }
      : { status: "validation failed", message: "The application did not retain the date." };
  }

  root.DatePickerHandler = { setDate };
})(window);
