# Orbit 2.0 · Intelligent agent workspace

Read this file before each session. Update the backlog, evidence, decisions and handoff whenever behavior changes. Keep this document public-safe. Never include credentials, actual project prompts or run logs.

[ ] pending · [~] in progress · [x] implemented and verified · [!] blocked

## Product and release contract

Orbit is a local-first Windows/macOS terminal workspace. A sentence in the checklist should lead to an understandable plan, isolated execution, evidence and human review. No Orbit login, cloud relay or open inbound runner port. Preserve existing terminal identities and active work. First target is Windows controlling an awake Mac via pinned SSH, plus local tasks.

Development must use separate profiles, temporary fixtures and synthetic inputs. No live provider usage, machine setup, publication, merging or replacement of the installed app as part of tests. Package separately, test before rollout, and retain the previous install. Track outstanding acceptance checks even when automated tests pass.

## Design system

Approved reference: Agents plan and assignment screenshots under docs. Main #191919, sidebar #131313, surfaces #202020, subtle separators, soft white actions, mint progress and amber attention. Inter for UI, Source Code Pro for terminal content. Lucide icons. Preserve the terminal grid, drag handles, keyboard shortcuts, resizing and collapsible sidebar. Compact workspace selector, Terminals / Agents / Tasks, Sessions and TODO. Keep detail controls contextual, advanced choices collapsed. Four task tabs (Plan, Chat, Terminal, Review), pinned actions, no synthetic progress. Preserve focus and drafts. Escape or outside click dismisses dialogs, dragging out preserves them. Destructive actions require explicit confirmation. Check minimum 850 × 570, desktop, keyboard and reduced motion.

## Architecture and decisions

- Electron renderer receives narrowly scoped IPC only. Main process authenticates sender, validates input and owns native confirmations. Never expose a command executor.
- Keep xterm, node-pty, Claude restoration records, tmux -u and pinned OpenSSH. Managed runs use structured provider events independent of interactive terminals.
- Existing checklist is canonical. Store workspace links by stable reminder ID. Back up and validate prior JSON before migration. SQLite for versioned metadata and durable jobs. Keep execution data outside repos.
- Runner owns job transitions, scheduling, provider processes and files on the execution machine. Use versioned messages over local pipes or SSH with no tty or forwarding. Retry observation independently from execution. Deduplicate by run ID. Interrupted work must not replay blindly.
- Prompt pipeline: preserve request, bounded discovery, relevant instructions and skills, genuine clarifications, assumptions, scoped plan, verification requirements. Expose redacted Orbit instructions. Never collect private reasoning.
- Plan graph must validate owners, dependencies, cycles and concurrency. Higher effort for substantial planning and review, balanced implementation, two writers maximum by default. Independent review in a fresh context. Up to three corrections. Explicit human acceptance, separate Git publication.
- Execution policy: adaptive intelligence, auto for bounded simple work, review substantial plans. Credentials stay with provider on execution host. Opt-in fallback only. No silent paid transitions. Signed-in Codex app-server via stdio. Managed Claude requires supported API access. Offer interactive handoff for subscription-only users.
- Trust boundaries: authorize project roots, exclude secrets, treat external content as untrusted, restrict tools, require approval for sensitive operations. No trust in task text, renderer state, provider-generated paths or arbitrary tool output. Protect working directories, verify revision before accepting results.
- Local by default. Disclose provider transfers. Global and workspace memory requires approval. Task decisions travel with task context. No personal data in benchmarks.

## Milestones and implementation backlog

### 0 · Foundations — existing behavior retained
- [x] Establish 1.5.1 baseline on main, 25 tests pass.
- [x] Root plan, prototype references, isolated development profile, test fixtures.
- [~] Validated, recoverable workspace migration preserving IDs, reminders, layout and reconnect records.
- [~] Separate runner, persistence, IPC and renderer responsibilities.

### 1 · 1.6 — real local and Windows-to-Mac task
- [x] Workspace selector, terminal profiles, independent saved layouts, unfocused sessions remain live.
- [~] Interactive Codex on both platforms, existing Claude and shell controls.
- [~] Provider capability and authentication discovery. Manual Claude handoff.
- [~] Pinned SSH runner transport, prerequisite checks, user approval, integrity verification, installation, upgrade, disable and removal.
- [~] Assignment from TODO, project selection, prompt, plan approval, real Codex, events, cancel, recover, evidence and human review.
- [x] Disconnect the Windows SSH client mid-task and retrieve the real Mac artifact after reconnect.
- [ ] Repeat with a full desktop shutdown during an active job and test abrupt network loss.

### 2 · 1.7 — intelligent execution
- [~] Managed Claude SDK with explicit API billing and capabilities. No automatic billing changes.
- [~] Discovery, structured brief, clarification, transparent instructions, skill selection.
- [~] Role profiles, provider discovery, intelligence settings, autonomy, budget controls and usage.
- [~] Independent review, correction attempts, revisions and handoff.

### 3 · 1.8 — orchestration
- [~] Dependency graph, parallel isolated specialists, bounded dispatch, pause, resume, retry and reassignment.
- [~] Worktree integration, conflict handling, base revision tracking, per-agent messages.
- [x] Durable summaries, context rotation and explicit cross-provider handoffs.

### 4 · 1.9 — general workflows and review
- [~] Native diff, artifact previews, file browser, editor handoff, GitHub CLI creation and merge with revision checks.
- [~] Skills for software, frontend, mobile, video, writing, research, data, games and automation. Validate outputs per domain.
- [~] Custom skills, attachments, project memory, preference approval, export and deletion.
- [~] Remote Windows parity. Use existing pinned SSH, a PC-side opt-in and an isolated runner. Confirm actual Mac-to-Windows OpenSSH separately.

### 5 · 2.0 — automation and production readiness
- [~] One-time, recurring and dependency runs, timezone, missed occurrences, no overlap, durable scheduling.
- [~] Notifications, optional audio, activity view, retention and resource controls.
- [~] Security, accessibility, performance and operational documentation.
- [~] Benchmark fixtures, CI, clean packaged Windows and Mac checks.

## State and quality gates

To do → analyzing → clarification or plan approval → queued → working → verifying → ready for review → approved → done. Paused, blocked, failed and cancelled are explicit outcomes. Keep prior attempts and approvals tied to exact results. Review evidence distinguishes passed, failed, blocked and unverified. Human approval cannot fabricate verification.

### Test matrix
| Area | Required evidence |
| --- | --- |
| Legacy | Profile restoration, pinned SSH, locale, layouts, paste and reminder tests |
| Storage | Upgrade, missing files, invalid state, rollback, duplicate initialization |
| Providers | Structured events, auth absent, malformed output, permissions, interruption, billing |
| Runner | Reconnect, restart, duplicate IDs, approval waits, cancellation, schedules |
| Isolation | Path traversal, symlinks, untrusted inputs, dirty Git roots, stale results |
| UI | Create, plan, chat, verify, review, switch workspace, outside dismissal, small window |
| Review | Diff, actual artifacts, baseline, correction limits, active branch untouched |
| Packaging | Offline clean profile, real OS launch, CLI availability and release inclusion |

Benchmark sanitized real-world examples across software, UI, research, video and general workflows. Track acceptance, first pass success, revisions, regressions, runtime, reported usage and human feedback. Compare the same inputs before and after prompt changes.

## Development journal

### Terminal input recovery
- [x] Suppress terminal mouse motion during layout gestures and wheel events during and for 250 ms after a drag or resize. Restore focus to the active pane without stealing focus from text fields.
- [x] Check the active tmux session after scrolling or rearranging. Offer Back to live when copy mode is detected, plus a context menu and Ctrl/Command+Shift+End shortcut. Use the session name from launch and the same pinned endpoint for remote checks. Only a user action can send the tmux copy-mode cancel command.
- Evidence includes 122 passing Node tests, Windows packaged checks and a clean preview startup. The Electron fixtures verified arrow delivery after swapping, resizing, cancelling and choosing layouts, wheel isolation, and no application input during recovery. Tested the exact tmux commands on a disposable Mac server with two similarly named sessions. Recovery left the second pane in copy mode and repeated recovery was harmless.
- [ ] Verify native Mac desktop gestures. Copy mode remains available for intentional history browsing. Remote mode detection requires working noninteractive SSH.

### Direct pane handling
- [x] Dragging a pane header highlights its direct swap target. The layout presets temporarily occupy the tab strip. Moving up to the strip opens the placement grid. Alt or Option dragging in terminal content uses the same behavior.
- [x] Minimize from the header or with Ctrl/Command+Shift+M. Preserve open tabs, terminal identity and a per-workspace record of prior position and layout. The final minimized pane offers a restore button. Selecting a minimized tab brings it back.
- Evidence includes 120 passing Node tests and the packaged Windows suite with drag-up placement, direct swap, Escape cleanup, zoom, last-pane restore, reload, terminal identity and 850 × 570 geometry. Inspected the highlighted swap target and the nine-pane view. The separate Windows preview passed a clean startup test. Native macOS pointer and keyboard validation remains open.

### Workspace quality of life
- [x] Display the primary reported percentage used per provider alongside the running count. Read Codex App Server limits and support opt-in Claude Code status-line readings. Keep only numeric readings and timestamps in the Claude cache. Preserve custom status lines. Reuse the pinned endpoint without a runner dependency.
- [x] Add explicit deletion to Agents, run details, Tasks, reminder details, profiles and the workspace switcher. Keep output files. Confirm active cancellation and respect revision and dependency checks. Older remote runners need an update to delete results still awaiting review.
- [x] Retain the seven existing pane IDs and add layouts for five to nine terminals. Use the same picker for tabs, pane headers and Alt/Option-drag inside xterm. Add quick terminal search to the tab strip.
- [x] Route terminal shortcuts, right-click Paste and native paste through the confirmation path. Preserve shell interrupts, xterm bracketed paste and paste limits. Explain unavailable clipboard input.
- Evidence on Windows includes 120 passing Node tests, packaged Electron flows, a clean preview startup, and screenshot inspection at 850 × 570. The clipboard fixture used real xterm key events with an isolated text clipboard, simulated permissions and PTY. The packaged deletion flow exercised cancellation and SQLite history. A pinned Mac probe returned a Codex usage window. Claude enable, capture and removal used temporary settings only.
- [ ] Verify on native macOS, including a live Claude subscription after voluntary status-line setup. Recheck tmux selection with Shift and native clipboard menus on both platforms.

### Terminal assignments

- [x] Default to a fresh task terminal for Claude Code or Codex. Preserve separate Managed mode, explicit launch approval, user-controlled prompt submission, pinned SSH and tmux recovery. Return to an existing terminal by TODO ID without duplicate launches.
- [x] Allow optional separate Git worktrees from a trusted project after explicit approval. Keep source folders untouched and retain worktrees when a tab is hidden or a TODO changes.
- [x] Windows x64 passed 115 tests, fresh packaged startup, the packaged acceptance suite and isolated assignment screenshots at normal and minimum size. The synthetic PTY fixture exercises both CLI launch commands, cancellation rollback, an existing split, hidden tab recovery, brief copy without terminal input, renderer reload and checklist completion. Managed assignment, recovery and handoff remain covered.
- [x] Disposable Git fixtures verified nested project folders, explicit approval and cancellation, rejected project IDs and unchanged dirty source files. Shortened the generated checkout folder after Git for Windows rejected a long administrative path. The branch retains its full UUID.
- [ ] Verify task terminals and optional remote worktree creation on a real Mac separately. Terminal links persist, extra instructions and file references stay in memory until Orbit closes. Keep using the updated build with profiles that contain task tabs.

### Claude Code subscription handoff

- [x] Assign Agent now exposes Run with. Codex stays the default automation choice. Claude Code handoff prepares a local brief for review and explicit copy. Claude API is labeled as metered and stays opt-in. An unavailable API offers a handoff without submitting or losing the draft.
- [x] The Windows x64 suite passed 112 tests, fresh startup and isolated Electron handoff checks at 850 × 570. Tested returning to the draft, literal reference text, unavailable API, idle launch request, running shell and busy Codex. The fixture intercepted clipboard, terminal and provider calls. No automated submission, terminal input or reminder completion occurred for manual handoffs. Live user paste and native macOS desktop remain separate checks.

### Assignment setup recovery

- [x] Offer the existing Mac runner confirmation from Assign Agent after detecting a missing or outdated runner. Keep the draft and require a separate analysis action. No task submission occurs during setup. Unrelated SSH errors remain visible.
- [x] Windows x64 passed 112 tests, clean packaged startup and the isolated 850 × 570 assignment fixture against source and the packaged archive. The fixture intercepts all runner requests and covers cancellation, stale responses, project changes, unrelated SSH errors, draft retention and separate submission. A transient Windows screenshot capture failure in the earlier assignment fixture cleared on retry. These tests do not install a service or send a live task.

### Alpha 8 terminal surfaces

- [x] The placement picker shows only layout shapes and empty tiles. Screen readers retain descriptive position labels. Header drags tint the swap destination. Focus and bell activity tint the pane header. Terminal and sidebar resize targets straddle shared edges without reserving space.
- [x] Use fractional workspace measurements at scaled resolutions. The initial Windows check exposed a mismatch between rounded client dimensions and rendered bounds. The new geometry tests verify full pane coverage, non-overlap and centered handles across all seven layouts.
- [x] Windows x64 verification passed with 111 automated tests and a fresh packaged startup. The isolated Electron pane fixture passed against source and the packaged archive with synthetic xterm sessions. It covers the picker, drops, header swaps, focus and restore, keyboard resizing, theme alignment and all seven minimum-size layouts. Inspected screenshots at 1240 × 730 and 850 × 570.
- [ ] Recheck these visual changes on physical macOS hardware during release validation. The UI patch preserves the Alpha 8 profile format and runner version.

- Baseline 33c5b6b. Windows Node 24, Electron 42. Existing bridge scopes calls to the trusted main frame. Existing reminders validate and strip unknown fields. Existing workspace save prunes unknown restore records. Keep all profiles in canonical state during filtering.

## Known issues and next session

- No live Mac, billable provider, remote install or publication approved for testing. Track separately from fixture evidence.
- Next: run the live acceptance sequence below on a disposable Mac project with user authorization. Keep the stable profile separate.

### First development checkpoint · 1.6.0-alpha.1
- Added project discovery, isolated execution, a dependency graph, provider adapters and SQLite services. Parallel agents propose text changes, with a single writer applying disjoint outputs to a task worktree. Existing profile and reminder data remain canonical.
- 35/35 Node tests passed with SQLite backups, duplicate requests, path rejection, isolated Git worktree, review failure and clarification fixtures. Electron test passed switching workspaces with three live test terminals, reminder notifications and narrow window checks. Fixed horizontal overflow at minimum sidebar width.
- No claims of provider or Mac readiness from fixture results. Keep verification gates open. Full project build/test execution is still manual.

### Second checkpoint · 1.6.0-alpha.2

**Current build is an alpha.** No stable upgrade or public release. Repository changes are local.

| Implemented slice | Evidence | Outstanding gate |
| --- | --- | --- |
| Profile migration and spaces | Hash-verified backups, invalid reminder rejection, existing terminal IDs, repeat initialization, two workspaces in Electron | Real upgrade from a copied older profile including interrupted writes |
| Provider adapters | Codex App Server initialized against a disposable signed-out home. Synthetic JSONL turn and opt-in routing tests passed. | Live, authorized subscription and API results, Mac PATH, installed SDK version, capability limits |
| End-to-end task | Isolated UI → validated IPC → runner child → planner fixture → approval → execution → review → acceptance → existing checklist record passed in development and packaged ASAR | Real remote Mac installation, SSH drop and reconnection |
| Agent safety | Secret patterns, blocked traversal, duplicate tickets, stale revisions, cycle checks, concurrent disjoint proposals and cancellation passed | Independent review of macOS service lifecycle, containment and malicious repo inputs |
| Verification | Git isolation, real text diffs, JSON and JS checks, stale digest and failed check correction limit | Project-specific builds, device screenshots, render and data validation tools |
| Scheduling | Calendar DST, monthly clamp, missed intervals, acceptance and duplicate prevention | Cross-device sleep, timezone changes and LaunchAgent restart |
| UI | Narrow sidebar, assignment, notification, active session preservation, step reassignment controls, review and memory settings | Full keyboard, accessibility, long session and macOS checks |
| Delivery | 42 Node tests plus a separate offline benchmark scorer test. Desktop Electron fixture passed. Windows x64 packaged assets matched. Startup passed at a short install path with an isolated profile. | Signed installers, native macOS testing and Windows long-path launch issue |

The initial staging-directory executable reported a Chromium ICU resource load failure. An unchanged copy in a short per-user programs directory passed. Avoid claiming the underlying Windows cause is resolved. Hidden test screenshots could occasionally fail before a compositor frame. The fixture retries capture once.

### Operating details

- [x] Versioned job database with optimistic revisions and ticket deduplication. Status reads reconcile interrupted workers. A desktop disconnect does not replay the task.
- [x] Separate stable and alpha data, new launcher, narrow-window terminal smoke test. No stable application restart or publication.
- [x] Fresh reviewer, bounded corrections and explicit incomplete evidence in fixtures. One selected provider by default. Optional mixed-provider review, implementation or rate-limit fallback requires a second-provider choice and confirmation.
- [x] Synthetic workflow cases and offline scoring instructions in docs/benchmarks.md. No live comparison has been run.
- [~] One-time, repeating and approval-dependent schedules. Repeating tasks wait for human acceptance. Local schedule checks need Orbit running. The Mac per-user service checks each minute.
- [~] Agent steps support role and effort changes before approval. Chat requests a revised plan at a checkpoint. Provider turn interruption restarts the unfinished phase. No guarantee of resuming an interrupted generation token-for-token.
- [~] Basic instructions, editable global and workspace preferences, explicit per-task custom skill activation, copy preferences and manual history deletion. History deletion retains artifacts.
- [~] Local VS Code folder handoff, reviewable text artifacts and native GitHub CLI action paths. Live GitHub creation and merge have not been exercised.

### Release blockers and boundaries

1. **First live gate.** Use a throwaway project and explicit account consent. Verify the runner version, account type, actual model listing, one bounded writing task, Git output and no mutations of original sources. Check invalid credentials and limit handling without switching billing.
2. **Mac gate.** Verify Node 24+, signed-in GUI user and pinned SSH. With install consent, test bootstrap, account discovery and a guided run. Close client during execution. Reconnect, inspect ordered events, pause, cancel, review, test sleep and uninstall. Verify the device key mismatch path without weakening SSH.
3. **Provider isolation.** The current runner proposes text and applies bounded edits. This intentionally limits workflows. It does not execute arbitrary agent tool calls, render videos, access arbitrary websites, use interactive MCP or run project test scripts. Project files may contain secrets despite filtering. Use only small, trusted projects. Verify trusted project configuration, network and secret controls before broader rollout.
4. **Scale.** Parallelism is limited per workspace on each runner with serialized application to a task worktree. The current release includes saved agent profiles and bounded context rotation. Durable provider session resumption and aggregate budgets across different computers remain open.
5. **Workflow breadth.** Complete media attachments, visual QA, external research tools, platform builds and full accessibility and signing validation. Check the Windows host on physical hardware, including the default Windows SSH shell. GitHub operations require dedicated sandbox repository testing with explicit authorization.
6. **Reliability.** Exercise interrupted installs, detached process termination, pending submissions, concurrent approval races, changing device configuration, interrupted migration and recovery on both operating systems.

### 2026-12-16 · Live portfolio validation (1.6.0-alpha.2 and development source)

- [x] Windows local and pinned SSH to macOS used signed-in ChatGPT Codex, with synthetic empty folders, explicit single-file plan approval and no API fallback. Both runs reached Ready for review with independent source reviews. Originals remained empty. Windows paused and resumed across client processes. Mac execution continued across SSH disconnects. Temporary LaunchAgent and runner removed and checked after retrieval. Run records and outputs retained by design.
- [x] Offline Electron checks of both HTML artifacts at 1280 and 392 CSS pixels found a hero, three in-bounds cards, valid internal anchors and no horizontal overflow. Verified generated SVG elements and expandable details where present. These are separate checks, not automated runner verification.
- [x] Reopened the packaged Windows profile twice with a seeded link to the actual local run. Exactly one entry recovered its plan and review each time. Submission used the transport directly. This does not cover the full live TODO flow.
- [x] Windows Store desktop Codex exited during interactive startup due to missing daemon packaging. Development source now uses --no-daemon only for that bundled executable. Both local CLIs stayed live across resize to 850 × 570 and workspace switching. Outside click dismissed Assign Agent. No trust prompts accepted. Node suites including benchmarks passed 44/44.
- [x] Separate Windows x64 test package passed fresh-profile startup and real dual-CLI startup, resize, workspace switching and popup dismissal. Installed launchers unchanged.
- [ ] Exercise live UI submission, full interruption recovery, Mac interactive CLI and Git workflows before closing the milestone.

### 1.6.0-alpha.3 · Recovery and Git isolation

- [x] Reconcile ambiguous submissions by ID and ticket, preserve the execution computer and avoid automatic replay. Retry observation of disconnected task details.
- [x] Verify app exit during active execution with a synthetic provider and a fresh desktop process. Exercise dropped responses and missing deliveries.
- [x] Add collapsible, numbered Git patches with per-file additions and removals and an explicit partial preview warning.
- [x] Require declared file ownership and check Git isolation before approval. Use temporary repositories without publishing.

#### Evidence and boundaries

- Windows x64, Node 24.15, Electron 42.11. 49/49 Node tests including benchmark scoring passed. Both npm run test:agents-ui and npm run test:recovery passed from the development checkout. Fresh-profile packaged startup passed. Ran the recovery fixture against the packaged archive using the Electron test harness.
- The recovery fixture drops the submission reply, injects a failed first read on both launches and closes the whole app during implementation. An independent worker completes a single Git edit. A new desktop process finds one run, verifies the changed text through the file viewer, approves once and completes one reminder. Original HEAD and checkout remain clean. No clipping of the approval controls at 850 × 570. Each provider phase was simulated once.
- Unit coverage includes never-delivered tickets, delayed packets, mismatched IDs, interrupted workers, read-only steps, unexpected staged and unstaged edits, dirty source refusal, partial diffs and markup escaping. Missing requests retain only ID and ticket in a local runner table to reject late delivery.
- [ ] Physical network interruption, Mac runner upgrade and host sleep, and full live UI provider submission remain separate checks. No external Git publication. See the next entry for the initial workspace concurrency and execution limits.

### 1.6.0-alpha.4 · Workspace queues and budgets

- [x] Share provider capacity across concurrent tasks of the same workspace on one runner. Default two, configurable from one to four. Never require a network coordinator.
- [x] Use a FIFO queue with bounded batches, cancellation and recovery of orphaned reservations. Preserve per-run parallel limits.
- [x] Count provider requests durably across retries, messages and authorized fallback. Offer a Claude SDK budget with conservative accounting for interrupted requests. Never infer subscription costs.
- [x] Carry relevant completed step summaries into dependent prompts and show assignments and outcomes inside the existing task detail view.

#### Evidence and boundaries

- Windows x64 isolated build, 59/59 Node tests including cross-process contention, workspace isolation, cancelled waiters, dead process cleanup, sibling failure, optimistic write races, request exhaustion, Claude budget reservations using simulated usage, prioritization of dependency results and migration from runner schema 1 to 2. A stale worker cannot advance its own revision after a failed write.
- Fresh-profile packaged startup and packaged archive recovery fixture passed. The test set capacity to one and requests to twelve, dropped the submission response, restarted during execution and verified exactly three requests after review. Checked the completed step result and approval at the minimum size.
- Defaults are two concurrent provider turns per workspace per runner, 24 turns per new run, and no extra aggregate Claude limit unless enabled. Queue waits are excluded from the phase timer. The strictest ceiling among active and waiting requests applies. Repeats inherit limits with fresh counters. The optional SDK budget cannot guarantee final charges. No cost is inferred for Codex.
- Adaptive requests high effort for architecture, review and complex implementation and medium for simpler work. Provider capability discovery remains authoritative. Only declared dependencies receive priority in the handoff, bounded to 9,000 characters of prior result entries.
- [ ] Live API costs, duplicate machine identities, Mac upgrades and physical network interruption still need validation. Resource controls coordinate one runner database at a time. No distributed counter across computers. Worker liveness uses OS process IDs and could be conservative if a PID is reused.
- [x] Initial specialist isolation and conflict recovery verified in Alpha 5. Publication remains separate.

### 1.6.0-alpha.5 · Parallel Git specialists

- [x] Separate concurrent writers on local Git branches from a common snapshot of the isolated task. Keep provider tools disabled. Resolve colliding path ownership before dispatch.
- [x] Combine disjoint edits in a temporary Git index, validate the integration checkout and retain the proposed revisions across conflicts. Recheck locally without replaying completed specialist turns.
- [x] Present one integrated diff, verification and independent review. Disclose local branch retention before authorization. Test restart, stale approvals and collisions on synthetic repositories.

#### Evidence and boundaries

- Windows x64, 64/64 Node tests and both Electron flows passed in the development checkout. Fresh-profile executable startup passed. Tested the packaged archive using the Electron harness. The isolated recovery test lost a response, exited during parallel execution, preserved a deliberate manual change and resumed in a fresh worktree. One plan, two writer turns and one review produced a single approval and completed one reminder. Checked the recovery UI at 850 × 570.
- A changed branch blocks integration. Restoring the task snapshot avoids replaying writers, and rechecking after an interruption between Git application and database persistence recognizes the same combined tree. Verified a checkpoint that includes earlier sequential changes. Short branch names and Git for Windows long path support addressed temporary-directory limits.
- Two independent writers maximum in one batch. Shared paths are serialized. Unexpected changes trigger recovery rather than a textual merge editor. Clean temporary worktrees are removed without force. Local orbit-work branches, commits, preserved folders and dirty worktrees remain available. The runner still applies validated structured proposals. Tests used synthetic providers and real local Git only.
- Cleanup and isolated publication tests follow in Alpha 6. Target hardware validation remains open.

### 1.6.0-alpha.6 · Git storage and publication recovery

- [x] Inspect local specialist branches and retained linked worktrees by run. Revalidate exact ownership, locks, revision, untracked and ignored files before each native confirmation and on removal. Never touch the primary project or current output.
- [x] Pin PR operations to the reviewed repository, target branch, exact tree and head. Persist publication checkpoints, confirm observed merge status and support read-only reconciliation after ambiguous replies.
- [x] Exercise native confirmation, cleanup refusal paths and simulated GitHub failures. Keep remote writes and provider calls out of the tests.

- [x] Stage the complete Mac runner in an isolated version directory. Validate files and version, activate after launch service verification and recover the old service after a failed update. Verified under a simulated service manager.

- [x] Consolidate agent activity into the existing Agents view. Add a status filter and search for larger run histories, and retain focus and selection during background status updates.

- [x] Add static phone and desktop HTML artifact previews using an isolated offline renderer with no preload, scripts, frames or project access. Keep verified source accessible.

#### Evidence and boundaries

- Windows x64 passed 79 Node tests including the benchmark, the assignment, activity, preview and recovery Electron flows, and startup of the separate packaged executable with a disposable profile. Repeated activity, previews and recovery against the packaged archive. At 850 × 570 keyboard selection survived live updates. Two writers survived desktop quit. A manual edit blocked integration, and the recovery flow finished once with the original checkout clean.
- Disposable repositories used real local Git. Remote publication, merge, ambiguous responses and stale revisions used fixtures. There was no live push or merge. The installer test exercised staged activation and rollback with a simulated Mac service manager. Real Mac upgrades, abrupt power failure and real GitHub permissions remain unverified. Older Mac runner installations need a user-approved upgrade for new operations.
- Synthetic HTML rendered at 1280 × 820 and 390 × 844. The test verified responsive colors, script suppression, frame blocking, escaped source and refusal after a content change. Preview covers the first static screen with inline styling. Linked assets and scripts are disabled.

### 1.6.0-alpha.7 · Evidence by workflow

- [x] Separate checks run by Orbit from independent judgments about individual acceptance criteria. Require complete evidence mappings, reject contradictory success and make missing evidence visible.
- [x] Add workflow-specific verification guidance and bounded checks for structured text deliverables. Keep project execution and external sources outside discovery.
- [x] Stop spending requests when an attempted fix leaves failed artifacts unchanged. Preserve them and record the reason.

#### Evidence and boundaries

- Windows x64 passed 89/89 Node tests including the benchmark in the source checkout and isolated staging. The Electron assignment, activity, preview and recovery flows passed in source and against the packaged archive. A disposable profile passed executable startup. Checked the packaged source list and file contents, including the workflow library and absence of test providers. Repaired a dependency version mismatch in the lockfile and added a release guard.
- The minimum window test verified one copy of repeated notes, hidden empty output lists, visible approval controls and a specific outstanding criterion. Dismissing approval left the checklist untouched. Reconnection after a dropped response and desktop quit restored one task and accepted it exactly once.
- Structured review now covers 1 to 16 criteria. Supplied judgments and measured checks remain distinct. A failed criterion blocks a contradictory overall pass. An unverified item is displayed for explicit human judgment. Failed artifact snapshots stop repeated corrections. Read-only work without files still uses the ordinary attempt limit.
- Eleven workflow briefs include automation. Checks cover table shape and quoting, line-delimited JSON parsing, SRT timing and nonempty text. Other domain checks remain unverified without tools. No live API, GitHub or Mac service operations were used for this milestone. Validate the new structured schema with authorized providers before broad rollout. Existing runners require a separately approved update.

### 1.6.0-alpha.8 · Scheduling, continuity and workspace defaults

- [x] Anchor schedules across DST transitions. Record missed starts, prevent duplicate dispatch, offer recovery and keep dependency authorization intact.
- [x] Preserve bounded, durable revision summaries and provider handoffs. Rotate optional project context while retaining explicit inputs.
- [x] Add reusable workspace agent profiles, project guidance and memory controls. Keep the simple assignment path unchanged.
- [x] Improve recovery, storage safeguards and isolated release checks. Exercise the complete path in Windows source and packaged profiles.

- Schedule fixtures passed spring gaps, fall folds, skipping missed intervals, dependency cancellation, stale decisions and duplicate receipt replay. Default catch-up stays at one occurrence. Ask first is opt-in after a two-minute grace period. Hardware sleep is still a separate gate.
- Runner storage v3 adds an attempt history table alongside prior run and queue records. Summaries are archived in the same transaction as revised instructions. No original project file contents are copied into the summary table by the context selector.

- Windows source Electron fixture at 850 × 570 saved and removed a reusable profile, applied project guidance, excluded disabled memory, caught up a missed start on request, redisplayed the previous attempt and cancelled the test run. Node tests covered summary redaction, context rotation, attachment limits, mandatory review files and restoring prior decisions without passing reviewer judgments to a fresh reviewer.

- 103 Node tests passed. The packaged Windows harness passed source integrity, agent assignment, profile setup, activity, offline previews and recovery. Added durable confirmation and checklist synchronization. The recovery harness now intentionally discards both submission and approval receipts. The original Git checkout remained clean and the checklist completed once.
- [~] Add managed Windows execution from a Mac. Enable explicitly on the Windows host, retain a private job store and avoid network listeners. Use SSH only for structured input and output. CLI and packaging tests use a disposable host directory.

- A Windows test used real PowerShell, a temporary opt-in marker and a separate SQLite store. A structured scheduled request, read after reconnect and cancellation passed. A modified runner and an unrelated Orbit profile were refused. No SSH connection, Windows service or user hosting configuration changed. The Windows host requires Node 24+ and an open Orbit desktop for scheduler ticks.

- [x] Imported skills are reviewed as escaped text, inactive on import, and require both enabling and selection. Repeated feedback in a task can be edited and explicitly saved. New fixtures cover approval receipts, retention, synthetic benchmark generation and regression reports. Validate all provider outputs against the closed response schemas before persistence.

#### Alpha 8 evidence and boundaries

- Clean Windows extraction installed 59 locked packages with npm ci. npm audit reported zero known vulnerabilities at test time. The clean installation passed the continuity Electron test. The Desktop checkout passed all five Electron flows and the native build workflow parsed successfully. The workflow and live adapters remain unexecuted on hosted CI.

- The isolated Windows build and Desktop source both passed 111 Node tests. A stricter response validator caught a shared test object carrying fields from a prior fixture. Cloning the fake provider's steps isolated those tests without weakening production validation.
- All five Electron flows passed against the Windows archive, including opt-in Windows hosting in a temporary LocalAppData directory, inactive skill import, explicit preference approval, missed-start recovery, lost acceptance acknowledgment and retention of manual edits. The archive matched the application files. The packaged Windows executable started in a fresh short-path profile. The release workflow now runs the archive test for native architectures. No release workflow was triggered.
- History cleanup defaults to off. New tasks can authorize a 30, 90 or 365 day window after approval. Test fixtures confirmed preservation of live jobs, final evidence and repository metadata. Detailed history removal is not secure erasure.
- Benchmark preparation generated five reproducible synthetic inputs, rejected overwrites, and compared criterion-level losses with gains independently of human scores. Missing costs remained unknown. There are no measured live quality or cost improvements to report.
- The Windows host runs a separate queue in its own directory. A disabled or mismatched host cannot accept work. Windows schedule ticks require the owning desktop profile to be open and unlocked. No Windows service, live SSH setup or live account use was performed during this pass. Remote Windows remains experimental pending a physical test.
- Review instructions and history summarize approved context. Private model reasoning is excluded. Only supported project text is supplied. This release cannot render video, run project scripts, or verify external sources automatically.

### Saved SSH connections across profiles

- [x] Keep the existing preview data folder across compatible updates. Reserve separate versioned folders for test or incompatible profiles. The original stable and preview profiles remain separate.
- [x] Offer Use saved connection when both SSH fields are empty. The main process reads known sibling profiles on demand, validates paired destinations and public pins, collapses duplicates and keeps different pins separate. Selection fills the dialog. Save remains explicit. Discovery creates no connections or cross-profile writes.
- [x] Windows x64 checks passed with 112 automated tests, packaged startup and the isolated Electron device fixture against both source and the packaged archive. Covered custom folder isolation, malformed records, conflicting pins, cancellation, save, reopen and preservation of existing settings. The fixture retries transient Windows compositor errors on optional screenshots after a resize.
- [ ] Confirm the same connection picker in a native macOS build. Check real remote connectivity separately from saved-pair discovery.

### Alpha 8 · Terminal surface polish

- [x] Make all seven layouts fill the workspace edge to edge, match terminal backgrounds to each column, retain keyboard and pointer resizing, and use only geometry and tint for placement. Preserve the Alpha 8 runner protocol and current sessions.

### Next session checklist

- Before extending tools, verify live provider compatibility with the new schema when approved. Start with a disposable task on matching builds. Test Mac service activation and rollback, Windows-to-Mac sleep and network loss, Windows hosting from a Mac and the new SSH receipt recovery. Do not install a live service as part of the offline test suite.
- Next local work includes bounded image attachments, media verification, permission-aware project checks, cancellation stress tests and cross-device budget limits. Keep signing, real provider billing, PR publication and physical device results separate from fixture evidence.

- Read PLAN.md, docs/agents.md and the current Git diff. Keep existing sessions and launchers intact.
- Run npm test, npm run test:agents-ui, npm run test:continuity, npm run test:activity, npm run test:preview and npm run test:recovery. Run npm run test:packaged against each native build. Test packaged builds in disposable profiles. Do not allow a fixture provider in production packages.
- Prioritize the live gate before adding unrestricted capabilities. Record environment, version, sanitized outcome and failure category only. Retain blocked status until proven on target hardware.
- Close each milestone only after its exit criteria have evidence. Keep unimplemented features clearly separate from release notes.

