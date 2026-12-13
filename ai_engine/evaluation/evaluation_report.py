from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Dict


def write_evaluation_report(report: Dict[str, object], output_path: Path) -> Path:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        **report,
    }
    output_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return output_path
