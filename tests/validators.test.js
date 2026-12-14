"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { validateValue } = require("../modules/nad/nadValidator.js");
const { mapLabel, identifyForm } = require("../modules/nad/arrival.js");
const { buildPrompt } = require("../services/promptBuilder.js");

test("maps the supported NAD Arrival Main labels", () => {
  assert.equal(mapLabel("Draft – Fwd (mtrs)").key, "draftFwd");
  assert.equal(mapLabel("Arrival Port").key, "arrivalPort");
  assert.equal(mapLabel("UTC Hour").key, "arrivalUtcHour");
  assert.equal(mapLabel("not a supported field"), null);
});

test("form identification fails closed without NAD Arrival context", () => {
  const fields = [
    { label: "Date" },
    { label: "Voyage Number" },
    { label: "Arrival Port" }
  ];
  assert.equal(identifyForm({ pageText: "NAD Report Arrival Main", fields, mainTabActive: true }).supported, true);
  assert.equal(identifyForm({ pageText: "NAD Report Arrival Main", fields, mainTabActive: false }).supported, false);
  assert.equal(identifyForm({ pageText: "Voyage planning", fields, mainTabActive: true }).supported, false);
});

test("validates only observable control constraints", () => {
  assert.equal(validateValue({ required: true, type: "text" }, "").valid, false);
  assert.equal(validateValue({ type: "number" }, "not numeric").messages[0], "Invalid numeric value.");
  assert.equal(validateValue({ type: "dropdown", options: ["Laden"] }, "Ballast").valid, false);
  assert.equal(validateValue({ type: "text", maxLength: 4 }, "remarks").valid, false);
  assert.match(validateValue({ type: "number" }, "1.025").constraints, /unverified/i);
  assert.equal(validateValue({ type: "date", inputType: "date" }, "2026-12-14").valid, true);
  assert.equal(validateValue({ type: "date", inputType: "date" }, "14-Dec-2026").valid, false);
  assert.equal(validateValue({ type: "date", inputType: "date" }, "2026-02-31").valid, false);
});

test("prompt contains only supplied metadata and asks Gemini to obey real options", () => {
  const prompt = buildPrompt({
    formName: "NAD Arrival – Main",
    profile: "Normal Data",
    fields: [{
      key: "vesselCargoState",
      label: "Vessel Cargo State",
      type: "dropdown",
      required: true,
      options: ["Laden", "Ballast"]
    }]
  });
  assert.match(prompt, /Laden/);
  assert.match(prompt, /Use only a supplied option/);
  assert.doesNotMatch(prompt, /customerName|password|page HTML/i);
});
