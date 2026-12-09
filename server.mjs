#!/usr/bin/env node
// Root entry. The card page lives in skills/grill-with-ui so a skills copy includes it.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, "skills", "grill-with-ui", "server.mjs");
const child = spawn(process.execPath, [script, ...process.argv.slice(2)], { stdio: "inherit" });

let stopping = false;
function stop(signal) {
  if (stopping) return;
  stopping = true;
  child.kill(signal);
}
process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));
child.on("error", () => process.exit(1));
child.on("exit", (code) => process.exit(code == null ? 1 : code));
