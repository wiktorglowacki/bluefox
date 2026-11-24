#!/usr/bin/env python3
"""Compare closed PowerFox passive logs; never operate a VM or decode bodies.

Reuses the scalar contracts in youtube-bigint/current0c independent-review.py.
Identity, UMP status and PCM activity remain explicitly attributed to the hashed
independent review. This is an analysis tool, not a substitute for native review.
Inputs use the closed URI-filter run layout; new runs must provide the same
review fields and explicit record paths/hashes. It does not guess older layouts.

Example: compare-morphos-runs.py dev/notes/browser-status-2026-10-25.json
         --output dev/notes/browser-comparison-2026-10-25.json
         --status dev/STATUS.md
"""
import argparse
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import re
import wave

RULES = ("next", "ad_break", "offline", "remote", "endscreen", "annotations_module", "lottie")


def read(path):
    return json.loads(path.read_text())


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def jsonl(path):
    rows = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
    if rows and "event" in rows[0]:
        if [r["event"] for r in rows] != list(range(1, len(rows) + 1)):
            raise ValueError("non-contiguous events in " + str(path))
    return rows


def seconds(row, anchor, epoch_ms=None):
    # run (or filter start.epochMs) is the script epoch, not the first row epoch.
    epoch = row["run"] if epoch_ms is None else epoch_ms
    return float((Decimal(str(epoch)) / 1000 + Decimal(str(row["wall"]))
                  - Decimal(str(anchor))).quantize(Decimal("0.000001")))


def readiness(rows, anchor):
    states = [(seconds(r, anchor), r["data"].get("bevasrsP", {}).get("promiseState"))
              for r in rows]
    first = next((t for t, state in states if state == "fulfilled"), None)
    pending = [t for t, state in states if state == "pending" and (first is None or t <= first)]
    last = max(pending, default=None)
    return {"lastPendingBeforeFulfillment": last, "firstSampledFulfilled": first,
            "bracketSeconds": None if first is None or last is None else round(first - last, 6),
            "qualification": "Sampled bevasrsP state only; not successful metadata generation or acceptance."}


def request_bracket(t, ready):
    first, last = ready["firstSampledFulfilled"], ready["lastPendingBeforeFulfillment"]
    if first is None:
        return "fulfillment-not-observed"
    if t >= first:
        return "at-or-after-first-fulfilled-sample"
    if last is None:
        return "before-first-fulfilled-unbracketed"
    return "at-or-before-last-pending-sample" if t <= last else "inside-readiness-bracket"


def summarize(record, workspace):
    base = workspace / record["directory"]
    label = record["label"]
    export = base / "native-export"
    paths = {k: export / (label + "-" + k + ".jsonl") for k in ("media", "namespace", "filter")}
    paths.update(network=base / "private" / (label + "-network.jsonl"),
                 review=base / "independent-review.json", anchor=base / "normal-quit-deadline.json",
                 off=base / "final-off-proof.json", exit=export / (label + "-exit.txt"))
    if digest(paths["review"]) != record["review_sha256"]:
        raise ValueError("independent review changed: " + record["name"])
    reviewed = read(paths["review"])
    anchor = read(paths["anchor"])["startEpoch"]
    media, ns, net = (jsonl(paths[k]) for k in ("media", "namespace", "network"))
    if sum(r["kind"] == "start" for r in media) != 1 or len({r["run"] for r in media}) != 1:
        raise ValueError("expected one media run")
    target = "https://www.youtube.com/watch?v=" + record["public_video_id"]
    if {r["data"]["uri"] for r in media if "uri" in r["data"]} != {target}:
        raise ValueError("unexpected watch target")
    modes = [r["data"]["options"] for r in media if r["kind"] == "jit-mode"]
    if len(modes) != 1:
        raise ValueError("expected one mode row")
    data = [r["data"] for r in media]
    maximum = lambda key: max((d[key] for d in data if isinstance(d.get(key), (int, float))), default=None)
    sizes = list(dict.fromkeys((d["width"], d["height"]) for d in data if d.get("width", 0) > 0))
    backend = []
    for row in media:
        text = row["data"].get("backend", "")
        decoded = re.search(r"^video frames decoded: (\d+) \(skipped:(\d+)\)", text, re.M)
        if decoded:
            backend.append({"seconds": seconds(row, anchor), "decoded": int(decoded[1]),
                            "skipped": int(decoded[2]),
                            "mimeTypes": sorted(set(re.findall(r"\b(?:audio|video)/[a-zA-Z0-9+._-]+", text))),
                            "vp9Label": "video/webm; codecs=vp9" in text})
    ready = readiness(ns, anchor)
    uploads = []
    for row in net:
        d = row["data"]
        if row["kind"] == "request" and "upload" in d:
            t = seconds(row, anchor)
            uploads.append({"seconds": t, "channel": d["id"],
                            "proofBytes": d["upload"].get("proofBytes"),
                            "uploadBytes": d["upload"].get("uploadBytes"),
                            "readinessBracket": request_bracket(t, ready)})
    filter_summary = None
    if paths["filter"].exists():
        filters = jsonl(paths["filter"])
        start = filters[0]["data"]
        attached = next((r for r in filters if r["kind"] == "attach"), None)
        final = filters[-1]
        filter_summary = {"enabled": start["enabled"],
                          "actualPrefs": {k: start.get(k) for k in ("watchdog", "contentTimeout", "chromeTimeout", "alwaysStop")},
                          "attachSeconds": seconds(attached, anchor, start["epochMs"]) if attached else None,
                          "stopSeconds": seconds(final, anchor, start["epochMs"]),
                          "stopReason": final["data"].get("reason"),
                          "counts": {k: final["data"].get("counts", {}).get(k) for k in RULES},
                          **{k: final["data"].get(k) for k in ("matched", "cancelled", "cancelErrors", "contextErrors")},
                          "qualification": "Zero counts do not establish absence: attribution fails open; NET10 omits ordinary XHR/Fetch."}
    off = read(paths["off"])
    off_ok = (off.get("ownedProcesses") and all(p.get("state") == "absent" and p.get("running") is False
              for p in off["ownedProcesses"]) and off.get("imageFDUsers") == [] and off.get("controllers") == []
              and off.get("qemuActualReturn") == 0 and off.get("guardsFinished") is True and off.get("captureStopped") is True)
    exit_text = paths["exit"].read_text()
    rc = re.findall(r"BROWSER-RETURN\b[^\n]*\brc=(-?\d+)\b", exit_text)
    done = bool(re.search(r"^[A-Z0-9-]+-SCRIPT-DONE$", exit_text, re.M))
    if len(rc) != 1 or not done or not off_ok:
        raise ValueError("closed-run exit/OFF evidence incomplete")
    audio = reviewed["audio"]
    wav_path = base / (label + "-audio.wav")
    with wave.open(str(wav_path), "rb") as wav:
        if (wav.getnframes(), wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) != (
                audio["frames"], audio["rate"], audio["channels"], audio["sampleBytes"]):
            raise ValueError("WAV header differs from reviewed audio")
    identities = [{"path": str(p.relative_to(workspace)), "sha256": digest(p)} for p in paths.values() if p.exists()]
    return {"name": record["name"], "declaredCompiledBackend": record["compiled_backend"],
            "anchor": {"epochSeconds": anchor, "meaning": record["anchor_meaning"]},
            "identityFromReview": reviewed["identity"],
            "runtimeOptions": {k: modes[0].get(k) for k in ("baseline.enable", "ion.enable", "offthread-compilation.enable")},
            "modeQualification": "Runtime option headers do not establish the compiled backend, especially for NONE.",
            "media": {"maxSeconds": maximum("time"), "qualityTotalFrames": maximum("decoded"),
                      "qualityDroppedFrames": maximum("dropped"), "sizesInObservedOrder": sizes,
                      "backendSnapshots": backend,
                      "backendDecodedMax": max((s["decoded"] for s in backend), default=None),
                      "counterQualification": "Frozen probe decoded is quality.totalVideoFrames, separate from backend decoder counts."},
            "readiness": ready, "uploads": uploads,
            "reviewedSmallReplies": reviewed["network"]["completeSmallReplies"],
            "networkQualification": "Only upload lengths/timing read here. UMP statuses reused from hashed review; no bodies decoded.",
            "filter": filter_summary,
            "audioFromReview": {k: audio[k] for k in ("rate", "channels", "durationSeconds", "activeOneSecondBinsRMSAbove1", "peaks", "fullScaleClipSamples", "target", "limit")},
            "audioQualification": "WAV header checked; activity/fidelity assessment reused from hashed review, not recomputed.",
            "closure": {"actualBrowserRC": int(rc[0]), "scriptDone": done, "archivedOFF": bool(off_ok),
                        "qualification": "Archived operator proof; no live process/image checks."}, "inputIdentities": identities}


def compare(record, workspace):
    runs = [summarize(r, workspace) for r in record["runs"]]
    if len(runs) != 2:
        raise ValueError("exactly two explicit closed runs required")
    a, b = runs
    return {"runs": runs,
            "autoResolutionConfounder": a["media"]["sizesInObservedOrder"] != b["media"]["sizesInObservedOrder"],
            "sameBrowserFromReview": a["identityFromReview"]["retainedInstall"]["browserSHA256"] == b["identityFromReview"]["retainedInstall"]["browserSHA256"],
            "sameAudioRateAndTarget": all(a["audioFromReview"][k] == b["audioFromReview"][k] for k in ("rate", "target")),
            "qualification": "One run per arm; not a performance benchmark or proof of a JIT/provider cause."}


def render_status(record, result):
    lines = ["# PowerFox status", "", "Updated: " + record["updated"], "", record["current"], "",
             "| Closed run | Media maximum | Quality total / dropped | Backend decoded | First sampled readiness |",
             "|---|---:|---:|---:|---:|"]
    for r in result["runs"]:
        m = r["media"]
        ready = r["readiness"]["firstSampledFulfilled"]
        lines.append(f"| {r['name']} | {m['maxSeconds']:.4f}s | {m['qualityTotalFrames']} / {m['qualityDroppedFrames']} | {m['backendDecodedMax']} | {ready:.3f}s |" if ready is not None else
                     f"| {r['name']} | {m['maxSeconds']:.4f}s | {m['qualityTotalFrames']} / {m['qualityDroppedFrames']} | {m['backendDecodedMax']} | Not observed |")
    lines += ["", *["- " + s for s in record["qualifications"]], "", "Next: " + record["next"], "",
              "Evidence: " + record["evidence_link"], "", "Generated from the explicit status record; HANDOVER retains the detailed history.", ""]
    return "\n".join(lines)


def self_test(record, result):
    # Golden closed pair plus the epoch/readiness edge cases that previously caused ambiguity.
    assert len(record["expected"]) == len(result["runs"]) == 2
    for r, expected in zip(result["runs"], record["expected"]):
        for field, value in expected.items():
            actual = r
            for key in field.split("."):
                actual = actual[key]
            assert abs(actual - value) < 0.000002 if isinstance(value, float) else actual == value, field
    assert result["autoResolutionConfounder"] and result["sameBrowserFromReview"]
    assert seconds({"wall": 3.66}, "1792930133.5213225", 1792930141542) == 11.680678
    assert readiness([], 0)["firstSampledFulfilled"] is None
    assert request_bracket(2, {"firstSampledFulfilled": None, "lastPendingBeforeFulfillment": 1}) == "fulfillment-not-observed"
    samples = [{"run": 0, "wall": t, "data": {"bevasrsP": {"promiseState": state}}}
               for t, state in ((1, "pending"), (3, "fulfilled"), (4, "pending"))]
    assert readiness(samples, 0)["lastPendingBeforeFulfillment"] == 1
    bracket = {"firstSampledFulfilled": 3, "lastPendingBeforeFulfillment": 1}
    assert [request_bracket(x, bracket) for x in (1, 2, 3)] == ["at-or-before-last-pending-sample", "inside-readiness-bracket", "at-or-after-first-fulfilled-sample"]
    assert all(u["readinessBracket"] == "at-or-before-last-pending-sample" for r in result["runs"] for u in r["uploads"])
    assert all(len(r["uploads"]) == 16 and len(r["reviewedSmallReplies"]) == 10 for r in result["runs"])
    assert not any(s in json.dumps(result) for s in ('"bodyHex"', '"bodyText"', '"namespaceKey"', 'blob:https'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path)
    parser.add_argument("--workspace", type=Path, default=Path.cwd(),
                        help="root for evidence paths in the record (default: current directory)")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--status", type=Path)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    record = read(args.record)
    result = compare(record, args.workspace.resolve())
    if args.self_test:
        self_test(record, result)
    if args.output:
        args.output.write_text(json.dumps(result, indent=2) + "\n")
    if args.status:
        args.status.write_text(render_status(record, result))
    print(json.dumps({"closedRuns": len(result["runs"]), "selfTest": args.self_test,
                      "autoResolutionConfounder": result["autoResolutionConfounder"],
                      "output": str(args.output) if args.output else None}))


if __name__ == "__main__":
    main()
