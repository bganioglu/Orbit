# Orbit

**One window for local and remote terminals on Windows and macOS.**

Run a development server, watch tests and work on another machine without juggling windows. Start with one local shell. Add tabs as you go, then drag them into a split view when you need to see more than one at a time.

[Setup guide](docs/setup.md) · [First SSH connection](#first-ssh-connection) · [Troubleshooting](docs/setup.md#troubleshooting)

![Orbit with a web app on the left and API and test terminals stacked on the right](docs/workspace.png)
*The Orbit interface with sample terminal output.*

## Agent workspace alpha

The development version opens with separate local data. You can keep using the stable release alongside it. Select a TODO and choose **Assign Agent**. **Terminal** opens a new Claude Code or Codex tab in the selected project. Review the brief, then copy and paste it at the agent prompt. Click the linked TODO to return to the tab. For automatic planning, verification and review, switch to **Managed**. Managed runs can send project text to your selected provider and consume credits.

[Alpha setup, limitations and privacy](docs/agents.md) · [Engineering plan and test status](PLAN.md)

## Download Orbit

Choose your computer below. The downloads include the runtime. No Git, Node.js or terminal commands are needed.

| Computer | Download | Install |
| --- | --- | --- |
| Windows x64 | [Windows installer](https://github.com/bganioglu/Orbit/releases/latest/download/Orbit-Windows-x64-Setup.exe) | Run the installer, then open Orbit from Start. |
| Mac with Apple silicon | [Apple silicon disk image](https://github.com/bganioglu/Orbit/releases/latest/download/Orbit-macOS-arm64.dmg) | Open the DMG and drag Orbit to Applications. |
| Mac with Intel processor | [Intel disk image](https://github.com/bganioglu/Orbit/releases/latest/download/Orbit-macOS-x64.dmg) | Open the DMG and drag Orbit to Applications. |

On a Mac, check **Apple menu → About This Mac**. Choose Apple silicon if you see **Chip** and Intel if you see **Processor**.

**Signing status** — The Windows installer is unsigned. The Mac apps have local ad hoc signatures and are not Apple-notarized. Windows or macOS may warn or block launch. Review the [installation notes](docs/setup.md#install-a-release) and [release checksums](https://github.com/bganioglu/Orbit/releases/latest/download/SHA256SUMS.txt).

## First SSH connection

SSH lets you type in Orbit on one computer and run commands on another. **Skip this section for local terminals.** Install Orbit only on the computer where you want the window. The other computer needs to be awake with SSH enabled. It can run without an open terminal window.

Start with both computers on the same trusted network. Wi-Fi and Ethernet can work together. Orbit uses port 22. Leave router port forwarding off.

You’ll copy two different lines that both start with `ssh-ed25519`. Here’s where each goes.

| Public key | Copy from | Put it in |
| --- | --- | --- |
| Login key · `id_ed25519.pub` | Computer running Orbit | Remote account’s authorized keys |
| Host key · `ssh_host_ed25519_key.pub` | Remote computer | Orbit → Device settings |

**Only share files ending in `.pub`.** Keep the private key and its passphrase on the computer running Orbit. Transfer public keys using a trusted method, such as a USB drive.

### 1. Choose your direction

Expand **one** walkthrough. Run each command on the computer named above it, then continue to step 2.

<details>
<summary><strong>I use Orbit on Windows and want a Mac terminal</strong></summary>

**Windows · PowerShell** — Check for a login key.

```powershell
Test-Path "$HOME\.ssh\id_ed25519.pub"
```

If you see `False`, run `ssh-keygen -t ed25519`. Press Enter for the default location and choose a passphrase. If asked to overwrite a key, answer **no**. If you see `True`, reuse your existing key.

```powershell
Get-Content "$HOME\.ssh\id_ed25519.pub"
```

Copy the whole output line to the Mac. If Windows cannot find `ssh-keygen`, install **OpenSSH Client** from Windows Optional Features and reopen PowerShell.

**Mac · System Settings → General → Sharing** — Turn on [Remote Login](https://support.apple.com/guide/mac-help/mchlp1066/mac). Click the info button, choose **Only these users** and add your account. Note the login address shown there. If it says `ssh alex@studio.local`, use just `alex@studio.local` in Orbit.

**Mac · Terminal** — Sign in as that user and run these lines.

```sh
mkdir -p ~/.ssh
chmod 700 ~/.ssh
touch ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
nano ~/.ssh/authorized_keys
```

Paste the Windows login key on a new line at the end. Keep any existing lines. Press **Control+O**, **Enter**, then **Control+X** to save and exit.

Still on the Mac, get its **host key** and **fingerprint**. Keep both results visible for step 3.

```sh
cat /etc/ssh/ssh_host_ed25519_key.pub
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

If the file is missing, confirm Remote Login is on. Run `ssh-keyscan -t ed25519 localhost` on the Mac to trigger the first local SSH connection, then retry the two commands above. Use the key from the file. If it’s still missing, stop and check the [SSH setup guide](docs/setup.md#connect-another-computer).

</details>

<details>
<summary><strong>I use Orbit on a Mac and want a Windows terminal</strong></summary>

**Mac · Terminal** — Check for a login key.

```sh
cat ~/.ssh/id_ed25519.pub
```

If the file is missing, run `ssh-keygen -t ed25519`. Press Enter for the default location, choose a passphrase and repeat the `cat` command. Never overwrite an existing key. Copy the entire public key line to Windows.

**Windows · Settings** — Search for **Optional features** and install [OpenSSH Server](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_install_firstuse) if needed. Open **PowerShell as administrator** and run these commands to start SSH now and after restarts.

```powershell
Start-Service sshd
Set-Service -Name sshd -StartupType Automatic
```

**Windows · regular PowerShell** — Sign in as the account you want to use remotely. Run `$env:USERNAME` for the username and `ipconfig` for the IPv4 address of the active Wi-Fi or Ethernet adapter. Combine them like `alex@192.168.1.20`.

For a **standard local account**, run these commands. Administrators should skip this block. In Notepad, create the file if prompted, append the Mac login key on its own line, then save and close. Keep the filename `authorized_keys` without a `.txt` extension.

```powershell
New-Item -ItemType Directory -Force "$HOME\.ssh" | Out-Null
if (!(Test-Path "$HOME\.ssh\authorized_keys")) { New-Item -ItemType File "$HOME\.ssh\authorized_keys" }
notepad.exe "$HOME\.ssh\authorized_keys"
```

For an **administrator account**, Windows uses `C:\ProgramData\ssh\administrators_authorized_keys` by default. Follow [Microsoft’s administrator key instructions](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement) for the file permissions.

Still on Windows, get its **host key** and **fingerprint**. Keep both results visible for step 3.

```powershell
Get-Content "$env:ProgramData\ssh\ssh_host_ed25519_key.pub"
ssh-keygen -lf "$env:ProgramData\ssh\ssh_host_ed25519_key.pub"
```

</details>

### 2. Prepare your login key for reconnects

Skip to step 3 if your key has no passphrase. Otherwise, load it into the SSH agent on the computer running Orbit so automatic retries can use it. Enter the passphrase when prompted.

- **Mac** — Run `ssh-add ~/.ssh/id_ed25519` in Terminal.
- **Windows** — In administrator PowerShell, run `Set-Service ssh-agent -StartupType Automatic`, then `Start-Service ssh-agent`. In your regular PowerShell, run `ssh-add "$HOME\.ssh\id_ed25519"`. See [Microsoft’s SSH agent guide](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement).

### 3. Connect in Orbit

1. Open **Device settings** at the bottom of the sidebar. Enter the remote account and address in **SSH destination**. Use `username@hostname` or `username@IPv4` without the word `ssh`. Orbit ignores SSH config aliases.
2. In **ED25519 public host key**, paste the entire `ssh-ed25519` line from the remote computer’s host key file. Save.
3. Choose **New terminal**, give it a name and select the remote **Device**. Leave **Project folder** blank for now. Save and click **Open terminal**.
4. Compare Orbit’s **SHA256** fingerprint with the one printed on the remote computer. **Cancel if they differ.** If they match, click **Connect**.
5. Run `hostname` and `whoami`. Seeing the remote computer’s name and account confirms you’re connected.

Keep **Restore approved sessions and reconnect** enabled. On a remote Mac, optional [tmux session persistence](docs/setup.md#what-gets-restored) can keep a shell running while Orbit is closed.

**Stuck?** A timeout usually means the remote computer is asleep or unreachable. For `Permission denied (publickey)`, check the username and the login key saved for that account. Orbit requires key-based login. [More troubleshooting](docs/setup.md#troubleshooting)

## Build from source

Install [Node.js 24](https://nodejs.org/) with npm and [Git](https://git-scm.com/downloads). In PowerShell or Terminal, run the following commands.

```sh
git clone https://github.com/bganioglu/Orbit.git
cd Orbit
npm ci
npm start
```

Choose **Open terminal** and confirm the starting folder. Local shells work without an Orbit account, SSH or a hosted service. Orbit launches its own sessions and cannot import terminals already running in another app.

## Working in Orbit

| Action | Windows | macOS |
| --- | --- | --- |
| Copy selected terminal text | Ctrl+C or Ctrl+Shift+C | ⌘C |
| Paste text and confirm | Ctrl+V, Ctrl+Shift+V or Shift+Insert | ⌘V |
| Add a terminal | Ctrl+T | ⌘T |
| Find a terminal by name, folder or device | Ctrl+K | ⌘K |
| Switch to a numbered tab | Ctrl+1–9 | ⌘1–9 |
| Focus the pane in a direction | Ctrl+Alt+Arrow | ⌘⌥Arrow |
| Return from tmux copy mode | Ctrl+Shift+End | ⌘⇧End |
| Minimize the focused pane | Ctrl+Shift+M | ⌘⇧M |
| Zoom a pane or restore the split | Ctrl+Shift+Enter | ⌘⇧Enter |
| Jump to the next terminal bell | Ctrl+Shift+J | ⌘⇧J |
| Hide a tab when another profile exists | Ctrl+W | ⌘W |

- **Split the workspace.** Add a second terminal and drag a tab onto the workspace. Hover over a layout, then drop on a highlighted tile. Twelve layouts fit up to nine terminals. Larger grids appear as you add profiles. With more than four tabs, use the down arrow to find a terminal. The active pane has a tinted header. Drag where panes meet to resize them.
- **Resize.** Drag the shared edge between terminals or the edge of the sidebar. Double-click to reset it. In the four-pane grid, hold Shift to resize both rows together.
- **Swap panes.** Drag a pane by its header and release over another pane. The highlighted pane trades places with it. Hold Alt (Option on Mac) to drag from inside the terminal instead. Drag tabs left or right to reorder them.
- **Change the layout while dragging.** Move the pane up to the squares that appear in the tab strip. Hover over a layout and drop onto a tile. Press Escape to cancel.
- **Minimize a terminal.** Click the minus in a pane header. The other panes expand, and the session keeps running. Click the tab marked with a minus to bring the pane back. If all panes are minimized, you can also click Restore in the center of the workspace.
- **Focus a pane.** Double-click its header. Double-click again to return to the split.
- **Keep sessions running.** Close the window and reopen it from the tray or menu bar. Use **Quit Orbit** to exit the app.
- **Pick up later.** Keep the restore checkbox selected when launching a session. Orbit remembers the layout and retries dropped SSH connections. Ordinary shells start fresh after quitting. [See what survives a restart](docs/setup.md#what-gets-restored).

- **Copy and paste.** Select text and copy, or right-click inside the terminal for Copy, Paste and Select All. If tmux or another application captures your mouse, hold Shift while selecting. With no selection, Ctrl+C still interrupts the command. Orbit confirms each paste and accepts plain text up to 65,536 characters. If paste is disabled, open Device settings and change Terminal paste to Ask every time.

### When the arrow keys move a block

Scrolling up or dragging inside a tmux terminal can put it in [copy mode](https://github.com/tmux/tmux/wiki/Getting-Started#copy-and-paste). The arrow keys move a cursor through history while the program continues running.

Choose **Back to live** in the affected pane, right-click and select **Back to live terminal**, or use the shortcut above. If you can see tmux’s scrollback counter, the default **q** binding also exits copy mode. Hold **Shift** while selecting terminal text to bypass tmux mouse handling.

Orbit checks the active Mac session’s mode after scrolling or rearranging panels. Remote checks use the existing pinned SSH destination and require noninteractive SSH authentication. Orbit reads only the mode. The recovery action exits copy mode in that session without typing into the running program or changing global tmux settings.

### Usage meters

Next to the running count, Claude and Codex show the percentage **used** in the first reported window for the active terminal’s computer. Click either meter to see other windows, reset times and Refresh. A dash means no current reading. Remote checks use the saved SSH pin and require Node.js. They work without installing the agent runner.

Codex uses [App Server](https://developers.openai.com/codex/app-server/) with the signed-in CLI. For Claude subscriptions, click **Claude → Enable Claude meter** on the intended computer. Review the prompt before allowing Orbit to configure the [Claude Code status line](https://code.claude.com/docs/en/statusline). Start a fresh Claude session when convenient. After Claude reports usage, the meter updates on the next refresh. See [setup and privacy](docs/agents.md#provider-usage) for details.

## Sidebar reminders

Use **+** beside **TODO** to add a reminder. Select a task and click its info button to set a date, time or category. The gear opens category settings, including weekday and time horizon presets. Reminders stay on this computer. Keep Orbit running for timed alerts.

## Development

Orbit uses Electron, xterm.js and node-pty. Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm test` | Check workspace validation, launch commands and recovery behavior. Requires the system OpenSSH client. |
| `npm run audit` | Check dependencies for known security advisories. |
| `npm run package` | Test, audit and build an unsigned app for the current OS under `build/`. |

The release workflow checks Windows and Mac startup on native runners. Cross-built Apple silicon images receive architecture, signature and disk-image checks. SSH recovery tests use simulated connections. See the [setup guide](docs/setup.md) for platform requirements and limitations.

## License

[ISC](LICENSE)
