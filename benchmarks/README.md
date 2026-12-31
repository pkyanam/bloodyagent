# Benchmark harness

A small standalone Blood package that measures one built CLI artifact and
prints a structured JSON report. There is no Python or JavaScript; the
commands below are only for building and running the harness.

## Build and run

From this directory:

```sh
blood check
blood lint
blood test
blood build --release -o .build/bench
.build/bench /absolute/path/to/cli > report.json
```

The CLI argument must be an absolute path to a regular executable file (the
signed app helper or a release build). With no `--project` or `--fixture`
flag, the harness copies the surrounding Blood project (`..`) into a
disposable temporary directory for the incremental-check measurement.

Options:

| Option | Meaning |
| --- | --- |
| `--warm N` | warm `history atlas` samples after the first run (default 20, 1..200) |
| `--time N` | `/usr/bin/time -l` resource samples on macOS (default 3, 1..20) |
| `--bench-runs N` | CLI `bench` repetitions (default 3, 1..20) |
| `--project DIR` | copy this Blood package instead of the auto-detected project |
| `--fixture` | use the embedded tiny Blood fixture for the incremental check |
| `-h`, `--help` | print usage |

## What is measured

- **`cli.size_bytes`**: byte length of the supplied CLI file.
- **`history_atlas`**: wall time of `CLI history atlas` (startup plus read-only
  history) in milliseconds.
  - `cold` is the first invocation in this harness run, with a fresh isolated
    state directory. The OS page cache is not forcibly purged.
  - `warm` is the following `--warm` invocations (p50/p95 nearest-rank, min,
    max, and raw samples).
  - The CLI runs with a replaced environment containing only `HOME`, `TMPDIR`,
    `BLOODYAGENT_HOME`, `PATH`, `LC_ALL`, `LANG` and `TZ`. `HOME`/`TMPDIR`/
    `BLOODYAGENT_HOME` point inside the disposable directory. No provider,
    model, API-key or user environment variables are present.
- **`history_atlas.resources`**: CPU time and peak RSS of the isolated
  `history atlas` command via macOS `/usr/bin/time -l`, after the wall
  warm-up. Reports medians (nearest-rank p50) for user, sys, total CPU
  milliseconds and peak RSS bytes, plus peak-RSS maximum and each sample.
  On other platforms, or if output cannot be parsed, `available` is `false`
  and no values are invented.
- **`controller_bench`**: runs `CLI bench` with the same isolated environment,
  parses the `p50` and `p95` nanosecond values it prints, and reports the
  median across runs plus each run's sample.
- **`incremental_check`**: real `blood check` on a disposable package copy.
  With a project copy, all root-package `.blood` sources (skipping hidden
  directories, `benchmarks`, and nested packages) are copied to the
  temporary directory. The harness runs `blood check` once (`initial_check_ms`),
  appends a valid helper function to one copied source file, then runs
  `blood check` again (`incremental_check_ms`). The working source is never
  modified, and the temporary directory is removed afterward. `--fixture`
  uses a three-file embedded Blood package instead; `--project DIR` selects
  the copied package explicitly.
- The report also records UTC date, CPU architecture/model, logical CPU
  count, OS name/version/build, `blood --version` compiler text, repetition
  counts, a scope statement and units.

## Report and safety

The report is pretty-printed JSON with schema
`bloodyagent.benchmark.v1`. Paths (CLI location, project location, temporary
directory) and hostnames are not included; only the CLI basename is reported.
The CLI measurement never needs live input, network access, credentials, or a
configured model. Compiler and OS metadata commands run locally read-only.

## Caveats

- Cold means the first harness invocation, not a purged filesystem cache.
- p50/p95 use nearest rank: sorted index `ceil(p/100 * n) - 1`.
- `/usr/bin/time -l` reports CPU seconds with centisecond precision on macOS,
  so very small CPU values may round to `0.0`.
- These are single-machine observations. The harness does not compare against
  other builds, machines or tools, and makes no performance claims beyond the
  measured report.
