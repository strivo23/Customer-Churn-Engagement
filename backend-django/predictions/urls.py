"""API route definitions for the predictions app."""

from django.urls import path

from .views import HealthView, PredictionHistoryView, PredictionView

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path("predict/", PredictionView.as_view(), name="predict"),
    path("predictions/", PredictionHistoryView.as_view(), name="prediction-history"),
]
