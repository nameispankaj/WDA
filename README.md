# Jot ERP Test Data Generator

A Manifest V3 Chrome extension for generating synthetic preview values and filling supported visible form controls in Jot ERP. It starts with a fail-closed detector for **NAD Report → Arrival → Main**. The Jot ERP application and its backend are not modified.

## Features

- User-configured exact HTTPS origin; extension code is injected only after the user opens the popup and requests detection.
- Visible-label and accessible-control based form detection, required/disabled/read-only detection, and actual rendered dropdown options.
- Gemini-generated structured test data with Normal, Boundary, Negative, and Missing profiles.
- Editable preview, per-field regeneration, basic validation, and explicit fill confirmation.
- React-compatible native input events and UI selection for rendered dropdowns; values are re-identified and verified after page updates.
- Empty-fields-only filling by default. Replacing/clearing existing values requires a separate setting and confirmation.
- Never saves, submits, approves, calls application APIs, or accesses React internals.

## Technology and structure

- Chrome Extension Manifest V3, HTML, CSS, and vanilla JavaScript.
- Gemini API calls run from the MV3 service worker. Field detection and fill behavior are isolated in the injected content modules.
- `manifest.json`: permissions and extension entry points.
- `popup/`: configuration, detection, preview, and user confirmation UI.
- `background/`: Gemini request message handling.
- `content/`: visible DOM detection and UI-based React-compatible filling.
- `modules/nad/`: NAD Arrival mapping and validation.
- `services/`: prompt construction and Gemini API client.
- `tests/`: Node.js built-in automated tests.

## Requirements and limitations

- Chrome 103 or newer.
- A Gemini API key with access to at least one model that supports `generateContent`. The extension discovers models available to that key and prefers an available Flash model; enter a model name to select a specific available model.
- The production Jot ERP origin and a real NAD Arrival Main page were not supplied in this repository. Therefore, actual Jot ERP compatibility, business rules, field formats, and custom-widget behavior are **not verified**. Detection intentionally refuses pages that do not expose both NAD/Arrival context and enough expected fields. Some custom date pickers or dropdowns may be reported unsupported.
- No Jot ERP screenshot was present in the repository. The local `tests/fixtures/nad-arrival.html` fixture exercises accessible labels, native controls, a custom dropdown, and event-driven field updates, but is not a substitute for testing the production React page.
- Vessel selection is deliberately not generated or changed. Business limits for water density, drafts, voyage relationships, and dates remain unverified unless present as a native control constraint.
- Boundary values use only observable constraints such as `maxlength`; unknown numeric/date business limits are not invented. Negative values may be rejected by native controls or the application, and the extension reports that rather than bypassing validation.
- The extension never performs a save or submit. Testers must use the application manually if they wish to continue.

## Gemini key and privacy

1. Create or obtain an API key in Google's Gemini developer tooling and confirm that the key has access to a generation-capable model.
2. Open the extension popup, enter the exact Jot ERP HTTPS origin, paste the key, and optionally enter a model identifier.
3. Click **Save settings**, then **Test Gemini**.

The key is stored in `chrome.storage.local` in the current Chrome profile. This is client-side storage, not a secure backend secret store; anyone able to access the browser profile or extension context may be able to retrieve it. The key is sent to Google's Gemini API over HTTPS using the API-key header and is never written to extension logs.

Only supported form metadata and the currently visible choices for dropdowns are sent to Gemini. Existing field values, page HTML, credentials, cookies, and application authentication data are not included. Do not use the extension with confidential or personal data. A team-wide deployment should place Gemini behind an authenticated backend proxy; the DOM detection/filling modules can remain unchanged.

Free-tier model availability, quotas, and rate limits depend on Google's current policies and the individual API key. Model discovery and clear quota/network errors are implemented, but no particular free quota is guaranteed.

## Install unpacked

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked** and choose this project directory.
4. Open the extension popup and enter Jot ERP's exact HTTPS origin (for example `https://erp.example.com`, without a path).
5. Add a Gemini API key, save, and test the connection.
6. Open the matching Jot ERP page, navigate to NAD Report → Add → Arrival → Main, then open the extension.
7. Click **Detect form**. Confirm that the reported form and field labels match the page.
8. Acknowledge the metadata disclosure, choose a profile, and generate. Review and edit the preview.
9. Keep **Replace existing values** unchecked to fill only empty fields. If replacement is needed, enable it and confirm both prompts.
10. Inspect all field-level results. The extension leaves the form open and unsaved.

## Use and safety

The popup shows connection/form status, labels, detected types, required status, options, and basic validation warnings. Generation requires an explicit acknowledgement because visible field labels and option lists are sent to Gemini. `Missing Data` and `Negative Data` are test inputs, not submission recommendations. The extension never automatically clears an existing value unless replacement is enabled and separately confirmed.

If the form, page URL, or field structure changes between preview and fill, the operation stops and asks for fresh detection. If any target cannot be identified confidently, is hidden/disabled/read-only, or has unreadable options, it is skipped or reported unsupported. It does not use position-only field matching, generated class names, React internals, hidden values, or undocumented application APIs.

## Supported forms

- NAD Report → Arrival → Main: initial targeted configuration only; requires manual verification against the real Jot ERP page.
- Other NAD tabs, report types, and ERP modules are not implemented.

## Tests

Run the focused automated checks with Node.js 18 or newer:

```sh
node --test tests/*.test.js
```

These tests cover manifest permission scope, basic NAD mapping and identification, metadata prompt constraints, generic input validation, and the absence of save/submit calls in the extension's fill path. They do **not** substitute for real-browser verification with Jot ERP, Gemini credentials, or the application's custom React controls.

The local fixture at `tests/fixtures/nad-arrival.html` can also be opened directly in Chrome for a browser smoke test. Its scripts use a minimal Chrome runtime stub and its form is synthetic; it does not verify production React integration.

## Troubleshooting

- **Not connected / wrong origin:** enter the exact HTTPS origin; subdomains and alternate ports are distinct origins.
- **Form unsupported:** ensure the visible page context contains NAD and Arrival and that enough expected Main fields are rendered. Verify labels are accessible; no class-name selectors are used.
- **Options unavailable:** open the relevant dropdown once in the application and detect again. The extension does not invent an option.
- **Gemini key/model error:** save the key, leave the model blank to discover an available Flash model, or select a model returned by the API key's model list.
- **Quota/network error:** check connectivity and the current key's API quota. The extension does not retry automatically.
- **React reverted a value:** the field is reported as failed; do not save. Report the control as unsupported until verified against the actual UI.

## Add a future module

Keep module-specific label aliases and any verified constraints in a module directory. Add a form identity rule that fails closed, then a validator for only documented/native constraints. Reuse the generic prompt service, UI confirmation flow, visible DOM detector, and filler; do not add application API calls or hardcode dropdown data. Verify the module against its real page and add focused tests before advertising support.
