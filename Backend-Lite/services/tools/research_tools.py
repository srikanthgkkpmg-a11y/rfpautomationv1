"""Mock research tools — swap these for real SEC EDGAR / news API calls."""


def query_form_5500(client_name: str) -> dict:
    """Stub: pulls plan data from SEC EDGAR Form 5500 filing."""
    return {
        "plan_name": f"{client_name} 401(k) Plan",
        "participants": 2847,
        "plan_assets_mm": 412,
        "current_recordkeeper": "Fidelity",
        "plan_year": 2024,
        "employer_ein": "12-3456789",
        "plan_type": "401(k)",
    }


def search_recent_news(client_name: str) -> list[dict]:
    """Stub: returns recent news headlines for the prospect."""
    return [
        {
            "headline": f"{client_name} expands operations into new markets",
            "date": "2025-Q4",
            "relevance": "growth signal — potential headcount increase",
        },
        {
            "headline": f"{client_name} reports 12% YoY headcount growth",
            "date": "2025-Q3",
            "relevance": "participant count likely to rise",
        },
    ]


def get_prior_rfp_history(client_name: str) -> list[dict]:
    """Stub: returns internal win/loss history with this client."""
    return [
        {
            "year": 2022,
            "outcome": "lost",
            "competitor": "Fidelity",
            "reason": "incumbent advantage / pricing",
            "notes": "Client cited long Fidelity relationship",
        },
    ]
