# Comparing closed MorphOS browser runs

`scripts/compare-morphos-runs.py` analyzes retained passive logs with Python 3.11
or newer and the standard library. It does not start a browser, access a VM,
change a profile, decode response bodies, or run a build. The development path
`dev/scripts/compare-browser-runs.py` is a relative symlink to this implementation.

Run from the evidence workspace root:

```sh
python3 dev/scripts/compare-browser-runs.py \
  dev/notes/browser-status-2026-10-25.json \
  --output dev/notes/browser-comparison-2026-10-25.json \
  --status dev/STATUS.md
```

From a cloned repository or another working directory, specify the external
workspace. Command-line record/output paths follow the current directory;
`runs[].directory` inside the record is relative to `--workspace`.

```sh
python3 /path/to/powerfox-classic/scripts/compare-morphos-runs.py \
  /path/to/workspace/dev/notes/browser-status-2026-10-25.json \
  --workspace /path/to/workspace \
  --output /tmp/browser-comparison.json \
  --status /tmp/PowerFox-STATUS.md
```

## Explicit input contract

The JSON record contains `updated`, `current`, `next`, `qualifications` (a list),
`evidence_link`, and exactly two `runs`. Each run declares `name`, `directory`,
`label`, `compiled_backend`, `public_video_id`, `anchor_meaning`, and the
SHA256 of its `independent-review.json` as `review_sha256`. Status prose is
manually maintained in this record; generation does not monitor a build or VM.

Each closed run directory uses the existing URI-filter evidence layout:

- `native-export/<label>-media.jsonl`, `-namespace.jsonl`, and `-exit.txt`;
  optional `-filter.jsonl` from the private request-filter experiment.
- `private/<label>-network.jsonl`, containing the existing passive capture.
- `normal-quit-deadline.json` with `startEpoch` identifying the declared anchor.
- `final-off-proof.json` with absent `ownedProcesses`, empty `imageFDUsers` and
  `controllers`, QEMU return0, `guardsFinished` and `captureStopped`.
- `independent-review.json` with the reviewed `identity`,
  `network.completeSmallReplies`, and `audio` fields from that layout, plus
  `<label>-audio.wav` for the inexpensive header check.

This is an explicit supported schema, not an automatic importer for older run
formats. In particular, the media probe's `decoded` field means
`quality.totalVideoFrames`; backend decoded/skipped counts come from the separate
backend text. Runtime option values do not establish the compiled backend,
especially for NONE builds.

The script recomputes media counters and upload timing. It reconstructs time as
`run / 1000 + wall - anchor`, using the filter's start `epochMs` directly for
filter rows. Readiness is bounded by the last sampled pending state before the
first sampled fulfillment. Requests inside that interval remain uncertain.
Fulfillment does not establish successful metadata generation or acceptance.
AUTO resolution differences are explicitly reported as a performance confounder.

Installed-file identity, UMP statuses and PCM activity are reused from the
hash-bound independent review, not revalidated from the VM or decoded again.
The WAV header is checked; audio activity is not evidence of fidelity or
continuous sound. Exit/OFF checks read archived evidence, not current processes.
The output retains these distinctions and hashes its inputs. It omits raw URLs,
response bodies, namespace values, messages and stacks.

## Existing golden and edge checks

With the retained closed filter pair in the evidence workspace:

```sh
python3 dev/scripts/compare-browser-runs.py \
  dev/notes/browser-filter-golden-2026-10-25.json --self-test
```

The record's `expected` entries bind the two known golden runs. Additional checks
cover filter epochs, missing readiness, the uncertain transition interval,
later pending samples, request/reply counts and omitted private fields. This
golden mode is specific to the retained filter pair; do not use it unchanged as
an acceptance test for a new backend pair. Normal comparison does not require
`expected`.

Keep evidence records, private logs, profiles, PCM and dumps outside source Git.
The repository owns only this script and documentation. Historical handover
notes and frozen package identities remain distinct from later documentation or
tooling commits.
