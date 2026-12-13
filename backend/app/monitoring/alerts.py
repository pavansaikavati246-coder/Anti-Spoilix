from typing import List


def evaluate_alerts(health_payload: dict) -> List[dict]:
    alerts: List[dict] = []
    if health_payload.get("database") != "healthy":
        alerts.append({"severity": "critical", "code": "DB_DOWN", "message": "PostgreSQL connection unhealthy"})
    inf = health_payload.get("inference", {})
    if inf.get("status") != "healthy":
        alerts.append({"severity": "warning", "code": "INFERENCE_DEGRADED", "message": "AI inference service unavailable"})
    metrics = health_payload.get("metrics", {})
    if metrics.get("api_errors", 0) > 25:
        alerts.append({"severity": "warning", "code": "HIGH_API_ERRORS", "message": "Elevated 5xx error count"})
    return alerts
