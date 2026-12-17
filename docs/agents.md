# Orbit Agents · development alpha

The Windows and macOS development builds use a separate **Orbit Agents Alpha** data directory. Your existing Orbit profile is left in place. There are no default cloud connections. The sample UI in the design references is not a live provider.

## Provider usage

Orbit checks the active connected computer approximately every 90 seconds while the window is visible. The numbers show provider limits across the account. Token totals and API billing are separate. Click the footer for the reporting window, reset time and latest reading. A disconnected terminal can be checked with Refresh. A remote check without an active connection asks for confirmation.

- Codex uses the CLI’s `account/rateLimits/read` request without submitting a prompt. Make sure the CLI is on PATH and signed in to an account that reports limits.
- Claude Code supplies five-hour and seven-day windows when available. On each computer where you want this, choose Enable Claude meter. Node.js must be installed. Orbit adds `statusLine` to the user settings in the Claude configuration directory (normally `~/.claude`), writes `orbit-usage.cjs`, and caches only percentages, window lengths and timestamps in `orbit-usage.json`. Settings are updated by atomic replacement. Existing custom status lines are left alone. Use Disable Claude meter to remove Orbit’s entry, helper and cache. Restart Claude Code after changing the setting. A fresh reading may require a new interaction. Orbit never sends a prompt to refresh a meter.

## Removing items

Use the trash icon in **Tasks** or reminder details to delete a checklist item. This leaves terminals, runs and schedules intact. In **Agents**, delete a run from the list or its detail header. Confirming an active run’s deletion cancels it first. Deleting history keeps files and branches but removes Orbit’s cleanup controls for that run. Clean up unwanted Git copies before deleting. A scheduled dependency can prevent deletion. Connect the original computer first. Older remote runners may need **Settings → Execution computer → Enable or update Mac runner** to delete results awaiting review.

Use **Edit terminal → Delete profile** to remove a terminal. A live connection requires explicit confirmation to stop. Closing a tab alone keeps the session. To delete a non-default workspace, switch out of it and remove its runs first. Its tasks and terminals move to the default workspace. Its preferences are deleted.

## Updating a preview

Keep the same data folder for compatible updates. The executable may change. Point launchers to the existing preview profile, preserving any explicit `--user-data-dir` argument, and reserve new folders for isolated tests or incompatible migrations. If a new profile is necessary, use **Device settings → Use saved connection**, check the fingerprint and save. A saved address may need updating if the remote computer moved.

## Start a task terminal

1. Select a TODO and choose **Assign Agent**. The default **Terminal** mode uses the ordinary interactive CLI, including its existing login. No Orbit runner is needed.
2. Select a saved project and choose **Claude Code** or **Codex**. Add instructions or references if useful. The project sets both the computer and the working folder.
3. Choose **Open terminal** and approve the launch. Orbit creates a new tab named after the task. Existing processes keep running. A fresh profile ID gives the tab its own tmux identity wherever tmux is enabled.
4. Review the brief. Choose **Copy brief**, wait for the agent prompt, then paste and send it yourself. Check the instructions and verify the destination before sharing project information.
5. Click the arrow-marked TODO or its row in Tasks to return to the tab. The clipboard icon in its header reopens the brief. The task link survives a restart. Extra instructions and references for Terminal mode are kept in memory for the current app session. On restart, the reminder title and project location remain.

Hiding a tab keeps the session available. Checking off or deleting the reminder never terminates a process. To retire a task profile, stop its session and remove the profile in its terminal settings. Keep using the updated preview for this profile, since older builds do not preserve the task link.

### Optional Git isolation

Two terminals in the same folder share files. For independent edits, select **Separate Git worktree** and approve creation in a trusted repository. This requires Git and, on a remote computer, Node.js on the SSH path. Orbit starts a new branch at the current HEAD and opens the corresponding project subfolder. Local edits and untracked files stay with the source checkout.

Worktrees live under **OrbitWorktrees** in the execution account’s local application data directory. The folder and branch remain even if you cancel the subsequent CLI launch. Use Git to inspect, integrate or remove them after review. Orbit does not automatically publish the branch.

## First managed run

1. Use Node.js 24 or newer for development. Install dependencies with npm ci, then start with npm start. Packaged local runners use Electron's bundled Node runtime.
2. Install the official Codex CLI on the execution computer and sign in there. The CLI must be discoverable on PATH. Start with a disposable, small project that contains no sensitive files. Use a clean Git checkout for code tasks.
3. Open the terminal profile settings. Set **Project folder** to a specific absolute directory. Save. The home directory and volume root are intentionally unavailable for agents.
4. Open the workspace switcher → Workspace settings → Execution computer. Choose the profile, then **Check availability**. A model list requires a compatible, authenticated Codex App Server.
5. Create a reminder with **+** beside TODO. Select it and choose **Assign Agent → Managed**. Check the project and workflow. For a first test, choose Writing, **Review plan**, and ask for a small Markdown file based on the included project notes.
6. Open Agent & intelligence to choose the provider, role, reasoning level, correction limit and time limit. The default permits two parallel proposals inside a run. **Check provider** populates the model selector. Keep Second provider off unless you explicitly want to share task content and incur possible charges with both providers.
7. Choose **Analyze task** and read the native confirmation. Analysis itself can use credits. Orbit sends the brief and selected project text to the provider running on that computer, including on scheduled runs. Do not use sensitive repositories or include secrets in prompts.
8. Inspect **Plan** and **View instructions**. Select steps to adjust their roles or requested reasoning. The selected provider may not support every effort level. Answer questions under **Chat** or approve the plan. Pause before sending revised instructions during execution.
9. **Terminal** contains structured progress and failure events. **Review** shows reported findings, output paths, supported checks and changes. Inspect the files and run project-specific checks yourself. Approval accepts the output and checks off the reminder. No automatic deployment or publication.

## Scheduling and recovery

Open **Schedule** while assigning a task. One-time starts and repeat rules use the time zone on the computer that creates the assignment. Daily, weekly and monthly runs keep their original local clock time. A nonexistent clock time moves forward by the daylight-saving gap for that occurrence. A repeated time runs once, at the earlier instant. A monthly date beyond the end of a month uses that month's last day and returns to the chosen date when possible.

After two minutes, **Run once** starts one catch-up occurrence. **Ask first** waits in Agents under **Needs attention**. Choose **Run once**, **Skip to next** for a repeating schedule, or **Cancel run**. Orbit schedules another occurrence only after you approve the current one. This avoids overlapping work. It records elapsed intervals in the activity log. An approval dependency must use the same execution computer. Check the run before removing its reminder. Removing a checklist entry does not stop a job.

The local desktop checks schedules while open. On a Mac with the background runner enabled, a per-user service checks every minute. A Windows host needs Orbit open and unlocked for scheduled starts. Sleeping computers cannot start work. Reconnect the same computer and profile to pick up results. Orbit checks for a missing submission or approval receipt before completing a pending checklist change. If you renamed a reminder in the meantime, Orbit leaves it open.

## Profiles, guidance and skills

Use **Workspace settings → Agent profiles → New profile** to save a role, workflow, provider, intelligence setting, instructions and verification guidance. In **Assign Agent → Managed → Agent & intelligence**, pick the profile and adjust its defaults. Verify the provider and any billing notice before authorizing the run. The profile does not grant tools or enable a second provider.

**Project instructions** apply to a specific terminal profile, project directory and computer. Changing the directory or SSH identity prevents reuse of the old instructions. You can disable project, workspace and global instructions independently. Repeating a short request during revisions can reveal **Review repeated preference** in Chat. Edit it before selecting **Save preference**. Clearing an instruction and saving settings removes it for future assignments. Existing runs retain their authorized brief.

To import guidance, paste a JSON object into **Workspace settings → Skills library**. Select **Review import**, read the contents and enable **Available for assignments** before saving. Orbit ignores any enabled flag supplied by the import. Select the skill for each assignment. A tool listed by a skill is a requirement to check manually. Orbit cannot install it or execute its commands through a skill.

```json
{
  "name": "Plain language",
  "version": "1.0",
  "tools": [],
  "instructions": "Use short headings and explain unfamiliar terms.",
  "verification": "Check that each section states what the reader should do."
}
```

Each workspace can hold 12 skills and 12 profiles. A skill accepts up to 1,800 characters of instructions and 600 characters of verification guidance. The version is a short label. Up to eight tool names are supported. **Copy preferences** copies the current form to the clipboard, including instructions. Review it before sharing.

## Instructions and attempt history

**Plan → View instructions** names the providers contacted and the project files included. **Agent limits → Project context** caps the selected project text and file list per request. The allowance is measured in serialized characters. It excludes the task brief, model output and provider overhead. Orbit prioritizes explicit attachments, dependencies and reviewer inputs. Optional context can rotate between requests. If a required file cannot fit, reduce scope or raise the allowance on a new assignment.

**Plan → Previous attempts** displays summaries of earlier results, assumptions, checks, files and outstanding findings. Retry and revision actions archive a summary before replanning. The next implementation can see prior findings, while the reviewer receives the current evidence separately. The summary excludes full provider conversations and previous file contents.

**Workspace settings → History** defaults to keeping detailed activity. For new tasks you may clear prompts, messages and older attempts 30, 90 or 365 days after approval. Cleanup happens during a scheduler check. Final plans, summaries, evidence, Git references, artifacts and original reminder text can still contain sensitive information. This setting does not securely erase storage or affect provider-side records. **Review → Storage & history** lets you remove individual completed histories separately.

## Remote Windows from a Mac

This direction is experimental. The host and controller must run the same build. Windows host controls and structured requests have been tested with a disposable Windows account directory and local PowerShell. A physical cross-device SSH test is still pending.

1. On Windows, configure SSH with a verified public host key. Ensure Node.js 24 or later, Git and the signed-in provider CLI are available to the same Windows user over SSH.
2. In Windows Orbit, open **Workspace settings → Host tasks on this PC → Enable or update**. Review the native prompt. This profile keeps its hosted jobs separate from ordinary local runs. The opt-in file is stored under `%LOCALAPPDATA%\Orbit\agent-host-v1.json`. Only one Orbit profile for that Windows account can host at a time.
3. In Mac Orbit, configure the Windows computer in Device settings, verify its SSH fingerprint and add a terminal profile with a specific Windows project folder. Use **Execution computer → Check availability** before assigning work.
4. Keep Windows Orbit open for scheduled starts. Requests use the existing SSH connection. Hosting adds no public listener or Windows service. Disabling hosting prevents new requests and scheduled starts. In-flight work may finish. Its files, release directories and history stay on disk.
5. After updating Orbit, enable the updated host from the same profile. The controller checks the exact runner files and refuses a mismatched release.

## Reading the evidence

The workflow you choose tailors the brief and the checks. **Checks** lists what Orbit can measure locally and flags outstanding work. For data tasks, Orbit checks CSV and TSV column counts and quoting, or parses each JSONL or NDJSON line. Video tasks can check SRT cue timing and text. Writing and research tasks report nonempty Markdown or plain text. These checks cannot establish factual accuracy, playback quality or calculation correctness. Automation briefs ask for dry runs and repeatability without executing scripts.

Under **Acceptance criteria**, the independent reviewer gives a reason for each judgment. “Supported” means the reviewer found evidence in the supplied material. “Unverified” needs human attention. A failed criterion or local check blocks approval until corrected. If a correction returns to a previously failed set of files, Orbit stops early and retains the work. Check the findings, then use **Chat** to send revised instructions. The approval dialog lists outstanding checks before accepting or scheduling another run.

## Remote Mac from Windows

Configure [key-based SSH](setup.md#connect-another-computer) and verify the host fingerprint. SSH must work non-interactively using the agent or default login key. No port forwarding is needed.

On the Mac, install Node.js 24+, Git and your provider CLI. Confirm node --version and codex --version from an SSH session. Sign in to Codex there. The Mac must be awake and the user signed in for scheduled work. Homebrew and ~/.local/bin are included in the remote PATH.

In Orbit, save a Mac terminal profile with its actual Mac folder. If **Assign Agent → Managed** detects a missing or outdated runner, choose **Enable Mac runner**. Verify the destination and fingerprint in the confirmation. Your draft stays open. After setup, click **Analyze task** to review the separate provider authorization.

To set up the runner in advance, choose **Workspace settings → Execution computer**, select the Mac profile and click **Enable or update Mac runner**. Check the host fingerprint and approve installation only on a computer you control.

Orbit stages seven JavaScript files in a private version directory under ~/Library/Application Support/OrbitRunner through pinned SSH. It verifies their hashes and runner version, then registers ~/Library/LaunchAgents/app.orbit.agents.plist. A per-user job checks due schedules every minute. Run records and output directories are on the Mac. A detached task can continue after a disconnect. Reopen Agents to fetch its status. Provider sign-in and approvals still require a person.

A failed service start triggers an attempt to restore the previous LaunchAgent. Orbit retains earlier program versions until removal. Disable stops new connections and scheduling. Remove also removes the known runner programs from each version directory. Finish or cancel jobs first. Neither removes existing outputs, Git worktrees or run records. See the Windows hosting instructions below for the reverse direction.

## Agent limits

In the workspace switcher, open **Workspace settings → Agent limits**. Settings apply when authorizing new tasks. Scheduled repeats retain their authorized settings and start each occurrence with a fresh allowance.

- **Concurrent agents** defaults to two per workspace on each execution computer. Set one to four. A single task can still propose at most two independent edits in parallel. Planning, implementation and review share the same queue. When assignments have different ceilings, the runner respects the lowest one among waiting and active batches. The Mac and local computer have independent queues.
- **Requests per run** defaults to 24 provider turns. Planning, each step, review, corrections, revisions and fallback attempts count. Orbit saves the count before dispatch. Pausing and retrying preserve the count. This measures requests from Orbit, not individual model calls, tokens or dollars. Queue time does not count toward the phase timer.
- **Claude API per run** is optional. The default keeps the existing $2 SDK budget per turn. When enabled, Orbit passes the smaller of $2 or the remaining amount to the SDK. It reserves that amount before dispatch and replaces it with reported usage when available. An interrupted request with unknown cost keeps its reservation. Work that may use the budget runs serially within that task. This is not a guaranteed invoice ceiling. It does not apply to Codex or interactive sessions.

The Agents list shows **Waiting for capacity** when another task has the available slots. Open the task's **Terminal** tab for reported token and cost data. Select a finished subtask on **Plan** to see its summary. If a limit blocks execution, review any partial files and authorize a new run to continue with a different budget. The new run has a separate output folder.

## Finding a run

**Agents** shows all runs in the selected workspace. With two or more runs you can search by title, computer or status. Filter by **Needs attention** for questions, paused or interrupted runs, plan approvals, errors and finished results awaiting review. **Active** includes scheduled work. **Finished** includes approved and cancelled runs. The sidebar dot turns amber when a run needs attention. Filters stay local to the current window and workspace.

## Recovering a task

If you lose the connection, leave the run in **Agents**. Orbit retries status checks automatically and checks sooner when the network returns. Use **Retry now** to check the same run immediately. Reopening Orbit also picks up pending submissions. An active worker can continue while the desktop is closed. A stopped worker is marked **Blocked** when detected. Inspect partial output before retrying.

If a submission reply was lost, Orbit asks the original runner about the same request. It never automatically resends a paid task. **Task not received** means that runner has recorded the request as undelivered and will reject a late copy. You can assign again with fresh authorization or dismiss the entry. The reminder stays in your list. When upgrading, use **Enable or update Mac runner** on the original machine to support recovery of pending submissions.

## Reviewing Git changes

Open **Review** and expand a file to see its numbered changes. Choose **View file** to inspect the complete saved text. Large patches may have partial previews. Inspect the full worktree before approving. Use **Output files** for the isolated folder and editor shortcut. Unrelated staged files, unstaged edits and untracked files outside Git ignore rules block approval. Keep manual work in a separate checkout. Approving does not push changes.

### Previewing HTML

In **Review → Output files**, select a verified HTML file. **Source** shows the original text. **Desktop** (1280 × 820) and **Phone** (390 × 844) render a static first-screen image on the desktop, including for artifacts retrieved over SSH. The preview has no scripting, preload, external resources, image requests or live interactions. Inline CSS can adapt to each width. Pages requiring scripts, images or separate stylesheets may appear incomplete. These views are for inspection, not automatic visual verification. Orbit rechecks the file hash before rendering.

### Parallel writers

When a Git task has two independent writing steps and two slots are available, Orbit creates a temporary worktree and a local `orbit-work/` branch for each writer. Both start from the same task checkpoint, including earlier steps. Steps with overlapping file or directory paths run in separate batches. Providers still receive bounded text context. The runner validates and applies their proposed edits, combines them using a private Git index, then runs verification and independent review on the combined task output.

Open a completed step on **Plan** to find its branch and commit. Orbit removes clean temporary checkouts after the batch. Local specialist branches and commits remain for recovery, including after history deletion. Their history can include earlier task changes. Avoid publishing all branches indiscriminately. The original checkout stays on its current branch. No automatic push or pull request occurs.

### If integration pauses

- **Use fresh folder** leaves unexpected edits untouched and continues from the saved checkpoint in a new worktree. After confirmation, review or remaining steps can still use the authorized budget. Find the prior location in **Review → Preserved folders**.
- **Check again** rechecks the current task folder and saved branch revisions. Use it after saving your edits elsewhere and restoring the expected state. Orbit reuses completed proposals.
- If a specialist branch itself changed, inspect **Checkpoint and branches**. Recover the recorded revision before checking again, or cancel the run. Orbit will not accept a different branch tip or silently discard edits.

### Managing recovery copies

For an approved, cancelled, failed or blocked Git task, open **Review → Storage & history → Manage Git storage**. Each **Remove** action identifies a single local copy and asks for native confirmation. Orbit protects the current task output, the original checkout, locked or changed worktrees, worktrees containing ignored or untracked files, branches checked out elsewhere, and revisions needed for pending integration. Retain any copies you still need. Orbit checks each item again at removal. History deletion is separate and removes your access to these controls for that task. No remote branch is deleted.

### GitHub pull requests

Sign in with the GitHub CLI on the execution computer and configure Git push access. **Create PR** requires an approved change on a single GitHub.com origin. The default branch must contain the starting revision. Review the repository, branch pair, title and revision in the confirmation. Orbit persists the local commit ID before pushing, checks the remote branch and looks up existing PRs on retry.

After a lost reply, use **Check status** to query GitHub without publishing again. **Retry PR** checks the recorded revision and reuses a matching existing PR. If the remote branch or reviewed files changed, inspect them before starting another task. **Merge PR** is a separate confirmation tied to the reviewed head. GitHub can queue a request. Orbit only shows **Merged** after checking GitHub. If delivery is uncertain, check the PR on GitHub before taking further action. No merge is automatically retried.

## Claude and billing

For automated tasks, choose **Managed** and select **Codex** under **Run with**. Leave **Second provider** off to keep automation on Codex alone.

To reuse a terminal instead of creating a dedicated tab, choose **Assign Agent → Managed → Run with → Claude Code · handoff**. Select the terminal profile and choose **Review brief**. Inspect the instructions and references. **Back** preserves your draft. Orbit includes file paths and URLs as references and does not fetch them. No provider check, runner installation, API key or automated job is required for this path.

- In an open shell or Claude Code terminal, **Copy brief** copies the text and brings that terminal forward. Make sure Claude Code is ready before pasting. In a normal shell, start Claude Code first.
- On an idle, configured profile, **Copy & open Claude** also requests a Claude Code launch through the usual confirmation. With Codex running in the chosen profile, **Copy brief** leaves Codex undisturbed. Switch to a Claude Code prompt yourself.
- Paste and send the brief yourself. The terminal uses the authentication configured in Claude Code. Orbit does not send terminal input, schedule follow-ups or check off the reminder. Review the result before marking the task done.

**Claude API · metered** is a separate automated option. If it is unavailable, **Use Claude Code** opens the interactive review with the existing draft. Switching is always explicit.

Managed Claude needs the official @anthropic-ai/claude-agent-sdk installed under the runner directory and ANTHROPIC_API_KEY configured on the execution computer. The variable must be available to the runner process. Do not paste a key into Orbit, a task or a tracked file. A shell-only variable may be absent in GUI, SSH and LaunchAgent environments. The app never provisions a provider secret. A subscription login alone does not enable managed Claude.

Mixed-provider review, implementation and capacity fallback require explicit opt-in. Escalating permissions and unrecognized provider requests stop instead of auto-approving. Every proposal and correction can consume credits. The Claude SDK adapter sets a per-call maximum of USD 2. You can also set the optional run budget under Agent limits. Token reports and reported API costs only appear when supplied. The Codex adapter does not estimate costs.

## Data and output

- Workspaces share the device SSH settings. Each has its own terminal profiles, layout, tasks and instructions. Switching leaves running terminals alive.
- The original JSON files remain canonical for reminders and terminal restoration. Pre-migration backups are in pre-agents. SQLite stores workspace bindings and run links in orbit.sqlite, with job state on the execution machine under runner/runs.sqlite or OrbitRunner/runs.sqlite.
- Files and databases are local plain text. Protect the OS account and backups. Delete finished history from Agents or Review. This retains output files. Clear saved memory in workspace settings. Global memory applies to all workspaces. Skills require per-task activation.
- Analysis selects up to 18 small text files using filenames and the request. You can prioritize project-relative paths under Attach context. URLs are reference text only. Exclusion rules reduce exposure but cannot identify every secret.
- Git-backed software tasks use a separate detached worktree from HEAD. Other workflows use a separate folder. This version applies exact text edits. It does not run arbitrary shell scripts, project builds, audio/video renderers or UI tools on behalf of an agent. Read-only reports may have no changed files.
- Before publication, verify the repository, intended default base branch, commit and diff. An approved GitHub task can use the installed GitHub CLI and Git credentials on the execution computer to explicitly commit, push and create a PR. Merge is separate, checks the PR head commit and requires repository permissions. No bypass of branch protection is requested.
- Daily, weekly and monthly schedules use the originating timezone. Acceptance creates the next occurrence, skipping elapsed intervals. Dependencies wait for a prior run to be accepted on the same computer. By default a missed start runs once at the next scheduler tick. Local scheduling requires the desktop to be running. Check active schedules before deleting a reminder. Cancelling a run is separate from removing its checklist item.

## Current validation boundary

This is a development build. Windows fixture tests cover the full UI → IPC → detached worker → independent review → acceptance path. The fake provider is confined to tests. Live credentials, Mac installation and reconnection, API billing and external GitHub operations require separate validation. Use a disposable project before relying on the runner. The complete rollout gates are in [PLAN.md](../PLAN.md).

Run `npm run test:continuity` to exercise profiles, skills, scheduling, memory and history. After a native build, run `npm run test:packaged` to compare the application archive to source and run all five isolated Electron fixtures against it. An explicit app.asar path can be supplied with `npm run test:packaged -- path/to/app.asar`. An interrupted approval test intentionally reports a missing runner reply. Run npm run test:preview for script isolation, responsive rendering and stale artifact refusal. Blocked-resource warnings and the changed-artifact error are expected during this test. Run npm run test:activity for the search and keyboard-focus fixture. Run npm test for the offline suite and npm run test:agents-ui for the Electron fixture. Run npm run test:recovery to exercise a dropped submission response, desktop exit during parallel Git execution, a deliberate conflict, fresh-folder recovery, consolidated diff inspection and approval after restart. This test requires a local Git executable. The intentional disconnects log “Fixture disconnected” in Electron. Look for the final PASS messages and a zero exit code. UI tests use temporary profiles and synthetic data. GitHub tests use simulated remote responses and disposable local Git repositories. See [Codex App Server](https://developers.openai.com/codex/app-server/) and the [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview) for provider setup.

