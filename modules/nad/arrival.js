(function exposeNadArrival(root) {
  "use strict";

  const FIELD_ALIASES = [
    { key: "vessel", label: "Vessel", patterns: [/^vessel$/] },
    { key: "date", label: "Date", patterns: [/^date$/, /^report date$/] },
    { key: "voyageNumber", label: "Voyage Number", patterns: [/^voyage(?: number)?$/] },
    { key: "vesselCargoState", label: "Vessel Cargo State", patterns: [/^vessel cargo state$/, /^cargo state$/] },
    { key: "arrivalUtcHour", label: "UTC Hour", patterns: [/^utc hour$/, /^arrival utc hour$/] },
    { key: "arrivalUtcMinute", label: "UTC Minute", patterns: [/^utc minute$/, /^arrival utc minute$/] },
    { key: "arrivalUtc", label: "UTC", patterns: [/^utc(?: time)?$/, /^arrival utc$/] },
    { key: "arrivalPort", label: "Arrival Port", patterns: [/^arrival port$/, /^port of arrival$/] },
    { key: "waterDensity", label: "Water Density", patterns: [/^water density$/] },
    { key: "euMrv", label: "Report Applicable to EU-MRV?", patterns: [/report applicable to eu.?mrv/, /^eu.?mrv$/] },
    { key: "draftFwd", label: "Draft – Fwd (mtrs)", patterns: [/draft.*fwd/, /forward draft/] },
    { key: "draftMid", label: "Draft – Mid (mtrs)", patterns: [/draft.*mid/, /midship draft/] },
    { key: "draftAft", label: "Draft – Aft (mtrs)", patterns: [/draft.*aft/, /aft draft/] },
    { key: "tugsUsageNumber", label: "Tugs Usage Number", patterns: [/tugs? usage(?: number)?/, /number of tugs/] },
    { key: "remarks", label: "Remarks", patterns: [/^remarks?$/] }
  ];

  function normalizeLabel(value) {
    return String(value || "")
      .normalize("NFKC")
      .replace(/[–—]/g, "-")
      .replace(/\s+/g, " ")
      .replace(/\s*[*:]\s*$/, "")
      .trim()
      .toLowerCase();
  }

  function mapLabel(label) {
    const normalized = normalizeLabel(label);
    return FIELD_ALIASES.find((field) => field.patterns.some((pattern) => pattern.test(normalized))) || null;
  }

  function identifyForm({ pageText, fields, mainTabActive }) {
    const context = normalizeLabel(pageText);
    const mapped = fields.map((field) => mapLabel(field.label)).filter(Boolean);
    const uniqueKeys = new Set(mapped.map((field) => field.key));
    const hasArrivalContext = /\bnad\b/.test(context) && /\barrival\b/.test(context);
    const enoughKnownFields = ["date", "voyageNumber", "arrivalPort", "waterDensity"]
      .filter((key) => uniqueKeys.has(key)).length >= 3;
    if (!hasArrivalContext || !enoughKnownFields || !mainTabActive) {
      return { supported: false, name: null, reason: "This page could not be confidently identified as NAD Report → Arrival → Main." };
    }
    return { supported: true, name: "NAD Arrival – Main", reason: "" };
  }

  root.NadArrival = { FIELD_ALIASES, normalizeLabel, mapLabel, identifyForm };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = root.NadArrival;
  }
})(globalThis);
