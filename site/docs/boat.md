# Boat

Source: https://bloodyagent.com/docs/boat
All pages: https://bloodyagent.com/llms.txt

> A read-only Boat.dev client. Running jobs on Boat is not finished.

The `bloody boat` client reads a small, documented subset of the Boat.dev HTTP API v1. It signs in, lists sandboxes, inspects one sandbox and reads AI proxy status.

> **What is unfinished**
>
> Running teammates, routines or desktop work on a Boat sandbox is **not implemented**. The client is read-only for Boat resources and does not run jobs on a remote desktop.

## Sign in

```sh
bloody boat login --email you@example.com
bloody boat login --wait
```

`login --email` starts the documented Boat `service_auth` agent sign-in and prints a verification link and a six-digit code. Open the link and approve it, then run `login --wait` to save the access token. A pending login can be discarded with `bloody boat logout` or replaced with `--new`.

You can also supply a key:

```sh
printf '%s' "$KEY" | bloody boat login --key-stdin
```

`BOAT_API_KEY` in the environment takes precedence over a saved session.

## Inspect

```text
bloody boat [--api-url URL] [--org ORG] [--json] <command>
```

| Command | Purpose |
| --- | --- |
| `status` | Show sign-in source and account |
| `list [--all] [--filter r\|s\|p\|t\|e]` | List sandboxes. Default filter is `r` (up, running) |
| `info <bx_...>` | Show one sandbox by explicit id |
| `proxy` | Read the AI credentials proxy switch, URL, scope and pricing |
| `logout` | Clear the local session and pending login |
| `help` | Print usage |

`BOAT_API_URL` overrides the API base, which defaults to `https://boat.dev/api/v1`. HTTPS is required except on loopback. `BOAT_ORG` selects an organization for `list` and `proxy`. `desktopUrl` is never printed.

Sessions are stored at `$HOME/.config/bloodyagent/boat/session.json` with mode 0600 and are bound to the API URL that issued them. Access tokens expire after one hour and there is no refresh. Sign in again after expiry.

## Not implemented

- Creating, stopping, resuming, forking, snapshotting, deleting sandboxes, or running commands, files, desktop or host actions.
- Changing the AI proxy or credential profiles. `proxy` is read-only and needs `account.admin` on the key.
- Browser, GitHub, Google, email-code and AgentID sign-in flows, MCP OAuth, token refresh and revocation.
- Automatic retries, `BOAT_CA_CERTIFICATE`, and the `current` or `self` sandbox aliases.
- Running jobs on Boat.

Transport uses `/usr/bin/curl` with no shell credentials in argv, a 20 s timeout and a 4 MiB response cap. Full contract: [docs/boat.md](https://github.com/pkyanam/bloodyagent/blob/main/docs/boat.md).
