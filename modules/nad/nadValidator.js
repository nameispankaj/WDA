(function exposeNadValidator(root) {
  "use strict";

  function validateValue(field, value) {
    const messages = [];
    const text = String(value ?? "");

    if (field.required && !text.trim()) {
      messages.push("Required field is empty.");
    }
    if (text && field.type === "number" && !Number.isFinite(Number(text))) {
      messages.push("Invalid numeric value.");
    }
    if (text && field.type === "date") {
      const pattern = datePattern(field);
      if (!pattern) {
        messages.push("Date format is unknown.");
      } else if (!pattern.test(text)) {
        messages.push("Date does not match the visible control format.");
      } else if (!calendarDateValid(text, field)) {
        messages.push("Date is not a valid calendar date.");
      }
    }
    if (text && Number.isInteger(field.maxLength) && text.length > field.maxLength) {
      messages.push(`Text exceeds the control's ${field.maxLength}-character limit.`);
    }
    if (text && Array.isArray(field.options) && field.options.length &&
      !field.options.some((option) => option.toLocaleLowerCase() === text.toLocaleLowerCase())) {
      messages.push("Value is not one of the currently available options.");
    }
    if (field.type === "unsupported" || field.type === "readonly") {
      messages.push("This field is not safely editable by the extension.");
    }

    return {
      valid: messages.length === 0,
      messages,
      constraints: field.maxLength ? "Verified from the rendered control." : "Business limits are unverified."
    };
  }

  function datePattern(field) {
    if (field.inputType === "date") return /^\d{4}-\d{2}-\d{2}$/;
    const placeholder = String(field.placeholder || "").replace(/\s/g, "").toUpperCase();
    const patterns = {
      "DD-MMM-YYYY": /^\d{2}-[A-Z]{3}-\d{4}$/,
      "DD/MM/YYYY": /^\d{2}\/\d{2}\/\d{4}$/,
      "MM/DD/YYYY": /^\d{2}\/\d{2}\/\d{4}$/,
      "YYYY-MM-DD": /^\d{4}-\d{2}-\d{2}$/
    };
    return patterns[placeholder] || null;
  }

  function calendarDateValid(text, field) {
    let year;
    let month;
    let day;
    if (field.inputType === "date" || String(field.placeholder).toUpperCase().replace(/\s/g, "") === "YYYY-MM-DD") {
      [year, month, day] = text.split("-").map(Number);
    } else if (String(field.placeholder).toUpperCase().replace(/\s/g, "") === "DD-MMM-YYYY") {
      const monthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
      const [dateDay, dateMonth, dateYear] = text.split("-");
      day = Number(dateDay);
      month = monthNames.indexOf(dateMonth.toUpperCase()) + 1;
      year = Number(dateYear);
    } else {
      const parts = text.split("/").map(Number);
      const format = String(field.placeholder).toUpperCase().replace(/\s/g, "");
      [day, month, year] = format === "DD/MM/YYYY" ? parts : [parts[1], parts[0], parts[2]];
    }
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) ||
      month < 1 || month > 12 || day < 1) return false;
    return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  root.NadValidator = { validateValue, datePattern, calendarDateValid };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = root.NadValidator;
  }
})(globalThis);
