"""Summarize Kotobloom section switches offline. See docs/theater.md.

Read individual Android gfxinfo framestats dumps named BATCH-(music|books)-N.txt
or the relative-timestamp CSV exported by the phone report. Trial zero is kept
separate. No device connection, installed Python packages or identifiers needed.
"""
import argparse
import csv
import re
import statistics
import sys
from collections import defaultdict
from pathlib import Path


NAME = re.compile(r"([A-Za-z0-9][A-Za-z0-9_-]*)-(music|books)-(\d+)\.txt")
TIME = ("peak_ms", "max_gap_ms", "first_ms", "third_ms")
HEADER = ("batch", "direction", "trial", "frame_count", "gt45_count", *TIME)


def device_frames(path):
    """Keep a single window. Mixing multiple surfaces fabricates gaps."""
    windows = []
    chunks = path.read_text(encoding="utf-8-sig").split("---PROFILEDATA---")
    for block in chunks[1::2]:
        rows = []
        for row in csv.DictReader(block.strip().splitlines()):
            if row.get("Flags") != "0":
                continue
            start = int(row["IntendedVsync"])
            end = int(row["FrameCompleted"])
            if 0 < start <= end < 9_000_000_000_000_000_000:
                rows.append((start, end, int(row.get("DisplayPresentTime") or 0)))
        if rows:
            windows.append(rows)
    if len(windows) != 1:
        raise ValueError(f"{path.name}: expected one window with completed frames, got {len(windows)}")
    return windows[0]


def read_trials(path):
    if path.suffix.lower() == ".csv":
        trials = defaultdict(list)
        with path.open(encoding="utf-8-sig", newline="") as source:
            for row in csv.DictReader(source):
                key = row["batch"], row["direction"], int(row["trial"])
                if not NAME.fullmatch(f"{key[0]}-{key[1]}-{key[2]}.txt"):
                    raise ValueError(f"{path.name}: unexpected batch or direction")
                frames = trials[key]
                if int(row["frame"]) != len(frames) + 1:
                    raise ValueError(f"{key}: missing, reordered or duplicate frame")
                frames.append((int(row["relative_intended_ns"]), int(row["completed_ns"]),
                               int(row["present_ns"] or 0)))
        if not trials:
            raise ValueError(f"{path.name}: no frame records")
        return trials
    match = NAME.fullmatch(path.name)
    if not match:
        raise ValueError(f"{path.name}: use BATCH-(music|books)-N.txt or the frame CSV")
    batch, direction, trial = match.groups()
    return {(batch, direction, int(trial)): device_frames(path)}


def measure(frames):
    first = frames[0][0]
    costs, clock = [], []
    for start, end, present in frames:
        if end < start:
            raise ValueError("FrameCompleted precedes IntendedVsync")
        costs.append(end - start)
        if start < present < start + 2_000_000_000:
            clock.append(present)
    gaps = [b - a for a, b in zip(clock, clock[1:]) if b >= a]

    def ms(ns):
        return round(ns / 1_000_000, 1) if ns is not None else None

    return (len(costs), sum(t > 45_000_000 for t in costs),
            ms(max(costs)), ms(max(gaps, default=None)),
            ms(clock[0] - first) if clock else None,
            ms(clock[2] - first) if len(clock) >= 3 else None)


def summaries(paths, aggregate):
    results = {}
    for path in paths:
        for key, frames in read_trials(path).items():
            if key in results:
                raise ValueError(f"Duplicate trial {key}")
            results[key] = measure(frames)
    warm = defaultdict(list)
    for (batch, direction, trial), record in sorted(results.items()):
        if aggregate and trial > 0:
            warm[batch, direction].append((trial, record))
        else:
            yield batch, direction, trial, *record
    for (batch, direction), trials in warm.items():
        if [i for i, _ in trials] != list(range(1, len(trials) + 1)):
            raise ValueError(f"{batch}-{direction}: missing repeat trial")
        columns = list(zip(*(record for _, record in trials)))
        totals = [sum(values) for values in columns[:2]]
        medians = [statistics.median(values) if None not in values else None for values in columns[2:]]
        yield batch, direction, f"median-{len(trials)}", *totals, *medians


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("paths", type=Path, nargs="+")
    parser.add_argument("--median", action="store_true", help="Sum counts and report median times for repeats")
    args = parser.parse_args()
    try:
        result = list(summaries(args.paths, args.median))
    except (csv.Error, KeyError, OSError, TypeError, ValueError) as error:
        parser.error(str(error))
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerows([HEADER, *result])


if __name__ == "__main__":
    main()
