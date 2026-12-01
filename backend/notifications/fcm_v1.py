"""
Firebase Cloud Messaging (FCM) HTTP v1 API Dispatcher
===================================================
Replaces the deprecated legacy `fcm.googleapis.com/fcm/send` endpoint in
`populate_core.modules.notifications.fcm.FCMPushBackend` with OAuth 2.0
service-account authentication against:
  https://fcm.googleapis.com/v1/projects/<project_id>/messages:send

All credentials are read strictly from environment / Django settings:
- FCM_SERVICE_ACCOUNT_JSON (raw JSON string or file path), OR
- GOOGLE_APPLICATION_CREDENTIALS (file path), OR
- FCM_PROJECT_ID + FCM_CLIENT_EMAIL + FCM_PRIVATE_KEY
"""

import json
import logging
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

import jwt
from django.conf import settings
from populate_core.conf import conf

logger = logging.getLogger("notifications.fcm_v1")

_OAUTH_TOKEN_URI = "https://oauth2.googleapis.com/token"
_FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging"
_TOKEN_CACHE: dict[str, Any] = {"access_token": None, "expires_at": 0.0, "client_email": None}


def _load_service_account() -> dict[str, str] | None:
    raw_json = os.getenv("FCM_SERVICE_ACCOUNT_JSON") or getattr(settings, "FCM_SERVICE_ACCOUNT_JSON", "")
    gac_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS") or getattr(settings, "GOOGLE_APPLICATION_CREDENTIALS", "")

    data = None
    if raw_json:
        raw_str = str(raw_json).strip()
        if raw_str.startswith("{"):
            data = json.loads(raw_str)
        elif os.path.isfile(raw_str):
            with open(raw_str, "r", encoding="utf-8") as fh:
                data = json.load(fh)
    elif gac_path and os.path.isfile(gac_path):
        with open(gac_path, "r", encoding="utf-8") as fh:
            data = json.load(fh)

    if isinstance(data, dict):
        proj = data.get("project_id", "").strip()
        email = data.get("client_email", "").strip()
        key = str(data.get("private_key", "")).replace("\\n", "\n").strip()
        if proj and email and key:
            return {"project_id": proj, "client_email": email, "private_key": key, "token_uri": data.get("token_uri", _OAUTH_TOKEN_URI)}

    proj = (os.getenv("FCM_PROJECT_ID") or getattr(settings, "FCM_PROJECT_ID", "") or conf.get("FCM_PROJECT_ID") or "").strip()
    email = (os.getenv("FCM_CLIENT_EMAIL") or getattr(settings, "FCM_CLIENT_EMAIL", "") or "").strip()
    key = str(os.getenv("FCM_PRIVATE_KEY") or getattr(settings, "FCM_PRIVATE_KEY", "") or "").replace("\\n", "\n").strip()
    if proj and email and key:
        return {"project_id": proj, "client_email": email, "private_key": key, "token_uri": _OAUTH_TOKEN_URI}
    return None


def _get_oauth_access_token(sa: dict[str, str]) -> str:
    now = time.time()
    if (
        _TOKEN_CACHE["access_token"]
        and _TOKEN_CACHE["client_email"] == sa["client_email"]
        and now < _TOKEN_CACHE["expires_at"] - 60
    ):
        return _TOKEN_CACHE["access_token"]

    assertion = jwt.encode(
        {
            "iss": sa["client_email"],
            "scope": _FCM_SCOPE,
            "aud": sa.get("token_uri") or _OAUTH_TOKEN_URI,
            "iat": int(now),
            "exp": int(now) + 3600,
        },
        sa["private_key"],
        algorithm="RS256",
    )

    body = urllib.parse.urlencode(
        {
            "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
            "assertion": assertion,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        sa.get("token_uri") or _OAUTH_TOKEN_URI,
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        token_data = json.loads(resp.read().decode("utf-8"))

    access_token = token_data["access_token"]
    expires_in = int(token_data.get("expires_in", 3600))
    _TOKEN_CACHE["access_token"] = access_token
    _TOKEN_CACHE["expires_at"] = now + expires_in
    _TOKEN_CACHE["client_email"] = sa["client_email"]
    return access_token


@classmethod
def send_push_notification_v1(
    cls,
    registration_tokens: list[str],
    title: str,
    body: str,
    data: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """FCM HTTP v1 implementation preserving FCMPushBackend's exact interface."""
    if not registration_tokens:
        return {"status": "skipped", "reason": "no_tokens"}

    sa = _load_service_account()
    if not sa:
        logger.info("FCM HTTP v1 service account not configured. Skipping FCM push delivery.")
        return {"status": "skipped", "reason": "no_service_account"}

    try:
        access_token = _get_oauth_access_token(sa)
        url = f"https://fcm.googleapis.com/v1/projects/{sa['project_id']}/messages:send"
        str_data = {str(k): str(v) for k, v in (data or {}).items()}
        results = []

        for token in registration_tokens:
            payload = {
                "message": {
                    "token": token,
                    "notification": {"title": title, "body": body},
                    "data": str_data,
                }
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                results.append(json.loads(resp.read().decode("utf-8")))

        return {"status": "success", "results": results, "result": results[0] if len(results) == 1 else results}
    except Exception as exc:
        logger.error(f"FCM HTTP v1 push notification dispatch failed: {exc}", exc_info=True)
        return {"status": "error", "message": str(exc)}


def apply_fcm_v1_patch() -> None:
    from populate_core.modules.notifications.fcm import FCMPushBackend
    FCMPushBackend.send_push_notification = send_push_notification_v1
