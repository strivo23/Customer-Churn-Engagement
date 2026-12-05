"""Unit and API integration tests for inference, access control, and failure paths."""

from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.db import DatabaseError
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from churn_ml.predict import clear_model_cache, load_model
from churn_ml.explain import clear_explanation_cache

from .models import PredictionRecord

MODEL_PATH = Path(__file__).resolve().parents[2] / "ml_pipeline" / "artifacts" / "churn_model.joblib"

SAMPLE_CUSTOMER = {
    "gender": "Female",
    "SeniorCitizen": 0,
    "Partner": "Yes",
    "Dependents": "No",
    "tenure": 12,
    "PhoneService": "Yes",
    "MultipleLines": "No",
    "InternetService": "DSL",
    "OnlineSecurity": "No",
    "OnlineBackup": "Yes",
    "DeviceProtection": "No",
    "TechSupport": "No",
    "StreamingTV": "No",
    "StreamingMovies": "No",
    "Contract": "Month-to-month",
    "PaperlessBilling": "Yes",
    "PaymentMethod": "Electronic check",
    "MonthlyCharges": 29.85,
    "TotalCharges": 358.2,
}


class PredictionApiTests(TestCase):
    """Exercise the API end to end against Django's isolated test database."""

    def setUp(self):
        clear_model_cache()
        clear_explanation_cache()
        self.client = APIClient()
        user_model = get_user_model()
        self.user = user_model.objects.create_user(username="analyst", password="test-password")
        self.other_user = user_model.objects.create_user(username="another-analyst", password="test-password")

    def tearDown(self):
        clear_model_cache()
        clear_explanation_cache()

    def authenticate(self):
        self.client.force_authenticate(user=self.user)

    def test_health_is_public_and_checks_database(self):
        response = self.client.get("/api/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"status": "ok", "database": "ok"})

    def test_prediction_reuses_phase_one_model_and_records_result_only(self):
        self.authenticate()
        response = self.client.post("/api/predict/", SAMPLE_CUSTOMER, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertIn("churn_probability", response.data)
        self.assertIn(response.data["predicted_class"], (0, 1))
        self.assertIn(response.data["predicted_label"], ("Churn", "No Churn"))
        self.assertEqual(response.data["model_name"], "Gradient Boosting")
        self.assertEqual(response.data["decision_threshold"], 0.5)
        self.assertTrue(response.data["explanation"]["available"])
        self.assertEqual(response.data["explanation"]["output_scale"], "raw_log_odds")
        self.assertLessEqual(len(response.data["explanation"]["contributions"]), 6)

        record = PredictionRecord.objects.get(pk=response.data["prediction_id"])
        self.assertEqual(record.user, self.user)
        stored_fields = {field.name for field in record._meta.fields}
        self.assertFalse(set(SAMPLE_CUSTOMER) & stored_fields)
        self.assertEqual(record.churn_probability, Decimal(str(response.data["churn_probability"])).quantize(Decimal("0.000001")))

    def test_basic_auth_can_predict_and_read_history(self):
        import base64

        credentials = base64.b64encode(b"analyst:test-password").decode("ascii")
        self.client.credentials(HTTP_AUTHORIZATION=f"Basic {credentials}")

        prediction = self.client.post("/api/predict/", SAMPLE_CUSTOMER, format="json")
        self.assertEqual(prediction.status_code, 201, prediction.data)
        history = self.client.get("/api/predictions/")
        self.assertEqual(history.status_code, 200, history.data)
        self.assertEqual(history.data["count"], 1)
        self.assertEqual(history.data["results"][0]["id"], prediction.data["prediction_id"])

    def test_prediction_requires_authentication(self):
        response = self.client.post("/api/predict/", SAMPLE_CUSTOMER, format="json")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.data["error"]["code"], "authentication_required")

    def test_invalid_and_merchant_fields_are_rejected(self):
        self.authenticate()
        incomplete = dict(SAMPLE_CUSTOMER)
        incomplete.pop("Contract")
        missing_response = self.client.post("/api/predict/", incomplete, format="json")
        self.assertEqual(missing_response.status_code, 400)
        self.assertEqual(missing_response.data["error"]["code"], "validation_error")

        merchant_payload = {**SAMPLE_CUSTOMER, "revenueCurrentMonth": 2500}
        extra_response = self.client.post("/api/predict/", merchant_payload, format="json")
        self.assertEqual(extra_response.status_code, 400)
        self.assertIn("unknown_fields", extra_response.data["error"]["details"])

    def test_history_is_paginated_and_scoped_to_authenticated_user(self):
        self.authenticate()
        PredictionRecord.objects.create(
            user=self.user,
            churn_probability=Decimal("0.640000"),
            predicted_class=1,
            model_name="Gradient Boosting",
            decision_threshold=Decimal("0.500"),
        )
        PredictionRecord.objects.create(
            user=self.other_user,
            churn_probability=Decimal("0.120000"),
            predicted_class=0,
            model_name="Gradient Boosting",
            decision_threshold=Decimal("0.500"),
        )
        response = self.client.get("/api/predictions/?page_size=1")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        self.assertIsNone(response.data["next"])
        self.assertEqual(len(response.data["results"]), 1)
        self.assertNotIn("gender", response.data["results"][0])

    def test_history_requires_authentication(self):
        response = self.client.get("/api/predictions/")
        self.assertEqual(response.status_code, 401)

    def test_history_database_failure_returns_safe_service_error(self):
        self.authenticate()
        with patch("predictions.views.PredictionRecord.objects.filter", side_effect=DatabaseError):
            response = self.client.get("/api/predictions/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"]["code"], "database_unavailable")

    def test_missing_model_artifact_returns_safe_service_error(self):
        self.authenticate()
        with TemporaryDirectory() as temp_dir:
            missing_path = Path(temp_dir) / "missing.joblib"
            with override_settings(CHURN_MODEL_PATH=missing_path):
                response = self.client.post("/api/predict/", SAMPLE_CUSTOMER, format="json")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"]["code"], "model_unavailable")

    def test_missing_explanation_metadata_does_not_block_prediction(self):
        self.authenticate()
        with TemporaryDirectory() as temp_dir:
            with override_settings(CHURN_EXPLANATION_PATH=Path(temp_dir) / "missing.json"):
                response = self.client.post("/api/predict/", SAMPLE_CUSTOMER, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertIn("churn_probability", response.data)
        self.assertEqual(response.data["explanation"]["available"], False)
        self.assertEqual(response.data["explanation"]["code"], "explanation_unavailable")

    def test_database_failure_during_history_write_returns_service_error(self):
        self.authenticate()
        with patch("predictions.views.PredictionRecord.objects.create", side_effect=DatabaseError):
            response = self.client.post("/api/predict/", SAMPLE_CUSTOMER, format="json")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["error"]["code"], "database_unavailable")

    def test_health_reports_database_failure(self):
        self.authenticate()
        with patch("predictions.views.connection.cursor", side_effect=DatabaseError):
            response = self.client.get("/api/health/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["database"], "unavailable")

    def test_trusted_model_is_loaded_once_per_process_and_path(self):
        import churn_ml.predict as prediction_module

        with patch.object(prediction_module.joblib, "load", wraps=prediction_module.joblib.load) as load_joblib:
            first = load_model(MODEL_PATH)
            second = load_model(str(MODEL_PATH))
        self.assertIs(first, second)
        load_joblib.assert_called_once()
