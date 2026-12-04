# Generated for the Phase 2 prediction history model.
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [migrations.swappable_dependency(settings.AUTH_USER_MODEL)]

    operations = [
        migrations.CreateModel(
            name="PredictionRecord",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("churn_probability", models.DecimalField(decimal_places=6, max_digits=7)),
                ("predicted_class", models.PositiveSmallIntegerField(choices=[(0, "No Churn"), (1, "Churn")])),
                ("model_name", models.CharField(max_length=100)),
                ("decision_threshold", models.DecimalField(decimal_places=3, default=0.5, max_digits=4)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="churn_predictions", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ("-created_at", "-id"),
                "indexes": [models.Index(fields=["user", "-created_at"], name="prediction_user_time_idx")],
            },
        )
    ]
