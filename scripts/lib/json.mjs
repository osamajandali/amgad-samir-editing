// Readable JSON for reel.json: small objects and arrays of numbers stay on one line,
// so a caption is one line and Claude/humans can scan and edit captions quickly.
export function stringify(value, indent = "") {
  const one = JSON.stringify(value);
  if (value === null || typeof value !== "object") return one;
  const inner = indent + "  ";
  if (Array.isArray(value)) {
    if (!value.length) return "[]";
    if (value.every((v) => v === null || typeof v !== "object")) return one.replace(/,/g, ", ");
    return "[\n" + value.map((v) => inner + stringify(v, inner)).join(",\n") + "\n" + indent + "]";
  }
  const entries = Object.entries(value);
  if (!entries.length) return "{}";
  const flat = entries.every(([, v]) => v === null || typeof v !== "object" || (Array.isArray(v) && v.every((x) => typeof x !== "object")));
  if (flat && one.length <= 220) return one.replace(/":/g, '": ').replace(/,"/g, ', "');
  return "{\n" + entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${stringify(v, inner)}`).join(",\n") + "\n" + indent + "}";
}
