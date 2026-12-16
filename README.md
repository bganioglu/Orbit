# Orbit

**One window for local and remote terminals on Windows and macOS.**

Run a development server, watch tests and work on another machine without juggling windows. Start with one local shell. Add tabs as you go, then drag them into a split view when you need to see more than one at a time.

[Setup guide](docs/setup.md) · [Connect another computer](docs/setup.md#connect-another-computer) · [Troubleshooting](docs/setup.md#troubleshooting)

![Orbit with a web app on the left and API and test terminals stacked on the right](docs/workspace.png)
*The Orbit interface with sample terminal output.*

## Download Orbit

Choose your computer below. The downloads include the runtime. No Git, Node.js or terminal commands are needed.

| Computer | Download | Install |
| --- | --- | --- |
| Windows x64 | [Windows installer](https://github.com/bganioglu/Orbit/releases/latest/download/Orbit-Windows-x64-Setup.exe) | Run the installer, then open Orbit from Start. |
| Mac with Apple silicon | [Apple silicon disk image](https://github.com/bganioglu/Orbit/releases/latest/download/Orbit-macOS-arm64.dmg) | Open the DMG and drag Orbit to Applications. |
| Mac with Intel processor | [Intel disk image](https://github.com/bganioglu/Orbit/releases/latest/download/Orbit-macOS-x64.dmg) | Open the DMG and drag Orbit to Applications. |

On a Mac, check **Apple menu → About This Mac**. Choose Apple silicon if you see **Chip** and Intel if you see **Processor**.

**Signing status** — The Windows installer is unsigned. The Mac apps have local ad hoc signatures and are not Apple-notarized. Windows or macOS may warn or block launch. Review the [installation notes](docs/setup.md#install-a-release) and [release checksums](https://github.com/bganioglu/Orbit/releases/latest/download/SHA256SUMS.txt).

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
| Add a terminal | Ctrl+T | ⌘T |
| Find a terminal by name, folder or device | Ctrl+K | ⌘K |
| Switch to a numbered tab | Ctrl+1–9 | ⌘1–9 |
| Focus the pane in a direction | Ctrl+Alt+Arrow | ⌘⌥Arrow |
| Zoom a pane or restore the split | Ctrl+Shift+Enter | ⌘⇧Enter |
| Jump to the next terminal bell | Ctrl+Shift+J | ⌘⇧J |
| Hide a tab when another profile exists | Ctrl+W | ⌘W |

- **Split the workspace.** Add a second terminal, drag a tab onto the workspace and choose a pane. Seven layouts fit up to four terminals.
- **Resize.** Drag a divider or the sidebar edge. Double-click to reset it. In the four-pane grid, hold Shift to move both vertical dividers together.
- **Rearrange.** Drag a pane header onto another pane to swap their positions. Drag tabs left or right to reorder them.
- **Focus a pane.** Double-click its header. Double-click again to return to the split.
- **Keep sessions running.** Close the window and reopen it from the tray or menu bar. Use **Quit Orbit** to exit the app.
- **Pick up later.** Keep the restore checkbox selected when launching a session. Orbit remembers the layout and retries dropped SSH connections. Ordinary shells start fresh after quitting. [See what survives a restart](docs/setup.md#what-gets-restored).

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
