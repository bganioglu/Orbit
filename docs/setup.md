# Set up Orbit

[Back to Orbit](../README.md) · [Install a release](#install-a-release) · [Source setup](#run-from-source) · [SSH](#connect-another-computer) · [Restoration](#what-gets-restored) · [Troubleshooting](#troubleshooting)

## Install a release

1. Go to [Orbit releases](https://github.com/bganioglu/Orbit/releases/latest). Download the installer or disk image for your computer. The source archives are for development.
2. **Windows x64** — Open `Orbit-Windows-x64-Setup.exe`. The installer adds Orbit to your user account and the Start menu. Select the optional desktop shortcut if you want one.
3. **macOS** — Open **Apple menu → About This Mac**. Choose `Orbit-macOS-arm64.dmg` for Apple silicon or `Orbit-macOS-x64.dmg` for Intel. Open the disk image, drag Orbit to Applications, then eject the disk image.
4. Open Orbit, choose **Open terminal** and review the starting folder. Add a second terminal with **+** and choose **Layout** to split the window.

Only install Orbit on the computer showing the dashboard. The remote computer needs SSH and the tools you want to use there.

### Signing and updates

Orbit is distributed without a verified publisher certificate. The Windows installer is unsigned. The Mac apps are ad hoc signed and have not been notarized by Apple. Your OS may warn or prevent launch. If you cannot verify the download, stop and use the source instructions below or wait for a publisher-signed release. Keep system protection enabled. See [Apple’s app safety guidance](https://support.apple.com/en-us/102445) and [Microsoft’s SmartScreen overview](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation).

For an optional integrity check, compare the download's SHA-256 digest with the matching entry in `SHA256SUMS.txt` on the same release. A matching checksum verifies the file bytes, not the publisher’s identity. In PowerShell use `Get-FileHash -Algorithm SHA256 <file>`. On Mac use `shasum -a 256 <file>`. Replace `<file>` with the path to the download.

For updates, save any local work and choose **Quit Orbit** from the tray or menu bar before installing the newer version. Merely closing the window may leave Orbit running.

## Run from source

These steps are for development or building locally. Skip them if you installed a release.

1. Install [Node.js 24](https://nodejs.org/) with npm and [Git](https://git-scm.com/downloads). Open a new PowerShell window on Windows or Terminal on macOS. Run `node --version` and `npm --version` to check the installation.
2. Download and run Orbit from source.

   ```sh
   git clone https://github.com/bganioglu/Orbit.git
   cd Orbit
   npm ci
   npm start
   ```

3. Click **Open terminal**. Check the folder before you approve the launch. You should see Windows PowerShell or macOS zsh. Run `pwd` to check the current folder.
4. Select **+** to create another terminal. Give it a name, select the local device and choose a folder with **Browse**. An empty folder field uses your home directory. Save, then open the terminal.
5. Select **Layout** or drag a tab into the workspace. Choose a layout and click the pane where you want the selected tab. Press Escape to cancel.

For subsequent launches use `npm start` from the Orbit directory, or build a desktop app below. You do not need to repeat the installation every time.

### Arrange your workspace

Orbit remembers sidebar width and a separate split ratio for each preset. Drag a divider to resize, double-click it to reset, or focus it with Tab and use the arrow keys. Enter resets the focused divider. In a four-pane grid, drag the top and bottom dividers independently or hold Shift to align them. The layout limits each divider to keep the neighboring terminal visible.

Drag a pane by its header and release over another pane to swap them without restarting either process. Press Escape to cancel. Drag a tab horizontally to reorder it. Drag it into the workspace to open the layout picker.

When a background terminal emits a bell, an amber indicator and a count appear. Click the bell or press Ctrl+Shift+J (Command+Shift+J on Mac) to visit the next alert. This depends on the program emitting a terminal bell. Orbit does not inspect command output to infer task completion.

### Build a desktop app

Run `ssh -V` to check that the system OpenSSH client is available for the offline configuration tests. The build also needs network access for the npm audit.

- **Windows** — Run `npm run package`. Open `Orbit.exe` inside the generated folder under `build/`. Move the entire folder together if needed. Create a shortcut to the executable.
- **macOS** — Run `zsh Build-Mac.command` from the repository root. The script installs dependencies, checks the build and reveals the resulting app in Finder. Run this on a Mac.

These local builds do not include a verified publisher signature.

## Connect another computer

Orbit currently supports one local device and one remote computer of the other platform. The remote computer must be awake, reachable and running an SSH server. Use a trusted local network or private VPN. No router port forwarding is needed.

### 1. Prepare the remote computer

**Remote Mac** — Open **System Settings → General → Sharing → Remote Login**. Restrict access to the account you intend to use. Leave full disk access off unless you have reviewed the need for it. Note the account name and hostname or IP address. [Apple Remote Login guide](https://support.apple.com/en-us/guide/mac-help/mchlp1066/mac)

**Remote Windows PC** — Follow [Microsoft’s OpenSSH Server guide](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_install_firstuse) to install and start the server. Orbit expects Windows PowerShell to be available. If Windows only runs the Orbit window, it needs the SSH client only.

### 2. Authorize the client

The **login public key** identifies your account to the remote computer. The **host public key** identifies the remote computer to Orbit. Never copy a private key into Orbit.

On the computer running Orbit, use an existing default OpenSSH login key or an SSH agent. If you need a new key, run `ssh-keygen -t ed25519` and choose a passphrase. Do not overwrite an existing key. Transfer only the public file, typically `~/.ssh/id_ed25519.pub`, through a trusted channel.

- **On a remote Mac**, sign in as the intended user. Run the commands below. In the editor, append the client public key as one new line, keeping existing entries. Save with Control+O, Enter, then exit with Control+X.

  ```sh
  mkdir -p ~/.ssh
  chmod 700 ~/.ssh
  touch ~/.ssh/authorized_keys
  chmod 600 ~/.ssh/authorized_keys
  nano ~/.ssh/authorized_keys
  ```

- **On a remote Windows PC**, follow [Microsoft’s key management instructions](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement). Administrator accounts use a different authorized keys file by default.

### 3. Verify the remote host

Run the appropriate pair of commands **on the remote computer itself**. The first prints the public host key. The second prints its fingerprint.

**macOS**

```sh
cat /etc/ssh/ssh_host_ed25519_key.pub
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

**Windows PowerShell**

```powershell
Get-Content "$env:ProgramData\ssh\ssh_host_ed25519_key.pub"
ssh-keygen -lf "$env:ProgramData\ssh\ssh_host_ed25519_key.pub"
```

If the file is missing, check that the SSH server has been enabled and initialized. Verify its host key with the machine administrator before proceeding.

### 4. Open the remote terminal

**Returning after an update?** Orbit stores the destination and pinned public host key in your local profile. Compatible updates using that profile keep both settings. A separate preview, a different OS user or a custom data folder can start empty.

When both fields are empty, **Device settings → Use saved connection** offers valid pairs from other standard Orbit profiles on this computer. Choose the saved destination, compare the fingerprint with the remote computer and click **Save**. If it has changed, cancel and verify the change with the computer owner. This copies only the destination and public host key. No private keys, terminal sessions or launch permissions transfer. Custom data folders remain isolated.

For first-time setup, follow these steps.

1. In Orbit, open **Device settings**. Enter a destination such as `user@computer.local` or `user@IPv4-address`. Omit the `ssh` prefix.
2. Paste the entire public host key line beginning with `ssh-ed25519` and save.
3. Choose **+**, select the remote device and leave the folder blank for the first test. Save and click **Open terminal**.
4. Compare the full SHA256 fingerprint in the confirmation dialog with the remote computer’s fingerprint. Cancel if they differ.
5. Connect and run `hostname` and `pwd`. Once you recognize the remote machine, use **Configure terminal** to choose its project folder. Restart the terminal for changes to take effect.

Orbit uses the system OpenSSH client on port 22 with public-key authentication and strict host-key checking. It ignores SSH config aliases and disables forwarding. These choices apply to Orbit’s connections. Server-wide access is managed separately.

## What gets restored

Keep the restore checkbox selected in the launch confirmation. Existing users upgrading to 1.3 must approve each launch once. Changing the target folder, host, key or relevant connection settings requires a new approval.

| Event | Result |
| --- | --- |
| Hide a tab | The session keeps running. Find it in the sidebar or with Ctrl+K or ⌘K. |
| Close the window with active sessions | Orbit stays in the tray or menu bar with the same processes. |
| Quit Orbit and reopen it | Saved layouts return. Approved ordinary shells open fresh in their configured folders. |
| Lose an SSH connection | Approved sessions retry with increasing delays, up to a minute between attempts. Authentication and host-key errors pause retries. |
| Stop a session or exit its shell | Orbit removes that launch from automatic startup. A detached tmux session may still be running remotely. |
| Restart the remote computer | Live processes end, including tmux. Orbit can reconnect when the computer returns. |

In **Device settings**, turning off restoration forgets all approved launches. It leaves running terminals open. Orbit never replays typed commands.

### Optional integrations

- **tmux** — Orbit uses tmux on remote Macs when available. If you use Homebrew, run `brew install tmux` on the Mac before launching a new session. Otherwise Orbit can open ordinary SSH shells. To end a tmux shell, run `exit` inside it. Disconnecting alone may leave it running.
- **Claude Code** — Enable the shortcut in **Configure terminal** if the CLI is installed on the target machine. Launch with the button so Orbit can remember the conversation ID. Recovery depends on [Claude Code session support](https://code.claude.com/docs/en/cli-reference) and a saved conversation. This does not resume an interrupted command or track tools started manually inside a shell.

## Sidebar reminders

1. Click **+** next to **TODO**, type a reminder and press Enter. Click the circle to complete it. Expand the completed list to reopen it.
2. Select a reminder and click the info icon to edit it. A date alone labels the task. Add a time for an alert in local time. Orbit checks for overdue reminders when you reopen it. Desktop alerts depend on system notification settings and may display task titles.
3. Use the gear to choose a single list, weekdays, time horizons, priority, progress, life and work, or your own categories. You can rename, reorder, add and remove categories. Changing presets replaces your category configuration and keeps the tasks.
4. Weekdays and time horizons group dated tasks automatically. Choose a category manually to keep a task in that group.

Orbit stores reminders in a local plain-text `reminders.json` file in its per-user data folder. They stay on the computer running Orbit, including when you work in an SSH tab.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| PowerShell blocks the npm script | Use `npm.cmd ci` and `npm.cmd start`. |
| Connection times out | Confirm the remote computer is awake, the address is current and both devices can reach each other. Check guest Wi-Fi isolation. |
| Permission denied (publickey) | Verify the username and authorized login key. Automatic retries cannot ask for a passphrase. Use **Reconnect** or load the key into your system SSH agent. |
| Host identity check fails | Stop and verify the fingerprint directly on the remote computer before changing the saved key. |
| macOS reports EPERM in a project | Run `pwd` and `ls -la` in the remote shell. Try an accessible folder under `~/Projects` and review macOS privacy permissions. |
| The old window returns after an update | Save your work and choose **Quit Orbit** in the tray or menu bar before opening the new version. |
| A tool cannot be found | Open the shell on the target machine and verify the tool is installed there. The local Claude shortcut checks `~/.local/bin` and common macOS install paths. |

## Privacy

Orbit saves paths, public host keys, session IDs, restore choices and layouts in the per-user Electron data directory. It does not intentionally store terminal transcripts or SSH passphrases. Commands run with your account’s permissions. Shells and other tools may maintain their own history and use the network. Remove personal information from logs and screenshots before opening an issue.
