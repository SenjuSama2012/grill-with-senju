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

  // --- #12: Card UI in-page session key gate (no window.prompt, retryable, header-only) ---
  const pageHtml = fs.readFileSync(path.join(HERE, "skills", "grill-with-ui", "page.html"), "utf8");
  if (pageHtml.includes("window.prompt") || pageHtml.includes("authPrompted")) {
    fail("page.html must not use window.prompt or latched authPrompted flag");
  }
  const authInputMatch = pageHtml.match(/<input[^>]*id="auth-token"[^>]*>/);
  if (!authInputMatch) fail("page.html missing #auth-token input");
  if (/\bname\s*=/.test(authInputMatch[0]) || /\bonpaste\s*=/.test(authInputMatch[0])) {
    fail("page.html #auth-token must not set name= or block paste");
  }
  const scriptMatch = pageHtml.match(/<script>([\s\S]*?)<\/script>/);
  if (!scriptMatch) fail("page.html missing inline script");
  const pageScript = scriptMatch[1];

  const runPageAuthHarness = async (initialStorage) => {
    const storageMap = new Map(Object.entries(initialStorage || {}));
    const elements = new Map();
    const makeEl = (id, extra = {}) => {
      const listeners = new Map();
      const attrs = new Map();
      const classSet = new Set();
      const el = {
        id,
        hidden: id === "auth-gate" || id === "auth-error" || id === "preview-region" || id === "preview-modal",
        value: "",
        type: id === "auth-token" ? "password" : "",
        disabled: false,
        textContent: "",
        innerHTML: "",
        className: "",
        focused: false,
        selected: false,
        classList: {
          add(c) { classSet.add(c); },
          toggle(c) { if (classSet.has(c)) { classSet.delete(c); return false; } classSet.add(c); return true; },
          remove(c) { classSet.delete(c); },
          contains(c) { return classSet.has(c); },
        },
        style: {},
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        removeAttribute(k) { attrs.delete(k); },
        addEventListener(ev, fn) {
          if (!listeners.has(ev)) listeners.set(ev, []);
          listeners.get(ev).push(fn);
        },
        async dispatch(ev, eventObj = {}) {
          const fns = listeners.get(ev) || [];
          for (const fn of fns) await fn(eventObj);
        },
        focus() { el.focused = true; },
        select() { el.selected = true; },
        querySelector() { return null; },
        ...extra,
      };
      elements.set(id, el);
      return el;
    };
    const ids = [
      "banner", "app-header", "hdr-crest", "hdr-crest-fallback", "topic", "doc",
      "nav-toggle", "aside-toggle", "terms-toggle", "status", "terms",
      "palette-toggle", "palette-menu", "active-swatch-dots", "active-palette-label", "mode-row",
      "drawer-backdrop", "nav", "main", "main-head", "main-body", "aside",
      "progress-fill", "progress-label", "staged", "send-err", "send",
      "preview-region", "preview-tabs", "preview-pick", "preview-source-toggle",
      "preview-expand", "preview-warn", "preview-loading", "preview-host", "preview-source",
      "preview-modal", "modal-preview-tabs", "modal-preview-pick", "modal-preview-source-toggle",
      "modal-preview-close", "modal-preview-warn", "modal-preview-loading", "modal-preview-host", "modal-preview-source",
      "auth-gate", "auth-form", "auth-crest", "auth-crest-fallback", "auth-token", "auth-reveal", "auth-error", "auth-submit",
    ];
    for (const id of ids) makeEl(id);

    const fetchCalls = [];
    const expectedTok = "valid-hermes-key-987654321";
    const sampleState = JSON.stringify({
      topic: "Hermes Card Test",
      doc: "docs/test.md",
      agent: { status: "waiting", handled: 0 },
      terms: [],
      questions: [{ id: "q1", round: 1, title: "Works in Hermes?", status: "open", options: [{ k: "A", text: "Yes" }], rec: { option: "A", why: "Inline field" } }],
      pendingSeqs: [],
    });

    const docEl = makeEl("documentElement");
    const bodyEl = makeEl("body");
    const headEl = makeEl("head", { appendChild() {} });
    const ctx = {
      window: {
        location: { origin: "http://127.0.0.1:4123" },
        prompt() { fail("window.prompt must never be called"); },
        matchMedia() { return { matches: false, addEventListener() {} }; },
        addEventListener() {},
      },
      document: {
        title: "",
        activeElement: null,
        documentElement: docEl,
        body: bodyEl,
        head: headEl,
        getElementById(id) { return elements.get(id) || makeEl(id); },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        addEventListener() {},
        createElement(tag) { return makeEl(tag); },
      },
      sessionStorage: {
        getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
        setItem(k, v) { storageMap.set(k, String(v)); },
        removeItem(k) { storageMap.delete(k); },
      },
      localStorage: {
        getItem() { return null; },
        setItem() {},
      },
      fetch: async (reqUrl, opts = {}) => {
        fetchCalls.push({ url: reqUrl, headers: opts.headers || {} });
        if (String(reqUrl).includes("?") || String(reqUrl).includes(expectedTok)) {
          fail("session key leaked into request URL: " + reqUrl);
        }
        const tok = (opts.headers && opts.headers["x-grill-token"]) || "";
        if (tok === expectedTok) {
          if (reqUrl === "/listener") {
            return {
              ok: true,
              status: 200,
              text: async () => '{"listening":true,"via":"wait","ageMs":120}',
              json: async () => ({ listening: true, via: "wait", ageMs: 120 }),
            };
          }
          return { ok: true, status: 200, text: async () => sampleState, json: async () => ({ ok: true, seq: 1 }) };
        }
        return { ok: false, status: 401, text: async () => '{"error":"unauthorized"}', json: async () => ({ error: "unauthorized" }) };
      },
      setTimeout() { return 0; },
      clearTimeout() {},
      setInterval() { return 0; },
      clearInterval() {},
      Date,
      Number,
      Boolean,
      Array,
      Object,
      JSON,
      Error,
      Math,
    };
    vm.runInNewContext(pageScript, ctx);
    await new Promise((r) => setImmediate(r));
    return { elements, storageMap, fetchCalls, expectedTok };
  };

  // 1) Initial 401 opens in-page gate, empty submit errors, rejected key stays open with error, valid second paste unlocks.
  const h1 = await runPageAuthHarness({});
  if (h1.elements.get("auth-gate").hidden !== false) fail("auth-gate must open on initial 401");
  if (!h1.elements.get("auth-token").focused) fail("auth-token must receive focus when gate opens");
  if (h1.elements.get("auth-error").hidden !== true) fail("initial unauthenticated gate must not show error before submit");

  await h1.elements.get("auth-form").dispatch("submit", { preventDefault() {} });
  if (h1.elements.get("auth-gate").hidden !== false || h1.elements.get("auth-error").hidden !== false) {
    fail("empty session key submit must keep gate open with visible error");
  }

  h1.elements.get("auth-token").value = "wrong-key";
  await h1.elements.get("auth-form").dispatch("submit", { preventDefault() {} });
  if (h1.elements.get("auth-gate").hidden !== false || !h1.elements.get("auth-error").textContent.includes("rejected")) {
    fail("rejected key must keep gate open with rejection error");
  }
  if (h1.storageMap.has("grill_token:http://127.0.0.1:4123")) {
    fail("rejected key must not remain in sessionStorage");
  }

  h1.elements.get("auth-token").value = "  " + h1.expectedTok + "\n";
  await h1.elements.get("auth-form").dispatch("submit", { preventDefault() {} });
  if (h1.elements.get("auth-gate").hidden !== true) fail("valid second paste must close auth-gate");
  if (h1.elements.get("auth-token").value !== "") fail("auth-token input must clear after unlock");
  if (h1.storageMap.get("grill_token:http://127.0.0.1:4123") !== h1.expectedTok) {
    fail("valid key must be stored in sessionStorage under grill_token:<origin>");
  }
  if (h1.elements.get("topic").textContent !== "Hermes Card Test") {
    fail("valid key must immediately load and render state");
  }

  // 2) Reload in same tab with stored key does not ask again.
  const h2 = await runPageAuthHarness({ "grill_token:http://127.0.0.1:4123": h1.expectedTok });
  if (h2.elements.get("auth-gate").hidden !== true) fail("reload with valid stored key must not show auth-gate");
  if (h2.elements.get("topic").textContent !== "Hermes Card Test") fail("reload with valid stored key must render state");

  // 3) Mid-session POST /send 401 opens auth-gate, clears stale token, and restores focus to #send on unlock.
  h2.elements.get("body").dispatch("click", {
    target: {
      id: "",
      closest(sel) { return sel === ".opt" ? { getAttribute(k) { return k === "data-opt" ? "A" : null; } } : null; },
    },
  });
  h2.storageMap.set("grill_token:http://127.0.0.1:4123", "expired-key");
  const sendBtn = h2.elements.get("send");
  sendBtn.focused = false;
  await sendBtn.onclick();
  if (h2.elements.get("auth-gate").hidden !== false) fail("POST /send 401 must open auth-gate");
  if (h2.storageMap.has("grill_token:http://127.0.0.1:4123")) fail("POST /send 401 must clear expired key");
  h2.elements.get("auth-token").value = h2.expectedTok;
  await h2.elements.get("auth-form").dispatch("submit", { preventDefault() {} });
  if (h2.elements.get("auth-gate").hidden !== true) fail("valid re-auth after /send 401 must close auth-gate");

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

  // --- Creative UI/UX & Motion Studio Suite: Pack Contracts ---
  const creativeFiles = [
    path.join(HERE, "skills", "creative-ui-design", "SKILL.md"),
    path.join(HERE, "skills", "creative-ui-design", "okf-design-contract.md"),
  ];
  for (const f of creativeFiles) {
    if (!fs.existsSync(f)) fail("missing " + path.relative(HERE, f));
  }

  const checkPack = (skillName, subDir, expectedRules, expectedRestricted, prefixes) => {
    const skillDir = path.join(HERE, "skills", skillName);
    const skillMd = fs.readFileSync(path.join(skillDir, "SKILL.md"), "utf8");
    const coreGuide = fs.readFileSync(path.join(skillDir, subDir, `idiomatic-${subDir}.md`), "utf8");
    if (!skillMd.includes("explicitly asks for that file")) {
      fail(`${skillName}/SKILL.md missing exact 'explicitly asks for that file' phrasing`);
    }
    if (!coreGuide.includes("explicitly asks for that file")) {
      fail(`${skillName}/${subDir}/idiomatic-${subDir}.md missing exact 'explicitly asks for that file' phrasing`);
    }
    for (const p of prefixes) {
      if (!skillMd.includes(`\`${p}\``)) {
        fail(`${skillName}/SKILL.md missing prefix ${p}`);
      }
    }
    const rules = fs.readdirSync(path.join(skillDir, subDir, "rules")).filter((f) => f.endsWith(".md"));
    const restricted = fs.readdirSync(path.join(skillDir, subDir, "restricted")).filter((f) => f.endsWith(".md"));
    if (rules.length !== expectedRules) {
      fail(`${skillName} expected ${expectedRules} rule files, got ${rules.length}`);
    }
    if (restricted.length !== expectedRestricted) {
      fail(`${skillName} expected ${expectedRestricted} restricted files, got ${restricted.length}`);
    }
  };
  checkPack("ui-ux-best-practices", "ui-ux", 36, 9, ["sec-", "reg-", "form-", "state-", "a11y-", "layout-", "ptr-", "craft-"]);
  checkPack("motion-best-practices", "motion", 25, 6, ["perf-", "a11y-", "life-", "gpu-", "craft-", "api-", "test-"]);
  checkPack("database-standards", "database", 11, 4, ["sqlite-", "pg-", "redis-", "sync-"]);
  checkPack("mcp-standards", "mcp", 10, 4, ["protocol-", "schema-", "ergonomics-", "security-"]);

  // --- Creative UI/UX & Motion Studio Suite: scripts/ui-slop-check.mjs ---
  const SLOP_CHECK = path.join(HERE, "scripts", "ui-slop-check.mjs");
  const selfSlop = spawnSync(node, [SLOP_CHECK, "--full-tree", "--repo", HERE], { encoding: "utf8" });
  if (selfSlop.status !== 0) {
    fail("ui-slop-check --full-tree failed on grill-with-senju: " + selfSlop.stdout + "\n" + selfSlop.stderr);
  }

  const uiRepo = path.join(tmpHome, "ui-slop-repo");
  fs.mkdirSync(uiRepo, { recursive: true });
  const ugit = (args) =>
    execFileSync("git", args, {
      cwd: uiRepo,
      encoding: "utf8",
      env: { ...baseEnv, GIT_AUTHOR_NAME: "Smoke", GIT_AUTHOR_EMAIL: "smoke@example.invalid", GIT_COMMITTER_NAME: "Smoke", GIT_COMMITTER_EMAIL: "smoke@example.invalid" },
    });
  ugit(["init", "-b", "main"]);
  fs.writeFileSync(path.join(uiRepo, "README.md"), "# Backend Only\n");
  ugit(["add", "README.md"]);
  ugit(["commit", "-m", "init"]);

  const runSlop = (args) => spawnSync(node, [SLOP_CHECK, "--repo", uiRepo, ...args], { encoding: "utf8" });

  // 0-UI-file repo exits 0
  let sr = runSlop(["--full-tree", "--json"]);
  if (sr.status !== 0) fail("0-UI-file repo should exit 0: " + sr.stderr);
  let sj = JSON.parse(sr.stdout);
  if (sj.scannedFiles !== 0 || !sj.ok) fail("expected 0 scannedFiles & ok:true: " + sr.stdout);

  // Clean UI fixture exits 0 + verifies non-matching safe forms
  fs.mkdirSync(path.join(uiRepo, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(uiRepo, "src", "Clean.tsx"),
    [
      "export function Clean() {",
      "  const ok = (el: HTMLElement) => el.innerHTML === \"\";",
      "  const noop = () => { return false; };",
      "  return (",
      "    <div className=\"transition-all-items\" style={{ ['--transition-all' as string]: '1' }}>",
      "      <p>Don't break comment masking</p>",
      "      <a href=\"https://example.invalid\" target=\"_blank\" rel=\"noopener noreferrer\">Docs</a>",
      "    </div>",
      "  );",
      "}",
    ].join("\n") + "\n"
  );
  sr = runSlop(["--json"]);
  if (sr.status !== 0) fail("clean UI fixture should exit 0: " + sr.stdout + sr.stderr);
  sj = JSON.parse(sr.stdout);
  if (!sj.ok || sj.scannedFiles !== 1 || sj.hardViolations.length !== 0) {
    fail("unexpected clean UI json result: " + sr.stdout);
  }

  // All 7 Hard No-Go rules + inline ignore non-suppression
  const expectRule = (filename, content, ruleId) => {
    const full = path.join(uiRepo, filename);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
    const res = runSlop(["--json"]);
    fs.unlinkSync(full);
    if (res.status !== 1) fail(`expected exit 1 for ${ruleId} in ${filename}, got ${res.status}: ${res.stdout} ${res.stderr}`);
    const parsed = JSON.parse(res.stdout);
    const hit = parsed.hardViolations.find((v) => v.rule === ruleId && v.file === filename && typeof v.line === "number");
    if (!hit) fail(`expected rule ${ruleId} in ${filename}, got ${res.stdout}`);
  };

  expectRule("src/BadTrans.css", ".btn { transition: all 200ms ease; /* ui-slop-ignore */ }\n", "transition-all");
  expectRule("src/BadTrans.tsx", "export const X = () => <div className=\"p-2 transition-all\">hi</div>; // ui-slop-ignore\n", "transition-all");
  expectRule("src/index.html", "<META NAME=\"VIEWPORT\" CONTENT=\"width=device-width, maximum-scale=1\">\n", "viewport-zoom-lock");
  expectRule("src/BadPaste.tsx", "export const P = () => <input onPaste={(e) => { e.preventDefault(); }} />;\n", "paste-blocking");
  expectRule("src/BadPaste.html", "<input onpaste=\"return false\" />\n", "paste-blocking");
  expectRule("src/BadPaste.vue", "<template><input @paste.stop.prevent=\"noop\" /></template>\n", "paste-blocking");
  expectRule("src/BadPaste.svelte", "<input on:paste|preventDefault={noop} />\n", "paste-blocking");
  expectRule("src/BadSink.tsx", "export function S(el: HTMLElement, h: string) { el.innerHTML += h; }\n", "unsafe-html-sink");
  expectRule("src/BadLink.tsx", "export const L = () => <a onClick={() => 1} target=\"_blank\" data-rel=\"noopener\">go</a>;\n", "tabnab-target-blank");
  expectRule("src/BadWill.css", "@media (min-width: 600px) {\n  *, *::before, *::after {\n    will-change: transform;\n  }\n}\n", "global-will-change");
  expectRule("src/BadFont.css", "@font-face { src: url(https://fonts.gstatic.com/s/inter.woff2); }\n", "hotlinked-external-font");

  // --allow-external-fonts and .senju-ui-check.json allowExternalFonts suppress hotlinked-external-font only
  const fontFile = path.join(uiRepo, "src", "FontOnly.html");
  fs.writeFileSync(fontFile, "<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Inter\">\n");
  if (runSlop([]).status !== 1) fail("hotlinked font should fail by default");
  if (runSlop(["--allow-external-fonts"]).status !== 0) fail("--allow-external-fonts should suppress hotlinked-external-font");
  const cfgFile = path.join(uiRepo, ".senju-ui-check.json");
  fs.writeFileSync(cfgFile, JSON.stringify({ allowExternalFonts: true }));
  if (runSlop([]).status !== 0) fail(".senju-ui-check.json allowExternalFonts should suppress hotlinked-external-font");
  // Verify allowExternalFonts does NOT suppress other Hard No-Go rules
  fs.writeFileSync(
    fontFile,
    "<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Inter\">\n<div class=\"transition-all\">x</div>\n"
  );
  if (runSlop(["--allow-external-fonts"]).status !== 1) fail("--allow-external-fonts must not suppress non-font Hard No-Go rules");
  if (runSlop([]).status !== 1) fail("allowExternalFonts config must not suppress non-font Hard No-Go rules");
  fs.unlinkSync(fontFile);

  // Strict config rejections (exit 2)
  const badConfigs = [
    "{not-json",
    JSON.stringify({ unknownKey: true }),
    '{"__proto__": {"polluted": true}}',
    JSON.stringify({ ignorePaths: [""] }),
    JSON.stringify({ ignorePaths: [".///"] }),
    JSON.stringify({ ignorePaths: ["../escape"] }),
  ];
  for (const rawCfg of badConfigs) {
    fs.writeFileSync(cfgFile, rawCfg);
    if (runSlop([]).status !== 2) fail("expected exit 2 for bad config: " + rawCfg);
  }
  fs.unlinkSync(cfgFile);
  const externalCfg = path.join(tmpHome, "ext-cfg.json");
  fs.writeFileSync(externalCfg, "{}");
  fs.symlinkSync(externalCfg, cfgFile);
  if (runSlop([]).status !== 2) fail("expected exit 2 for symlinked .senju-ui-check.json");
  fs.unlinkSync(cfgFile);

  // Intermediate-directory symlink escape skipped safely; repo-root skills/ skipped while src/skills/ scanned
  const outsideDir = path.join(tmpHome, "outside-ui");
  fs.mkdirSync(outsideDir, { recursive: true });
  fs.writeFileSync(path.join(outsideDir, "Leak.tsx"), "export const Z = () => <div className=\"transition-all\" />;\n");
  fs.symlinkSync(outsideDir, path.join(uiRepo, "src", "linked-dir"));
  fs.mkdirSync(path.join(uiRepo, "skills", "vendored"), { recursive: true });
  fs.writeFileSync(path.join(uiRepo, "skills", "vendored", "Bad.html"), "<input onpaste=\"return false\" />\n");
  if (runSlop(["--full-tree"]).status !== 0) fail("symlinked dir and repo-root skills/ should be skipped");
  fs.unlinkSync(path.join(uiRepo, "src", "linked-dir"));

  fs.mkdirSync(path.join(uiRepo, "src", "skills"), { recursive: true });
  fs.writeFileSync(path.join(uiRepo, "src", "skills", "App.tsx"), "export const A = () => <div className=\"transition-all\" />;\n");
  if (runSlop(["--full-tree"]).status !== 1) fail("nested src/skills/App.tsx must still be scanned");
  fs.unlinkSync(path.join(uiRepo, "src", "skills", "App.tsx"));

  // Heuristic warning (100vh) produces warning while exiting 0
  fs.writeFileSync(path.join(uiRepo, "src", "Warn.css"), ".hero { min-height: 100vh; }\n");
  sr = runSlop(["--json"]);
  if (sr.status !== 0) fail("heuristic 100vh warning should still exit 0: " + sr.stdout);
  sj = JSON.parse(sr.stdout);
  if (!sj.warnings.some((w) => w.rule === "raw-100vh")) fail("expected raw-100vh warning: " + sr.stdout);
  fs.unlinkSync(path.join(uiRepo, "src", "Warn.css"));

  // --staged (index blob) and --diff <ref> (committed diff, including [id] route path)
  const routeDir = path.join(uiRepo, "src", "routes", "[id]");
  fs.mkdirSync(routeDir, { recursive: true });
  const routeFile = path.join(routeDir, "Page.tsx");
  fs.writeFileSync(routeFile, "export const R = () => <div className=\"transition-all\" />;\n");
  ugit(["add", "src/routes/[id]/Page.tsx"]);
  // Overwrite working tree to clean so --staged must read index blob
  fs.writeFileSync(routeFile, "export const R = () => <div className=\"transition-opacity\" />;\n");
  sr = runSlop(["--staged", "--json"]);
  if (sr.status !== 1 || !JSON.parse(sr.stdout).hardViolations.some((v) => v.rule === "transition-all")) {
    fail("--staged failed to read index blob for [id] path: " + sr.stdout + sr.stderr);
  }
  // Commit the staged bad version, keep working tree clean, verify --diff main~1 catches it
  ugit(["commit", "-m", "add bad route"]);
  fs.writeFileSync(routeFile, "export const R = () => <div className=\"transition-opacity\" />;\n");
  sr = runSlop(["--diff", "HEAD~1", "--json"]);
  if (sr.status !== 1 || !JSON.parse(sr.stdout).hardViolations.some((v) => v.rule === "transition-all")) {
    fail("--diff HEAD~1 failed to detect committed violation: " + sr.stdout + sr.stderr);
  }

  // --- Installer assertions for new skills, ui-slop-check.mjs, external source stamp, and --strict-ui-check ---
  for (const rel of [
    path.join("skills", "creative-ui-design", "SKILL.md"),
    path.join("skills", "creative-ui-design", "okf-design-contract.md"),
    path.join("skills", "ui-ux-best-practices", "SKILL.md"),
    path.join("skills", "motion-best-practices", "SKILL.md"),
    path.join("skills", "database-standards", "SKILL.md"),
    path.join("scripts", "ui-slop-check.mjs"),
    path.join("scripts", "db-hygiene-check.mjs"),
  ]) {
    if (!fs.existsSync(path.join(installTarget, rel))) {
      fail("install-senju.sh --into did not copy " + rel);
    }
  }
  const targetAgents = fs.readFileSync(path.join(installTarget, "AGENTS.md"), "utf8");
  const targetClaude = fs.readFileSync(path.join(installTarget, "CLAUDE.md"), "utf8");
  if (!/<!-- senju-source: [A-Za-z0-9._/-]+@[A-Za-z0-9._/-]+ -->/.test(targetAgents)) {
    fail("external install AGENTS.md missing <!-- senju-source: ... --> stamp");
  }
  if (!/<!-- senju-source: [A-Za-z0-9._/-]+@[A-Za-z0-9._/-]+ -->/.test(targetClaude)) {
    fail("external install CLAUDE.md missing <!-- senju-source: ... --> stamp");
  }
  // Read-only check: grill-with-senju's own tracked AGENTS.md/CLAUDE.md must NOT contain senju-source stamp
  if (fs.readFileSync(path.join(HERE, "AGENTS.md"), "utf8").includes("<!-- senju-source:")) {
    fail("grill-with-senju AGENTS.md must not contain <!-- senju-source: stamp");
  }
  if (fs.readFileSync(path.join(HERE, "CLAUDE.md"), "utf8").includes("<!-- senju-source:")) {
    fail("grill-with-senju CLAUDE.md must not contain <!-- senju-source: stamp");
  }

  // External target with UI slop fixture: warns (exit 0) by default, fails (exit 1) with --strict-ui-check
  const slopTarget = path.join(tmpHome, "slop-install-target");
  fs.mkdirSync(path.join(slopTarget, "src"), { recursive: true });
  fs.writeFileSync(path.join(slopTarget, "src", "App.css"), ".x { transition: all 100ms; }\n");
  const slopWarnRes = spawnSync(
    path.join(HERE, "install-senju.sh"),
    ["--into", slopTarget],
    { env: installEnv, encoding: "utf8" }
  );
  if (slopWarnRes.status !== 0 || !slopWarnRes.stdout.includes("warn  ui-slop-check")) {
    fail("install-senju.sh --into should warn (exit 0) on external UI slop: " + slopWarnRes.stdout + slopWarnRes.stderr);
  }
  const slopStrictRes = spawnSync(
    path.join(HERE, "install-senju.sh"),
    ["--strict-ui-check", "--into", slopTarget],
    { env: installEnv, encoding: "utf8" }
  );
  if (slopStrictRes.status !== 1 || !slopStrictRes.stdout.includes("fail  ui-slop-check")) {
    fail("install-senju.sh --strict-ui-check should fail (exit 1) on external UI slop: " + slopStrictRes.stdout + slopStrictRes.stderr);
  }

  // --- Database Standards & scripts/db-hygiene-check.mjs ---
  const DB_CHECK = path.join(HERE, "scripts", "db-hygiene-check.mjs");
  const selfDb = spawnSync(node, [DB_CHECK, "--full-tree", "--repo", HERE], { encoding: "utf8" });
  if (selfDb.status !== 0) {
    fail("db-hygiene-check --full-tree failed on grill-with-senju: " + selfDb.stdout + "\n" + selfDb.stderr);
  }

  // 1) SQLite repo: SQLite hard violations caught + zero PG false positives
  const sqliteRepo = path.join(tmpHome, "db-sqlite-repo");
  fs.mkdirSync(path.join(sqliteRepo, "migrations"), { recursive: true });
  const sgit = (args) =>
    execFileSync("git", args, {
      cwd: sqliteRepo,
      encoding: "utf8",
      env: { ...baseEnv, GIT_AUTHOR_NAME: "Smoke", GIT_AUTHOR_EMAIL: "smoke@example.invalid", GIT_COMMITTER_NAME: "Smoke", GIT_COMMITTER_EMAIL: "smoke@example.invalid" },
    });
  sgit(["init", "-b", "main"]);
  fs.writeFileSync(path.join(sqliteRepo, "Cargo.toml"), '[package]\nname = "desk"\n[dependencies]\nrusqlite = "0.31"\n');
  fs.writeFileSync(path.join(sqliteRepo, "package.json"), JSON.stringify({ dependencies: { "svg-loader": "1.0.0", "jpg-tool": "1.0.0" } }));
  fs.writeFileSync(
    path.join(sqliteRepo, "migrations", "002_add_col.sql"),
    "PRAGMA foreign_keys = ON;\nCREATE INDEX idx_a ON notes(title);\nALTER TABLE notes ADD COLUMN body TEXT;\n"
  );
  sgit(["add", "."]);
  sgit(["commit", "-m", "init sqlite"]);

  const runDb = (repoDir, args) => spawnSync(node, [DB_CHECK, "--repo", repoDir, ...args], { encoding: "utf8" });
  let dr = runDb(sqliteRepo, ["--full-tree", "--json"]);
  if (dr.status !== 0) fail("SQLite repo must not trip PG rules: " + dr.stdout + dr.stderr);

  const expectDbRule = (repoDir, filename, content, ruleId) => {
    const full = path.join(repoDir, filename);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
    const res = runDb(repoDir, ["--json"]);
    fs.unlinkSync(full);
    if (res.status !== 1) fail(`expected exit 1 for ${ruleId} in ${filename}, got ${res.status}: ${res.stdout} ${res.stderr}`);
    const parsed = JSON.parse(res.stdout);
    if (!parsed.hardViolations.some((v) => v.rule === ruleId && v.file === filename)) {
      fail(`expected rule ${ruleId} in ${filename}, got ${res.stdout}`);
    }
  };

  expectDbRule(sqliteRepo, "migrations/bad_sync.sql", "pragma main.synchronous = off;\n", "sqlite-sync-off");
  expectDbRule(sqliteRepo, "migrations/bad_fk.sql", "PRAGMA foreign_keys = OFF;\nDROP TABLE t;\n", "sqlite-fk-off-unrestored");
  expectDbRule(sqliteRepo, "migrations/bad_del.sql", "DELETE FROM users RETURNING id;\n", "sql-unqualified-delete");

  // Restored FK with foreign_key_check passes
  fs.writeFileSync(
    path.join(sqliteRepo, "migrations", "good_rebuild.sql"),
    "PRAGMA foreign_keys = OFF;\nBEGIN IMMEDIATE;\nPRAGMA foreign_key_check;\nCOMMIT;\nPRAGMA foreign_keys = ON;\n"
  );
  if (runDb(sqliteRepo, []).status !== 0) fail("valid SQLite 12-step rebuild should pass");
  fs.unlinkSync(path.join(sqliteRepo, "migrations", "good_rebuild.sql"));

  // 2) PostgreSQL repo: locking/rewrite/destructive rules + baseline exemption + quoted '0' lock_timeout rejection
  const pgRepo = path.join(tmpHome, "db-pg-repo");
  fs.mkdirSync(path.join(pgRepo, "migrations"), { recursive: true });
  fs.mkdirSync(path.join(pgRepo, "src"), { recursive: true });
  const pgit = (args) =>
    execFileSync("git", args, {
      cwd: pgRepo,
      encoding: "utf8",
      env: { ...baseEnv, GIT_AUTHOR_NAME: "Smoke", GIT_AUTHOR_EMAIL: "smoke@example.invalid", GIT_COMMITTER_NAME: "Smoke", GIT_COMMITTER_EMAIL: "smoke@example.invalid" },
    });
  pgit(["init", "-b", "main"]);
  fs.writeFileSync(path.join(pgRepo, "package.json"), JSON.stringify({ dependencies: { pg: "^8.11.0" } }));
  fs.writeFileSync(
    path.join(pgRepo, "migrations", "0001_init.sql"),
    "CREATE EXTENSION IF NOT EXISTS pgcrypto;\nCREATE TABLE users (id UUID PRIMARY KEY, email TEXT);\nCREATE INDEX idx_users_email ON users (email);\nCREATE FUNCTION f(x INT) RETURNS INT LANGUAGE sql STRICT AS $$ SELECT x; $$;\n"
  );
  pgit(["add", "."]);
  pgit(["commit", "-m", "init pg"]);
  if (runDb(pgRepo, ["--full-tree"]).status !== 0) {
    fail("PG baseline 0001_init.sql should pass: " + runDb(pgRepo, ["--full-tree"]).stdout);
  }

  expectDbRule(pgRepo, "migrations/0002_idx.sql", "CREATE INDEX idx_u ON users (email);\n", "pg-index-not-concurrent");
  expectDbRule(pgRepo, "migrations/0002_drop_idx.sql", "DROP INDEX idx_u;\n", "pg-index-not-concurrent");
  expectDbRule(pgRepo, "migrations/0002_zero_lt.sql", "SET lock_timeout = '0ms';\nALTER TABLE users ADD COLUMN bio TEXT;\n", "pg-alter-no-lock-timeout");
  expectDbRule(
    pgRepo,
    "migrations/0002_multi_chk.sql",
    "SET lock_timeout = '2s';\nALTER TABLE users ADD CONSTRAINT c1 CHECK (email IN ('a', 'b')) NOT VALID, ADD CONSTRAINT c2 CHECK (email <> '');\n",
    "pg-constraint-not-valid"
  );
  expectDbRule(
    pgRepo,
    "migrations/0002_vol.sql",
    "SET lock_timeout = '2s';\nALTER TABLE users ADD COLUMN tok UUID DEFAULT gen_random_uuid();\n",
    "pg-volatile-default"
  );
  expectDbRule(pgRepo, "migrations/0002_drop.sql", "DROP TABLE users;\n", "pg-destructive-ddl");
  expectDbRule(pgRepo, "migrations/0002_vac.sql", "VACUUM FULL users;\n", "pg-destructive-ddl");
  expectDbRule(pgRepo, "src/lock.ts", "export const q = 'SELECT pg_advisory_lock(1)';\n", "pg-session-advisory-lock");

  // Valid PG migration with composite FK NOT VALID, allow-destructive on preceding line, and non-zero lock_timeout passes
  fs.writeFileSync(
    path.join(pgRepo, "migrations", "0003_good.sql"),
    [
      "SET lock_timeout = '3s';",
      "ALTER TABLE orders ADD CONSTRAINT fk_org_user FOREIGN KEY (org_id, user_id) REFERENCES users (org_id, id) NOT VALID;",
      "-- db-hygiene:allow-destructive",
      "DROP TABLE legacy_audit;",
    ].join("\n") + "\n"
  );
  if (runDb(pgRepo, []).status !== 0) fail("valid PG migration should pass: " + runDb(pgRepo, []).stdout);
  fs.unlinkSync(path.join(pgRepo, "migrations", "0003_good.sql"));

  // 3) Redis rules, JS/TS `--` non-commenting, Python `#` comment masking, and test exclusion
  expectDbRule(pgRepo, "src/cache.ts", 'export async function f(redis: any, n: number) { for (let i = n; i--; ) await redis.keys("*"); }\n', "redis-blocking-cmd");
  expectDbRule(pgRepo, "src/flush.ts", "export const clear = (redis: any) => redis.flushAll();\n", "redis-blocking-cmd");
  expectDbRule(pgRepo, "src/ioredis_flush.ts", 'import Redis from "ioredis";\nexport const clear = (client: Redis) => client.flushAll();\n', "redis-blocking-cmd");
  expectDbRule(pgRepo, "src/wire_upper.ts", 'export const cmd = "FLUSHALL";\n', "redis-blocking-cmd");
  expectDbRule(pgRepo, "src/wire_lower.ts", 'export const cmd = "flushall";\n', "redis-blocking-cmd");
  fs.writeFileSync(path.join(pgRepo, "src", "Writer.tsx"), "export const clear = (workspace: any) => workspace.flushAll();\n");
  fs.writeFileSync(path.join(pgRepo, "src", "cache.test.ts"), 'redis.keys("*"); redis.flushall();\n');
  fs.writeFileSync(path.join(pgRepo, "src", "ok.py"), '# redis.keys("*")\nx = 1\n');
  if (runDb(pgRepo, []).status !== 0) fail("non-Redis workspace.flushAll, test file, and Python comment should pass: " + runDb(pgRepo, []).stdout);
  fs.unlinkSync(path.join(pgRepo, "src", "Writer.tsx"));
  fs.unlinkSync(path.join(pgRepo, "src", "cache.test.ts"));
  fs.unlinkSync(path.join(pgRepo, "src", "ok.py"));

  // 3b) SQLite table-valued pragma_foreign_key_check vs bare string mention
  const tvRepo = path.join(tmpHome, "db-tv-fk-repo");
  fs.mkdirSync(path.join(tvRepo, "src"), { recursive: true });
  execFileSync("git", ["init", "-b", "main"], { cwd: tvRepo, env: { ...baseEnv, GIT_AUTHOR_NAME: "Smoke", GIT_AUTHOR_EMAIL: "smoke@example.invalid", GIT_COMMITTER_NAME: "Smoke", GIT_COMMITTER_EMAIL: "smoke@example.invalid" } });
  fs.writeFileSync(
    path.join(tvRepo, "src", "good_tv.rs"),
    'fn migrate(conn: &Connection) { conn.execute_batch("PRAGMA foreign_keys = OFF; SELECT COUNT(*) FROM pragma_foreign_key_check; PRAGMA foreign_keys = ON;"); }\n'
  );
  if (runDb(tvRepo, []).status !== 0) fail("table-valued pragma_foreign_key_check should satisfy sqlite-fk-off-unrestored: " + runDb(tvRepo, []).stdout);
  fs.unlinkSync(path.join(tvRepo, "src", "good_tv.rs"));
  expectDbRule(
    tvRepo,
    "src/bad_tv.rs",
    'fn migrate(conn: &Connection) { let _note = "pragma_foreign_key_check"; conn.execute_batch("PRAGMA foreign_keys = OFF; PRAGMA foreign_keys = ON;"); }\n',
    "sqlite-fk-off-unrestored"
  );

  // 4) Heuristic warning exits 0 with WARN
  fs.writeFileSync(
    path.join(pgRepo, "src", "sync_model.rs"),
    "#[derive(Deserialize)]\n#[serde(default, deny_unknown_fields)]\nstruct SyncRec { schema_version: u32 }\n"
  );
  dr = runDb(pgRepo, ["--json"]);
  if (dr.status !== 0 || !JSON.parse(dr.stdout).warnings.some((w) => w.rule === "sync-deny-unknown-fields")) {
    fail("expected sync-deny-unknown-fields warning with exit 0: " + dr.stdout);
  }
  fs.unlinkSync(path.join(pgRepo, "src", "sync_model.rs"));

  // 5) Fail-closed config, flag injection, symlink escapes, and skills/ vs src/skills/
  const dbCfgFile = path.join(pgRepo, ".senju-db-check.json");
  for (const rawCfg of [
    "{bad",
    JSON.stringify({ unknownKey: 1 }),
    '{"__proto__": {"x": 1}}',
    JSON.stringify({ dialect: "mysql" }),
    JSON.stringify({ ignorePaths: ["../escape"] }),
  ]) {
    fs.writeFileSync(dbCfgFile, rawCfg);
    if (runDb(pgRepo, []).status !== 2) fail("expected exit 2 for bad .senju-db-check.json: " + rawCfg);
  }
  fs.unlinkSync(dbCfgFile);
  const extDbCfg = path.join(tmpHome, "ext-db-cfg.json");
  fs.writeFileSync(extDbCfg, "{}");
  fs.symlinkSync(extDbCfg, dbCfgFile);
  if (runDb(pgRepo, []).status !== 2) fail("expected exit 2 for symlinked .senju-db-check.json");
  fs.unlinkSync(dbCfgFile);
  if (runDb(pgRepo, ["--diff", "--all"]).status !== 2) fail("expected exit 2 for flag-injection --diff --all");

  const siblingEvil = path.join(tmpHome, "db-pg-repo-evil");
  fs.mkdirSync(siblingEvil, { recursive: true });
  fs.writeFileSync(path.join(siblingEvil, "leak.sql"), "PRAGMA synchronous = OFF;\n");
  fs.symlinkSync(siblingEvil, path.join(pgRepo, "src", "evil-link"));
  fs.mkdirSync(path.join(pgRepo, "skills", "vendored"), { recursive: true });
  fs.writeFileSync(path.join(pgRepo, "skills", "vendored", "bad.sql"), "PRAGMA synchronous = OFF;\n");
  if (runDb(pgRepo, ["--full-tree"]).status !== 0) fail("sibling symlink and repo-root skills/ should be skipped");
  fs.unlinkSync(path.join(pgRepo, "src", "evil-link"));

  fs.mkdirSync(path.join(pgRepo, "src", "skills"), { recursive: true });
  fs.writeFileSync(path.join(pgRepo, "src", "skills", "bad.ts"), 'redis.keys("*");\n');
  if (runDb(pgRepo, ["--full-tree"]).status !== 1) fail("nested src/skills/bad.ts must still be scanned");
  fs.unlinkSync(path.join(pgRepo, "src", "skills", "bad.ts"));

  // 6) --staged and --diff HEAD~1 with bracketed [id] path
  const dbRouteDir = path.join(pgRepo, "src", "routes", "[id]");
  fs.mkdirSync(dbRouteDir, { recursive: true });
  const dbRouteFile = path.join(dbRouteDir, "cache.ts");
  fs.writeFileSync(dbRouteFile, 'export const bad = (redis: any) => redis.keys("*");\n');
  pgit(["add", "src/routes/[id]/cache.ts"]);
  fs.writeFileSync(dbRouteFile, "export const ok = 1;\n");
  dr = runDb(pgRepo, ["--staged", "--json"]);
  if (dr.status !== 1 || !JSON.parse(dr.stdout).hardViolations.some((v) => v.rule === "redis-blocking-cmd")) {
    fail("db-hygiene-check --staged failed on [id] index blob: " + dr.stdout + dr.stderr);
  }
  pgit(["commit", "-m", "add bad cache route"]);
  fs.writeFileSync(dbRouteFile, "export const ok = 1;\n");
  dr = runDb(pgRepo, ["--diff", "HEAD~1", "--json"]);
  if (dr.status !== 1 || !JSON.parse(dr.stdout).hardViolations.some((v) => v.rule === "redis-blocking-cmd")) {
    fail("db-hygiene-check --diff HEAD~1 failed on committed blob: " + dr.stdout + dr.stderr);
  }

  // 7) Installer --into warns (exit 0) by default on target DB violation, fails (exit 1) with --strict-db-check
  const dbTarget = path.join(tmpHome, "db-install-target");
  fs.mkdirSync(path.join(dbTarget, "src"), { recursive: true });
  fs.writeFileSync(path.join(dbTarget, "src", "bad.sql"), "PRAGMA synchronous = OFF;\n");
  const dbWarnRes = spawnSync(
    path.join(HERE, "install-senju.sh"),
    ["--into", dbTarget],
    { env: installEnv, encoding: "utf8" }
  );
  if (dbWarnRes.status !== 0 || !dbWarnRes.stdout.includes("warn  db-hygiene-check")) {
    fail("install-senju.sh --into should warn (exit 0) on external DB violation: " + dbWarnRes.stdout + dbWarnRes.stderr);
  }
  const dbStrictRes = spawnSync(
    path.join(HERE, "install-senju.sh"),
    ["--strict-db-check", "--into", dbTarget],
    { env: installEnv, encoding: "utf8" }
  );
  if (dbStrictRes.status !== 1 || !dbStrictRes.stdout.includes("fail  db-hygiene-check")) {
    fail("install-senju.sh --strict-db-check should fail (exit 1) on external DB violation: " + dbStrictRes.stdout + dbStrictRes.stderr);
  }

  // --- fuzz-gate skill pack, contract invariants, LEAK_CHECK, extracted BYO resolver & installTarget parity ---
  const fuzzDir = path.join(HERE, "skills", "fuzz-gate");
  const fuzzFiles = [
    "SKILL.md",
    "byo-runner-contract.md",
    path.join("tiers", "web-browser.md"),
    path.join("tiers", "desktop-native.md"),
    path.join("tiers", "cli-api.md"),
    path.join("templates", "deep-fuzz-rubric.template.md"),
    path.join("templates", "fuzz-scorecard.template.md"),
  ];
  for (const rel of fuzzFiles) {
    const abs = path.join(fuzzDir, rel);
    if (!fs.existsSync(abs) || fs.statSync(abs).size === 0) {
      fail("missing or empty skills/fuzz-gate/" + rel);
    }
  }
  const fuzzSkillMd = fs.readFileSync(path.join(fuzzDir, "SKILL.md"), "utf8");
  if (!/^---[\s\S]*?^name:\s*fuzz-gate\s*$/m.test(fuzzSkillMd)) {
    fail("skills/fuzz-gate/SKILL.md missing valid frontmatter name: fuzz-gate");
  }
  for (const needle of [
    "web-browser.md",
    "desktop-native.md",
    "cli-api.md",
    "`4` max Tier 1",
    "`8` max Tier 2",
    "`1–4` visible sandboxed windows",
    "[PROD]",
    "[PREVIEW-ONLY]",
    "max 1 fix sweep",
    "1 targeted re-verify",
    "fuzz-followup",
  ]) {
    if (!fuzzSkillMd.toLowerCase().includes(needle.toLowerCase())) {
      fail("skills/fuzz-gate/SKILL.md missing contract term: " + needle);
    }
  }
  const byoDoc = fs.readFileSync(path.join(fuzzDir, "byo-runner-contract.md"), "utf8");
  for (const needle of [
    "SENJU_FUZZ_RUNNER",
    "~/.config/grill-with-senju/fuzz-runner",
    "4096",
    "non-symlink",
    "0o022",
    "stop",
    "driverUrl",
    "16 KiB",
    "untrusted context fence",
    'redirect: "error"',
  ]) {
    if (!byoDoc.includes(needle)) {
      fail("skills/fuzz-gate/byo-runner-contract.md missing contract term: " + needle);
    }
  }

  // Invoke existing LEAK_CHECK across the full tree (no duplicated regexes)
  const fullLeakRes = spawnSync(node, [LEAK_CHECK, "--full-tree", "--repo", HERE], { encoding: "utf8" });
  if (fullLeakRes.status !== 0) {
    fail("pre-push-leak-check --full-tree failed on grill-with-senju: " + fullLeakRes.stdout + "\n" + fullLeakRes.stderr);
  }

  // Extract canonical CommonJS resolver block directly from byo-runner-contract.md and test via node -e
  const resolverMatch = byoDoc.match(
    /<!--\s*byo-resolver:start\s*-->[\s\S]*?```js\r?\n([\s\S]*?)\r?\n```[\s\S]*?<!--\s*byo-resolver:end\s*-->/
  );
  if (!resolverMatch) {
    fail("byo-runner-contract.md missing extractable <!-- byo-resolver:start --> ```js block");
  }
  const resolverCode = resolverMatch[1];
  const fuzzHome = path.join(tmpHome, "fuzz-byo-home");
  const fuzzCfgDir = path.join(fuzzHome, ".config", "grill-with-senju");
  const fuzzCfgFile = path.join(fuzzCfgDir, "fuzz-runner");
  const fuzzBinDir = path.join(fuzzHome, "runners");
  fs.mkdirSync(fuzzCfgDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(fuzzBinDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(fuzzHome, ".ssh"), { recursive: true, mode: 0o700 });
  const runResolver = (extraEnv = {}) => {
    const env = { ...baseEnv, HOME: fuzzHome };
    delete env.SENJU_FUZZ_RUNNER;
    for (const [k, v] of Object.entries(extraEnv)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
    const r = spawnSync(node, ["-e", resolverCode], { env, encoding: "utf8" });
    let json = null;
    try {
      json = JSON.parse(r.stdout.trim());
    } catch {
      fail("byo-resolver did not emit valid single JSON on stdout: status=" + r.status + " out=" + JSON.stringify(r.stdout) + " err=" + JSON.stringify(r.stderr));
    }
    if (json && typeof json.reason === "string" && json.reason.includes(fuzzHome)) {
      fail("byo-resolver failed to redact HOME in reason: " + json.reason);
    }
    return { status: r.status, json, stderr: r.stderr };
  };

  // Unconfigured (unset, empty HOME, and whitespace env, missing config)
  let rr = runResolver();
  if (rr.status !== 0 || rr.json.status !== "unconfigured") fail("byo-resolver unset expected unconfigured: " + JSON.stringify(rr));
  rr = runResolver({ HOME: "" });
  if (rr.status !== 0 || rr.json.status !== "unconfigured") fail("byo-resolver empty HOME expected unconfigured: " + JSON.stringify(rr));
  rr = runResolver({ SENJU_FUZZ_RUNNER: "   \t  " });
  if (rr.status !== 0 || rr.json.status !== "unconfigured") fail("byo-resolver whitespace env expected unconfigured: " + JSON.stringify(rr));

  // Valid .mjs (even with +x), .cjs, and non-JS executable
  const mjsRunner = path.join(fuzzBinDir, "runner.mjs");
  const cjsRunner = path.join(fuzzBinDir, "runner.cjs");
  const binRunner = path.join(fuzzBinDir, "runner-bin");
  fs.writeFileSync(mjsRunner, "// ok\n", { mode: 0o700 });
  fs.writeFileSync(cjsRunner, "// ok\n", { mode: 0o600 });
  fs.writeFileSync(binRunner, "#!/bin/sh\nexit 0\n", { mode: 0o700 });
  rr = runResolver({ SENJU_FUZZ_RUNNER: mjsRunner });
  if (rr.status !== 0 || rr.json.status !== "ok" || rr.json.invokeWith !== "node") {
    fail("byo-resolver .mjs (+x) expected ok/node: " + JSON.stringify(rr));
  }
  rr = runResolver({ SENJU_FUZZ_RUNNER: cjsRunner });
  if (rr.status !== 0 || rr.json.status !== "ok" || rr.json.invokeWith !== "node") {
    fail("byo-resolver .cjs expected ok/node: " + JSON.stringify(rr));
  }
  rr = runResolver({ SENJU_FUZZ_RUNNER: binRunner });
  if (rr.status !== 0 || rr.json.status !== "ok" || rr.json.invokeWith !== "direct") {
    fail("byo-resolver executable expected ok/direct: " + JSON.stringify(rr));
  }

  // Valid pointer via ~/.config/grill-with-senju/fuzz-runner with # comments
  fs.writeFileSync(fuzzCfgFile, `# user runner\n\n${mjsRunner}\n`, { mode: 0o600 });
  rr = runResolver();
  if (rr.status !== 0 || rr.json.status !== "ok" || rr.json.invokeWith !== "node") {
    fail("byo-resolver config pointer expected ok/node: " + JSON.stringify(rr));
  }

  // Invalid explicit env var MUST NOT fall back to valid config file
  rr = runResolver({ SENJU_FUZZ_RUNNER: path.join(fuzzBinDir, "does-not-exist.mjs") });
  if (rr.status !== 1 || rr.json.status !== "invalid") {
    fail("byo-resolver invalid explicit env must fail closed with no fallback: " + JSON.stringify(rr));
  }

  // Relative pointer, metacharacter/whitespace, missing file, symlink target, writable runner, forbidden prefixes
  const symRunner = path.join(fuzzBinDir, "sym-runner.mjs");
  fs.symlinkSync(mjsRunner, symRunner);
  const writableRunner = path.join(fuzzBinDir, "writable.mjs");
  fs.writeFileSync(writableRunner, "// bad\n", { mode: 0o600 });
  fs.chmodSync(writableRunner, 0o666);
  const sshRunner = path.join(fuzzHome, ".ssh", "runner.mjs");
  fs.writeFileSync(sshRunner, "// bad\n", { mode: 0o600 });
  const cfgRunner = path.join(fuzzHome, ".config", "runner.mjs");
  fs.writeFileSync(cfgRunner, "// bad\n", { mode: 0o600 });
  for (const [label, val] of [
    ["relative", "runner.mjs"],
    ["metachar", `${mjsRunner};id`],
    ["whitespace", `${mjsRunner} --flag`],
    ["missing", path.join(fuzzBinDir, "missing.mjs")],
    ["symlink-target", symRunner],
    ["writable-runner", writableRunner],
    ["forbidden-ssh", sshRunner],
    ["forbidden-etc", "/etc/passwd"],
    ["forbidden-config", cfgRunner],
  ]) {
    rr = runResolver({ SENJU_FUZZ_RUNNER: val });
    if (rr.status !== 1 || rr.json.status !== "invalid") {
      fail(`byo-resolver case '${label}' expected exit 1 invalid, got: ` + JSON.stringify(rr));
    }
  }

  // Group/world-writable config file, oversized config file, symlinked config file
  fs.chmodSync(fuzzCfgFile, 0o666);
  rr = runResolver();
  if (rr.status !== 1 || rr.json.status !== "invalid") fail("byo-resolver writable config expected invalid: " + JSON.stringify(rr));
  fs.chmodSync(fuzzCfgFile, 0o600);
  fs.writeFileSync(fuzzCfgFile, "# " + "x".repeat(4100) + "\n" + mjsRunner + "\n", { mode: 0o600 });
  rr = runResolver();
  if (rr.status !== 1 || rr.json.status !== "invalid") fail("byo-resolver oversized config expected invalid: " + JSON.stringify(rr));
  fs.rmSync(fuzzCfgFile);
  fs.symlinkSync(mjsRunner, fuzzCfgFile);
  rr = runResolver();
  if (rr.status !== 1 || rr.json.status !== "invalid") fail("byo-resolver symlinked config expected invalid: " + JSON.stringify(rr));
  fs.rmSync(fuzzCfgFile);

  // Directory leaf pointer fails closed cleanly
  fs.mkdirSync(fuzzCfgFile, { mode: 0o700 });
  rr = runResolver();
  if (rr.status !== 1 || rr.json.status !== "invalid") fail("byo-resolver directory-leaf config expected invalid: " + JSON.stringify(rr));
  fs.rmSync(fuzzCfgFile, { recursive: true, force: true });

  // Outside-$HOME parent directory checks: 0o777 non-sticky fails, 0o1777 sticky & 0o775 group-writable pass
  if (process.platform !== "win32") {
    const extRoot = path.join(tmpHome, "ext-byo-parents");
    const openParent = path.join(extRoot, "world-open");
    const stickyParent = path.join(extRoot, "sticky");
    const groupParent = path.join(extRoot, "group-w");
    for (const d of [openParent, stickyParent, groupParent]) fs.mkdirSync(d, { recursive: true });
    fs.chmodSync(openParent, 0o777);
    fs.chmodSync(stickyParent, 0o1777);
    fs.chmodSync(groupParent, 0o775);
    const makeRunner = (dir) => {
      const p = path.join(dir, "runner.mjs");
      fs.writeFileSync(p, "export default 1;\n", { mode: 0o700 });
      return p;
    };
    const rOpen = runResolver({ SENJU_FUZZ_RUNNER: makeRunner(openParent) });
    if (rOpen.status !== 1 || rOpen.json.status !== "invalid") {
      fail("byo-resolver non-sticky 0o777 outside-home parent expected invalid: " + JSON.stringify(rOpen));
    }
    const rSticky = runResolver({ SENJU_FUZZ_RUNNER: makeRunner(stickyParent) });
    if (rSticky.status !== 0 || rSticky.json.status !== "ok") {
      fail("byo-resolver sticky 0o1777 outside-home parent expected ok: " + JSON.stringify(rSticky));
    }
    const rGroup = runResolver({ SENJU_FUZZ_RUNNER: makeRunner(groupParent) });
    if (rGroup.status !== 0 || rGroup.json.status !== "ok") {
      fail("byo-resolver 0o775 self-owned outside-home parent expected ok: " + JSON.stringify(rGroup));
    }
    // POSIX FIFO leaf pointer fails closed without hanging
    const mkfifoCheck = spawnSync("which", ["mkfifo"], { encoding: "utf8" });
    if (mkfifoCheck.status === 0) {
      const fifoRes = spawnSync("mkfifo", [fuzzCfgFile], { encoding: "utf8" });
      if (fifoRes.status === 0) {
        const rFifo = runResolver();
        fs.rmSync(fuzzCfgFile, { force: true });
        if (rFifo.status !== 1 || rFifo.json.status !== "invalid") {
          fail("byo-resolver FIFO leaf config expected invalid without hang: " + JSON.stringify(rFifo));
        }
      }
    }
  }

  // Verify existing installTarget reused for fuzz-gate files, symlinks & cross-agent rule parity
  for (const rel of fuzzFiles) {
    if (!fs.existsSync(path.join(installTarget, "skills", "fuzz-gate", rel))) {
      fail("install-senju.sh --into did not copy skills/fuzz-gate/" + rel);
    }
  }
  for (const agent of [".agents", ".cursor", ".claude"]) {
    const link = path.join(installTarget, agent, "skills", "fuzz-gate");
    if (!fs.lstatSync(link).isSymbolicLink() || !fs.existsSync(path.join(link, "SKILL.md"))) {
      fail(`install-senju.sh --into missing valid symlink at ${agent}/skills/fuzz-gate`);
    }
  }
  const targetCursor = fs.readFileSync(path.join(installTarget, ".cursor", "rules", "senju-chat.mdc"), "utf8");
  for (const [label, content] of [
    ["AGENTS.md", targetAgents],
    ["CLAUDE.md", targetClaude],
    [".cursor/rules/senju-chat.mdc", targetCursor],
  ]) {
    if (!content.includes("skills/fuzz-gate/SKILL.md") || !content.includes("fuzz-followup")) {
      fail(`install-senju.sh --into ${label} missing fuzz-gate/fuzz-followup rules`);
    }
  }

  // --- MCP Standards pack copy, symlink & cross-agent rule parity ---
  const mcpPackDir = path.join(HERE, "skills", "mcp-standards");
  const mcpRelFiles = [
    "SKILL.md",
    path.join("mcp", "idiomatic-mcp.md"),
    ...fs.readdirSync(path.join(mcpPackDir, "mcp", "rules"))
      .filter((f) => f.endsWith(".md"))
      .map((f) => path.join("mcp", "rules", f)),
    ...fs.readdirSync(path.join(mcpPackDir, "mcp", "restricted"))
      .filter((f) => f.endsWith(".md"))
      .map((f) => path.join("mcp", "restricted", f)),
  ];
  for (const rel of mcpRelFiles) {
    if (!fs.existsSync(path.join(installTarget, "skills", "mcp-standards", rel))) {
      fail("install-senju.sh --into did not copy skills/mcp-standards/" + rel);
    }
  }
  for (const agent of [".agents", ".cursor", ".claude"]) {
    const link = path.join(installTarget, agent, "skills", "mcp-standards");
    if (!fs.lstatSync(link).isSymbolicLink() || !fs.existsSync(path.join(link, "SKILL.md"))) {
      fail(`install-senju.sh --into missing valid symlink at ${agent}/skills/mcp-standards`);
    }
  }
  for (const [label, content] of [
    ["AGENTS.md", targetAgents],
    ["CLAUDE.md", targetClaude],
    [".cursor/rules/senju-chat.mdc", targetCursor],
  ]) {
    if (!content.includes("skills/mcp-standards/SKILL.md") || !content.includes("Wire-Handshake Conformance Matrix")) {
      fail(`install-senju.sh --into ${label} missing mcp-standards rules`);
    }
  }

  // --- ui-slop-check.mjs #367 Part 2: unlayered-tailwind-v4-reset & undefined-css-token ---
  expectRule("src/TwBad.css", '@import "tailwindcss";\n* { margin: 0; }\n', "unlayered-tailwind-v4-reset");
  expectRule("src/TwBadUpper.css", '@IMPORT\n  "tailwindcss";\n* { margin: 0; }\n', "unlayered-tailwind-v4-reset");
  expectRule("src/TwBadBtn.css", '@import "tailwindcss";\nbutton { padding-top: 4px; }\n', "unlayered-tailwind-v4-reset");
  expectRule("src/TwEmptyLayer.css", '@import "tailwindcss";\n@layer base {}\nbutton { margin: 0; }\n', "unlayered-tailwind-v4-reset");
  expectRule("src/TwStmtLayer.css", '@import "tailwindcss";\n@layer base, components;\nbody { display: block; }\n', "unlayered-tailwind-v4-reset");

  const twSafeCases = [
    ["src/TwLayered.css", `@import "tailwindcss";\n@layer base { /* ${"x".repeat(4500)} */ button { padding: 4px; } }\n`],
    ["src/TwNested.css", '@import "tailwindcss";\n.prose { p { margin: 1em; } }\n'],
    ["src/TwQuotedDecl.css", '@import "tailwindcss";\nbutton { content: "color: red;"; }\n'],
    ["src/TwStrImport.css", '.note::before { content: \'@import "tailwindcss";\'; }\nbutton { margin: 0; }\n'],
    ["src/TwRoot.css", '@import "tailwindcss";\n:root { --tw-test-accent: #222; }\n'],
  ];
  for (const [f, body] of twSafeCases) {
    fs.writeFileSync(path.join(uiRepo, f), body);
    const res = runSlop(["--json"]);
    fs.unlinkSync(path.join(uiRepo, f));
    if (res.status !== 0) fail(`expected exit 0 for Tailwind safe case ${f}: ${res.stdout} ${res.stderr}`);
  }

  // undefined-css-token: missing warns, myvar/fallback/--tw-*/cross-file/inline/setProperty stay clean
  const tokFile = path.join(uiRepo, "src", "tokens.css");
  const jsTokFile = path.join(uiRepo, "src", "setTok.ts");
  const useFile = path.join(uiRepo, "src", "UseTok.css");
  const htmlUseFile = path.join(uiRepo, "src", "UseTok.html");
  fs.writeFileSync(tokFile, ":root { --defined-in-tokens-css: #123456; }\n");
  fs.writeFileSync(jsTokFile, "document.documentElement.style.setProperty('--js-injected', '1px');\n");
  fs.writeFileSync(
    useFile,
    [
      ".a { color: var(--missing-token); }",
      ".b { color: myvar(--missing-token); }",
      ".c { color: var(--defined-in-tokens-css); }",
      ".d { color: var(--missing-with-fb, #111); }",
      ".e { color: var(--tw-ring-color); }",
      ".f { color: var(--js-injected); }",
    ].join("\n") + "\n"
  );
  fs.writeFileSync(htmlUseFile, '<div style="--local: 1; color: var(--local);">--missing-token: not-a-css-def</div>\n');
  sr = runSlop(["--json"]);
  if (sr.status !== 0) fail("undefined-css-token warnings must exit 0: " + sr.stdout + sr.stderr);
  sj = JSON.parse(sr.stdout);
  const tokWarns = sj.warnings.filter((w) => w.rule === "undefined-css-token");
  if (tokWarns.length !== 1 || tokWarns[0].file !== "src/UseTok.css" || tokWarns[0].line !== 1) {
    fail("expected exactly 1 undefined-css-token warning on src/UseTok.css:1, got: " + JSON.stringify(tokWarns));
  }
  // Verify cross-file --defined-in-tokens-css works in --staged and --diff modes too
  ugit(["add", "src/tokens.css", "src/setTok.ts", "src/UseTok.css", "src/UseTok.html"]);
  sr = runSlop(["--staged", "--json"]);
  sj = JSON.parse(sr.stdout);
  const stagedTokWarns = sj.warnings.filter((w) => w.rule === "undefined-css-token");
  if (sr.status !== 0 || stagedTokWarns.length !== 1 || stagedTokWarns[0].file !== "src/UseTok.css" || stagedTokWarns[0].line !== 1) {
    fail("--staged undefined-css-token mismatch: " + JSON.stringify(stagedTokWarns));
  }
  ugit(["commit", "-m", "add css token fixtures"]);
  sr = runSlop(["--diff", "HEAD~1", "--json"]);
  sj = JSON.parse(sr.stdout);
  const diffTokWarns = sj.warnings.filter((w) => w.rule === "undefined-css-token");
  if (sr.status !== 0 || diffTokWarns.length !== 1 || diffTokWarns[0].file !== "src/UseTok.css" || diffTokWarns[0].line !== 1) {
    fail("--diff undefined-css-token mismatch: " + JSON.stringify(diffTokWarns));
  }

  // --- Zero-dependency YAML Frontmatter Validator (all 39 SKILL.md + 7 idiomatic-*.md + negative tests) ---
  function validateFrontmatter(fileLabel, rawText, expectedName = null) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(rawText);
    if (!m) return `${fileLabel}: missing YAML frontmatter block`;
    const yamlLines = m[1].split(/\r?\n/);
    const seenByPath = new Map();
    const topValues = new Map();
    const NON_STRING_RE = /^(?:null|~|true|false|[+-]?(?:0x[0-9a-f]+|0o[0-7]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.(?:inf|nan)))$/i;

    const parseDoubleQuoted = (s) => {
      let val = "";
      let i = 1;
      let closed = false;
      while (i < s.length) {
        const ch = s[i];
        if (ch === "\\" && i + 1 < s.length) {
          val += s[i + 1];
          i += 2;
          continue;
        }
        if (ch === '"') {
          closed = true;
          i++;
          break;
        }
        val += ch;
        i++;
      }
      if (!closed) return { err: "unterminated double-quoted string" };
      const rawTail = s.slice(i);
      if (rawTail.trim() && !/^\s+#/.test(rawTail)) return { err: "trailing text after closing double quote" };
      return { value: val };
    };

    const parseSingleQuoted = (s) => {
      let val = "";
      let i = 1;
      let closed = false;
      while (i < s.length) {
        const ch = s[i];
        if (ch === "'" && s[i + 1] === "'") {
          val += "'";
          i += 2;
          continue;
        }
        if (ch === "'") {
          closed = true;
          i++;
          break;
        }
        val += ch;
        i++;
      }
      if (!closed) return { err: "unterminated single-quoted string" };
      const rawTail = s.slice(i);
      if (rawTail.trim() && !/^\s+#/.test(rawTail)) return { err: "trailing text after closing single quote" };
      return { value: val };
    };

    const stack = [{ indent: -1, childIndent: null, path: "" }];
    for (let li = 0; li < yamlLines.length; li++) {
      const rawLine = yamlLines[li];
      if (rawLine.trim() === "" || rawLine.trim().startsWith("#")) continue;
      if (/^\s*\t/.test(rawLine)) {
        return `${fileLabel}: tab indentation is disallowed at line ${li + 2}`;
      }
      const indent = rawLine.length - rawLine.trimStart().length;
      const trimmed = rawLine.trim();
      const kv = /^([A-Za-z0-9_-]+)\s*:(?:\s+(.*))?$/.exec(trimmed);
      if (!kv) return `${fileLabel}: malformed frontmatter line ${li + 2}: ${trimmed}`;
      const key = kv[1];
      const rawVal = kv[2] === undefined ? "" : kv[2].trim();

      while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
        stack.pop();
      }
      const parent = stack[stack.length - 1];
      if (parent.childIndent === null) {
        parent.childIndent = indent;
      } else if (indent !== parent.childIndent) {
        return `${fileLabel}: misaligned indentation (${indent} vs expected ${parent.childIndent}) at line ${li + 2}`;
      }
      const parentPath = parent.path;
      if (!seenByPath.has(parentPath)) seenByPath.set(parentPath, new Set());
      const keys = seenByPath.get(parentPath);
      if (keys.has(key)) return `${fileLabel}: duplicate key '${key}' in '${parentPath || "root"}'`;
      keys.add(key);

      const fullPath = parentPath ? `${parentPath}.${key}` : key;
      let parsedVal = "";

      if (rawVal === "") {
        // Nested mapping header; next non-empty line must be indented more
        let j = li + 1;
        while (j < yamlLines.length && (yamlLines[j].trim() === "" || yamlLines[j].trim().startsWith("#"))) j++;
        if (j >= yamlLines.length || (yamlLines[j].length - yamlLines[j].trimStart().length) <= indent) {
          return `${fileLabel}: empty scalar without nested map for '${fullPath}'`;
        }
        stack.push({ indent, childIndent: null, path: fullPath });
        continue;
      } else if (/^[>|][+-]?[1-9]?$/.test(rawVal)) {
        const body = [];
        let j = li + 1;
        while (j < yamlLines.length) {
          const nextLine = yamlLines[j];
          if (nextLine.trim() === "") {
            j++;
            continue;
          }
          if (/^\s*\t/.test(nextLine)) {
            return `${fileLabel}: tab indentation in block scalar at line ${j + 2}`;
          }
          const nextIndent = nextLine.length - nextLine.trimStart().length;
          if (nextIndent <= indent) break;
          body.push(nextLine.trim());
          j++;
        }
        if (body.length === 0) return `${fileLabel}: empty block scalar for '${fullPath}'`;
        parsedVal = body.join(" ");
        li = j - 1;
      } else if (rawVal.startsWith('"')) {
        const res = parseDoubleQuoted(rawVal);
        if (res.err) return `${fileLabel}: ${res.err} for '${fullPath}'`;
        parsedVal = res.value;
      } else if (rawVal.startsWith("'")) {
        const res = parseSingleQuoted(rawVal);
        if (res.err) return `${fileLabel}: ${res.err} for '${fullPath}'`;
        parsedVal = res.value;
      } else {
        const stripped = rawVal.replace(/\s+#.*$/, "").trim();
        if (!stripped) return `${fileLabel}: empty value for '${fullPath}'`;
        if (/^(?:[\[\]{}*&!@`%?|>'"`]|-\s|:)/.test(stripped)) {
          return `${fileLabel}: unquoted YAML indicator in '${fullPath}'`;
        }
        if (stripped.includes(": ") || stripped.endsWith(":")) {
          return `${fileLabel}: unquoted colon in '${fullPath}'`;
        }
        if ((key === "name" || key === "description") && parentPath === "" && NON_STRING_RE.test(stripped)) {
          return `${fileLabel}: non-string YAML literal for '${key}'`;
        }
        parsedVal = stripped;
      }
      if (parentPath === "") topValues.set(key, parsedVal);
    }

    for (const req of ["name", "description"]) {
      const v = topValues.get(req);
      if (typeof v !== "string" || v.trim() === "") {
        return `${fileLabel}: missing or empty '${req}'`;
      }
    }
    if (expectedName !== null && topValues.get("name") !== expectedName) {
      return `${fileLabel}: name '${topValues.get("name")}' does not match folder '${expectedName}'`;
    }
    return null;
  }

  const skillDirs = fs.readdirSync(path.join(HERE, "skills"), { withFileTypes: true }).filter((d) => d.isDirectory());
  let skillCount = 0;
  let idiomaticCount = 0;
  for (const d of skillDirs) {
    const skillMdPath = path.join(HERE, "skills", d.name, "SKILL.md");
    if (fs.existsSync(skillMdPath)) {
      const err = validateFrontmatter(`skills/${d.name}/SKILL.md`, fs.readFileSync(skillMdPath, "utf8"), d.name);
      if (err) fail("frontmatter failed: " + err);
      skillCount++;
    }
    const subDir = path.join(HERE, "skills", d.name);
    for (const sub of fs.readdirSync(subDir, { withFileTypes: true }).filter((e) => e.isDirectory())) {
      const subPath = path.join(subDir, sub.name);
      for (const f of fs.readdirSync(subPath)) {
        if (f.startsWith("idiomatic-") && f.endsWith(".md")) {
          const err = validateFrontmatter(`skills/${d.name}/${sub.name}/${f}`, fs.readFileSync(path.join(subPath, f), "utf8"), null);
          if (err) fail("frontmatter failed: " + err);
          idiomaticCount++;
        }
      }
    }
  }
  if (skillCount !== 39 || idiomaticCount !== 7) {
    fail(`expected 39 SKILL.md and 7 idiomatic-*.md files, got ${skillCount} and ${idiomaticCount}`);
  }
  const badFmCases = [
    ["missing-delims", "# no frontmatter\n", null],
    ["dup-top-name", "---\nname: a\nname: b\ndescription: ok\n---\n", null],
    ["dup-nested-meta", "---\nname: a\ndescription: ok\nmetadata:\n  x: 1\n  x: 2\n---\n", null],
    ["unquoted-colon", "---\nname: a\ndescription: bad: colon value\n---\n", null],
    ["missing-desc", "---\nname: a\n---\n", null],
    ["empty-block-scalar", "---\nname: a\ndescription: >\n---\n", null],
    ["tab-indent", "---\nname: a\ndescription: ok\nmetadata:\n\tx: 1\n---\n", null],
    ["trailing-quote-garbage", '---\nname: a\ndescription: "ok" oops\n---\n', null],
    ["non-string-name", "---\nname: true\ndescription: ok\n---\n", null],
    ["plus-inf-name", "---\nname: +.inf\ndescription: ok\n---\n", null],
    ["misaligned-dedent", "---\nname: a\ndescription: ok\nmetadata:\n  x: 1\n y: 2\n---\n", null],
    ["scalar-then-indent", "---\nname: a\n  extra: 1\ndescription: ok\n---\n", null],
    ["block-scalar-tab", "---\nname: a\ndescription: >\n\ttabbed\n---\n", null],
    ["quote-hash-nospace", '---\nname: a\ndescription: "ok"#nospace\n---\n', null],
    ["folder-mismatch", "---\nname: wrong\ndescription: ok\n---\n", "expected"],
  ];
  for (const [label, body, expected] of badFmCases) {
    if (validateFrontmatter(label, body, expected) === null) {
      fail(`validateFrontmatter negative test '${label}' unexpectedly passed`);
    }
  }

  // --- grill-with-ui v2 (markdown.mjs, /listener, --detach, multiSelect/deeper, .webp assets, static UI hygiene) ---
  const { esc: mdEsc, isSafeUrl: mdIsSafeUrl, md: mdRender } = await import(
    new URL("skills/grill-with-ui/markdown.mjs", "file://" + HERE + "/").href
  );
  const mdVectors = [
    ["**bold** and *italic*", "<strong>bold</strong> and <em>italic</em>"],
    ["keep grill_senju_theme and state_json literal", "keep grill_senju_theme and state_json literal"],
    ["`code *not* **parsed**`", "<code>code *not* **parsed**</code>"],
    ["[Doc](https://example.test/a_b*c)", '<a href="https://example.test/a_b*c" target="_blank" rel="noopener noreferrer">Doc</a>'],
    ["\0CODE0\0 literal", "\0CODE0\0 literal"],
    ["[bad](javascript:alert(1))", "[bad](javascript:alert(1))"],
    ["[bad](JaVaScRiPt:alert(1))", "[bad](JaVaScRiPt:alert(1))"],
    ["[bad](&#106;avascript:alert(1))", "[bad](&amp;#106;avascript:alert(1))"],
    ["[bad](vbscript:msgbox(1))", "[bad](vbscript:msgbox(1))"],
    ["[bad](data:text/html,<script>)", "[bad](data:text/html,&lt;script&gt;)"],
    ["[bad](/visual)", "[bad](/visual)"],
    ["[bad](//evil.test/x)", "[bad](//evil.test/x)"],
    ["[bad](https://user:pass@example.test/)", "[bad](https://user:pass@example.test/)"],
    ["[bad](https://evil.test\\@good.test)", "[bad](https://evil.test\\@good.test)"],
    ['<script>alert("x")</script>', "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"],
    ['[q](https://example.test/x" onclick="y)', '[q](https://example.test/x&quot; onclick=&quot;y)'],
    ["[link](https://example.test/) `x`", '<a href="https://example.test/" target="_blank" rel="noopener noreferrer">link</a> <code>x</code>'],
  ];
  for (const [input, expected] of mdVectors) {
    const actual = mdRender(input);
    if (actual !== expected) fail(`markdown.mjs mismatch for ${JSON.stringify(input)}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  }
  if (mdIsSafeUrl("https://evil.test\\@good.test") || mdIsSafeUrl("https://u:p@example.test/") || mdIsSafeUrl("javascript:alert(1)")) {
    fail("isSafeUrl accepted unsafe URL");
  }
  if (!mdIsSafeUrl("https://example.test/foo_bar?a=1#h") || mdEsc("<>&\"'") !== "&lt;&gt;&amp;&quot;&#39;") {
    fail("isSafeUrl or esc failed basic contract");
  }
  // Linear O(n) worst-case checks (unclosed delimiters)
  const redosStart = Date.now();
  mdRender("*".repeat(50000));
  mdRender("`".repeat(50000));
  mdRender("[a".repeat(25000));
  mdRender("[a](b".repeat(15000));
  if (Date.now() - redosStart > 2000) fail("markdown.mjs took too long on adversarial unclosed inputs");

  // Behavioral parity between markdown.mjs and page.html's inline block (no URL global in vm)
  const mdBlockMatch = pageHtml.match(/\/\/ -- markdown:start --([\s\S]*?)\/\/ -- markdown:end --/);
  if (!mdBlockMatch) fail("page.html missing // -- markdown:start/end -- block");
  const parityCtx = { String, RegExp, Object, Math };
  vm.runInNewContext(mdBlockMatch[1] + "\nthis.__md = md; this.__isSafeUrl = isSafeUrl; this.__esc = esc;", parityCtx);
  for (const [input] of mdVectors) {
    if (parityCtx.__md(input) !== mdRender(input)) {
      fail(`page.html md() parity mismatch for ${JSON.stringify(input)}`);
    }
  }
  if (parityCtx.__isSafeUrl("https://evil.test\\@good.test") !== false || parityCtx.__isSafeUrl("https://example.test/ok") !== true) {
    fail("page.html isSafeUrl() parity mismatch");
  }

  // Bespoke .webp assets budget, serving, symlink/hidden denial, and zero EXIF/XMP chunks
  const assetsDir = path.join(HERE, "skills", "grill-with-ui", "assets");
  const crestPath = path.join(assetsDir, "senju-crest.webp");
  const surfacePath = path.join(assetsDir, "atelier-surface.webp");
  const crestBuf = fs.readFileSync(crestPath);
  const surfaceBuf = fs.readFileSync(surfacePath);
  if (crestBuf.length > 50 * 1024) fail("senju-crest.webp exceeds 50 KB budget: " + crestBuf.length);
  if (surfaceBuf.length > 100 * 1024) fail("atelier-surface.webp exceeds 100 KB budget: " + surfaceBuf.length);
  if (crestBuf.length + surfaceBuf.length > 150 * 1024) fail("combined .webp assets exceed 150 KB budget");
  for (const [label, buf] of [["senju-crest.webp", crestBuf], ["atelier-surface.webp", surfaceBuf]]) {
    if (buf.subarray(0, 4).toString("ascii") !== "RIFF" || buf.subarray(8, 12).toString("ascii") !== "WEBP") {
      fail(label + " is not a valid WebP RIFF file");
    }
    if (buf.includes(Buffer.from("EXIF")) || buf.includes(Buffer.from("XMP "))) {
      fail(label + " contains unstripped EXIF/XMP metadata chunk");
    }
  }

  // Static page.html UI hygiene assertions (since ui-slop-check.mjs skips skills/)
  const pageNoScript = pageHtml.replace(/<script>[\s\S]*?<\/script>/g, "");
  if (/transition\s*:\s*all\b/i.test(pageHtml)) fail("page.html must not use transition: all");
  if (/outline\s*:\s*(?:none|0)\b/i.test(pageHtml)) fail("page.html must not remove focus outlines");
  if (/user-scalable\s*=\s*no/i.test(pageHtml)) fail("page.html must not lock viewport zoom");
  if (/<[^>]*\bonerror\s*=/i.test(pageNoScript)) fail("page.html must not use inline HTML onerror=");
  if (!pageHtml.includes("prefers-reduced-motion: reduce")) fail("page.html missing prefers-reduced-motion: reduce");
  if (!pageHtml.includes("100dvh")) fail("page.html missing 100dvh");
  if (/https?:\/\//i.test(pageHtml.replace(/\^https\?:\\\/\\\//g, ""))) fail("page.html must have zero external http(s):// URLs");

  // Server v2 integration tests: GET /listener, serve --detach SSRF/reuse, multiSelect/deeper/POST /send, /assets/*
  const run = (bin, args, opts = {}) => spawnSync(bin, args, { cwd: HERE, encoding: "utf8", ...opts });
  const v2New = run(node, [SERVER, "new", "--topic", "v2-smoke"], { env: baseEnv });
  if (v2New.status !== 0) fail("v2 new failed: " + v2New.stderr);
  const v2Dir = JSON.parse(v2New.stdout).session;
  const v2Secret = run(node, [SERVER, "token", "--session", v2Dir], { env: baseEnv }).stdout.trim();

  // Start detached server via --detach
  const det1 = run(node, [SERVER, "serve", "--session", v2Dir, "--detach"], { env: baseEnv });
  if (det1.status !== 0) fail("serve --detach failed: " + det1.stderr);
  const det1Info = JSON.parse(det1.stdout);
  const v2Url = det1Info.url;
  const v2Origin = new URL(v2Url).origin;
  const v2Port = Number(new URL(v2Url).port);

  try {
    // Reuse returns same pid; --port mismatch fails closed
    const detReuse = run(node, [SERVER, "serve", "--session", v2Dir, "--detach"], { env: baseEnv });
    if (detReuse.status !== 0 || JSON.parse(detReuse.stdout).pid !== det1Info.pid) {
      fail("serve --detach reuse did not return live pid");
    }
    const detMismatch = run(node, [SERVER, "serve", "--session", v2Dir, "--port", String(v2Port === 49999 ? 49998 : 49999), "--detach"], { env: baseEnv });
    if (detMismatch.status === 0) fail("serve --detach should fail on --port mismatch");

    // GET /assets/senju-crest.webp -> 200 image/webp; leading dot -> 400
    const crestRes = await fetch(v2Url + "assets/senju-crest.webp");
    if (crestRes.status !== 200 || crestRes.headers.get("content-type") !== "image/webp") {
      fail("GET /assets/senju-crest.webp failed: " + crestRes.status + " " + crestRes.headers.get("content-type"));
    }
    const hiddenRes = await fetch(v2Url + "assets/.hidden.webp");
    if (hiddenRes.status !== 400) fail("GET /assets/.hidden.webp expected 400, got " + hiddenRes.status);

    // GET /listener auth & host checks
    const lUnauth = await fetch(v2Url + "listener");
    if (lUnauth.status !== 401) fail("GET /listener unauth expected 401, got " + lUnauth.status);

    const lForeignStatus = await new Promise((resolve, reject) => {
      const req = http.request({ hostname: "127.0.0.1", port: v2Port, path: "/listener", headers: { host: "evil.test", "x-grill-token": v2Secret } }, (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode));
      });
      req.on("error", reject);
      req.end();
    });
    if (lForeignStatus !== 403) fail("GET /listener foreign Host expected 403, got " + lForeignStatus);

    // Fresh new session (questions: []) -> listening: false
    const lFresh = await (await fetch(v2Url + "listener", { headers: { "x-grill-token": v2Secret } })).json();
    if (lFresh.listening !== false || lFresh.via !== null) fail("fresh /listener expected false/null, got " + JSON.stringify(lFresh));

    // Patch valid multiSelect question + rec.options + bad cases
    const v2PatchBad1 = run(node, [SERVER, "patch", "--session", v2Dir], {
      env: baseEnv,
      input: JSON.stringify({ questions: [{ id: "m1", round: 1, title: "Bad", multiSelect: "yes", rec: { option: "A", why: "x" }, options: [{ k: "A", text: "a" }] }] }),
    });
    if (v2PatchBad1.status === 0) fail("expected non-boolean multiSelect to fail");
    const v2PatchBad2 = run(node, [SERVER, "patch", "--session", v2Dir], {
      env: baseEnv,
      input: JSON.stringify({ questions: [{ id: "m2", round: 1, title: "Bad2", multiSelect: false, answer: { options: ["A"] }, rec: { option: "A", why: "x" }, options: [{ k: "A", text: "a" }] }] }),
    });
    if (v2PatchBad2.status === 0) fail("expected answer.options without multiSelect to fail");
    const v2PatchOk = run(node, [SERVER, "patch", "--session", v2Dir], {
      env: baseEnv,
      input: JSON.stringify({
        questions: [{
          id: "m1", round: 1, title: "Multi?", multiSelect: true,
          options: [{ k: "A", text: "One" }, { k: "B", text: "Two" }],
          rec: { options: ["A", "B"], why: "Both" },
          answer: { options: ["A", "B"] },
        }],
      }),
    });
    if (v2PatchOk.status !== 0) fail("valid multiSelect patch failed: " + v2PatchOk.stderr);

    // Recent patch with questions -> listening: true, via: "patch"
    const lPatched = await (await fetch(v2Url + "listener", { headers: { "x-grill-token": v2Secret } })).json();
    if (lPatched.listening !== true || lPatched.via !== "patch") fail("expected patch heartbeat, got " + JSON.stringify(lPatched));

    // Backdate state.json -> listening: false
    const oldTime = new Date(Date.now() - 60000);
    fs.utimesSync(path.join(v2Dir, "state.json"), oldTime, oldTime);
    const lStale = await (await fetch(v2Url + "listener", { headers: { "x-grill-token": v2Secret } })).json();
    if (lStale.listening !== false) fail("expected stale state.json listening: false, got " + JSON.stringify(lStale));

    // Corrupt, future-at, and symlinked listener.json -> safely ignored (never 500)
    const lfPath = path.join(v2Dir, "listener.json");
    fs.writeFileSync(lfPath, "{bad-json");
    const lCorrupt = await (await fetch(v2Url + "listener", { headers: { "x-grill-token": v2Secret } })).json();
    if (lCorrupt.listening !== false) fail("corrupt listener.json should yield false");
    fs.writeFileSync(lfPath, JSON.stringify({ via: "wait", pid: det1Info.pid, at: new Date(Date.now() + 60000).toISOString() }));
    const lFuture = await (await fetch(v2Url + "listener", { headers: { "x-grill-token": v2Secret } })).json();
    if (lFuture.listening !== false) fail("future-dated listener.json should yield false");
    fs.unlinkSync(lfPath);
    fs.symlinkSync(path.join(v2Dir, "state.json"), lfPath);
    const lSym = await (await fetch(v2Url + "listener", { headers: { "x-grill-token": v2Secret } })).json();
    if (lSym.listening !== false) fail("symlinked listener.json should yield false");
    fs.unlinkSync(lfPath);

    // Live wait writes listener.json -> via: "wait", and cleans up on exit
    const v2Wait = track(spawn(node, [SERVER, "wait", "--session", v2Dir, "--timeout", "10"], { env: baseEnv, stdio: ["ignore", "pipe", "pipe"] }));
    await waitFor(async () => {
      const r = await (await fetch(v2Url + "listener", { headers: { "x-grill-token": v2Secret } })).json();
      return r.listening === true && r.via === "wait";
    }, 3000, "live wait heartbeat");

    // Tightened POST /send validation rejects unknown type, accepts options & deeper
    const badSend = await fetch(v2Url + "send", {
      method: "POST",
      headers: { "content-type": "application/json", "x-grill-token": v2Secret, origin: v2Origin },
      body: JSON.stringify({ actions: [{ type: "bogus", q: "m1" }] }),
    });
    if (badSend.status !== 400) fail("unknown action type should return 400, got " + badSend.status);
    const okSend = await fetch(v2Url + "send", {
      method: "POST",
      headers: { "content-type": "application/json", "x-grill-token": v2Secret, origin: v2Origin },
      body: JSON.stringify({ actions: [{ type: "answer", q: "m1", kind: "options", options: ["A", "B"] }, { type: "deeper", q: "m1" }] }),
    });
    if (okSend.status !== 200) fail("multiSelect+deeper POST /send failed: " + okSend.status);
    await waitFor(() => !fs.existsSync(lfPath), 3000, "wait listener.json cleanup");
    v2Wait.kill("SIGTERM");

    // Tampered server.json test: serve --detach must NEVER send x-grill-token to forged URL
    let trapHit = false;
    const trapServer = http.createServer((req, res) => {
      if (req.headers["x-grill-token"]) trapHit = true;
      res.writeHead(200, { "content-type": "application/json" });
      res.end('{"listening":true}');
    });
    await new Promise((r) => trapServer.listen(0, "127.0.0.1", r));
    const trapPort = trapServer.address().port;
    const trapNew = run(node, [SERVER, "new", "--topic", "tamper"], { env: baseEnv });
    const trapDir = JSON.parse(trapNew.stdout).session;
    fs.writeFileSync(path.join(trapDir, "server.json"), JSON.stringify({ pid: det1Info.pid, port: trapPort, url: `http://127.0.0.1:${trapPort}/` }));
    const trapDet = run(node, [SERVER, "serve", "--session", trapDir, "--detach"], { env: baseEnv });
    await new Promise((r) => trapServer.close(r));
    if (trapHit) fail("serve --detach forwarded x-grill-token to forged server.json port!");
    if (trapDet.status === 0) {
      run(node, [SERVER, "stop", "--session", trapDir], { env: baseEnv });
    }
  } finally {
    run(node, [SERVER, "stop", "--session", v2Dir], { env: baseEnv });
  }

  process.stdout.write("smoke: ok (patch, bad-round, csrf, state, send, pending, wait, timeout, server-gone, stop, list, dead-pid, hook-isolation, openui-preview, security-headers, leak-check, token-copy, card-auth-gate, arch-preview, desktop-os-nuances, creative-ui-ux-motion, ui-slop-check, database-standards, db-hygiene-check, fuzz-gate, mcp-standards, frontmatter, grill-with-ui-v2)\n");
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
