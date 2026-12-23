# Notes for coding agents

Local React and Vite demo of assistant replies with inline controls. No model,
backend or persistence.

- `src/model.mjs`: state, validation and the sandbox document. Every state change
  goes through `transition`, shared by the UI, `window.widgetLab` and
  `control.mjs`. Keep it that way.
- `src/main.jsx`: the interface. `src/reply.mdx`: the MDX sample.
- Check with `npm test`, `npm run build`, `npm run test:browser`.
- Do not loosen the iframe `sandbox` attribute or the CSP in `artifactDocument`.
- Do not add a path that compiles MDX from user input: MDX runs as JavaScript.
- Keep examples made up.
