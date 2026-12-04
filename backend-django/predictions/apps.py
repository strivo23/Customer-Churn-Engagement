from django.apps import AppConfig


class PredictionsConfig(AppConfig):
    """Django app configuration for inference and prediction history."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "predictions"
