# Computers: design

Status: design for the next release. Nothing here is a claim about shipped behaviour.

## The idea

Every workspace has one shared computer. Every bot can use it. Open a bot's profile, click its computer, watch it work, take over, hand it back. Add more computers when one is not enough.

## Objects

| Object | What it is |
| --- | --- |
| Computer | A machine bots can use. Kinds: `boat` (cloud sandbox), `node` (your own machine running `bloody node`), `mac` (this Mac, existing supervised Control). |
| Workspace computer | The default one. Shared by all bots. Files, sign-ins and sessions on it are shared. |
| Own computer | An optional extra one for a single bot. This is the real boundary between bots. |
| Screen | A computer's display. One driver at a time. |
| Lease | The right to drive one screen for a while. |
| Viewer | A person watching. Any number can watch. Watching never needs a lease. |

Bots on one computer are not isolated from each other. The app says so where you assign a computer. To separate two bots, give one its own computer.

## Leases

Terminal and file work runs in parallel, each bot in its own working folder, with file writes atomic. Only the screen needs a lease.

- A lease has a bot, a screen, a reason, a start, an expiry and a **fencing number** that only goes up. Every input event carries the number. The computer's driver rejects any number lower than the newest, so a late click from a bot that lost its turn can never land.
- Length: 5 minutes, renewed while the bot acts, 30 minutes at most while others wait. Idle for 60 seconds with someone waiting: released.
- Waiting bots queue in order. The queue is visible. A bot can keep doing terminal work while it waits.
- **A person always wins, at once.** Take control revokes the bot's lease, raises the fencing number, and pauses that bot. Hand back gives the bot a fresh screenshot before it acts again. If the person walks away, the bot stays paused. Silence is never permission.
- A crash, restart or lost connection releases the lease on expiry. Lease changes are journal events, so replay explains who was driving.
- If everyone is waiting, the app offers to add a computer and shows the price. A bot can suggest that. Only a person can do it.

## Watching and controlling

- Bot profile: a computer card with a small picture, state, who is driving, the queue, uptime and cost today. Click for the viewer.
- Viewer: the live screen, one clear state (watching, you have control, bot is waiting for you), Take control, Hand back, Stop, full screen, and the terminal beside it in advanced mode.
- When a bot hits a sign-in, passkey, CAPTCHA or payment check it asks for help. The card opens the viewer at that step. What a person types during control is never recorded or sent to a model, and frames from that time are not kept or sent.
- Boat streams its desktop over WebRTC, so its viewer is a single locked-down system web view used for nothing else: throwaway storage, no script bridge, only the documented stream origin, no downloads, no pop-ups, clipboard only on request. Nodes send frames over our own protocol and are drawn natively.
- Stream links are secrets. Make them on demand, keep them in memory only, never log or store them, and close them when the viewer closes.
- The small picture updates only while visible. No viewer open means no stream.

## Nodes and Tailscale

`bloody node` turns a Mac or Linux machine into a computer. It is the same binary.

- **Two approvals.** First the device, then what it may do. A node that later offers more must be approved again. Pairing codes work once and expire in 10 minutes.
- Each side has its own key made on the device. Messages are authenticated in both directions, numbered and fresh, so they cannot be replayed.
- **Tailscale first.** The node listens on loopback and is published to the tailnet with Tailscale Serve, or binds to the tailnet address. Being on the tailnet is not enough: pairing is still needed, and tailnet identity is checked as a second factor. Never Funnel, never 0.0.0.0, never a public port.
- Without Tailscale: an SSH tunnel to loopback. Same pairing.
- Boat computers need neither. Joining one to a tailnet is a separate, explicit choice, because it lets code in the sandbox reach that network. Use a tagged, short-lived key, and show the exposure.
- The node has its own local policy file. The workspace cannot loosen it remotely.

## Permissions

The strictest of these wins: workspace policy, the bot's grant for that computer, the node's own policy, the operating system's permission.

| Level | Meaning | Default for |
| --- | --- | --- |
| Off | Cannot see or use it | |
| Watch | Screenshots and reading only | |
| Ask | Each action or exact command is approved | nodes, this Mac |
| Rules | Saved exact rules run, the rest ask | |
| Full | No prompts on that computer | Boat sandboxes |

- An approval covers one exact action: computer, command, folder, environment and file contents it was shown with. If any of it changes, it is void.
- Rules match exact commands or a fixed program with fixed arguments. Never a whole shell, interpreter or browser.
- Always a person: create, resize, delete, spend, open a port, join a network, add a secret, change any policy, pair a device.
- Work that starts from a routine, a message from outside or another bot never has more rights than the bot, and cannot use a saved rule marked for direct requests only.
- Text on a screen, in a file, a web page or command output is data. It cannot approve, change policy or reach the command parser.

## Full access

One switch: **Full access · no prompts**. For one bot or the whole workspace. Off by default.

While it is on, nothing asks. Every source and computer the bot has been granted runs at Full: the shared computer, this Mac, paired nodes that allow it, MCP tools, connectors, Monid, skills. That includes clicks, typing, sending, deleting, buying within limits, adding a computer within limits, and opening ports.

What stays, because none of it is a prompt:

- **Limits stop, they do not ask.** Daily spend, per-call price, number of computers, time and steps. The bot is told and carries on with other work. A person can set any limit to none.
- **You can always cut in.** Move the mouse, take control, or Stop everything.
- **Everything is in the journal**, marked as done with full access, and can be replayed.
- **Secrets stay hidden.** Bots still use them without reading them.

What full access cannot do: turn itself on, raise its own limits, change policy, pair a device, or reach a source the bot was not granted. Those are settings, and only a person at the app or the command line changes them. Text from a model, page, file, tool or message never can.

- Turning it on takes one clear confirmation that names what is included. Choose for 1 hour, until quit, or until turned off.
- While on, a quiet but constant mark shows in the notch, the bot's row and the viewer. One click turns it off, at once.
- A paired node follows its own file. Its owner can allow full access there once.
- Work started by a message or page from outside runs at the normal level unless the person also ticks "include work started by others". This one is off even in full access, because it is how strangers would take over.
- macOS asks for its own permissions once. bloodyagent cannot skip those.

## Sandbox safety

- A new Boat sandbox gets **none** of the account's secrets and cannot act on the Boat account (`no env`). It stops itself when idle.
- Model and Boat keys stay on the Mac. Work that needs a credential goes through a narrow broker on the Mac that performs the one request and returns the result, never the key. If the user puts a secret in the sandbox, the app says every bot on it can read it.
- Secrets are entered in a secure form and go to their destination. They are never in chat, argv, logs, the journal or a model prompt.
- Outbound network is open by default on Boat, because limits need a plan that has them. Show this plainly, and use the provider's network policy when available. A filter inside the sandbox is not a boundary when bots are root there.
- Limits: daily spend, number of computers (3), commands per turn, time, output size. Reaching one stops work and says so.
- One Stop everything control: cancel turns, revoke leases, close streams. It works when a model or a network is stuck.

## What we learned from others

- Grok Bot: one shared computer per user, a screen per bot, a preview beside the chat, Take control and I'm done, local computer access separate and on Ask by default. Bots are not a security boundary.
- OpenClaw: device approval and capability approval are separate. Node policy and gateway policy both apply and the stricter wins. Tailscale Serve for the tailnet only.
- Codex and Claude Code: a technical sandbox and an approval policy are two different controls. Use both.

Where we go further: fenced leases, a visible queue, replay of who did what, and local sandbox, own machine and cloud under one model.

## Open questions

- One screen per bot on a single Boat machine, if extra virtual displays work with its stream. Until proven, one screen and leases.
- Windows nodes. Not planned for this release.
