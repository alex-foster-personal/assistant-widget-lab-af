import React, { useSyncExternalStore, useId } from "react";
import { createRoot } from "react-dom/client";
import Reply from "./reply.mdx";
import mdxSource from "./reply.mdx?raw";
import {
  initialState,
  transition,
  artifactDocument,
  STYLES,
} from "./model.mjs";
import "./style.css";

let state = initialState();
let error = "";
let snapshot = { state, error };
const listeners = new Set();
function dispatch(action) {
  try {
    state = transition(state, action);
    error = "";
  } catch (cause) {
    error = cause.message;
    snapshot = { state, error };
    listeners.forEach((listener) => listener());
    throw cause;
  }
  snapshot = { state, error };
  listeners.forEach((listener) => listener());
  return structuredClone(state);
}
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const useLab = () => useSyncExternalStore(subscribe, () => snapshot);
// A narrow local control API. No message listener is installed for the frame.
window.widgetLab = Object.freeze({
  dispatch,
  snapshot: () => structuredClone(state),
});
function act(action) {
  try {
    dispatch(action);
  } catch {
    /* Error is displayed by the shared store. */
  }
}

function StylePicker() {
  const { state } = useLab();
  return (
    <fieldset className="widget">
      <legend>Response style</legend>
      <div className="choices">
        {STYLES.map((style) => (
          <button
            key={style}
            aria-pressed={state.style === style}
            onClick={() => act({ type: "style", value: style })}
          >
            {style}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
function DetailSlider() {
  const { state } = useLab();
  const id = useId();
  return (
    <div className="widget">
      <label htmlFor={id}>
        Items per reply <strong>{state.detail}</strong>
      </label>
      <input
        id={id}
        type="range"
        min="1"
        max="12"
        value={state.detail}
        onChange={(event) =>
          act({ type: "detail", value: Number(event.target.value) })
        }
      />
      <div className="range-labels">
        <span>Just the essentials</span>
        <span>Room to explore</span>
      </div>
    </div>
  );
}
function Summary() {
  const { state } = useLab();
  return (
    <div className="summary" aria-live="polite">
      <span className="dot" />
      <span>
        Your assistant would return <strong>{state.detail} items</strong> in a{" "}
        <strong>{state.style.toLowerCase()}</strong> reply.
      </span>
    </div>
  );
}
const components = { StylePicker, DetailSlider, Summary };
function StructuredReply() {
  const { state } = useLab();
  return (
    <>
      <h1>A reply you can use</h1>
      {state.reply.map((block, index) => {
        if (block.type === "text") return <p key={index}>{block.text}</p>;
        const Component = {
          style: StylePicker,
          detail: DetailSlider,
          summary: Summary,
        }[block.type];
        return <Component key={index} />;
      })}
    </>
  );
}

const descriptions = {
  mdx: [
    "Prose meets components",
    "Trusted Markdown + JSX, compiled at build time. Edit src/reply.mdx to experiment.",
  ],
  json: [
    "The model supplies data",
    "Edit the blocks. Your app validates the vocabulary and renders its own components.",
  ],
  html: [
    "A little room for code",
    "Edit HTML and JavaScript, then run it in a sandboxed frame. Each run starts fresh.",
  ],
};

function App() {
  const { state, error } = useLab();
  const source =
    state.mode === "mdx"
      ? mdxSource
      : state.mode === "json"
        ? state.jsonSource
        : state.htmlSource;
  return (
    <div className="shell">
      <header>
        <a className="brand" href="#">
          ◈ <span>assistant / lab</span>
        </a>
        <span className="local">LOCAL EXPERIMENT · NO MODEL CONNECTED</span>
      </header>
      <section className="intro">
        <span className="eyebrow">BEYOND THE CHAT BUBBLE</span>
        <h1>
          Give your replies
          <br />
          <em>something to do.</em>
        </h1>
        <p>
          Three ways to turn assistant output into a useful interface.
          <br />
          Same idea. Different boundaries.
        </p>
      </section>
      <nav aria-label="Rendering mode">
        {[
          ["mdx", "01", "MDX + components"],
          ["json", "02", "Structured widgets"],
          ["html", "03", "HTML sandbox"],
        ].map(([mode, number, label]) => (
          <button
            key={mode}
            aria-pressed={mode === state.mode}
            onClick={() => act({ type: "mode", value: mode })}
          >
            <small>{number}</small>
            {label}
            <span>↗</span>
          </button>
        ))}
      </nav>
      <section className="workspace">
        <div className="source-pane">
          <div className="pane-heading">
            <span>THE SOURCE</span>
            <span>
              {state.mode === "mdx"
                ? "reply.mdx"
                : state.mode === "json"
                  ? "reply.json"
                  : "widget.html"}
            </span>
          </div>
          <div className="source-note">
            <h2>{descriptions[state.mode][0]}</h2>
            <p>{descriptions[state.mode][1]}</p>
          </div>
          <textarea
            aria-label="Widget source"
            spellCheck="false"
            readOnly={state.mode === "mdx"}
            value={source}
            onChange={(event) =>
              act({
                type: "edit",
                target: state.mode,
                value: event.target.value,
              })
            }
          />
          <div className="source-footer">
            {state.mode === "mdx" ? (
              <span>Local file → MDX compiler → React</span>
            ) : (
              <button
                className="primary"
                onClick={() => act({ type: "apply", target: state.mode })}
              >
                {state.mode === "html" ? "Run HTML" : "Apply JSON"}{" "}
                <span>→</span>
              </button>
            )}
          </div>
        </div>
        <div className="preview-pane">
          <div className="pane-heading">
            <span>THE ASSISTANT REPLY</span>
            <span className="live">● interactive</span>
          </div>
          <div className="reply">
            <div className="avatar">a</div>
            <div className="reply-content">
              {!state.mounted ? (
                <div className="paused">
                  <h2>Preview unmounted</h2>
                  <p>
                    Its components and frame have been removed. Mount it to
                    start again.
                  </p>
                </div>
              ) : state.mode === "mdx" ? (
                <Reply components={components} />
              ) : state.mode === "json" ? (
                <StructuredReply />
              ) : (
                <>
                  <p>A custom widget can live beside the explanation.</p>
                  <iframe
                    key={state.htmlRun}
                    title="HTML artifact"
                    sandbox="allow-scripts"
                    referrerPolicy="no-referrer"
                    srcDoc={artifactDocument(state.htmlApplied)}
                  />
                  <p className="footnote">
                    Opaque origin · no host bridge · fetch and subresources
                    blocked by CSP. This demo does not contain CPU exhaustion or
                    all navigation paths.
                  </p>
                </>
              )}
            </div>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
      </section>
      <section className="load-panel">
        <div>
          <span className="eyebrow">TRY THE LIFECYCLE</span>
          <h2>How much stays alive?</h2>
          <p>
            Extra cards share React. Only the active HTML preview gets a frame.
          </p>
        </div>
        <div className="load-controls">
          <label>
            Card count{" "}
            <select
              aria-label="Card count"
              value={state.count}
              onChange={(event) =>
                act({ type: "count", value: Number(event.target.value) })
              }
            >
              {[1, 25, 100].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <button
            onClick={() => act({ type: "mounted", value: !state.mounted })}
          >
            {state.mounted ? "Unmount preview" : "Mount preview"}
          </button>
          <button onClick={() => act({ type: "reset" })}>Reset lab</button>
        </div>
        <div className="counts">
          <span>
            <strong>{state.mounted ? state.count : 0}</strong> demo cards
            mounted
          </span>
          <span>
            <strong>{state.mounted && state.mode === "html" ? 1 : 0}</strong>{" "}
            artifact frames
          </span>
          <span>
            Use DevTools / native profiler for RAM; these counts are not memory
            measurements.
          </span>
        </div>
        {state.mounted && (
          <div className="stress-grid">
            {Array.from({ length: state.count }, (_, i) => (
              <div className="demo-card" key={i}>
                <span>Inline card {String(i + 1).padStart(2, "0")}</span>
                <strong>{state.style}</strong>
                <span>{state.detail} items per reply</span>
              </div>
            ))}
          </div>
        )}
      </section>
      <footer>
        Start with structured widgets. Use MDX for authored compositions. Open a
        sandbox when the reply needs its own code.
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
