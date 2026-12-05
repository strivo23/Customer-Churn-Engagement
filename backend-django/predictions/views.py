"""HTTP views for inference, private history, and basic readiness checks."""

import logging

from django.db import DatabaseError, connection
from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import PredictionRecord
from .serializers import CustomerFeaturesSerializer, PredictionRecordSerializer
from .services import ExplanationUnavailableError, ModelUnavailableError, explain_telco_customer, predict_telco_customer

logger = logging.getLogger(__name__)


class PredictionView(APIView):
    """Validate, score, and record one IBM Telco customer for the signed-in user."""

    permission_classes = (IsAuthenticated,)

    def post(self, request):
        serializer = CustomerFeaturesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            result = predict_telco_customer(serializer.validated_data)
        except ModelUnavailableError:
            logger.error("Churn model is unavailable; prediction request was not scored.")
            return Response(
                {"error": {"code": "model_unavailable", "message": "The prediction model is unavailable."}},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            explanation = explain_telco_customer(serializer.validated_data)
        except ExplanationUnavailableError:
            logger.warning("SHAP explanation is unavailable; prediction will be returned without factors.")
            explanation = {
                "available": False,
                "code": "explanation_unavailable",
                "message": "Prediction factors are temporarily unavailable.",
            }

        try:
            record = PredictionRecord.objects.create(
                user=request.user,
                churn_probability=result["churn_probability"],
                predicted_class=result["predicted_class"],
                model_name=result["model"],
                decision_threshold=result["threshold"],
            )
        except DatabaseError:
            # Do not log request values, account names, SQL, or credentials.
            logger.error("Prediction could not be recorded because the database is unavailable.")
            return Response(
                {"error": {"code": "database_unavailable", "message": "Prediction history could not be saved."}},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "prediction_id": record.pk,
                "churn_probability": result["churn_probability"],
                "predicted_class": result["predicted_class"],
                "predicted_label": result["predicted_label"],
                "model_name": result["model"],
                "decision_threshold": result["threshold"],
                "explanation": explanation,
            },
            status=status.HTTP_201_CREATED,
        )


class PredictionHistoryView(generics.ListAPIView):
    """Return paginated prediction metadata belonging only to the signed-in user."""

    serializer_class = PredictionRecordSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        return PredictionRecord.objects.filter(user=self.request.user).order_by("-created_at", "-id")

    def list(self, request, *args, **kwargs):
        """Return a safe service response if history cannot be read from the database."""
        try:
            return super().list(request, *args, **kwargs)
        except DatabaseError:
            logger.error("Prediction history could not be read because the database is unavailable.")
            return Response(
                {"error": {"code": "database_unavailable", "message": "Prediction history could not be loaded."}},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class HealthView(APIView):
    """Public health endpoint that reports whether a simple DB query succeeds."""

    authentication_classes = ()
    permission_classes = (AllowAny,)

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except DatabaseError:
            logger.error("Health check could not reach the configured database.")
            return Response(
                {"status": "unavailable", "database": "unavailable"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response({"status": "ok", "database": "ok"}, status=status.HTTP_200_OK)
