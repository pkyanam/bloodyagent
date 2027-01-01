# How it fits together: design

Status: design for the next release. See also [computers](computers.md) and [tools](tools.md).

## One binary, one core, many windows

`bloody` is the whole product without a screen. The Mac app is a face on it.

```
 bloodyagent.app                     Terminal          Another agent
 window · notch · secure forms       bloody …          bloody mcp serve
        └──────────────┬────────────────┴──────────────────┘
                 private local socket
                       │
                 bloody core  (one per workspace)
   journal · turns · permissions · leases · secrets · tools · routines
        │              │               │               │
   models          MCP, Monid     Boat computers    bloody node
                                                    (your other machines)
        │
   bagdesktop · bagvoice · Hex     helpers with Mac permissions, started only when needed
```

- **Cryptography comes from the operating system.** Blood's own `std.crypto` and TLS are marked unaudited and not for production by their authors, so we do not use them for anything that protects a person. Algorithms and dates: [cryptography](cryptography.md).
- **One file, four roles:** `bloody <command>`, `bloody core`, `bloody node`, `bloody mcp serve`. The app carries the same file inside it. The command in `~/.local/bin` is a link to that copy when the app is installed, so versions cannot drift. On Linux it is the download.
- **The core is the only writer.** It owns the journal, runs turns, holds connections and timers. Everything else asks it. This ends duplicate work, file locks between processes, and polling.
- **It starts by itself** when the app or a command needs it, and stops when nothing is open, running or scheduled. Keeping it running after the app closes, or after a restart, is a setting that is off until chosen.
- **The socket** is in the workspace folder, readable only by its owner. The core checks the caller's user id. Messages are versioned JSON lines with requests, results and a stream of events. Old clients get a clear answer, not a guess.
- **If the core dies,** it restarts, replays the journal, drops leases past their time, and marks unfinished work as unknown. It never repeats a side effect it is unsure about.
- **Without the app,** every command works the same. With an older workspace, the first start upgrades the journal and keeps a copy.

## Proving it is you

A bot that can run commands on this Mac, or move its mouse, could type `bloody access full` or click Approve. So being local is not proof of a person.

- Raising power needs the system: **Touch ID or the login password**, shown by macOS itself. That covers full access, limits, pairing, policy, adding a server that runs on the Mac, and showing a saved secret.
- Everyday approvals are clicks in our window. The Mac driver **refuses to send input to bloodyagent, to System Settings privacy pages, or to any password or Touch ID panel.** Events made by software are recognised and ignored by approval buttons and secure forms.
- Commands a bot runs carry a mark from the core and cannot call the settings above, even by starting another process. Where the system cannot guarantee that, the Touch ID step does.
- On Linux: run bots as another user. Raising commands want a typed yes at a real terminal for now; the account password (polkit) is not wired up yet. Turning power off never asks, anywhere.

## Secrets

A bot asks for a secret. A person types it into a secure form. The bot gets a reference. It never gets the value.

1. The bot calls `request_secret` with fields (for example email, password, code), a reason, and **where each will be used**: one host, one command on one computer, or one field on one site.
2. A card appears with a shield the chat cannot draw itself. It shows who asks, why, where it goes and how long it lasts. Fields are native secure inputs.
3. The value goes from the form to the core over the private socket, and into the **Keychain on this Mac**: this device only, never synced. On Linux: an encrypted owner-only file, or the system keyring.
4. The bot sees `secret:github-token#k3f9 · in Keychain on Mac mini · for api.github.com · gone by 9:14 PM`.
5. When a tool call contains the reference, the core swaps in the value at the last moment, only for the declared place. Anywhere else it is refused and the person is told.

**Lifetime.** 24 hours at most. Shorter when the bot asks. The bot, or the person, can delete it sooner, and single-use is the default for codes. Expiry is checked at every use, by a timer, and at start, so a sleeping Mac cannot extend it. "Keep this" turns it into a saved sign-in, which only a person can do.

**Best way to use one.** Requests made by the core: the value touches neither the model nor the sandbox. Next best: typed into a web page by the browser driver after checking the address. Last: given to a command on the shared computer through its input or environment, never in the command text. The form says plainly when a value will enter a computer that other bots can read.

**Keeping it out of sight.** Values, and common encodings of them, are removed from tool output, errors, the journal, file previews and everything sent to a model. Screens are not captured while a form is filled. This catches accidents. It cannot stop a program inside a sandbox that was given a secret and sets out to disguise it, which is why the first way is the default.

Commands: `bloody secret request`, `list` (names and places only), `delete`, `keep`. There is no command that prints a value.

## Interface made by bots

A bot can answer with a small interface instead of a paragraph: a table to sort, options to compare, a form to fill, a chart, a checklist that stays current.

- **Standard:** [A2UI](https://a2ui.org) 1.0, with our own catalog. Bots describe; we draw with our native components. No HTML, no scripts, no remote code.
- **Catalog:** text, heading, image, divider, card, row, column, list, table, badge, button, link, choice, multi-choice, text input, number, date, slider, switch, progress, chart, code, diff, file, steps. Each maps to one component in the design system.
- **Actions** come back as the person's message, with the values, and show in the chat. They are a request like any other. A button in generated interface **never grants permission**.
- **It cannot pretend.** Approval cards, secure forms and full access have a frame and a shield that the catalog does not contain. Text fields that ask for a password, code or card number become a secure form.
- **Limits:** depth, number of parts, size, update rate. Links show their host before opening. Remote images load through the core with size and type checks and no cookies, or not at all.
- **Lasting:** the description is in the journal, so it comes back after a restart and in replay. Old controls go quiet when the bot has moved on. Without a window, the CLI prints a readable text version.
- MCP Apps bring real HTML. They wait for their own sandboxed view on a separate origin.

## The window

**Foundation.** The app moves from hand-placed AppKit views to Blood's own UI package, `pkg/ui` (Metal, real layout, state in and view out), on Blood 0.0.30. Our tokens and components sit on top. Layout is described once and follows the window while it is being dragged, with no rebuild, flicker or lost state. System services that need AppKit (Keychain prompts, secure fields, the one stream view, menus) stay small islands behind an interface.

- **Traffic lights** keep the system's own position with full clear space around them. The layout reads the real insets and adapts when they hide in full screen.
- **Sidebar:** drag to resize between 200 and 360 points, double-click the edge to reset, drag past the minimum or press Command-Control-S to collapse to a rail of mascots. The button sits just past the divider and stays put. Width and state are remembered.
- **One details panel, no icon strips.** Click the bot's name in the header. A panel opens on the right about that bot: its mascot, name and role; its computer; then a plain list with a short summary on each row: Memory, Routines, Tools, Access, Activity, Model. A row opens its page inside the same panel, with Back. Pending approvals appear at the top only when there are some. Nothing floats, and every control has words.
- **Simple and advanced** are the same layout. Advanced keeps the panel open, and adds Model, handoffs inside Activity, and the terminal in the viewer.
- **Responsive:** from 1040 points wide, three columns. From 720 to 1040, the panel slides over the chat and closes with Escape. Below 720, the sidebar is a rail. The chat column is never narrower than 420 or wider than 720.

## Linux

Linux gets the same app, not only the command line. One interface in `pkg/ui`, one core, one design system. What differs sits behind one platform file with a macOS and a Linux side.

| | macOS | Linux |
| --- | --- | --- |
| Window | Metal | Vulkan through wgpu, on X11 and Wayland |
| Glass | Liquid Glass | A calm translucent or solid surface from the same tokens, never an imitation |
| Window buttons | System traffic lights | The desktop's own style and side |
| Secrets | Keychain | Secret Service, or the encrypted file |
| Proving it is you | Touch ID or password | typed yes in a terminal today; polkit planned |
| Secure form | Native secure field | Its own window, kept out of capture where the compositor allows it |
| Node screen and input | CoreGraphics | X11: XTest and shared memory capture. Wayland: portals for RemoteDesktop and ScreenCast with PipeWire |
| Start at login | launchd, opt-in | systemd user service, opt-in |
| Voice and the notch | yes | later |

Supported first: Ubuntu 24.04 or newer and Arch, including Omarchy with Hyprland, on x86_64 and ARM64. Known limits of the UI package on Linux today: no screen reader support and no input method on Wayland. The app says so in its settings and the docs.

## Addresses

| Address | Use |
| --- | --- |
| bloodyagent.com | Product, docs, downloads, and the public client file for MCP sign-in |
| bloodboat.com | Proposed: shared computers, explained and set up |
| blood.fyi | Proposed: short links for installing and pairing, and later a separate origin for anything made by bots that is shared on the web, so it can never touch the product's own origin |

Nothing secret ever travels in a link on any of them.

## Build order

0. Move to Blood 0.0.30 and `pkg/ui`.
1. Land computers, tools, mascots and the component library as libraries with tests.
2. Move ownership into `bloody core` and turn the app and commands into clients.
3. Secrets, then generated interface, on top of the core.
4. Independent security review of the whole, then release.
