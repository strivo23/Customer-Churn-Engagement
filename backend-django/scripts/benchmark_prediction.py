"""Measure warm-cache prediction API latency on a disposable PostgreSQL database.

The in-process DRF client exercises authentication, validation, model scoring,
optional SHAP, and PostgreSQL writes without network/browser latency. Timing
components are measured separately. Request features are never written to the
report, and temporary prediction rows/user are deleted after the run.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import secrets
import sys
import tempfile
import time
from pathlib import Path
from typing import Callable

BACKEND_ROOT = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = BACKEND_ROOT.parent
sys.path.insert(0, str(BACKEND_ROOT))
sys.path.insert(0, str(REPOSITORY_ROOT / "ml_pipeline" / "src"))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django  # noqa: E402

django.setup()

import numpy as np  # noqa: E402
import shap  # noqa: E402
from django.conf import settings  # noqa: E402
from django.contrib.auth import get_user_model  # noqa: E402
from django.db import connection  # noqa: E402
from django.test import override_settings  # noqa: E402
from django.utils import timezone  # noqa: E402
from rest_framework.test import APIClient  # noqa: E402

from churn_ml.explain import clear_explanation_cache  # noqa: E402
from predictions.models import PredictionRecord  # noqa: E402
from predictions.services import explain_telco_customer, predict_telco_customer  # noqa: E402

SAMPLE_CUSTOMER = {
    "gender": "Female", "SeniorCitizen": 0, "Partner": "Yes", "Dependents": "No",
    "tenure": 12, "PhoneService": "Yes", "MultipleLines": "No", "InternetService": "DSL",
    "OnlineSecurity": "No", "OnlineBackup": "Yes", "DeviceProtection": "No", "TechSupport": "No",
    "StreamingTV": "No", "StreamingMovies": "No", "Contract": "Month-to-month",
    "PaperlessBilling": "Yes", "PaymentMethod": "Electronic check", "MonthlyCharges": 29.85,
    "TotalCharges": 358.2,
}


def measure(function: Callable[[], object], iterations: int, warmup: int) -> dict[str, float]:
    """Return measured median, p95 and p99 durations in milliseconds."""
    for _ in range(warmup):
        function()
    durations = []
    for _ in range(iterations):
        start = time.perf_counter_ns()
        returned = function()
        elapsed = (time.perf_counter_ns() - start) / 1_000_000
        # A function may time only its internal operation and do cleanup after it.
        durations.append(float(returned) if isinstance(returned, (float, int)) else elapsed)
    p50, p95, p99 = np.percentile(durations, [50, 95, 99], method="linear")
    return {"median_ms": float(p50), "p95_ms": float(p95), "p99_ms": float(p99)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--iterations", type=int, default=100)
    parser.add_argument("--warmup", type=int, default=10)
    parser.add_argument("--output", type=Path, default=BACKEND_ROOT / "artifacts" / "latency_benchmark.json")
    args = parser.parse_args()
    if args.iterations < 20 or args.warmup < 1:
        parser.error("Use at least 20 measured iterations and one warmup request for useful percentiles.")
    if settings.DATABASES["default"]["ENGINE"] != "django.db.backends.postgresql":
        parser.error("The benchmark requires a disposable PostgreSQL database (DB_ENGINE=postgres).")
    if not settings.DEBUG:
        parser.error("Refusing to benchmark with production settings; use an isolated DEBUG=True test database.")

    with connection.cursor() as cursor:
        cursor.execute("SHOW server_version")
        postgres_version = cursor.fetchone()[0]

    User = get_user_model()
    suffix = secrets.token_hex(6)
    password = secrets.token_urlsafe(24)
    benchmark_user = User.objects.create_user(username=f"phase6-benchmark-{suffix}", password=password)
    client = APIClient()
    auth = base64.b64encode(f"{benchmark_user.get_username()}:{password}".encode()).decode("ascii")
    client.credentials(HTTP_AUTHORIZATION=f"Basic {auth}")

    # Keep the measured calls below the demo-only throttle; production limits
    # stay unchanged and are not used for this isolated measurement run.
    framework_config = dict(settings.REST_FRAMEWORK)
    framework_config["DEFAULT_THROTTLE_RATES"] = {"anon": "10000/hour", "user": "10000/hour"}
    api_results: dict[str, dict[str, float]] = {}
    try:
        with tempfile.TemporaryDirectory() as temp_dir:
            unavailable_metadata = Path(temp_dir) / "missing-shap-metadata.json"
            for label, explanation_path in (
                ("shap_enabled", settings.CHURN_EXPLANATION_PATH),
                ("shap_unavailable", unavailable_metadata),
            ):
                with override_settings(REST_FRAMEWORK=framework_config, CHURN_EXPLANATION_PATH=explanation_path):
                    def request_once():
                        start = time.perf_counter_ns()
                        response = client.post("/api/predict/", SAMPLE_CUSTOMER, format="json")
                        elapsed = (time.perf_counter_ns() - start) / 1_000_000
                        if response.status_code != 201:
                            raise RuntimeError(f"Prediction API benchmark request failed with HTTP {response.status_code}.")
                        if label == "shap_enabled" and not response.data["explanation"]["available"]:
                            raise RuntimeError("SHAP was expected to be enabled for this benchmark case.")
                        if label == "shap_unavailable" and response.data["explanation"]["available"]:
                            raise RuntimeError("SHAP metadata was expected to be unavailable for this benchmark case.")
                        PredictionRecord.objects.filter(pk=response.data["prediction_id"], user=benchmark_user).delete()
                        return elapsed

                    api_results[label] = measure(request_once, args.iterations, args.warmup)

        # Component timings are kept separate from the authenticated API case.
        # Each database insert commits in Django autocommit mode; cleanup is outside the timed interval.
        clear_explanation_cache()
        component_results = {
            "warm_model_inference": measure(
                lambda: predict_telco_customer(SAMPLE_CUSTOMER), args.iterations, args.warmup
            ),
            "warm_tree_shap_explanation": measure(
                lambda: explain_telco_customer(SAMPLE_CUSTOMER), args.iterations, args.warmup
            ),
        }
        sample_prediction = predict_telco_customer(SAMPLE_CUSTOMER)

        def insert_one_record():
            start = time.perf_counter_ns()
            record = PredictionRecord.objects.create(
                user=benchmark_user,
                churn_probability=str(sample_prediction["churn_probability"]),
                predicted_class=sample_prediction["predicted_class"],
                model_name=sample_prediction["model"],
                decision_threshold=str(sample_prediction["threshold"]),
            )
            duration = (time.perf_counter_ns() - start) / 1_000_000
            record.delete()
            return duration

        component_results["postgresql_insert"] = measure(
            insert_one_record, args.iterations, args.warmup
        )
    finally:
        benchmark_user.delete()

    report = {
        "benchmark_version": 1,
        "generated_at_utc": timezone.now().isoformat(),
        "environment": {
            "python": sys.version.split()[0],
            "django": __import__("django").get_version(),
            "shap": shap.__version__,
            "postgresql": postgres_version,
            "database_engine": "PostgreSQL",
            "model": "existing Gradient Boosting artifact",
        },
        "workload": {
            "request_type": "sequential authenticated DRF APIClient POST /api/predict/ calls",
            "input": "one fixed IBM Telco benchmark profile (not included in this report)",
            "measured_requests_per_case": args.iterations,
            "warmup_requests_per_case": args.warmup,
            "concurrency": 1,
            "cache_state": "warm model and (when enabled) warm TreeExplainer",
            "network_and_browser_time_included": False,
            "rate_limit_override": "high local benchmark limit; application throttles are unchanged",
            "percentile_method": "NumPy linear interpolation over measured durations",
        },
        "component_latency": component_results,
        "authenticated_api_latency": api_results,
        "limitations": [
            "This is an in-process sequential measurement, not a browser/network or concurrent load test.",
            "Results depend on this machine, database placement, cache state, and software versions.",
            "Component times are measured separately and should not be summed as an exact decomposition of API latency.",
            "The benchmark uses a fixed public benchmark profile and writes no input feature values to the report.",
        ],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"Latency report saved to {args.output}")


if __name__ == "__main__":
    main()
