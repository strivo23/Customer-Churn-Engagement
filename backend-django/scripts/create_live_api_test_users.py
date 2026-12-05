"""Create throwaway users for the PostgreSQL-backed HTTP client smoke test.

This script is CI-only: it refuses to run unless GitHub Actions provides its
ephemeral environment-file path. Random passwords are masked and passed only
to later steps in the same short-lived workflow job.
"""

from __future__ import annotations

import os
import secrets
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django

django.setup()

from django.contrib.auth import get_user_model


def main() -> None:
    """Create two empty-history users and pass random passwords to CI only."""
    env_file_path = os.environ.get("GITHUB_ENV")
    if not env_file_path:
        raise SystemExit("This helper is restricted to a GitHub Actions job.")

    owner_name = "phase6-e2e-owner"
    other_name = "phase6-e2e-other"
    owner_password = secrets.token_urlsafe(24)
    other_password = secrets.token_urlsafe(24)
    user_model = get_user_model()
    user_model.objects.create_user(username=owner_name, password=owner_password)
    user_model.objects.create_user(username=other_name, password=other_password)

    print(f"::add-mask::{owner_password}")
    print(f"::add-mask::{other_password}")
    with Path(env_file_path).open("a", encoding="utf-8") as env_file:
        env_file.write(f"PHASE6_E2E_USERNAME={owner_name}\n")
        env_file.write(f"PHASE6_E2E_PASSWORD={owner_password}\n")
        env_file.write(f"PHASE6_E2E_OTHER_USERNAME={other_name}\n")
        env_file.write(f"PHASE6_E2E_OTHER_PASSWORD={other_password}\n")


if __name__ == "__main__":
    main()
