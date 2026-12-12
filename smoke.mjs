#!/usr/bin/env node
// Smoke check directly against skills/grill-with-ui/{server.mjs,monitor.mjs}:
// new, monitor, patch (valid + bad round rejection), GET /state, CSRF checks,
// POST /send, pending, wait (wake + timeout 124 + server_gone exit 2),
// list, stop, url live/dead PID check, and GRILL_AGENT_CMD stdout isolation.

import { spawn, spawnSync, execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.join(HERE, "skills", "grill-with-ui", "server.mjs");
const MONITOR = path.join(HERE, "skills", "grill-with-ui", "monitor.mjs");
const node = process.execPath;
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "grill-smoke-"));
const baseEnv = { ...process.env, GRILL_HOME: tmpHome };
delete baseEnv.GRILL_AGENT_CMD;

const activeProcs = new Set();

function fail(msg) {
  throw new Error("smoke: " + msg);
}

function track(proc) {
  activeProcs.add(proc);
  proc.on("exit", () => activeProcs.delete(proc));
  return proc;
}

function readyUrl(out) {
  for (const line of out.split("\n")) {
    if (!line.trim()) continue;
    try {
      const event = JSON.parse(line);
      if (event.type === "ready" && event.url) return event.url;
    } catch { /* not json yet */ }
  }
  return null;
}

async function waitFor(pred, ms, label, debug = () => "") {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (pred()) return;
    await new Promise((r) => setTimeout(r, 40));
  }
  fail("timed out waiting for " + label + "\n" + debug());
}

async function stopProc(proc) {
  if (!proc || proc.exitCode !== null) return;
  proc.kill("SIGTERM");
  await new Promise((resolve) => {
    const timer = setTimeout(() => { proc.kill("SIGKILL"); resolve(); }, 2000);
    proc.on("exit", () => { clearTimeout(timer); resolve(); });
  });
}

async function runSuite() {
  // 1. Create session, test valid patch + non-numeric round rejection.
  const created = JSON.parse(execFileSync(node, [SERVER, "new", "--topic", "smoke"], {
    cwd: HERE,
    env: baseEnv,
    encoding: "utf8",
  }));
  const dir = created.session;
  const wake = path.join(dir, "wake.jsonl");

  const patchOut = JSON.parse(execFileSync(node, [SERVER, "patch", "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    encoding: "utf8",
    input: JSON.stringify({
      agent: { status: "waiting", handled: 0 },
      questions: [{
        id: "q1",
        round: 1,
        title: "Smoke Q1?",
        options: [{ k: "A", text: "Yes" }],
        rec: { option: "A", why: "test" },
      }],
    }),
  }));
  if (!patchOut.ok || patchOut.questions !== 1 || patchOut.handled !== 0) {
    fail("unexpected patch output: " + JSON.stringify(patchOut));
  }

  let badRoundRejected = false;
  try {
    execFileSync(node, [SERVER, "patch", "--session", dir], {
      cwd: HERE,
      env: baseEnv,
      stdio: "pipe",
      input: JSON.stringify({
        questions: [{ id: "q-bad", round: "Round 1", title: "Bad", rec: { option: "A", why: "x" } }],
      }),
    });
  } catch {
    badRoundRejected = true;
  }
  if (!badRoundRejected) fail("non-numeric round was not rejected");

  let badTermsRejected = false;
  try {
    execFileSync(node, [SERVER, "patch", "--session", dir], {
      cwd: HERE,
      env: baseEnv,
      stdio: "pipe",
      input: JSON.stringify({ terms: "not-an-array" }),
    });
  } catch {
    badTermsRejected = true;
  }
  if (!badTermsRejected) fail("non-array terms was not rejected");

  // 2. Start monitor without GRILL_AGENT_CMD.
  const mon = track(spawn(node, [MONITOR, "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    stdio: ["ignore", "pipe", "pipe"],
  }));

  let out = "";
  let err = "";
  mon.stdout.on("data", (chunk) => { out += chunk.toString("utf8"); });
  mon.stderr.on("data", (chunk) => { err += chunk.toString("utf8"); });

  await waitFor(() => readyUrl(out), 5000, "ready", () => out + err);
  const url = readyUrl(out);

  // 3. Verify live `url` and `list`.
  const liveUrl = execFileSync(node, [SERVER, "url", "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    encoding: "utf8",
  }).trim();
  if (liveUrl !== url) fail("url mismatch: " + liveUrl + " vs " + url);

  const sessionToken = execFileSync(node, [SERVER, "token", "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    encoding: "utf8",
  }).trim();
  if (sessionToken.length < 32) fail("expected >= 32-char session token");
  const secretStat = fs.statSync(path.join(dir, "session.secret"));
  if ((secretStat.mode & 0o777) !== 0o600) {
    fail("expected session.secret mode 0600, got " + (secretStat.mode & 0o777).toString(8));
  }
  const exactOrigin = new URL(url).origin;

  const listed = JSON.parse(execFileSync(node, [SERVER, "list"], {
    cwd: HERE,
    env: baseEnv,
    encoding: "utf8",
  }));
  if (!listed.some((s) => s.id === created.id && s.liveUrl === url)) {
    fail("list did not report active session: " + JSON.stringify(listed));
  }

  // 4. Verify per-session auth (F1), strict exact-port Origin (F1), content-type, fixed JSON error (F8).
  const unauthState = await fetch(url + "state", { cache: "no-store" });
  if (unauthState.status !== 401) fail("expected 401 for unauthenticated GET /state, got " + unauthState.status);

  const unauthEvents = await fetch(url + "events", { cache: "no-store" });
  if (unauthEvents.status !== 401) fail("expected 401 for unauthenticated GET /events, got " + unauthEvents.status);

  const unauthSend = await fetch(url + "send", {
    method: "POST",
    headers: { "content-type": "application/json", origin: exactOrigin },
    body: JSON.stringify({ actions: [{ type: "answer", q: "q1", kind: "accept", option: "A" }] }),
  });
  if (unauthSend.status !== 401) fail("expected 401 for unauthenticated POST /send, got " + unauthSend.status);

  const missingOrigin = await fetch(url + "send", {
    method: "POST",
    headers: { "content-type": "application/json", "x-grill-token": sessionToken },
    body: JSON.stringify({ actions: [{ type: "answer", q: "q1", kind: "accept", option: "A" }] }),
  });
  if (missingOrigin.status !== 403) fail("expected 403 for missing Origin POST, got " + missingOrigin.status);

  const otherLoopbackOrigin = await fetch(url + "send", {
    method: "POST",
    headers: { "content-type": "application/json", "x-grill-token": sessionToken, origin: "http://127.0.0.1:9" },
    body: JSON.stringify({ actions: [{ type: "answer", q: "q1", kind: "accept", option: "A" }] }),
  });
  if (otherLoopbackOrigin.status !== 403) fail("expected 403 for other loopback port Origin, got " + otherLoopbackOrigin.status);

  const badOrigin = await fetch(url + "send", {
    method: "POST",
    headers: { "content-type": "application/json", "x-grill-token": sessionToken, origin: "https://evil.example" },
    body: JSON.stringify({ actions: [{ type: "answer", q: "q1", kind: "accept", option: "A" }] }),
  });
  if (badOrigin.status !== 403) fail("expected 403 for cross-origin POST, got " + badOrigin.status);

  const badCt = await fetch(url + "send", {
    method: "POST",
    headers: { "content-type": "text/plain", "x-grill-token": sessionToken, origin: exactOrigin },
    body: JSON.stringify({ actions: [{ type: "answer", q: "q1", kind: "accept", option: "A" }] }),
  });
  if (badCt.status !== 415) fail("expected 415 for text/plain POST, got " + badCt.status);

  const badJson = await fetch(url + "send", {
    method: "POST",
    headers: { "content-type": "application/json", "x-grill-token": sessionToken, origin: exactOrigin },
    body: "{not-valid-json",
  });
  const badJsonBody = await badJson.json();
  if (badJson.status !== 400 || badJsonBody.error !== "Invalid JSON") {
    fail("expected fixed 'Invalid JSON' 400 error, got " + badJson.status + " " + JSON.stringify(badJsonBody));
  }

  const nullBody = await fetch(url + "send", {
    method: "POST",
    headers: { "content-type": "application/json", "x-grill-token": sessionToken, origin: exactOrigin },
    body: "null",
  });
  if (nullBody.status !== 400) fail("expected 400 for JSON null POST, got " + nullBody.status);

  // 5. Verify wait --timeout exits 124 cleanly when no Send arrives.
  const timeoutProc = track(spawn(node, [SERVER, "wait", "--session", dir, "--timeout", "0.35"], {
    cwd: HERE,
    env: baseEnv,
    stdio: ["ignore", "pipe", "pipe"],
  }));
  let tOut = "";
  timeoutProc.stdout.on("data", (c) => { tOut += c.toString("utf8"); });
  const tCode = await new Promise((resolve) => timeoutProc.on("exit", resolve));
  if (tCode !== 124 || !tOut.includes('"type":"timeout"')) {
    fail("wait timeout failed: code=" + tCode + " out=" + tOut);
  }

  // 6. Start blocking `wait`, POST /send, verify wait wakes with exit 0 + pending + handled advancement.
  const waitProc = track(spawn(node, [SERVER, "wait", "--session", dir, "--timeout", "5"], {
    cwd: HERE,
    env: baseEnv,
    stdio: ["ignore", "pipe", "pipe"],
  }));
  let wOut = "";
  waitProc.stdout.on("data", (c) => { wOut += c.toString("utf8"); });

  const stateRes = await fetch(url + "state", { cache: "no-store", headers: { "x-grill-token": sessionToken } });
  if (!stateRes.ok) fail("GET /state " + stateRes.status);
  const state = await stateRes.json();
  if (state.topic !== "smoke" || state.questions.length !== 1) fail("unexpected state: " + JSON.stringify(state));

  const sendRes = await fetch(url + "send", {
    method: "POST",
    headers: { "content-type": "application/json", "x-grill-token": sessionToken, origin: exactOrigin },
    body: JSON.stringify({ actions: [{ type: "answer", q: "q1", kind: "accept", option: "A", note: "UNIQUE_ANSWER_TEXT_99" }] }),
  });
  if (!sendRes.ok) fail("POST /send " + sendRes.status);
  const sent = await sendRes.json();
  if (!sent.ok || sent.seq !== 1) fail("unexpected send reply " + JSON.stringify(sent));

  // Verify audit.jsonl logged accept & reject without secrets or answer text (F8).
  const auditContent = fs.readFileSync(path.join(dir, "audit.jsonl"), "utf8");
  if (!auditContent.includes('"result":"reject_auth"') || !auditContent.includes('"result":"accept"')) {
    fail("audit.jsonl missing expected accept/reject entries: " + auditContent);
  }
  if (auditContent.includes(sessionToken) || auditContent.includes("UNIQUE_ANSWER_TEXT_99")) {
    fail("audit.jsonl leaked secret or answer body");
  }

  const wCode = await new Promise((resolve) => waitProc.on("exit", resolve));
  if (wCode !== 0 || !wOut.includes('"seq":1')) {
    fail("wait did not wake on send: code=" + wCode + " out=" + wOut);
  }

  const pendingBefore = execFileSync(node, [SERVER, "pending", "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    encoding: "utf8",
  }).trim();
  if (!pendingBefore.includes('"seq":1')) fail("pending did not report seq 1");

  execFileSync(node, [SERVER, "patch", "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    input: JSON.stringify({ agent: { status: "waiting", handled: 1 }, questions: [{ id: "q1", status: "answered", answer: { option: "A" } }] }),
  });
  const pendingAfter = execFileSync(node, [SERVER, "pending", "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    encoding: "utf8",
  }).trim();
  if (pendingAfter !== "") fail("pending should be empty after handled=1, got: " + pendingAfter);

  await waitFor(() => fs.existsSync(wake) && fs.readFileSync(wake, "utf8").includes('"type":"send"'), 3000, "wake.jsonl", () => out + err);
  await waitFor(() => out.includes("no agent configured"), 3000, "unset-agent warning", () => out + err);

  // 7. Verify `wait` exits 2 immediately if server is stopped via `stop`.
  const waitGone = track(spawn(node, [SERVER, "wait", "--session", dir, "--timeout", "10"], {
    cwd: HERE,
    env: baseEnv,
    stdio: ["ignore", "pipe", "pipe"],
  }));
  let gOut = "";
  waitGone.stdout.on("data", (c) => { gOut += c.toString("utf8"); });
  await new Promise((r) => setTimeout(r, 150));
  const stopRes = JSON.parse(execFileSync(node, [SERVER, "stop", "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    encoding: "utf8",
  }));
  if (!stopRes.ok || !stopRes.stopped) fail("stop failed: " + JSON.stringify(stopRes));
  const gCode = await new Promise((resolve) => waitGone.on("exit", resolve));
  if (gCode !== 2 || !gOut.includes('"type":"server_gone"')) {
    fail("wait did not exit 2 on server_gone: code=" + gCode + " out=" + gOut);
  }
  await stopProc(mon);

  // 8. Verify dead PID detection in `url` after shutdown (even if server.json lingered).
  fs.writeFileSync(path.join(dir, "server.json"), JSON.stringify({ url, port: 1, pid: 999999 }) + "\n");
  let deadFailed = false;
  try {
    execFileSync(node, [SERVER, "url", "--session", dir], { cwd: HERE, env: baseEnv, stdio: "pipe" });
  } catch {
    deadFailed = true;
  }
  if (!deadFailed) fail("url should fail on dead pid");

  // 9. Verify noisy GRILL_AGENT_CMD stdout does not corrupt monitor NDJSON AND shell metacharacters are NOT interpreted (F6).
  const shellSentinel = path.join(tmpHome, "shell-injection-sentinel");
  const hookEnv = { ...baseEnv, GRILL_AGENT_CMD: `echo NOISY_HOOK_STDOUT; touch ${shellSentinel}` };
  const mon2 = track(spawn(node, [MONITOR, "--session", dir], {
    cwd: HERE,
    env: hookEnv,
    stdio: ["ignore", "pipe", "pipe"],
  }));
  let out2 = "";
  let err2 = "";
  mon2.stdout.on("data", (c) => { out2 += c.toString("utf8"); });
  mon2.stderr.on("data", (c) => { err2 += c.toString("utf8"); });
  await waitFor(() => readyUrl(out2), 5000, "ready2", () => out2 + err2);
  const url2 = readyUrl(out2);
  const origin2 = new URL(url2).origin;
  const res2 = await fetch(url2 + "send", {
    method: "POST",
    headers: { "content-type": "application/json", "x-grill-token": sessionToken, origin: origin2 },
    body: JSON.stringify({ actions: [{ type: "answer", q: "q2", kind: "text", text: "hook-test" }] }),
  });
  if (!res2.ok) fail("second POST /send failed");
  await waitFor(() => fs.readFileSync(wake, "utf8").includes('"seq":2'), 3000, "wake seq 2", () => out2 + err2);
  await new Promise((r) => setTimeout(r, 150));
  if (out2.includes("NOISY_HOOK_STDOUT")) {
    fail("hook stdout leaked into monitor stdout");
  }
  if (fs.existsSync(shellSentinel)) {
    fail("GRILL_AGENT_CMD executed shell metacharacter (shell: true regression)");
  }
  await stopProc(mon2);

  // 10. OpenUI preview patch validation, null deletion, /assets/ serving & traversal protection, and pure-Node parser tests.
  const validPreviewPatch = JSON.parse(execFileSync(node, [SERVER, "patch", "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    encoding: "utf8",
    input: JSON.stringify({
      questions: [{
        id: "q-prev",
        round: 2,
        title: "Layout?",
        options: [{ k: "A", text: "Split" }, { k: "B", text: "Stack" }],
        rec: { option: "A", why: "clearer" },
        preview: {
          format: "openui",
          defaultVariant: "A",
          variants: [
            { k: "A", label: "Split", code: 'SplitLayout(sidebar=NavList(["One","Two"]), main=Card("Main", [Text("Hi")]))' },
            { k: "B", code: 'Stack([Header("Top"), Stat("Open", 4)])' },
          ],
        },
      }],
    }),
  }));
  if (!validPreviewPatch.ok) fail("valid preview patch failed");

  const badPreviews = [
    "not-an-object",
    { format: "html", variants: [{ k: "A", code: "Stack([])" }] },
    { format: "openui", variants: [] },
    { format: "openui", variants: [null] },
    { format: "openui", variants: [{ k: "", code: "Stack([])" }] },
    { format: "openui", variants: [{ k: "A", code: "Stack([])" }, { k: "A", code: "Row([])" }] },
    { format: "openui", variants: [{ k: "A", code: "   " }] },
    { format: "openui", variants: [{ k: "A", label: 123, code: "Stack([])" }] },
    { format: "openui", defaultVariant: "Z", variants: [{ k: "A", code: "Stack([])" }] },
  ];
  for (const bad of badPreviews) {
    let rejected = false;
    try {
      execFileSync(node, [SERVER, "patch", "--session", dir], {
        cwd: HERE,
        env: baseEnv,
        stdio: "pipe",
        input: JSON.stringify({ questions: [{ id: "q-prev", preview: bad }] }),
      });
    } catch (err) {
      if (err && err.status === 2) rejected = true;
    }
    if (!rejected) fail("bad preview was not rejected with exit 2: " + JSON.stringify(bad));
  }

  // Test GET /assets/openui-preview.bundle.js and traversal rejection via raw node:http.
  const srv3 = track(spawn(node, [SERVER, "serve", "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    stdio: ["ignore", "pipe", "pipe"],
  }));
  let out3 = "";
  srv3.stdout.on("data", (c) => { out3 += c.toString("utf8"); });
  await waitFor(() => readyUrl(out3), 5000, "ready3", () => out3);
  const url3 = new URL(readyUrl(out3));

  const pageRes3 = await fetch(url3.href);
  if (pageRes3.status !== 200) fail("GET / failed: " + pageRes3.status);
  if (pageRes3.headers.get("x-content-type-options") !== "nosniff") {
    fail("GET / missing x-content-type-options: nosniff");
  }
  const cspHeader = String(pageRes3.headers.get("content-security-policy") || "");
  if (!cspHeader.includes("default-src 'self'") || !cspHeader.includes("frame-ancestors 'none'")) {
    fail("GET / missing strict content-security-policy header: " + cspHeader);
  }

  const stateRes3 = await fetch(url3.href + "state", { headers: { "x-grill-token": sessionToken } });
  const stateJson3 = await stateRes3.json();
  const qPrev = (stateJson3.questions || []).find((q) => q.id === "q-prev");
  if (!qPrev || !qPrev.preview || qPrev.preview.variants.length !== 2) {
    fail("GET /state did not return preview payload");
  }

  const assetRes = await fetch(url3.href + "assets/openui-preview.bundle.js");
  if (assetRes.status !== 200 || !String(assetRes.headers.get("content-type") || "").includes("javascript")) {
    fail("GET /assets/openui-preview.bundle.js failed: " + assetRes.status);
  }

  function rawGetStatus(reqPath) {
    return new Promise((resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port: Number(url3.port), path: reqPath, method: "GET" }, (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode));
      });
      req.on("error", reject);
      req.end();
    });
  }
  for (const probe of ["/assets/..", "/assets/..%2Fserver.mjs", "/assets/missing.js", "/assets/not-js.txt"]) {
    const code = await rawGetStatus(probe);
    if (code !== 400 && code !== 404) {
      fail("asset probe " + probe + " returned unexpected status " + code);
    }
  }
  await stopProc(srv3);

  // Null-delete preview cleanly.
  execFileSync(node, [SERVER, "patch", "--session", dir], {
    cwd: HERE,
    env: baseEnv,
    stdio: "pipe",
    input: JSON.stringify({ questions: [{ id: "q-prev", preview: null }] }),
  });
  const afterDel = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
  const qPrevAfter = afterDel.questions.find((q) => q.id === "q-prev");
  if (qPrevAfter && qPrevAfter.preview !== undefined) fail("preview: null did not delete preview");

  // Pure-Node vm test for openui-preview.bundle.js parse().
  const bundleSrc = fs.readFileSync(path.join(HERE, "skills", "grill-with-ui", "assets", "openui-preview.bundle.js"), "utf8");
  const sandbox = {};
  sandbox.globalThis = sandbox;
  vm.runInNewContext(bundleSrc, sandbox);
  if (!sandbox.GrillOpenUIPreview || typeof sandbox.GrillOpenUIPreview.parse !== "function") {
    fail("openui-preview.bundle.js did not export GrillOpenUIPreview.parse");
  }
  const pOk = sandbox.GrillOpenUIPreview.parse('root = Stack([hdr, body])\nhdr = Header("Title", Badge("Live", tone="ok"))\nbody = CustomWidget("Hello", count=2)');
  if (!pOk.ok || pOk.partial || !pOk.ast || pOk.ast.name !== "Stack") {
    fail("valid two-pass OpenUI parse failed: " + JSON.stringify(pOk));
  }
  const pPartial = sandbox.GrillOpenUIPreview.parse('root = Stack([missingRef, Card("Unclosed"');
  if (!pPartial.ok || !pPartial.partial || !pPartial.warnings.length) {
    fail("partial recovery parse failed: " + JSON.stringify(pPartial));
  }
  const pFail = sandbox.GrillOpenUIPreview.parse("   ");
  if (pFail.ok || !pFail.error) {
    fail("empty OpenUI input should return ok: false");
  }

  // Pre-push leak gate tests in an isolated temp git repository.
  const LEAK_CHECK = path.join(HERE, "scripts", "pre-push-leak-check.mjs");
  const leakRoot = path.join(tmpHome, "leak-repo");
  fs.mkdirSync(leakRoot, { recursive: true });
  const git = (args, cwd = leakRoot) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const runLeak = (args, { cwd = leakRoot, env = {} } = {}) => {
    try {
      const stdout = execFileSync(node, [LEAK_CHECK, "--repo", cwd, ...args], {
        cwd: HERE,
        env: { ...process.env, ...env },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      return { status: 0, stdout, stderr: "" };
    } catch (err) {
      return {
        status: typeof err.status === "number" ? err.status : 1,
        stdout: String(err.stdout || ""),
        stderr: String(err.stderr || ""),
      };
    }
  };

  git(["init", "-b", "main"]);
  git(["config", "user.name", "Test User"]);
  git(["config", "user.email", "test@example.com"]);
  fs.writeFileSync(path.join(leakRoot, ".env.example"), "API_URL=https://app.example.com\n");
  fs.writeFileSync(path.join(leakRoot, "safe.txt"), "RFC5737 192.0.2.1 and /home/<user>/project\n");
  git(["add", "."]);
  git(["commit", "-m", "initial clean commit"]);
  const baseSha = git(["rev-parse", "HEAD"]).trim();

  // 1. Clean repo passes default mode and --full-tree
  let r = runLeak(["--full-tree"]);
  if (r.status !== 0) fail("clean --full-tree failed: " + r.stderr);
  r = runLeak(["--base", baseSha]);
  if (r.status !== 0) fail("clean default mode failed: " + r.stderr);

  // 2. Invalid --base (flag injection and nonexistent ref) exits 2
  r = runLeak(["--base", "--output=/tmp/evil"]);
  if (r.status !== 2) fail("flag-like --base should exit 2, got " + r.status);
  r = runLeak(["--base", "nonexistent-ref-xyz"]);
  if (r.status !== 2) fail("invalid --base should exit 2, got " + r.status);

  // 3. Dynamically built synthetic leaks (so smoke.mjs itself stays clean)
  const synPrivateIp = ["10", "0", "42", "9"].join(".");
  const synCgnatIp = ["100", "64", "12", "34"].join(".");
  const synGhToken = "ghp_" + "A1b2C3d4E5f6G7h8I9j0K1l2";
  const synPgp = "-----BEGIN " + "PGP PRIVATE KEY BLOCK-----";
  const synHome = "/" + "home/" + "alice/secret.txt";

  fs.writeFileSync(
    path.join(leakRoot, "leaks.txt"),
    [
      "host=" + synPrivateIp,
      "vpn=" + synCgnatIp,
      "tok=" + synGhToken,
      synPgp,
      "path=" + synHome,
    ].join("\n") + "\n"
  );
  r = runLeak(["--full-tree"]);
  if (r.status !== 1) fail("expected --full-tree exit 1 on leaks, got " + r.status);
  for (const rule of ["private-ip", "cgnat-ip", "provider-token", "private-key", "os-home-path"]) {
    if (!r.stderr.includes(rule)) fail("missing expected rule " + rule + " in: " + r.stderr);
  }
  if (r.stderr.includes(synGhToken) || r.stderr.includes(synPrivateIp)) {
    fail("leak-check failed to redact raw secret/IP in output: " + r.stderr);
  }
  if (!r.stderr.includes("***") || !r.stderr.includes("ghp...1l2")) {
    fail("leak-check redaction format mismatch (expected *** and ghp...1l2): " + r.stderr);
  }

  // 4. Inline leak-check:ignore MUST NOT silence secrets (F5); Authorization: token header MUST be caught (F5).
  fs.writeFileSync(path.join(leakRoot, "leaks.txt"), "host=" + synPrivateIp + " # leak-check:ignore\n");
  r = runLeak(["--full-tree"]);
  if (r.status !== 1 || !r.stderr.includes("private-ip")) {
    fail("inline leak-check:ignore bypassed leak gate (F5 regression): " + r.stderr);
  }
  const synForgejoHeader = "Authorization: " + "token " + "0123456789abcdef0123456789abcdef01234567";
  fs.writeFileSync(path.join(leakRoot, "leaks.txt"), synForgejoHeader + "\n");
  r = runLeak(["--full-tree"]);
  if (r.status !== 1 || !r.stderr.includes("auth-header-token")) {
    fail("Authorization: token header was not caught (F5 regression): " + r.stderr);
  }
  // Explicit reviewed .leak-check-allowlist (file:line) exempts a synthetic fixture cleanly.
  fs.writeFileSync(path.join(leakRoot, ".leak-check-allowlist"), "leaks.txt:1\n");
  r = runLeak(["--full-tree"]);
  if (r.status !== 0) fail("explicit .leak-check-allowlist did not exempt reviewed fixture: " + r.stderr);
  fs.unlinkSync(path.join(leakRoot, ".leak-check-allowlist"));
  fs.unlinkSync(path.join(leakRoot, "leaks.txt"));

  // 5. Forbidden filenames (.env, prod.env, secret.pem) blocked; deletion allowed
  for (const forbidden of [".env", "secret.pem"]) {
    fs.writeFileSync(path.join(leakRoot, forbidden), "EMPTY=1\n");
    r = runLeak(["--full-tree"]);
    if (r.status !== 1 || !r.stderr.includes("forbidden-file")) {
      fail("expected forbidden-file on " + forbidden + ": " + r.stderr);
    }
    fs.unlinkSync(path.join(leakRoot, forbidden));
  }
  fs.writeFileSync(path.join(leakRoot, "prod.env"), "EMPTY=1\n");
  r = runLeak(["--full-tree"]);
  if (r.status !== 1 || !r.stderr.includes("forbidden-file")) {
    fail("expected forbidden-file on prod.env: " + r.stderr);
  }
  git(["add", "prod.env"]);
  git(["commit", "-m", "add prod.env"]);
  const withEnvSha = git(["rev-parse", "HEAD"]).trim();
  git(["rm", "-q", "prod.env"]);
  r = runLeak(["--base", withEnvSha]);
  if (r.status !== 0) fail("deleting forbidden file should not be blocked: " + r.stderr);
  git(["commit", "-m", "remove prod.env"]);

  // 6. Intermediate-commit secret (added in commit 1, removed in commit 2) caught by default mode
  const beforeIntSha = git(["rev-parse", "HEAD"]).trim();
  fs.writeFileSync(path.join(leakRoot, "temp-secret.txt"), "token=" + synGhToken + "\n");
  git(["add", "temp-secret.txt"]);
  git(["commit", "-m", "add temp secret"]);
  fs.writeFileSync(path.join(leakRoot, "temp-secret.txt"), "token=clean\n");
  git(["add", "temp-secret.txt"]);
  git(["commit", "-m", "remove temp secret"]);
  r = runLeak(["--base", beforeIntSha]);
  if (r.status !== 1 || !r.stderr.includes("provider-token")) {
    fail("intermediate commit secret was not caught: " + r.stderr);
  }

  // 7. Commit message leak caught even with leak-check:ignore in message
  const beforeMsgSha = git(["rev-parse", "HEAD"]).trim();
  fs.writeFileSync(path.join(leakRoot, "note.txt"), "clean\n");
  git(["add", "note.txt"]);
  git(["commit", "-m", "point at " + synPrivateIp + " leak-check:ignore"]);
  r = runLeak(["--base", beforeMsgSha]);
  if (r.status !== 1 || !r.stderr.includes("private-ip")) {
    fail("commit message leak was not caught: " + r.stderr);
  }

  // 8. Personal denylist via <git-common-dir>/leak-denylist.txt (including from linked worktree) & LEAK_DENYLIST env
  const denyTerm = "SecretHomelabDomain99";
  fs.writeFileSync(path.join(leakRoot, ".git", "leak-denylist.txt"), "# comment\n" + denyTerm + "\n");
  const wtDir = path.join(tmpHome, "leak-wt");
  git(["worktree", "add", "-q", "-b", "wt-test", wtDir, "HEAD"]);
  fs.writeFileSync(path.join(wtDir, "wt.txt"), "url=" + denyTerm.toLowerCase() + "\n");
  r = runLeak(["--full-tree"], { cwd: wtDir });
  if (r.status !== 1 || !r.stderr.includes("personal-denylist")) {
    fail("worktree did not inherit common-dir leak-denylist.txt: " + r.stderr);
  }
  fs.unlinkSync(path.join(wtDir, "wt.txt"));
  fs.unlinkSync(path.join(leakRoot, ".git", "leak-denylist.txt"));
  fs.writeFileSync(path.join(leakRoot, "envdeny.txt"), "hello customtermxyz\n");
  r = runLeak(["--full-tree"], { env: { LEAK_DENYLIST: "CustomTermXYZ" } });
  if (r.status !== 1 || !r.stderr.includes("personal-denylist")) {
    fail("LEAK_DENYLIST env var was not enforced: " + r.stderr);
  }
  fs.unlinkSync(path.join(leakRoot, "envdeny.txt"));
  git(["worktree", "remove", "--force", wtDir]);

  // 9. --check-identity on github.com origin (HTTPS & SSH)
  git(["remote", "add", "origin", "https://github.com/example/repo.git"]);
  r = runLeak(["--full-tree", "--check-identity"]);
  if (r.status !== 1 || !r.stderr.includes("git-identity")) {
    fail("expected git-identity failure for personal email on github.com HTTPS: " + r.stderr);
  }
  git(["remote", "set-url", "origin", "git@github.com:example/repo.git"]);
  r = runLeak(["--full-tree", "--check-identity"]);
  if (r.status !== 1 || !r.stderr.includes("git-identity")) {
    fail("expected git-identity failure for personal email on github.com SSH: " + r.stderr);
  }
  r = runLeak(["--full-tree", "--check-identity"], { env: { LEAK_ALLOW_EMAIL: "1" } });
  if (r.status !== 0) fail("LEAK_ALLOW_EMAIL=1 should allow email: " + r.stderr);
  git(["config", "user.email", "12345+user@users.noreply.github.com"]);
  r = runLeak(["--full-tree", "--check-identity"]);
  if (r.status !== 0) fail("github noreply email should pass --check-identity: " + r.stderr);

  // --- #164: server.mjs token --copy ---
  const copyDir = JSON.parse(
    execFileSync(node, [SERVER, "new", "--topic", "token copy test"], {
      env: baseEnv,
      encoding: "utf8",
    })
  ).session;
  const copySecret = execFileSync(node, [SERVER, "token", "--session", copyDir], {
    env: baseEnv,
    encoding: "utf8",
  }).trim();
  const capturedPath = path.join(tmpHome, "clip-captured.txt");
  const clipHelper = path.join(tmpHome, "clip-capture.mjs");
  fs.writeFileSync(
    clipHelper,
    `#!${node}\nimport fs from "node:fs";\nfs.writeFileSync(${JSON.stringify(capturedPath)}, fs.readFileSync(0, "utf8"));\n`,
    { mode: 0o755 }
  );
  const copyOk = spawnSync(node, [SERVER, "token", "--session", copyDir, "--copy"], {
    env: { ...baseEnv, GRILL_CLIPBOARD_CMD: clipHelper },
    encoding: "utf8",
  });
  if (copyOk.status !== 0) fail("token --copy failed: " + copyOk.stderr);
  if (!copyOk.stdout.includes("Session key copied to your clipboard")) {
    fail("token --copy missing confirmation message: " + copyOk.stdout);
  }
  if (copyOk.stdout.includes(copySecret) || copyOk.stderr.includes(copySecret)) {
    fail("token --copy leaked secret to stdout/stderr");
  }
  if (copyOk.stderr !== "") fail("token --copy unexpected stderr: " + copyOk.stderr);
  if (fs.readFileSync(capturedPath, "utf8") !== copySecret) {
    fail("token --copy clipboard payload mismatch");
  }
  const copyEmptyEnv = spawnSync(node, [SERVER, "token", "--session", copyDir, "--copy"], {
    env: { ...baseEnv, GRILL_CLIPBOARD_CMD: "" },
    encoding: "utf8",
  });
  if (copyEmptyEnv.status !== 1 || !copyEmptyEnv.stderr.includes("invalid GRILL_CLIPBOARD_CMD") || copyEmptyEnv.stderr.includes(copySecret)) {
    fail("token --copy empty GRILL_CLIPBOARD_CMD must fail closed without leaking secret: " + copyEmptyEnv.stderr);
  }
  const copyMissingBin = spawnSync(node, [SERVER, "token", "--session", copyDir, "--copy"], {
    env: { ...baseEnv, GRILL_CLIPBOARD_CMD: path.join(tmpHome, "no-such-clipboard-bin") },
    encoding: "utf8",
  });
  if (copyMissingBin.status !== 1 || !copyMissingBin.stderr.includes("spawn error: ENOENT") || copyMissingBin.stderr.includes(copySecret)) {
    fail("token --copy missing GRILL_CLIPBOARD_CMD must fail with ENOENT without leaking secret: " + copyMissingBin.stderr);
  }

  // --- #171: improve-codebase-architecture/preview.mjs ---
  const PREVIEW = path.join(HERE, "skills", "improve-codebase-architecture", "preview.mjs");
  const sampleHtml = "<!doctype html><html><body><h1>Arch Preview</h1></body></html>\n";
  const previewFile = path.join(tmpHome, "arch-report.html");
  const previewTxt = path.join(tmpHome, "arch-report.txt");
  const previewLink = path.join(tmpHome, "arch-link.html");
  fs.writeFileSync(previewFile, sampleHtml);
  fs.writeFileSync(previewTxt, "not html");
  fs.symlinkSync(previewFile, previewLink);

  const badExt = spawnSync(node, [PREVIEW, "--file", previewTxt], { env: baseEnv, encoding: "utf8" });
  if (badExt.status !== 1) fail("preview.mjs should reject non-.html file");
  const badSym = spawnSync(node, [PREVIEW, "--file", previewLink], { env: baseEnv, encoding: "utf8" });
  if (badSym.status !== 1) fail("preview.mjs should reject symlinked --file");

  const prevProc = track(spawn(node, [PREVIEW, "--file", previewFile, "--timeout", "30"], {
    env: baseEnv,
    stdio: ["ignore", "pipe", "pipe"],
  }));
  let prevOut = "";
  let prevUrl = null;
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("smoke: preview.mjs ready timeout")), 5000);
    prevProc.stdout.on("data", (chunk) => {
      prevOut += chunk.toString("utf8");
      const u = readyUrl(prevOut);
      if (u) {
        prevUrl = u;
        clearTimeout(t);
        resolve();
      }
    });
    prevProc.on("exit", (code) => {
      if (!prevUrl) {
        clearTimeout(t);
        reject(new Error("smoke: preview.mjs exited early with code " + code));
      }
    });
  });
  const prevParsed = new URL(prevUrl);
  if (prevParsed.hostname !== "127.0.0.1") fail("preview.mjs must bind 127.0.0.1, got " + prevUrl);

  const prevGet = await fetch(prevUrl);
  if (prevGet.status !== 200) fail("preview.mjs GET / expected 200, got " + prevGet.status);
  if (await prevGet.text() !== sampleHtml) fail("preview.mjs GET / body mismatch");
  if (prevGet.headers.get("x-content-type-options") !== "nosniff") fail("preview.mjs missing nosniff");
  if (prevGet.headers.get("cache-control") !== "no-store") fail("preview.mjs missing no-store");
  if (prevGet.headers.get("x-frame-options") !== "DENY") fail("preview.mjs missing X-Frame-Options: DENY");
  if (!(prevGet.headers.get("content-security-policy") || "").includes("frame-ancestors 'none'")) {
    fail("preview.mjs missing frame-ancestors 'none' CSP");
  }
  if (prevGet.headers.get("referrer-policy") !== "no-referrer") fail("preview.mjs missing Referrer-Policy: no-referrer");

  const spoofStatus = await new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: Number(prevParsed.port),
        path: "/",
        method: "GET",
        headers: { Host: "evil.example:1234" },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      }
    );
    req.on("error", reject);
    req.end();
  });
  if (spoofStatus !== 403) fail("preview.mjs spoofed Host expected 403, got " + spoofStatus);

  const prev404 = await fetch(prevUrl + "other");
  if (prev404.status !== 404) fail("preview.mjs GET /other expected 404, got " + prev404.status);
  const prevPost = await fetch(prevUrl, { method: "POST" });
  if (prevPost.status !== 405) fail("preview.mjs POST / expected 405, got " + prevPost.status);
  const prevHead = await fetch(prevUrl, { method: "HEAD" });
  if (prevHead.status !== 405) fail("preview.mjs HEAD / expected 405, got " + prevHead.status);

  const prevExitCode = await new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      prevProc.kill("SIGKILL");
      reject(new Error("smoke: preview.mjs did not shut down cleanly on SIGTERM"));
    }, 1500);
    prevProc.once("exit", (code) => {
      clearTimeout(t);
      resolve(code);
    });
    prevProc.kill("SIGTERM");
  });
  if (prevExitCode !== 0) fail("preview.mjs SIGTERM expected exit 0, got " + prevExitCode);

  // --- #189: desktop-os-nuances skill & isolated install-senju.sh --into ---
  const desktopSkill = path.join(HERE, "skills", "desktop-os-nuances", "SKILL.md");
  if (!fs.existsSync(desktopSkill)) fail("missing skills/desktop-os-nuances/SKILL.md");
  const desktopBody = fs.readFileSync(desktopSkill, "utf8");
  if (!/^---[\s\S]*?^name:\s*desktop-os-nuances\s*$/m.test(desktopBody)) {
    fail("desktop-os-nuances/SKILL.md missing valid frontmatter name");
  }
  const installTarget = path.join(tmpHome, "install-target");
  fs.mkdirSync(installTarget, { recursive: true });
  const installEnv = { ...baseEnv, HOME: tmpHome, SENJU_SKIP_SMOKE: "1" };
  delete installEnv.FORGEJO_URL;
  const installRes = spawnSync(
    path.join(HERE, "install-senju.sh"),
    ["--into", installTarget],
    { env: installEnv, encoding: "utf8" }
  );
  if (installRes.status !== 0) {
    fail("install-senju.sh --into failed: " + installRes.stdout + "\n" + installRes.stderr);
  }
  if (!fs.existsSync(path.join(installTarget, "skills", "desktop-os-nuances", "SKILL.md"))) {
    fail("install-senju.sh --into did not copy skills/desktop-os-nuances/SKILL.md");
  }

  process.stdout.write("smoke: ok (patch, bad-round, csrf, state, send, pending, wait, timeout, server-gone, stop, list, dead-pid, hook-isolation, openui-preview, security-headers, leak-check, token-copy, arch-preview, desktop-os-nuances)\n");
}

let exitCode = 0;
try {
  await runSuite();
} catch (err) {
  process.stderr.write((err && err.message ? err.message : String(err)) + "\n");
  exitCode = 1;
} finally {
  for (const p of [...activeProcs]) {
    await stopProc(p);
  }
  fs.rmSync(tmpHome, { recursive: true, force: true });
}
process.exit(exitCode);
