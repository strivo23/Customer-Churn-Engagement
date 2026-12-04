"""Database records for prediction results; submitted feature values are not stored."""

from django.conf import settings
from django.db import models


class PredictionRecord(models.Model):
    """Store outcome metadata and owner, but never persist the telecom input payload."""

    class ChurnClass(models.IntegerChoices):
        NO_CHURN = 0, "No Churn"
        CHURN = 1, "Churn"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="churn_predictions",
    )
    churn_probability = models.DecimalField(max_digits=7, decimal_places=6)
    predicted_class = models.PositiveSmallIntegerField(choices=ChurnClass.choices)
    model_name = models.CharField(max_length=100)
    decision_threshold = models.DecimalField(max_digits=4, decimal_places=3, default=0.5)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ("-created_at", "-id")
        indexes = [models.Index(fields=("user", "-created_at"), name="prediction_user_time_idx")]

    def __str__(self) -> str:
        return f"Prediction {self.pk}: class={self.predicted_class}"
