# Goldfish, round 1

File: the repo at `Projects/grill-with-senju`.

Fence: a stranger can clone it, run `./install-senju.sh`, start a grill from the README, and understand the cycle (Wayfinder, Grill with Docs on the card page, a spec, Goldfish, implement) without prior context. Not in the fence: new product features, restyling the page, taste notes on vendored Pocock prose, commit or push.

Readers: naive, skeptic, hostile. All three ran. None edited the repo. Nothing in this report was fixed.

## Naive

What is missing for a stranger to follow the repo.

1. **Blocker.** `README.md`. No clone command. The URL pattern leaves `<owner>` blank. The live remote `<forgejo-host>/<owner>/grill-with-senju.git` is not written down.
2. **Blocker.** `install-senju.sh`. Setup exits 1 unless `~/.config/forgejo/token` exists and `<forgejo-host>` answers. The next-step line is printed only after a full pass, so a stranger off that LAN never sees how to start a local grill.
3. **Blocker.** `README.md`, Before You Start Any Project. Wayfinder and Grill with Docs wait on maintainer approval of a skill diff. A stranger has no way to get that approval.
4. **Major.** `README.md` still says `monitor.mjs` runs `GRILL_AGENT_CMD`. `server.mjs` is what runs it. A later paragraph in the same file says the server does.
5. **Major.** `README.md` and `.env.example`. Neither gives a command that reads a Send, loads the skills, and calls `patch`. `.env.example` is not read by the server.
6. **Major.** `skills/grill-with-docs/SKILL.md` is one line, "Call the Skill tool." It does not mention the page or `patch`. `skills/grilling/SKILL.md` still says to print a terminal round.
7. **Major.** `skills/wayfinder/SKILL.md` and `skills/to-spec/SKILL.md` stop when `docs/agents/issue-tracker.md` is missing. That file is not in the repo. The README never names `skills/to-spec/SKILL.md`. A new session's doc path is `docs/design.md`, which is also absent.
8. **Major.** `overview.html` labels Goldfish "Placeholder" and points at desk wording with no path. The README calls that file the picture of the cycle.
9. **Nit.** `README.md` mentions a gamer-dad copy and names no path.
10. **Nit.** `skills/goldfish/SKILL.md` cites `~/.hermes/profiles/gabiru/...`, which is outside the clone.
11. **Nit.** The Forgejo section says there is no `origin`. A clone has `origin`.
12. **Outside the fence.** `skills/implement/SKILL.md` asks for a product tree this kit does not contain.

## Skeptic

Does the repo already do what the README says?

1. **Major.** `skills/grill-with-docs/SKILL.md`. Cycle step 2 says this is the card-page interview. The file never mentions `page.html`, `server.mjs`, or `patch`.
2. **Major.** `overview.html`. The picture has no spec-on-disk step, numbers Goldfish before the card page, and claims a wait mode. `server.mjs` has no wait command.
3. **Major.** `skills/to-spec/SKILL.md` and `skills/to-tickets/SKILL.md` apply the label `ready-for-agent`. `skills/setup-matt-pocock-skills/SKILL.md` skips that vocabulary when `triage` is not installed. There is no `skills/triage/`. `research` and `prototype` are on disk. Wayfinder reaches them only through "Call the Skill tool."
4. **Nit.** The layout tree omits `skills/commit-push-pr/`, which is the sequence for the Forgejo section.
5. **Nit.** "One Node process per grill" sits next to a run line where `monitor.mjs` starts a second Node process.

The hub matches the run section. Every skill the README names is on disk.

## Hostile

What breaks.

1. **Blocker.** `install-senju.sh`. A fresh clone has no `forgejo` remote. The script will not add one, and will not print the start-a-grill line, until the token file exists and `<forgejo-host>` answers. The same reader said this tree has no `.git`. That part is wrong. See verdicts.
2. **Major.** `skills/commit-push-pr/SKILL.md`. The push step is `git push`, which follows the upstream. A clone's upstream is `origin`, not `forgejo`. The skill also does not stop when `~/.config/forgejo/git-credential` is missing.
3. **Major.** `install-senju.sh`. Adding the remote does not create the Forgejo repo and does not check that the credential helper file exists. A bad token fails with the same line as a missing remote.
4. **Major.** `server.mjs` and `monitor.mjs`. The hook's stdout is inherited onto the pipe the monitor parses as JSON. A hook that prints anything can break that line, so `wake.jsonl` misses the Send. A non-zero hook exit is ignored.
5. **Major.** `page.html` and `server.mjs`. `POST /send` does not change `state.json`, does not set `agent.handled`, and does not write `GLOSSARY.md`. The page clears the tray. The question stays open. `pending` reprints the Send.
6. **Major.** `page.html`. A poll during an in-flight Send turns the button back on, so a second click writes another event. A textarea that is not focused is wiped. A failed-send message is replaced on the next poll.
7. **Major.** `server.mjs`. `url` prints `server.json` after the process has exited. Nothing checks the pid.
8. **Nit.** The layout tree omits `install-senju.sh`, `.env.example`, and `skills/commit-push-pr/`.

## Verdicts

| Finding | Verdict |
| --- | --- |
| No clone URL with the real owner | Fix |
| Installer hides the local grill until Forgejo answers | Fix |
| Maintainer must approve the skill diff before Wayfinder or Grill with Docs | Contest. The section already says that, on purpose. |
| README says the monitor runs `GRILL_AGENT_CMD` | Fix. A later paragraph already says the server does. The earlier sentence is the hole. |
| No sample command that turns a Send into a `patch` | Fix |
| `.env.example` is not loaded by the server | Contest. The file says it is documentation. The server reads the environment. |
| `grill-with-docs` is only "Call the Skill tool" | Fix |
| No `docs/agents/issue-tracker.md` and the cycle never names `to-spec` | Fix |
| `overview.html` is a placeholder and invents a wait mode | Fix |
| gamer-dad sentence | Drop |
| Goldfish cites a Hermes path outside the clone | Contest. The steps in `skills/goldfish/SKILL.md` are the method. The path is the source. |
| "There is no origin" | Fix. That sentence is about the desk checkout. A clone of this repo has `origin`. |
| `implement` wants a product tree | Drop. Outside the fence. |
| `triage` is not vendored, and to-spec still applies `ready-for-agent` | Fix |
| Layout omits `commit-push-pr` | Fix |
| Two Node processes | Contest. The run section already says `monitor.mjs` starts `server.mjs`. |
| This tree has no `.git` | Contest. The repo is a git checkout. `./install-senju.sh` passed, including the `forgejo` remote. |
| `git push` in commit-push-pr follows `origin` | Fix |
| Installer does not create the Forgejo repo or check the helper file | Fix |
| Hook stdout can break the monitor's JSON line | Fix |
| Send does not write `GLOSSARY.md` | Contest. Domain-modeling says the agent writes that file. The HTTP handler is not the glossary. |
| Question stays open and `handled` stays 0 | Fix |
| Poll re-enables Send and wipes an unfocused field | Fix |
| `url` prints a dead server | Fix |

## Round

Not clean. Blockers and majors are still open. Nothing was fixed.

**Fail.**
