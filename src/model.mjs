export const MODES = ["mdx", "json", "html"];
export const STYLES = ["Compact", "Balanced", "Detailed"];
export const initialReply = [
  {
    type: "text",
    text: "An assistant can explain an idea and put the controls right here in the reply.",
  },
  { type: "style" },
  { type: "detail" },
  {
    type: "text",
    text: "The model chooses from a small vocabulary. The app owns rendering and actions.",
  },
  { type: "summary" },
];
export const artifactBody = `<style>
body {font:16px system-ui; padding:24px; color:#172d2a; background:#f2f7f3}
button {font:inherit; padding:12px 18px; background:#d4ed82; border:1px solid #58753b; border-radius:8px; cursor:pointer}
output {display:block; margin:20px 0; font-size:36px}
</style>
<h2>A tiny, independent widget</h2>
<p>This counter lives in its own sandboxed document.</p>
<output id="count">0</output>
<button id="increment">Add one</button>
<script>
window.artifactDemo = {
 dispatch(action) {
  if (action.type !== 'increment') throw Error('Unknown action');
  const output = document.getElementById('count');
  output.textContent = Number(output.textContent) + 1;
  return Number(output.textContent);
 },
 snapshot() { return Number(document.getElementById('count').textContent); }
};
document.getElementById('increment').onclick = () => window.artifactDemo.dispatch({type:'increment'});
</script>`;

export function validateReply(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 30)
    throw Error("Reply must contain 1 to 30 blocks.");
  for (const block of value) {
    if (!block || typeof block !== "object" || Array.isArray(block))
      throw Error("Each block must be an object.");
    if (!["text", "style", "detail", "summary"].includes(block.type))
      throw Error("Unknown block type. Use text, style, detail, or summary.");
    const keys = block.type === "text" ? ["type", "text"] : ["type"];
    if (Object.keys(block).some((key) => !keys.includes(key)))
      throw Error(
        "Unexpected block property. Executable code and arbitrary props are not supported.",
      );
    if (
      block.type === "text" &&
      (typeof block.text !== "string" || block.text.length > 4000)
    )
      throw Error("Text must be a string of at most 4000 characters.");
  }
  return value;
}

export function initialState() {
  return {
    mode: "mdx",
    style: "Balanced",
    detail: 4,
    count: 1,
    mounted: true,
    reply: structuredClone(initialReply),
    jsonSource: JSON.stringify(initialReply, null, 2),
    htmlSource: artifactBody,
    htmlApplied: artifactBody,
    htmlRun: 0,
  };
}

// Shared by the UI, window.widgetLab, and the JSON-lines CLI.
export function transition(state, action) {
  if (!action || typeof action !== "object" || Array.isArray(action))
    throw Error("Action must be an object.");
  switch (action.type) {
    case "mode":
      if (!MODES.includes(action.value))
        throw Error("Mode must be mdx, json, or html.");
      return { ...state, mode: action.value };
    case "style":
      if (!STYLES.includes(action.value))
        throw Error("Unknown response style.");
      return { ...state, style: action.value };
    case "detail":
      if (
        !Number.isInteger(action.value) ||
        action.value < 1 ||
        action.value > 12
      )
        throw Error("Detail must be an integer from 1 to 12.");
      return { ...state, detail: action.value };
    case "count":
      if (![1, 25, 100].includes(action.value))
        throw Error("Count must be 1, 25, or 100.");
      return { ...state, count: action.value };
    case "mounted":
      if (typeof action.value !== "boolean")
        throw Error("Mounted must be true or false.");
      return { ...state, mounted: action.value };
    case "edit":
      if (
        !["json", "html"].includes(action.target) ||
        typeof action.value !== "string" ||
        action.value.length > 50000
      )
        throw Error(
          "Edit requires json/html target and a string of at most 50000 characters.",
        );
      return {
        ...state,
        [action.target === "json" ? "jsonSource" : "htmlSource"]: action.value,
      };
    case "apply":
      if (action.target === "json")
        return { ...state, reply: validateReply(JSON.parse(state.jsonSource)) };
      if (action.target === "html")
        return {
          ...state,
          htmlApplied: state.htmlSource,
          htmlRun: state.htmlRun + 1,
        };
      throw Error("Apply target must be json or html.");
    case "reset":
      // A new run number remounts the frame, so its widget restarts as well.
      return { ...initialState(), htmlRun: state.htmlRun + 1 };
    default:
      throw Error("Unknown action type.");
  }
}

export function artifactDocument(body) {
  // First policy remains in force even if later markup adds another CSP.
  // This is a local experiment, not a complete hostile-code containment service:
  // iframe self-navigation and CPU/memory exhaustion still need host controls.
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"></head><body>${body}</body></html>`;
}
