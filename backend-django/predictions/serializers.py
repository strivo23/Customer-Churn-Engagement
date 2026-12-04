"""Request validation and safe, read-only history serialization."""

import math

from rest_framework import serializers

from .models import PredictionRecord


class FiniteFloatField(serializers.FloatField):
    """Reject NaN and infinity so model inputs are always finite numbers."""

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if not math.isfinite(value):
            self.fail("invalid")
        return value


YES_NO = (("Yes", "Yes"), ("No", "No"))
YES_NO_PHONE = (*YES_NO, ("No phone service", "No phone service"))
YES_NO_INTERNET = (*YES_NO, ("No internet service", "No internet service"))


class CustomerFeaturesSerializer(serializers.Serializer):
    """Validate the IBM sample inputs; never accept IDs or merchant fields."""

    gender = serializers.ChoiceField(choices=("Female", "Male"))
    SeniorCitizen = serializers.ChoiceField(choices=(0, 1))
    Partner = serializers.ChoiceField(choices=YES_NO)
    Dependents = serializers.ChoiceField(choices=YES_NO)
    tenure = serializers.IntegerField(min_value=0, max_value=72)
    PhoneService = serializers.ChoiceField(choices=YES_NO)
    MultipleLines = serializers.ChoiceField(choices=YES_NO_PHONE)
    InternetService = serializers.ChoiceField(choices=("DSL", "Fiber optic", "No"))
    OnlineSecurity = serializers.ChoiceField(choices=YES_NO_INTERNET)
    OnlineBackup = serializers.ChoiceField(choices=YES_NO_INTERNET)
    DeviceProtection = serializers.ChoiceField(choices=YES_NO_INTERNET)
    TechSupport = serializers.ChoiceField(choices=YES_NO_INTERNET)
    StreamingTV = serializers.ChoiceField(choices=YES_NO_INTERNET)
    StreamingMovies = serializers.ChoiceField(choices=YES_NO_INTERNET)
    Contract = serializers.ChoiceField(choices=("Month-to-month", "One year", "Two year"))
    PaperlessBilling = serializers.ChoiceField(choices=YES_NO)
    PaymentMethod = serializers.ChoiceField(
        choices=("Electronic check", "Mailed check", "Bank transfer (automatic)", "Credit card (automatic)")
    )
    MonthlyCharges = FiniteFloatField(min_value=0)
    TotalCharges = FiniteFloatField(min_value=0, allow_null=True)

    def to_internal_value(self, data):
        """Reject unknown fields, including IDs and merchant-specific properties."""
        if isinstance(data, dict):
            unknown = sorted(set(data) - set(self.fields))
            if unknown:
                raise serializers.ValidationError(
                    {"unknown_fields": [f"Unsupported field(s): {', '.join(unknown)}"]}
                )
        return super().to_internal_value(data)


class PredictionRecordSerializer(serializers.ModelSerializer):
    """Expose result metadata only, never submitted features or account data."""

    predicted_label = serializers.SerializerMethodField()

    class Meta:
        model = PredictionRecord
        fields = (
            "id",
            "churn_probability",
            "predicted_class",
            "predicted_label",
            "model_name",
            "decision_threshold",
            "created_at",
        )
        read_only_fields = fields

    def get_predicted_label(self, record):
        return "Churn" if record.predicted_class == PredictionRecord.ChurnClass.CHURN else "No Churn"
