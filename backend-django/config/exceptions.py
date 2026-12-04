"""Convert framework errors into a stable, structured JSON response."""

from collections.abc import Mapping

from rest_framework.views import exception_handler


def _json_safe(value):
    """Turn DRF ErrorDetail objects and nested containers into JSON primitives."""
    if isinstance(value, Mapping):
        return {str(key): _json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(item) for item in value]
    return str(value)


def structured_exception_handler(exc, context):
    """Keep HTTP status handling while wrapping expected errors consistently."""
    response = exception_handler(exc, context)
    if response is None:
        return None
    status_code = response.status_code
    if status_code == 400:
        code, message = "validation_error", "The request is invalid."
    elif status_code == 401:
        code, message = "authentication_required", "Authentication is required."
    elif status_code == 403:
        code, message = "permission_denied", "You do not have permission to access this resource."
    elif status_code == 404:
        code, message = "not_found", "The requested resource was not found."
    else:
        code, message = "request_error", "The request could not be completed."
    response.data = {"error": {"code": code, "message": message, "details": _json_safe(response.data)}}
    return response
