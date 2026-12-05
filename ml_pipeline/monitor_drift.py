"""Build a training-only drift reference or compare a Telco CSV batch to it."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from sklearn.model_selection import train_test_split

PIPELINE_ROOT = Path(__file__).resolve().parent
REPOSITORY_ROOT = PIPELINE_ROOT.parent
sys.path.insert(0, str(PIPELINE_ROOT / "src"))

from churn_ml.data import load_dataset  # noqa: E402
from churn_ml.drift import build_drift_reference, create_drift_report, monitor_csv  # noqa: E402


def main() -> None:
    """Run the selected drift workflow and print its output location."""
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--build-reference", action="store_true", help="Create aggregate bins/counts from the Phase 1 training partition.")
    action.add_argument("--input-csv", type=Path, help="Compare an IBM Telco schema CSV against an existing reference.")
    action.add_argument("--demo-holdout", action="store_true", help="Create an explicitly non-production report using the public 20%% holdout.")
    parser.add_argument("--dataset", type=Path, default=PIPELINE_ROOT / "data" / "Telco-Customer-Churn.csv")
    parser.add_argument("--reference", type=Path, default=PIPELINE_ROOT / "artifacts" / "drift_reference.json")
    parser.add_argument("--output", type=Path, default=PIPELINE_ROOT / "artifacts" / "drift_report.json")
    args = parser.parse_args()

    if args.build_reference:
        reference = build_drift_reference(args.dataset, args.reference)
        print(f"Built aggregate reference from {reference['reference_rows']} training rows: {args.reference}")
        return

    if args.input_csv:
        report = monitor_csv(args.reference, args.input_csv, args.output)
    else:
        reference = json.loads(args.reference.read_text(encoding="utf-8"))
        features, labels = load_dataset(args.dataset)
        _train, holdout, _train_labels, _holdout_labels = train_test_split(
            features, labels, test_size=0.20, random_state=42, stratify=labels
        )
        report = create_drift_report(
            reference,
            holdout,
            source_scope="DEMO ONLY: public IBM Telco stratified holdout; not production data",
        )
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")
    print(f"Drift comparison status={report['overall_status']} rows={report['comparison_rows']} report={args.output}")


if __name__ == "__main__":
    main()
