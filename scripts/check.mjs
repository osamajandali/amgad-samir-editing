#!/usr/bin/env node
// Run `hyperframes check` on a reel and report only findings that need action.
//
//   node scripts/check.mjs reels/<slug>
//
// Filtered out (accepted by design of this toolkit, see CLAUDE.md → "Known check findings"):
//   - nested_structure_needs_subcomposition / timeline_track_too_dense / composition_file_too_large: the builder
//     deliberately writes one self-contained index.html instead of one sub-composition per caption.
//     Studio-readability hints only.
//   - contrast on the top-left series label: white label + drop shadow over the light marble wall is the
//     brand look from the reference reel.
//   - content_overlap inside a caption line: the echo trail is stacked copies of the same words.
import path from "node:path";
import { hf } from "./lib/env.mjs";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node scripts/check.mjs reels/<slug>");
  process.exit(1);
}
const ACCEPTED = new Set(["nested_structure_needs_subcomposition", "timeline_track_too_dense", "composition_file_too_large"]);
const r = hf(["check", path.resolve(dir), "--json"], { capture: true, allowFail: true });
let report;
try {
  report = JSON.parse(r.stdout.slice(r.stdout.indexOf("{")));
} catch {
  console.log(r.stdout || r.stderr);
  console.error("Could not parse check output (shown above).");
  process.exit(1);
}

const findings = [];
(function walk(o, section) {
  if (Array.isArray(o)) return o.forEach((v) => walk(v, section));
  if (!o || typeof o !== "object") return;
  if (o.code && (o.severity || o.level)) findings.push({ section, ...o });
  for (const [k, v] of Object.entries(o)) walk(v, ["lint", "runtime", "layout", "motion", "contrast"].includes(k) ? k : section);
})(report, "");

const relevant = findings.filter((f) => {
  if (ACCEPTED.has(f.code)) return false;
  const where = `${f.selector || ""} ${f.elementId || ""} ${f.message || ""}`;
  if (f.code === "content_overlap" && /cap-\d+-pos/.test(where)) return false;
  if (f.code === "contrast_aa_failure" && /(#series-label|> b:nth-of-type)/.test(where)) return false;
  return true;
});

const errors = relevant.filter((f) => (f.severity || f.level) === "error");
const warns = relevant.filter((f) => (f.severity || f.level) === "warning");
for (const f of relevant)
  console.log(`${(f.severity || f.level).toUpperCase().padEnd(7)} [${f.section || "?"}] ${f.code}: ${f.message || ""}${f.selector ? `\n        at ${f.selector}` : ""}${f.fixHint || f.fix ? `\n        fix: ${f.fixHint || f.fix}` : ""}`);
console.log(`\n${errors.length} error(s), ${warns.length} warning(s) after filtering ${findings.length - relevant.length} accepted finding(s).`);
if (report.browserSkipped) console.log("NOTE: browser audits were skipped (lint errors?) — layout/contrast results are empty, not clean.");
process.exit(errors.length ? 1 : 0);
