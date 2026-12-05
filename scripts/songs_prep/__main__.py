import argparse
import sys
from pathlib import Path

from songs_prep.migrate import apply, read_map, scan, write_map

WORK = Path(__file__).resolve().parents[2] / ".work"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m songs_prep")
    commands = parser.add_subparsers(dest="command", required=True)
    scan_command = commands.add_parser("scan", help="write the CSV of songs to review")
    apply_command = commands.add_parser(
        "apply", help="write the clean songs and a report"
    )
    for command in (scan_command, apply_command):
        command.add_argument(
            "src", type=Path, help="folder with the old songs (only read)"
        )
        command.add_argument("--map", type=Path, default=WORK / "songs-map.csv")
        command.add_argument("--word", type=Path, default=WORK / "word")
    apply_command.add_argument("--out", type=Path, required=True)
    apply_command.add_argument("--report", type=Path, default=WORK / "report.md")
    apply_command.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)
    try:
        if args.command == "scan":
            rows = scan(args.src, args.word)
            write_map(rows, args.map)
            print(f"{len(rows)} rows written to {args.map}")
        else:
            report = apply(
                args.src, args.word, read_map(args.map), args.out, args.force
            )
            args.report.parent.mkdir(parents=True, exist_ok=True)
            args.report.write_text(report, encoding="utf-8")
            print(f"Songs written to {args.out}, report in {args.report}")
    except ValueError as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
