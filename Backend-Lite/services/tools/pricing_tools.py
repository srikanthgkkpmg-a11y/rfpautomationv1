"""Mock pricing tools — swap for real internal pricing database."""

MARGIN_FLOOR_PCT = 25.0


def get_benchmark_fees(participant_count: int) -> dict:
    """Stub: returns per-head fee benchmarks from comparable wins."""
    if participant_count < 1_000:
        return {"low": 38, "mid": 44, "high": 52, "currency": "USD_per_head"}
    elif participant_count < 5_000:
        return {"low": 42, "mid": 46, "high": 54, "currency": "USD_per_head"}
    else:
        return {"low": 38, "mid": 42, "high": 48, "currency": "USD_per_head"}


def calculate_margin(per_head_fee: float, participants: int, cost_per_head: float = 34.0) -> float:
    revenue = per_head_fee * participants
    cost = cost_per_head * participants
    if revenue == 0:
        return 0.0
    return round((revenue - cost) / revenue * 100, 1)
