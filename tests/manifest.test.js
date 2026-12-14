"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

test("manifest is MV3 and keeps website access user-initiated", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(new Set(manifest.permissions), new Set(["activeTab", "scripting", "storage"]));
  assert.deepEqual(manifest.host_permissions, ["https://generativelanguage.googleapis.com/*"]);
  assert.equal(manifest.content_scripts, undefined);
  assert.equal(manifest.action.default_popup, "popup/popup.html");
});

test("the popup does not contain automatic save or submit actions", () => {
  const files = [
    "popup/popup.js",
    "content/formFiller.js",
    "content/content.js"
  ];
  for (const relativePath of files) {
    const source = fs.readFileSync(path.join(root, relativePath), "utf8");
    assert.doesNotMatch(source, /\.submit\s*\(|requestSubmit\s*\(/);
    assert.doesNotMatch(source, /getElementById\(["'](?:save|submit|approve)[^"']*["']\)/i);
  }
});

test("page interaction modules do not call application network APIs", () => {
  const files = [
    "content/content.js",
    "content/formDetector.js",
    "content/formFiller.js",
    "content/reactAdapter.js",
    "content/dropdownHandler.js",
    "content/datePickerHandler.js"
  ];
  for (const relativePath of files) {
    const source = fs.readFileSync(path.join(root, relativePath), "utf8");
    assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|WebSocket/);
  }
});
