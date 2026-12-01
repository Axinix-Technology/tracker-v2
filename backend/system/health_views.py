import json
from pathlib import Path

from django.conf import settings
from django.core.cache import cache
from django.db import connection
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthView(APIView):
    """Unauthenticated minimal liveness & DB + cache readiness probe."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        db_ok = False
        cache_ok = False
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            db_ok = True
        except Exception:
            db_ok = False

        try:
            cache.set("__health_probe__", "1", timeout=5)
            cache_ok = cache.get("__health_probe__") == "1"
        except Exception:
            cache_ok = False

        healthy = db_ok and cache_ok
        return Response(
            {
                "status": "healthy" if healthy else "degraded",
                "database": "ok" if db_ok else "error",
                "cache": "ok" if cache_ok else "error",
            },
            status=200 if healthy else 503,
        )


class VersionView(APIView):
    """Unauthenticated minimal version endpoint backed by version.json."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        version = "4.5.0"
        version_file = Path(settings.BASE_DIR).parent / "version.json"
        if version_file.exists():
            try:
                data = json.loads(version_file.read_text(encoding="utf-8"))
                version = data.get("version", version)
            except Exception:
                pass
        return Response({"version": version})
