# Orbit

**One window for local and remote terminals on Windows and macOS.**

Run a development server, watch tests and work on another machine without juggling windows. Start with one local shell. Add tabs as you go, then drag them into a split view when you need to see more than one at a time.

[Setup guide](docs/setup.md) · [Connect another computer](docs/setup.md#connect-another-computer) · [Troubleshooting](docs/setup.md#troubleshooting)

![Orbit with a web app on the left and API and test terminals stacked on the right](docs/workspace.png)
*The Orbit interface with sample terminal output.*

## Quick start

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
| Hide a tab when another profile exists | Ctrl+W | ⌘W |

- **Split the workspace.** Add a second terminal, drag a tab onto the workspace and choose a pane. Seven layouts fit up to four terminals.
- **Focus a pane.** Double-click its header. Double-click again to return to the split.
- **Keep sessions running.** Close the window and reopen it from the tray or menu bar. Use **Quit Orbit** to exit the app.
- **Pick up later.** Keep the restore checkbox selected when launching a session. Orbit remembers the layout and retries dropped SSH connections. Ordinary shells start fresh after quitting. [See what survives a restart](docs/setup.md#what-gets-restored).

## Development

Orbit uses Electron, xterm.js and node-pty. Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm test` | Check workspace validation, launch commands and recovery behavior. Requires the system OpenSSH client. |
| `npm run audit` | Check dependencies for known security advisories. |
| `npm run package` | Test, audit and build an unsigned app for the current OS under `build/`. |

The Windows app has been tested locally. The macOS build and live cross-device recovery still need broader testing. See the [setup guide](docs/setup.md) for platform requirements and limitations.

## License

[ISC](LICENSE)
