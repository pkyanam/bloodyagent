# Cryptography: policy

Status: binding for the next release. Checked 31 December 2026.

## Why now

On 30 December 2026 NIST moved its dates. Elliptic curves below 384 bits, including X25519-type exchange, P-256 and Ed25519, are **deprecated now** and **disallowed after 31 December 2027**, except to read what is already protected. RSA and P-384 are deprecated after 2028. ([NIST timelines](https://csrc.nist.gov/projects/crypto-transitions/timelines))

Traffic recorded today can be opened later, so key exchange comes first. Signatures only need to be strong on the day they are checked, so they follow.

## What we use

| Purpose | Algorithm |
| --- | --- |
| Key exchange | ML-KEM-1024 where we control both ends. Otherwise ML-KEM-768 combined with X25519 wherever we control the group list (Linux curl/OpenSSL 3.5+, OpenSSH). On macOS system TLS it is offered and preferred; macOS does not let us confirm or require it. |
| Signatures, where we choose | ML-DSA-87 or 65. ML-DSA-44 with Ed25519 where OpenSSH is the carrier. |
| Long-lived release signatures | ML-DSA, and SLH-DSA as a second, different kind of mathematics |
| Encryption | AES-256-GCM on Linux/libcrypto; AES-256-CBC + HMAC (encrypt-then-authenticate, public CommonCrypto) on macOS; or ChaCha20-Poly1305 inside a system protocol |
| Hashing and key derivation | SHA-384 or SHA-512, HKDF. SHA-256 only where a standard demands it, such as PKCE |
| Random numbers | The operating system |

Combining old and new is deliberate: an attacker must break both. The new part alone is enough for the NIST dates.

## Rules

1. **We write no cryptography and design no protocol of our own.** We use system TLS and OpenSSH. Blood's `std.crypto` is marked unaudited by its authors and is not used for protection.
2. **Algorithms are named in one file,** with a version number in everything stored or sent, so the next change is a setting and not a rewrite.
3. **No silent fallback.** Connections we control refuse a classical exchange. Connections to others' servers prefer the new exchange, record what was agreed, and show it. A person can require it where the system exposes the control (Linux curl/OpenSSL, OpenSSH). On macOS system TLS the post-quantum exchange is offered and preferred; macOS does not let us confirm or require it, and strict mode fails closed instead of pretending.
4. **Downgrade is tested,** not assumed.

## Where

| Path | Today | Next release |
| --- | --- | --- |
| Models, Boat, MCP, Monid on a Mac | `network.blood`: NSURLSession system TLS, TLS 1.3 minimum. Key exchange is offered and preferred; macOS does not let us confirm or require it | The same system stack, recorded as offered and preferred until Apple exposes group selection |
| The same on Linux | `network.blood`: curl with OpenSSL. 3.5 or newer tries post-quantum groups alone first, then the classical ones if the server has nothing else, and records which. An older OpenSSL is reported as not ready | Same, with live streaming through `network_open`/`network_next` |
| `bloody node` | not shipped | Inside OpenSSH: `mlkem768x25519-sha256` only. Device keys `ssh-mldsa44-ed25519` where both sides have it, and shown as "sign-in not yet ready" where not |
| Over Tailscale | WireGuard uses X25519 | The OpenSSH layer inside is what protects it. Tailscale is the route, not the lock |
| App to core | local socket, owner only | No network, so no exchange |
| Secrets at rest | not shipped | Keychain. AES-256 keys are not threatened in the same way |
| Downloads | Apple signature and checksum | Also a manifest signed with a post-quantum key, checked by `bloody verify` and by any recent OpenSSH |

## What we cannot fix alone

- Websites, model providers and Apple still sign with classical certificates. That is a risk only once a large quantum computer runs, and it is replaced by them, not us.
- OAuth providers choose the signatures on their tokens. We use ML-DSA where a server offers it.
- Boat's video stream uses whatever its WebRTC service agrees. We show it as not verified.
- No one can promise that an algorithm is safe for ever. Rule 2 is the answer to that.

`bloody security` prints this table for the machine it runs on, from real connections, with ready, partly and not ready. On macOS its key-exchange line says plainly: offered and preferred; macOS does not let us confirm or require it.
