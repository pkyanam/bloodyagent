# Build from source

Source: https://bloodyagent.com/docs/build
All pages: https://bloodyagent.com/llms.txt

> Build the Mac app, the CLI and these docs on Apple silicon.

## Requirements

Apple silicon, macOS 15 or newer, Xcode Command Line Tools, and [Blood](https://blood-lang.org/) (tested with 0.0.28).

## Mac app

```sh
git clone https://github.com/pkyanam/bloodyagent.git
cd bloodyagent
make setup
make build
open .build/release/bloodyagent.app
```

Move the built app into Applications before your first launch so permission grants stay stable. Local builds use ad hoc signing. To sign with a local development certificate:

```sh
make build IDENTITY="Apple Development"
```

`make setup` reuses an installed Hex 4 and English Parakeet speech model when present. Missing dependencies download to `~/Library/Application Support/bloodyagent`. The build verifies pinned downloads and the Hex signature. The speech model is about 697 MiB. Hex, model weights and fonts have their own licenses; see [THIRD-PARTY.md](https://github.com/pkyanam/bloodyagent/blob/main/THIRD-PARTY.md).

## CLI and tests

```sh
make install-cli
make check
make test
make bench
make container
```

`make install-cli` builds `dist/bloody` and installs it to `~/.local/bin`, backing up an existing command. `make bench` runs the local decision benchmark. `make container` builds the headless Docker image.

To replay synthetic speech events without acting:

```sh
blood run -- replay tests/hex.ndjson
```

## These docs

The docs site uses [Bloody](https://bloodydocs.com) 0.3.3, a separate tool from the project's own `bloody` CLI. Install it into `.build/tools/docs-bin` and build from the repository root:

```sh
curl -fsSL https://bloodydocs.com/install.sh | sh -s -- --version 0.3.3 --to .build/tools/docs-bin
make docs
```

`make docs` builds `docs-site` and copies the docs pages, assets and `llms.txt` files into `site/` for static hosting. Set `DOCS_BLOODY=/path/to/bloody` to use another binary.
