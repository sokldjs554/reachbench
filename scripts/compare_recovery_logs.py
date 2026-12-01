#!/usr/bin/env python3
"""Compare the ordered events in a recovery-disabled/enabled log pair."""

import argparse
import json
import sys
from itertools import zip_longest
from pathlib import Path


def read_log(path: Path) -> dict:
    with path.open(encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise ValueError(f"{path}: expected a JSON object")
    return data


def validate_pair(off: dict, on: dict) -> None:
    for field in ("seed", "scenario", "input"):
        if field not in off or field not in on or off[field] != on[field]:
            raise ValueError(f"{field} must exist and match in both files")
    if off.get("monitor") is not False:
        raise ValueError("first file must have monitor: false")
    if on.get("monitor") is not True:
        raise ValueError("second file must have monitor: true")
    for label, data in (("off", off), ("on", on)):
        if not isinstance(data.get("events"), list):
            raise ValueError(f"{label}: events must be a list")
        if not isinstance(data.get("results"), dict) or "red" not in data["results"]:
            raise ValueError(f"{label}: missing results['red']")


def event_key(event: dict) -> tuple:
    return event["t"], event["color"], event["event"]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("off", type=Path, help="JSON log with monitor=false")
    parser.add_argument("on", type=Path, help="JSON log with monitor=true")
    args = parser.parse_args()

    try:
        off, on = read_log(args.off), read_log(args.on)
        validate_pair(off, on)
        off_events = [event_key(event) for event in off["events"]]
        on_events = [event_key(event) for event in on["events"]]
    except (OSError, ValueError, TypeError, KeyError, json.JSONDecodeError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    missing = object()
    last_common = None
    first_difference = None
    difference_count = 0

    for index, (off_event, on_event) in enumerate(
        zip_longest(off_events, on_events, fillvalue=missing), start=1
    ):
        if off_event == on_event:
            if first_difference is None:
                last_common = (index, off_event)
        else:
            difference_count += 1
            if first_difference is None:
                first_difference = (
                    index,
                    None if off_event is missing else off_event,
                    None if on_event is missing else on_event,
                )

    if first_difference is None:
        print("Events: identical")
    else:
        print(f"Events: different ({difference_count} differing positions)")
        if last_common is not None:
            print(f"Last common event [{last_common[0]}]: {last_common[1]}")
        index, off_event, on_event = first_difference
        print(f"First difference [{index}]:")
        print(f"  off: {off_event}")
        print(f"  on:  {on_event}")

    print(f"results['red'] off: {off['results']['red']}")
    print(f"results['red'] on:  {on['results']['red']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
