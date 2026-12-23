import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { chromium } from "playwright";

const cwd = new URL("..", import.meta.url);
const port = 9464;
const url = `http://127.0.0.1:${port}`;
const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "--strictPort",
  ],
  { cwd: fileURLToPath(cwd), stdio: ["ignore", "pipe", "pipe"] },
);
let browser;
try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(Error("Preview server did not start within 15 seconds.")),
      15000,
    );
    server.stdout.on("data", (data) => {
      // Vite colours the port when CI is set, even though stdout is a pipe.
      if (stripVTControlCharacters(data.toString()).includes(url)) {
        clearTimeout(timeout);
        resolve();
      }
    });
    server.stderr.on("data", (data) => process.stderr.write(data));
    server.on("exit", (code) => {
      clearTimeout(timeout);
      reject(Error(`Preview server exited: ${code}`));
    });
    server.on("error", (cause) => {
      clearTimeout(timeout);
      reject(cause);
    });
  });
  browser = await chromium.launch({
    channel: process.env.WIDGET_LAB_BROWSER || "chrome",
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1360, height: 1180 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);
  await page.getByRole("heading", { name: "A reply you can use" }).waitFor();
  assert.match(
    await page.getByRole("textbox", { name: "Widget source" }).inputValue(),
    /<StylePicker/,
  );
  await page.getByRole("button", { name: "Compact", exact: true }).click();
  await page.getByRole("slider", { name: "Items per reply" }).fill("9");
  assert.equal(
    await page.evaluate(() => window.widgetLab.snapshot().detail),
    9,
  );
  await page.getByRole("button", { name: /Structured widgets/ }).click();
  assert.equal(await page.getByRole("slider").inputValue(), "9");
  assert.equal(
    await page
      .getByRole("button", { name: "Compact", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  const editor = page.getByRole("textbox", { name: "Widget source" });
  await editor.fill(
    '[{"type":"text","text":"<img src=x onerror=alert(1)>"},{"type":"summary"}]',
  );
  await page.getByRole("button", { name: "Apply JSON" }).click();
  assert.equal(await page.locator(".reply-content img").count(), 0);
  assert.match(await page.locator(".reply-content").innerText(), /<img src=x/);
  await editor.fill('[{"type":"script"}]');
  await page.getByRole("button", { name: "Apply JSON" }).click();
  await page.getByRole("alert").waitFor();
  assert.match(await page.locator(".reply-content").innerText(), /<img src=x/);
  console.log(
    "PASS MDX interactions, shared JSON state, literal text, invalid JSON retention",
  );

  await page.getByRole("button", { name: /HTML sandbox/ }).click();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("button", { name: "Add one" }).click();
  assert.equal(await frame.locator("#count").innerText(), "1");
  // Same source must rerun, too.
  await page.getByRole("button", { name: "Run HTML" }).click();
  await frame.locator("#count").filter({ hasText: /^0$/ }).waitFor();
  const artifact = page.frames().find((item) => item.parentFrame());
  assert.ok(artifact);
  assert.equal(
    await artifact.evaluate(() =>
      window.artifactDemo.dispatch({ type: "increment" }),
    ),
    1,
  );
  const boundary = await artifact.evaluate(async () => {
    let parentBlocked = false;
    try {
      void parent.widgetLab;
    } catch {
      parentBlocked = true;
    }
    // A failed fetch alone could be CORS or the network, so ask which CSP
    // directive stopped it.
    const violation = new Promise((resolve) => {
      document.addEventListener(
        "securitypolicyviolation",
        (event) => resolve(event.effectiveDirective),
        { once: true },
      );
      setTimeout(() => resolve("no CSP violation"), 2000);
    });
    await fetch("https://example.com/widget-lab-probe").catch(() => {});
    return { parentBlocked, fetchStoppedBy: await violation };
  });
  assert.deepEqual(boundary, {
    parentBlocked: true,
    fetchStoppedBy: "connect-src",
  });
  console.log(
    "PASS HTML counter and frame API, same-source rerun, parent isolation, CSP blocks fetch",
  );
  await page.getByRole("combobox", { name: "Card count" }).selectOption("100");
  assert.equal(await page.locator(".demo-card").count(), 100);
  await page.getByRole("button", { name: "Unmount preview" }).click();
  assert.equal(await page.locator("iframe").count(), 0);
  assert.equal(await page.locator(".demo-card").count(), 0);
  await page.getByRole("button", { name: "Mount preview" }).click();
  assert.equal(await page.locator(".demo-card").count(), 100);
  assert.equal(await page.locator("iframe").count(), 1);
  await page.getByRole("button", { name: /MDX \+ components/ }).click();
  assert.equal(await page.locator("iframe").count(), 0);
  await page.getByRole("button", { name: "Reset lab" }).click();
  assert.equal(await page.getByRole("slider").inputValue(), "4");
  assert.deepEqual(errors, []);
  await mkdir(new URL(".tmp/", cwd), { recursive: true });
  await page.screenshot({
    path: fileURLToPath(new URL(".tmp/desktop.png", cwd)),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await page.screenshot({
    path: fileURLToPath(new URL(".tmp/mobile.png", cwd)),
    fullPage: true,
  });
  console.log(
    "PASS mount/unmount, mode disposal, reset, desktop/mobile layout, no uncaught errors",
  );
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
