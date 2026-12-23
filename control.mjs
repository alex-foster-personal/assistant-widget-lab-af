import { createInterface } from "node:readline";
import { initialState, transition } from "./src/model.mjs";

let state = initialState();
try {
  for await (const line of createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  })) {
    if (!line.trim()) continue;
    const action = JSON.parse(line);
    if (action?.type !== "snapshot") state = transition(state, action);
    console.log(JSON.stringify(state));
  }
} catch (error) {
  console.error(`widget-lab: ${error.message}`);
  process.exitCode = 1;
  // Do not wait for the writer to close the pipe (or for Ctrl-D) before exiting.
  process.stdin.destroy();
}
