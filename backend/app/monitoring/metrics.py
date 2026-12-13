class MetricsStore:
    def __init__(self) -> None:
        self.total_requests: int = 0
        self.total_detections: int = 0
        self.total_spoilers: int = 0
        self.total_blocked: int = 0
        self.api_errors: int = 0
        self.inference_errors: int = 0
        self._latency_sum_ms: float = 0.0

    def record_request(self) -> None:
        self.total_requests += 1

    def record_api_error(self) -> None:
        self.api_errors += 1

    def record_inference_error(self) -> None:
        self.inference_errors += 1

    def record_detection(self, latency_ms: float, spoilers: int, blocked: int) -> None:
        self.total_detections += 1
        self.total_spoilers += spoilers
        self.total_blocked += blocked
        self._latency_sum_ms += latency_ms

    def snapshot(self) -> dict:
        avg_latency = (
            round(self._latency_sum_ms / self.total_detections, 2)
            if self.total_detections > 0
            else 0.0
        )
        return {
            "total_requests": self.total_requests,
            "total_detections": self.total_detections,
            "total_spoilers": self.total_spoilers,
            "total_blocked": self.total_blocked,
            "api_errors": self.api_errors,
            "inference_errors": self.inference_errors,
            "avg_detection_latency_ms": avg_latency,
        }


metrics_store = MetricsStore()
