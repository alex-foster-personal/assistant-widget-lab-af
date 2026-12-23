# assistant-widget-lab-af

Started Fri 16 Oct 2026 as a private tool. This public copy was cleaned up and published, with a fresh history, on Wed 23 Dec 2026.

A small local React and Vite demo that compares three ways to put working
controls inside an assistant's reply: compiled MDX, validated JSON blocks, and
HTML in a sandboxed iframe. It is for developers deciding how their own chat
interface should render interactive replies.

![Walkthrough of the demo page: picking a reply style, dragging a slider, editing the JSON behind a reply, and pressing a button inside a sandboxed HTML widget.](docs/demo.gif)

No model is connected. There is no backend, persistence or telemetry, and all
examples are made up.

## Requirements

- Node.js 20.19 or a later 20.x, or 22.12 or newer, with npm
- For the browser test only: Google Chrome, or Playwright's Chromium

## Install

```sh
git clone https://github.com/alex-foster-personal/assistant-widget-lab-af.git
cd assistant-widget-lab-af
npm ci
```

## Use

```sh
npm run dev
```

Open http://127.0.0.1:9463 and stop with Ctrl-C. The server listens on loopback
only and fails if the port is taken. `npm run build` makes a production build in
`dist/`, and `npm run preview` serves it on the same port.

In the page:

1. **MDX + components:** change the response style and the items slider. The
   source pane is read-only. Edit `src/reply.mdx` in your editor while
   `npm run dev` is running to change the reply.
2. **Structured widgets:** the same controls, described by a JSON array you can
   edit. Apply JSON checks the whole reply before replacing the old one. For
   example:

   ```json
   [
     { "type": "text", "text": "Pick a style for Example Person." },
     { "type": "style" },
     { "type": "detail" },
     { "type": "summary" }
   ]
   ```

3. **HTML sandbox:** edit the HTML and JavaScript, then Run HTML. Each run makes
   a new frame.

The lower panel shows 1, 25 or 100 cards and unmounts or remounts the preview.

### From the browser console

The page's controls and this API go through the same function:

```js
window.widgetLab.dispatch({ type: "mode", value: "json" });
window.widgetLab.dispatch({ type: "style", value: "Compact" });
window.widgetLab.dispatch({ type: "detail", value: 8 });
window.widgetLab.dispatch({ type: "count", value: 25 });
window.widgetLab.dispatch({ type: "mounted", value: false });
window.widgetLab.dispatch({ type: "edit", target: "json", value: '[{"type":"summary"}]' });
window.widgetLab.dispatch({ type: "apply", target: "json" });
window.widgetLab.snapshot();
window.widgetLab.dispatch({ type: "reset" });
```

`edit` and `apply` also take `target: "html"`. `dispatch` throws on invalid
input, the page shows the same message, and the last applied content stays.

Inside the sample HTML widget's own frame (pick that frame in the console),
`window.artifactDemo.dispatch({ type: "increment" })` and
`window.artifactDemo.snapshot()` match its button.

### From the command line

```sh
echo '{"type":"detail","value":8}' | npm run --silent control
```

It reads one JSON action per line and prints the whole state after each.
`{"type":"snapshot"}` prints the state without changing it. On invalid input it
writes the error to stderr and exits with status 1. It keeps its own state in
memory and does not control an open browser page.

## How it works

```text
src/reply.mdx  -> @mdx-js/rollup at build time -> React components
JSON editor    -> validateReply                -> allowlisted React components
HTML editor    -> artifactDocument (adds CSP)  -> iframe sandbox="allow-scripts"
page, window.widgetLab, control.mjs            -> transition() in src/model.mjs
```

The MDX and JSON modes share the same components and the same selections. The
iframe has no same-origin access, so it cannot reach the page's DOM or
`window.widgetLab`. Its Content Security Policy blocks fetch, external scripts,
styles and images, workers, nested frames, forms and objects. Inline scripts,
inline styles and `data:` images are allowed.

## Test

```sh
npm test
npm run build
npm run test:browser
```

`npm test` checks validation, state changes, the sandbox document and the command
line tool. `npm run test:browser` needs the build first. It serves `dist/` on port
9464, drives a headless Chrome, and writes screenshots to `.tmp/`. To use
Playwright's Chromium in place of Chrome:

```sh
npx playwright install chromium
WIDGET_LAB_BROWSER=chromium npm run test:browser
```

## Uninstall

Nothing is installed outside this folder by `npm ci`, apart from npm's own
download cache. Delete the folder. If you ran `npx playwright install`, that
browser is in Playwright's cache and `npx playwright uninstall` removes it, so
run that before deleting the folder.

## Known gaps

- The sandbox is not safe for hostile code. It does not limit CPU or memory, and
  it does not stop the frame from navigating itself to another address, which can
  send data out. The policy is not designed to block every network route (WebRTC,
  for example). Never put secrets or native app commands inside it.
- MDX is executable JavaScript. Only compile files you trust.
- There is no streaming parser, model connection or action backend.
- The card and frame counts show what is mounted. They are not memory
  measurements, and no memory or speed results are claimed.
- There is no Electron or Tauri shell.
- State is lost on reload.

## Ideas for your own assistant

Start with streamed text plus complete, validated JSON blocks, and render a block
only once it is complete. Give blocks stable ids and keep widget values apart from
the transcript. Send narrow, checked actions back to the assistant, and keep your
normal approval step for anything with real effects. Use MDX for layouts you write
yourself, and a sandbox only when a reply needs its own code.

Further reading:
[MDX](https://mdxjs.com/docs/getting-started/),
[MDX runs code](https://mdxjs.com/packages/mdx/),
[iframe sandbox](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe).

## Licence

Apache-2.0, see [LICENSE](LICENSE). Copyright 2026 Alex Foster.
