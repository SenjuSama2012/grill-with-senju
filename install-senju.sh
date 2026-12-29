#!/usr/bin/env bash
# Install Grill with Senju skills, helper scripts, and cross-agent rules into a repo,
# then verify the local setup and (optionally) homelab Forgejo connectivity.
#
# In every target repo, each skill is linked via a relative symlink:
#   .agents/skills/<name> -> ../../skills/<name>
#   .cursor/skills/<name> -> ../../skills/<name>
#   .claude/skills/<name> -> ../../skills/<name>
#
# Usage:
#   ./install-senju.sh                      link this repo, configure Forgejo helper, run checks
#   ./install-senju.sh --into <dir>         install skills, scripts, and rules into target repo
#   ./install-senju.sh --dry-run            print the plan, write nothing, exit 0
#   ./install-senju.sh --strict-forgejo     fail exit code if Forgejo host/token is unreachable
#   ./install-senju.sh --strict-leak-check  fail exit code if pre-push-leak-check --full-tree finds leaks in target
#   ./install-senju.sh --strict-ui-check    fail exit code if ui-slop-check --full-tree finds hard violations in target
#   ./install-senju.sh --strict-db-check    fail exit code if db-hygiene-check --full-tree finds hard violations in target
#   ./install-senju.sh check                machine checks (writes nothing to repo or $HOME; runs smoke.mjs in /tmp)

set -u

ROOT="$(cd "$(dirname "$0")" && pwd -P)"
HOST=""
HOST_FILE="${HOME}/.config/forgejo/host"
TOKEN_FILE="${HOME}/.config/forgejo/token"
HELPER="${HOME}/.config/forgejo/git-credential"
PASS=0
WARN=0
FAIL=0
DRY=0
CHECK_ONLY=0
STRICT_FORGEJO=0
STRICT_LEAK_CHECK=0
STRICT_UI_CHECK=0
STRICT_DB_CHECK=0
TARGET=""

pass() { printf 'pass  %s\n' "$1"; PASS=$((PASS + 1)); }
warn() { printf 'warn  %s\n      tip: %s\n' "$1" "$2"; WARN=$((WARN + 1)); }
fail() { printf 'fail  %s\n      fix: %s\n' "$1" "$2"; FAIL=$((FAIL + 1)); }

forgejo_issue() {
  if [ "$STRICT_FORGEJO" -eq 1 ]; then
    fail "$1" "$2"
  else
    warn "$1" "$2"
  fi
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --strict-forgejo) STRICT_FORGEJO=1 ;;
    --strict-leak-check) STRICT_LEAK_CHECK=1 ;;
    --strict-ui-check) STRICT_UI_CHECK=1 ;;
    --strict-db-check) STRICT_DB_CHECK=1 ;;
    --into)
      shift
      if [ $# -eq 0 ] || [ -z "${1:-}" ]; then
        printf 'fail  --into needs a directory\n' >&2
        exit 2
      fi
      case "$1" in
        -*)
          printf 'fail  --into directory cannot start with "-": %s\n' "$1" >&2
          exit 2
          ;;
      esac
      TARGET="$1"
      ;;
    check|--check) CHECK_ONLY=1 ;;
    -h|--help)
      sed -n '2,19p' "$0"
      exit 0
      ;;
    *)
      printf 'usage: ./install-senju.sh [--dry-run] [--strict-forgejo] [--strict-leak-check] [--strict-ui-check] [--strict-db-check] [--into DIR] [check]\n' >&2
      exit 2
      ;;
  esac
  shift
done

if [ -z "$TARGET" ]; then
  TARGET="$ROOT"
elif [ "$DRY" -eq 1 ] || [ "$CHECK_ONLY" -eq 1 ]; then
  if [ -d "$TARGET" ]; then
    TARGET="$(cd -- "$TARGET" && pwd -P)"
  fi
else
  mkdir -p -- "$TARGET" || { printf 'fail  could not create %s\n' "$TARGET" >&2; exit 2; }
  if [ ! -d "$TARGET" ]; then
    printf 'fail  --into %s is not a directory\n' "$TARGET" >&2
    exit 2
  fi
  TARGET="$(cd -- "$TARGET" && pwd -P)"
fi

is_same_repo() {
  [ "$TARGET" = "$ROOT" ] || [ "$TARGET" -ef "$ROOT" ]
}

validate_forgejo_host() {
  local candidate="$1"
  candidate="${candidate%/}"
  if [[ "$candidate" =~ ^https?://[A-Za-z0-9._-]+(:[0-9]+)?$ ]]; then
    printf '%s' "$candidate"
    return 0
  fi
  return 1
}

extract_http_origin() {
  local raw="$1"
  case "$raw" in
    http://*|https://*)
      local scheme="${raw%%://*}"
      local rest="${raw#*://}"
      local authority="${rest%%/*}"
      authority="${authority##*@}"
      printf '%s://%s' "$scheme" "$authority"
      ;;
    *)
      return 1
      ;;
  esac
}

resolve_forgejo_host() {
  local raw="" candidate="" line=""

  # Only trust the user's own explicit configuration ($FORGEJO_URL or ~/.config/forgejo/host).
  # Never read a token destination from a target repository's files or git remotes (prevents token exfiltration).

  # 1. Explicit $FORGEJO_URL env var
  if [ -n "${FORGEJO_URL:-}" ]; then
    if candidate="$(validate_forgejo_host "$FORGEJO_URL")"; then
      printf '%s' "$candidate"
      return 0
    fi
    printf 'fail  invalid FORGEJO_URL (expected http(s)://host[:port] with no userinfo or path)\n' >&2
    return 2
  fi

  # 2. Untracked ~/.config/forgejo/host
  if [ -s "$HOST_FILE" ]; then
    while IFS= read -r line || [ -n "$line" ]; do
      line="${line%$'\r'}"
      line="${line#"${line%%[![:space:]]*}"}"
      line="${line%"${line##*[![:space:]]}"}"
      [ -n "$line" ] || continue
      case "$line" in \#*) continue ;; esac
      raw="$line"
      break
    done < "$HOST_FILE"
    if [ -n "$raw" ]; then
      if candidate="$(validate_forgejo_host "$raw")"; then
        printf '%s' "$candidate"
        return 0
      fi
      printf 'fail  invalid host in %s (expected http(s)://host[:port] with no userinfo or path)\n' "$HOST_FILE" >&2
      return 2
    fi
  fi

  return 0
}

HOST="$(resolve_forgejo_host)" || exit 2

skill_names() {
  local dir
  for dir in "$ROOT"/skills/*; do
    [ -d "$dir" ] || continue
    [ -f "$dir/SKILL.md" ] || continue
    basename "$dir"
  done | sort
}

install_skills() {
  local name src dest agent
  local count=0
  local same=0
  if is_same_repo; then
    same=1
  fi
  while IFS= read -r name; do
    [ -n "$name" ] || continue
    src="$ROOT/skills/$name"
    if [ ! -f "$src/SKILL.md" ]; then
      printf 'fail  skills/%s/SKILL.md is missing\n' "$name" >&2
      exit 1
    fi
    count=$((count + 1))
    if [ "$same" -eq 0 ]; then
      dest="$TARGET/skills/$name"
      if [ "$DRY" -eq 1 ]; then
        printf 'dry-run: copy %s -> %s\n' "$src" "$dest"
      else
        rm -rf -- "$dest" || { printf 'fail  could not remove %s\n' "$dest" >&2; exit 1; }
        mkdir -p -- "$dest" || { printf 'fail  could not create %s\n' "$dest" >&2; exit 1; }
        cp -a "$src/." "$dest/" || { printf 'fail  could not copy %s -> %s\n' "$src" "$dest" >&2; exit 1; }
      fi
    fi
    for agent in .agents .cursor .claude; do
      dest="$TARGET/$agent/skills/$name"
      if [ "$DRY" -eq 1 ]; then
        printf 'dry-run: %s -> ../../skills/%s\n' "$dest" "$name"
      else
        mkdir -p -- "$TARGET/$agent/skills" || { printf 'fail  could not create %s/%s/skills\n' "$TARGET" "$agent" >&2; exit 1; }
        if [ -e "$dest" ] || [ -L "$dest" ]; then
          rm -rf -- "$dest" || { printf 'fail  could not remove %s\n' "$dest" >&2; exit 1; }
        fi
        ln -s "../../skills/$name" "$dest" || { printf 'fail  could not link %s\n' "$dest" >&2; exit 1; }
      fi
    done
  done < <(skill_names)
  if [ "$count" -eq 0 ]; then
    printf 'fail  no skills found under %s/skills\n' "$ROOT" >&2
    exit 1
  fi
  if [ "$same" -eq 0 ] && [ -f "$ROOT/skills/POCOCK-LICENSE" ]; then
    if [ "$DRY" -eq 1 ]; then
      printf 'dry-run: copy %s/skills/POCOCK-LICENSE -> %s/skills/POCOCK-LICENSE\n' "$ROOT" "$TARGET"
    else
      cp -a "$ROOT/skills/POCOCK-LICENSE" "$TARGET/skills/POCOCK-LICENSE" || { printf 'fail  could not copy POCOCK-LICENSE\n' >&2; exit 1; }
    fi
  fi
  if [ "$DRY" -eq 1 ]; then
    printf 'dry-run: %s skills, three links each, target %s\n' "$count" "$TARGET"
  else
    printf 'installed %s skills into %s\n' "$count" "$TARGET"
  fi
}

install_scripts() {
  local script src dest
  if is_same_repo; then
    return 0
  fi
  for script in skill-tool.mjs pre-push-leak-check.mjs ui-slop-check.mjs db-hygiene-check.mjs; do
    src="$ROOT/scripts/$script"
    dest="$TARGET/scripts/$script"
    [ -f "$src" ] || continue
    if [ "$DRY" -eq 1 ]; then
      printf 'dry-run: copy %s -> %s\n' "$src" "$dest"
      continue
    fi
    mkdir -p -- "$TARGET/scripts" || { printf 'fail  could not create %s/scripts\n' "$TARGET" >&2; exit 1; }
    cp -a "$src" "$dest" || { printf 'fail  could not copy %s -> %s\n' "$src" "$dest" >&2; exit 1; }
  done
}

upsert_agent_rules_block() {
  local file="$1"
  local stamp_branch=""
  local stamp_sha=""
  if [ "$DRY" -eq 1 ]; then
    printf 'dry-run: upsert Grill with Senju rules block in %s\n' "$file"
    return 0
  fi
  if ! command -v node >/dev/null 2>&1; then
    printf 'fail  Node is required to write %s\n' "$file" >&2
    exit 1
  fi
  if ! is_same_repo; then
    stamp_branch="$(git -C "$ROOT" symbolic-ref --short HEAD 2>/dev/null || printf 'detached')"
    stamp_sha="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || printf 'unknown')"
  fi
  node - "$file" "$stamp_branch" "$stamp_sha" <<'NODE' || { printf 'fail  could not update %s\n' "$file" >&2; exit 1; }
const fs = require("node:fs");
const file = process.argv[2];
const rawBranch = process.argv[3] || "";
const rawSha = process.argv[4] || "";
const cleanPart = (s, fallback) => {
  const sanitized = String(s).replace(/[^A-Za-z0-9._/-]/g, "").replace(/-{2,}/g, "-");
  return sanitized || fallback;
};
const start = "<!-- grill-with-senju:start -->";
const end = "<!-- grill-with-senju:end -->";
const lines = [start];
if (rawBranch || rawSha) {
  lines.push(`<!-- senju-source: ${cleanPart(rawBranch, "detached")}@${cleanPart(rawSha, "unknown")} -->`);
}
lines.push(
  "## Grill with Senju",
  "",
  "- **Workflow:** Follow `skills/grill-with-senju/SKILL.md` (3 touchpoints: Design on Card UI → Token-capped Goldfish gate → Goal Handoff (`/goal` All/Scoped or Interactive) → Autonomous `to-tickets` / `implement-spec` / single-pass `code-review` / local commit → Human confirmation before `git push` & PR → Final PR review).",
  "- **Chat + UI parity, unlock key & wait rule:** Write every interview question, lettered option, and recommendation in the chat transcript as well as on the Card UI (`skills/grill-with-ui/server.mjs`). Whenever any Card UI session opens or resumes, print `node skills/grill-with-ui/server.mjs token --session <dir> --copy` right below the `http://127.0.0.1:<port>/` URL in chat (never print raw secrets in chat or URLs). After every `patch`, immediately launch `wait` (or have `monitor.mjs` running) before ending your turn so the live `/listener` heartbeat stays green — never tell the user to come back to chat to poke you. A voice summary may accompany it, never replace it.",
  "- **Goldfish gate (max 2 rounds) & Goal Handoff:** Never start implementation before the spec passes `skills/goldfish/SKILL.md` (except `issue-runner` Fast Track for already-clear bugs and follow-ups). Early-exit on a clean Round 1 (0 Blockers and 0 Majors); never waive Round 2 after fixing a Round 1 Blocker or Major; on Round 2, auto-fix unambiguous defects, batch only true Hand-Back decisions, and auto-file leftover non-blocking Majors and non-trivial Minors as `goldfish-followup` issues on Forgejo or GitHub instead of looping. On buildable-spec Pass in an interactive session, record `Spec SHA-256` and emit the Goal Handoff (Spec & Slice Summary + ready-to-paste `/goal` + 3-way All/Scoped/Interactive choice).",
  "- **Single-pass review & anti-churn:** Run `code-review` **once** per branch, fix only hard standard violations and spec failures in **one** pass (never loop into a second review/fix cycle), and auto-file remaining non-blocking Majors, non-trivial Minors/smells, and unrelated pre-existing bugs as `review-followup` issues instead of derailing feature work.",
  "- **Follow-up issue contract (strict paths & agent-ready format):** Every `goldfish-followup`, `review-followup`, and `fuzz-followup` issue (from `skills/goldfish/SKILL.md`, `skills/code-review/SKILL.md`, or `skills/fuzz-gate/SKILL.md`) **must** use the 7-section agent-ready template (`Context`, `Finding`, `Why It Matters`, `Affected Surface`, `Proposed Fix / Decision Needed`, `Acceptance Criteria`, `Out of Scope`) and explicitly cite the exact repo-relative **Spec / Source Path**, **Report Path**, and `path:Lstart-Lend` quotes — never omit paths or hardcode repo-specific wording.",
  "- **PRs & follow-ups (Forgejo or GitHub):** Every pull request must go through `skills/commit-push-pr/SKILL.md` and `skills/pr/SKILL.md` (running the pre-PR follow-up safety check, pausing for explicit human confirmation before `git push` or PR creation, pushing explicitly to `forgejo` or GitHub `origin`, and listing every `goldfish-followup` / `review-followup` / `fuzz-followup` issue under `## Follow-Up Issues`).",
  "- **Pulling & fixing issues:** Use `skills/issue-runner/SKILL.md` to pull open Forgejo/GitHub issues, rank them by severity/blast radius, pick one with the user, and route it into Fast Track (`implement` + `commit-push-pr`) or Design Track (`grill-with-senju`) with `Closes #<n>`.",
  "- **Security & pre-push leak gate:** Follow `skills/security-standards/SKILL.md` (Trust & Privacy Boundary in Touchpoint 1, 7-point Hostile Security Pass in Goldfish, security triggers in `implement`/`implement-spec`/`code-review`). Always run `node scripts/pre-push-leak-check.mjs` before `git push` (fail closed), and use `skills/public-release/SKILL.md` for clean-history public GitHub snapshots.",
  "- **Creative UI/UX, Motion & slop gate:** For UI-bearing features, use `skills/creative-ui-design/SKILL.md` in Touchpoint 1 to lock repo-root `DESIGN.md` (with optional BYOW OKF Design Bundle via `skills/creative-ui-design/okf-design-contract.md`), enforce `skills/ui-ux-best-practices/SKILL.md` + `skills/ui-ux-standards/SKILL.md` (and `skills/motion-best-practices/SKILL.md` on motion/GPU diffs) during build and `code-review`, and run `node scripts/ui-slop-check.mjs` on UI changes when present.",
  "- **Database & persistence hygiene gate:** For persistence, migration, cache, or sync/outbox features, load `skills/database-standards/SKILL.md` (core floor + only matching `sqlite-`/`pg-`/`redis-`/`sync-` rules) across Touchpoint 1, Goldfish, build, and `code-review`, and run `node scripts/db-hygiene-check.mjs` on persistence changes when present.",
  "- **MCP protocol & schema gate:** For MCP server, transport, tool/resource/prompt catalog, or MCP adapter features, co-load `skills/mcp-standards/SKILL.md` (core floor + only matching `protocol-`/`schema-`/`ergonomics-`/`security-` rules) with `skills/security-standards/SKILL.md` across Touchpoint 1, Goldfish, build, and `code-review`, enforcing the Wire-Handshake Conformance Matrix and `tools/list` Catalog Linter Tests (route client-only `.mcp.json` config edits to `skills/security-standards/SKILL.md` only).",
  "- **Optional exploratory fuzzing gate:** When explicitly requested (or at pre-release milestones in repos with `docs/agents/deep-fuzz-rubric.md`), follow `skills/fuzz-gate/SKILL.md` (selective `tiers/`, hardware-aware sizing, optional user-owned `SENJU_FUZZ_RUNNER` via `skills/fuzz-gate/byo-runner-contract.md`, max 1 fix sweep + 1 re-verify, permanent regression lock-in, and `fuzz-followup` filing).",
  "- **AI co-author attribution (non-negotiable):** Every git commit written or assisted by an AI agent **must** include an accurate `Co-Authored-By:` trailer identifying the model/harness (e.g., `Co-Authored-By: Grok <noreply@x.ai>`, `Co-Authored-By: Gemini <noreply@google.com>`, `Co-Authored-By: Claude <noreply@anthropic.com>`) after a blank line at the end of the commit message so Forgejo and GitHub credit AI contributors accurately.",
  "- **First-time repo setup:** If `docs/agents/issue-tracker.md` or `docs/agents/domain.md` is missing, run `skills/setup-matt-pocock-skills/SKILL.md` (Forgejo and GitHub templates included).",
  end
);
const block = lines.join("\n");

let content = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "# Agent Instructions\n";
const re = new RegExp(start + "[\\s\\S]*?" + end, "m");
if (re.test(content)) {
  content = content.replace(re, () => block);
} else {
  content = content.replace(/\s*$/, "") + "\n\n" + block + "\n";
}
fs.writeFileSync(file, content);
NODE
}

install_rules() {
  local src="$ROOT/.cursor/rules/senju-chat.mdc"
  local dest="$TARGET/.cursor/rules/senju-chat.mdc"
  if [ -f "$src" ] && ! is_same_repo; then
    if [ "$DRY" -eq 1 ]; then
      printf 'dry-run: copy %s -> %s\n' "$src" "$dest"
    else
      mkdir -p -- "$TARGET/.cursor/rules" || { printf 'fail  could not create %s/.cursor/rules\n' "$TARGET" >&2; exit 1; }
      cp -a "$src" "$dest" || { printf 'fail  could not copy %s -> %s\n' "$src" "$dest" >&2; exit 1; }
    fi
  fi

  # Maintain parity across Antigravity/Codex (AGENTS.md), Claude Code (CLAUDE.md), and Cursor (.cursor/rules/).
  upsert_agent_rules_block "$TARGET/AGENTS.md"
  upsert_agent_rules_block "$TARGET/CLAUDE.md"
}

install_helper() {
  if [ -z "$HOST" ]; then
    return 0
  fi
  if [ ! -s "$TOKEN_FILE" ]; then
    return 0
  fi
  if ! command -v node >/dev/null 2>&1; then
    return 0
  fi
  if [ ! -s "$HELPER" ]; then
    local login cfg_tmp
    cfg_tmp="$(umask 077 && mktemp)" || {
      forgejo_issue "Could not create temp curl config" "Check TMPDIR permissions."
      return
    }
    if ! node -e '
      const fs = require("node:fs");
      const token = fs.readFileSync(process.argv[1], "utf8").replace(/[\r\n]/g, "");
      if (!token || /[\s"\\]/.test(token)) process.exit(2);
      fs.writeFileSync(process.argv[2], `header = "Authorization: token ${token}"\n`, { mode: 0o600 });
    ' "$TOKEN_FILE" "$cfg_tmp" 2>/dev/null; then
      rm -f "$cfg_tmp"
      forgejo_issue "Invalid Forgejo token format in ${TOKEN_FILE}" "Remove whitespace, quotes, or backslashes from ${TOKEN_FILE}."
      return
    fi
    login="$(curl -fsS --max-time 5 -K "$cfg_tmp" "${HOST}/api/v1/user" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{try{process.stdout.write(JSON.parse(s).login||"")}catch{}})')"
    rm -f "$cfg_tmp"
    case "$login" in
      ""|*[!A-Za-z0-9._-]*)
        forgejo_issue "Could not write ${HELPER}" "Forgejo API at ${HOST} did not return a login. Check token and connectivity."
        return
        ;;
    esac
    if mkdir -p -- "$(dirname "$HELPER")" && cat > "$HELPER" <<EOF && chmod 700 "$HELPER"
#!/bin/sh
if [ "\$1" != get ]; then
  exit 0
fi
printf 'username=%s\n' '${login}'
printf 'password=%s\n' "\$(cat "\$HOME/.config/forgejo/token")"
EOF
    then
      pass "Wrote Forgejo credential helper at ${HELPER}"
    else
      forgejo_issue "Could not write ${HELPER}" "Check write permissions on $(dirname "$HELPER")."
      return
    fi
  else
    pass "Forgejo credential helper exists at ${HELPER}"
  fi
  if git config --global "credential.${HOST}.helper" "$HELPER" 2>/dev/null; then
    pass "git credential helper for ${HOST} is global"
  else
    forgejo_issue "git credential helper could not be set globally" "Run: git config --global credential.${HOST}.helper \"${HELPER}\""
  fi
}

machine_checks() {
  echo "Grill with Senju checks"
  echo "repo:   ${ROOT}"
  echo "target: ${TARGET}"
  echo

  if ! command -v node >/dev/null 2>&1; then
    fail "Node is not installed" "Install Node 20 or newer, then run this script again."
  else
    NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
    if [ "${NODE_MAJOR}" -ge 20 ] 2>/dev/null; then
      pass "Node $(node -v) is 20 or newer"
    else
      fail "Node $(node -v) is older than 20" "Install Node 20 or newer and make sure it is first on PATH."
    fi
  fi

  # Verify every expected skill has a resolving symlink in .agents, .cursor, and .claude.
  local expected=0
  local broken=0
  local name link
  while IFS= read -r name; do
    [ -n "$name" ] || continue
    expected=$((expected + 1))
    for agent in .agents .cursor .claude; do
      link="$TARGET/$agent/skills/$name"
      if [ ! -L "$link" ] || [ ! -f "$link/SKILL.md" ]; then
        broken=$((broken + 1))
      fi
    done
  done < <(skill_names)
  if [ "$expected" -gt 0 ] && [ "$broken" -eq 0 ]; then
    pass "All ${expected} skills resolve under .agents, .cursor, and .claude"
  else
    fail "${broken} missing or broken skill link(s) in ${TARGET}" "Re-run ./install-senju.sh --into ${TARGET}"
  fi

  if [ -f "$TARGET/scripts/skill-tool.mjs" ]; then
    pass "scripts/skill-tool.mjs present in target"
  else
    fail "scripts/skill-tool.mjs missing in ${TARGET}" "Re-run ./install-senju.sh --into ${TARGET}"
  fi

  if [ -f "$TARGET/scripts/pre-push-leak-check.mjs" ]; then
    pass "scripts/pre-push-leak-check.mjs present in target"
  else
    fail "scripts/pre-push-leak-check.mjs missing in ${TARGET}" "Re-run ./install-senju.sh --into ${TARGET}"
  fi

  if [ -f "$TARGET/scripts/ui-slop-check.mjs" ]; then
    pass "scripts/ui-slop-check.mjs present in target"
  else
    fail "scripts/ui-slop-check.mjs missing in ${TARGET}" "Re-run ./install-senju.sh --into ${TARGET}"
  fi

  if [ -f "$TARGET/scripts/db-hygiene-check.mjs" ]; then
    pass "scripts/db-hygiene-check.mjs present in target"
  else
    fail "scripts/db-hygiene-check.mjs missing in ${TARGET}" "Re-run ./install-senju.sh --into ${TARGET}"
  fi

  if [ -f "$TARGET/AGENTS.md" ] && [ -f "$TARGET/CLAUDE.md" ] && [ -f "$TARGET/.cursor/rules/senju-chat.mdc" ]; then
    pass "Cross-agent rules present (AGENTS.md, CLAUDE.md, .cursor/rules/senju-chat.mdc)"
  else
    fail "Missing cross-agent rule file(s) in ${TARGET}" "Re-run ./install-senju.sh --into ${TARGET}"
  fi

  if [ -z "${HOST}" ]; then
    forgejo_issue "Forgejo host is unset (skipped Forgejo checks)" "Set FORGEJO_URL or create ~/.config/forgejo/host (target repo hosts are not trusted for token auth)."
  else
    if [ -s "${TOKEN_FILE}" ]; then
      pass "Forgejo token file exists at ${TOKEN_FILE}"
    else
      forgejo_issue "Forgejo token file is missing or empty" "Create ${TOKEN_FILE} with a Forgejo API token (do not commit it)."
    fi

    if [ -x "${HELPER}" ]; then
      pass "Forgejo credential helper is executable at ${HELPER}"
    else
      forgejo_issue "Forgejo credential helper is missing or not executable at ${HELPER}" "Run ./install-senju.sh once when Forgejo is reachable."
    fi

    HOST_CODE="$(curl -sS -o /dev/null -w "%{http_code}" --max-time 5 "${HOST}/" 2>/dev/null || true)"
    if [ -n "${HOST_CODE}" ] && [ "${HOST_CODE}" != "000" ]; then
      pass "Forgejo answers at ${HOST} (HTTP ${HOST_CODE})"
    else
      forgejo_issue "Forgejo did not answer at ${HOST}" "Confirm your Forgejo host is reachable (pass --strict-forgejo to fail hard)."
    fi

    if git -C "${TARGET}" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
      REMOTE_URL="$(git -C "${TARGET}" remote get-url forgejo 2>/dev/null || true)"
      case "${REMOTE_URL}" in
        "${HOST}"/*|ssh://*|git@*)
          pass "git remote forgejo in target is configured (${REMOTE_URL})"
          ;;
        "")
          forgejo_issue "git remote forgejo is not configured in ${TARGET}" "From ${TARGET}: git remote add forgejo ${HOST}/<user>/<repo>.git"
          ;;
        *)
          forgejo_issue "git remote forgejo in ${TARGET} is ${REMOTE_URL}" "Expected ${HOST}/... or an SSH remote."
          ;;
      esac
    else
      warn "Target ${TARGET} is not yet a git repo" "Run: git -C ${TARGET} init -b master"
    fi
  fi

  if git -C "${TARGET}" rev-parse --is-inside-work-tree >/dev/null 2>&1 && [ -f "$TARGET/scripts/pre-push-leak-check.mjs" ] && command -v node >/dev/null 2>&1 && [ "${NODE_MAJOR:-0}" -ge 20 ] 2>/dev/null; then
    if node "$TARGET/scripts/pre-push-leak-check.mjs" --full-tree --repo "${TARGET}" >/dev/null 2>&1; then
      pass "pre-push-leak-check --full-tree clean in ${TARGET}"
    elif is_same_repo || [ "$STRICT_LEAK_CHECK" -eq 1 ]; then
      fail "pre-push-leak-check --full-tree found leaks in ${TARGET}" "Run: node \"$TARGET/scripts/pre-push-leak-check.mjs\" --full-tree --repo \"${TARGET}\""
    else
      warn "pre-push-leak-check --full-tree found leaks in ${TARGET}" "Run: node \"$TARGET/scripts/pre-push-leak-check.mjs\" --full-tree --repo \"${TARGET}\""
    fi
  fi

  if [ -f "$TARGET/scripts/ui-slop-check.mjs" ] && command -v node >/dev/null 2>&1 && [ "${NODE_MAJOR:-0}" -ge 20 ] 2>/dev/null; then
    if node "$TARGET/scripts/ui-slop-check.mjs" --full-tree --repo "${TARGET}" >/dev/null 2>&1; then
      pass "ui-slop-check --full-tree clean in ${TARGET}"
    elif is_same_repo || [ "$STRICT_UI_CHECK" -eq 1 ]; then
      fail "ui-slop-check --full-tree found hard violations in ${TARGET}" "Run: node \"$TARGET/scripts/ui-slop-check.mjs\" --full-tree --repo \"${TARGET}\""
    else
      warn "ui-slop-check --full-tree found hard violations in ${TARGET}" "Run: node \"$TARGET/scripts/ui-slop-check.mjs\" --full-tree --repo \"${TARGET}\""
    fi
  fi

  if [ -f "$TARGET/scripts/db-hygiene-check.mjs" ] && command -v node >/dev/null 2>&1 && [ "${NODE_MAJOR:-0}" -ge 20 ] 2>/dev/null; then
    if node "$TARGET/scripts/db-hygiene-check.mjs" --full-tree --repo "${TARGET}" >/dev/null 2>&1; then
      pass "db-hygiene-check --full-tree clean in ${TARGET}"
    elif is_same_repo || [ "$STRICT_DB_CHECK" -eq 1 ]; then
      fail "db-hygiene-check --full-tree found hard violations in ${TARGET}" "Run: node \"$TARGET/scripts/db-hygiene-check.mjs\" --full-tree --repo \"${TARGET}\""
    else
      warn "db-hygiene-check --full-tree found hard violations in ${TARGET}" "Run: node \"$TARGET/scripts/db-hygiene-check.mjs\" --full-tree --repo \"${TARGET}\""
    fi
  fi

  if [ "${SENJU_SKIP_SMOKE:-0}" = "1" ]; then
    pass "Smoke test skipped (SENJU_SKIP_SMOKE=1)"
  elif command -v node >/dev/null 2>&1 && [ "${NODE_MAJOR:-0}" -ge 20 ] 2>/dev/null; then
    if (cd "${ROOT}" && env -u GRILL_AGENT_CMD node smoke.mjs); then
      pass "node smoke.mjs"
    else
      fail "node smoke.mjs" "From ${ROOT}, run: node smoke.mjs"
    fi
  else
    fail "node smoke.mjs was skipped" "Install Node 20 or newer, then run: node smoke.mjs"
  fi

  echo
  echo "summary: ${PASS} passed, ${WARN} warnings, ${FAIL} failed"
  if [ "${FAIL}" -eq 0 ]; then
    echo "Setup passed. Skills are linked under .agents/skills, .cursor/skills, and .claude/skills."
    echo "Next:"
    echo "  node skills/grill-with-ui/server.mjs new --topic \"your topic\""
    echo "  node skills/grill-with-ui/server.mjs serve --session <printed dir> --detach"
    echo "  node skills/grill-with-ui/server.mjs patch --session <printed dir> < round1.json"
    echo "  node skills/grill-with-ui/server.mjs wait --session <printed dir>"
    exit 0
  fi
  echo "Setup failed. Fix the fail lines above, then run ./install-senju.sh again."
  exit 1
}

echo "Grill with Senju install"
echo "repo:   ${ROOT}"
echo "target: ${TARGET}"
echo

if [ "$CHECK_ONLY" -eq 0 ]; then
  install_skills
  install_scripts
  install_rules
fi

if [ "$DRY" -eq 1 ]; then
  if [ -n "$HOST" ]; then
    echo "dry-run: credential helper would be checked/configured globally for ${HOST}"
  else
    echo "dry-run: Forgejo host is unset (credential helper skipped)"
  fi
  echo "dry-run: machine checks not run"
  echo "dry-run: ok"
  exit 0
fi

if [ "$CHECK_ONLY" -eq 0 ]; then
  install_helper
  echo
fi

machine_checks
