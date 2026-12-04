"""MiroFish provider interface + adapters (Phase 16).

Application code depends only on ``MiroFishProvider``. Concrete adapters:
``DisabledProvider`` (honest unavailability) and ``HttpProvider`` (bounded
timeout/retries against a trusted configured endpoint). Secrets never enter
logs: only error codes plus redacted details leave this module.
"""
from __future__ import annotations

import asyncio
import json
import math
from abc import ABC, abstractmethod
from typing import Any, Dict, Optional

from app.services.mirofish import config as config_mod
from app.services.mirofish.errors import (
    CONTRACT_MISMATCH,
    INVALID_RESPONSE,
    PROVIDER_DISABLED,
    PROVIDER_ERROR,
    PROVIDER_NOT_CONFIGURED,
    PROVIDER_RATE_LIMITED,
    PROVIDER_TIMEOUT,
    RESPONSE_TOO_LARGE,
    MiroFishError,
)


class MiroFishProvider(ABC):
    name: str = "base"

    @abstractmethod
    async def run_scenario(self, request_json: str) -> Dict[str, Any]:
        """Execute one scenario. Returns the raw decoded response mapping."""
        ...


class DisabledProvider(MiroFishProvider):
    name = "disabled"

    async def run_scenario(self, request_json: str) -> Dict[str, Any]:
        raise MiroFishError(PROVIDER_NOT_CONFIGURED,
                            "MiroFish is not configured (no external service bound)")


def _poisson_metrics(hl: float, al: float, max_goals: int = 8) -> Dict[str, float]:
    """Compute independent Poisson 1X2, Over 2.5, and BTTS probabilities."""
    hl = max(0.05, float(hl))
    al = max(0.05, float(al))
    ph = [math.exp(-hl) * (hl ** i) / math.factorial(i) for i in range(max_goals + 1)]
    pa = [math.exp(-al) * (al ** j) / math.factorial(j) for j in range(max_goals + 1)]
    home_p = draw_p = away_p = over25_p = btts_p = total_p = 0.0
    for i, pi in enumerate(ph):
        for j, pj in enumerate(pa):
            p = pi * pj
            total_p += p
            if i > j:
                home_p += p
            elif i == j:
                draw_p += p
            else:
                away_p += p
            if i + j >= 3:
                over25_p += p
            if i >= 1 and j >= 1:
                btts_p += p
    norm = total_p if total_p > 0 else 1.0
    return {
        "home": home_p / norm,
        "draw": draw_p / norm,
        "away": away_p / norm,
        "over_2_5": over25_p / norm,
        "btts": btts_p / norm,
    }


class LocalSimulationProvider(MiroFishProvider):
    name = "local"

    def __init__(self, config=None):
        self._config = config or config_mod.load_config()

    async def run_scenario(self, request_json: str) -> Dict[str, Any]:
        try:
            payload = json.loads(request_json)
        except Exception:
            raise MiroFishError(INVALID_RESPONSE, "malformed request JSON")

        match_id = payload.get("match_id", 0)
        cutoff = payload.get("cutoff", "")
        scenario = payload.get("scenario", {}) or {}
        scenario_id = scenario.get("scenario_id", "baseline")
        scenario_hash = scenario.get("scenario_hash", "")
        baseline_hashes = payload.get("baseline_hashes", {}) or {}
        baseline_prediction_hash = baseline_hashes.get("baseline_prediction", "")
        intelligence_snapshot_hash = baseline_hashes.get("intelligence_snapshot", "")
        home_team = (payload.get("home_team") or {}).get("name", "Home")
        away_team = (payload.get("away_team") or {}).get("name", "Away")

        expected_goals = payload.get("expected_goals") or {}
        core_pred = payload.get("core_prediction") or {}
        derived = payload.get("derived_probabilities") or {}
        uncertainty = payload.get("uncertainty") or {}
        disagreement = payload.get("model_disagreement") or {}
        completeness = payload.get("data_completeness") or {}
        params = scenario.get("parameters") or {}

        base_hl = float(expected_goals.get("home_lambda") or 1.35)
        base_al = float(expected_goals.get("away_lambda") or 1.15)
        home_mult = float(params.get("home_mult", 1.0) or 1.0)
        away_mult = float(params.get("away_mult", 1.0) or 1.0)
        scenario_desc = str(params.get("description") or f"Scenario {scenario_id}")

        sim_hl = max(0.15, round(base_hl * home_mult, 3))
        sim_al = max(0.15, round(base_al * away_mult, 3))
        sim_total = round(sim_hl + sim_al, 3)

        base_m = _poisson_metrics(base_hl, base_al)
        sim_m = _poisson_metrics(sim_hl, sim_al)

        delta_h_pp = round((sim_m["home"] - base_m["home"]) * 100.0, 1)
        delta_d_pp = round((sim_m["draw"] - base_m["draw"]) * 100.0, 1)
        delta_a_pp = round((sim_m["away"] - base_m["away"]) * 100.0, 1)
        delta_o25_pp = round((sim_m["over_2_5"] - base_m["over_2_5"]) * 100.0, 1)
        delta_btts_pp = round((sim_m["btts"] - base_m["btts"]) * 100.0, 1)

        core_h = round(float(core_pred.get("home", base_m["home"])) * 100.0, 1)
        core_d = round(float(core_pred.get("draw", base_m["draw"])) * 100.0, 1)
        core_a = round(float(core_pred.get("away", base_m["away"])) * 100.0, 1)
        base_o25 = round(float(derived.get("over_2_5", base_m["over_2_5"])) * 100.0, 1)
        base_btts = round(float(derived.get("btts_yes", base_m["btts"])) * 100.0, 1)

        unc_level = str(uncertainty.get("level") or uncertainty.get("tier") or "moderate")
        disagree_level = str(disagreement.get("level") or "low")
        comp_score = completeness.get("score")
        comp_str = f"{round(float(comp_score) * 100)}%" if isinstance(comp_score, (int, float)) else "standard"

        observations = [
            {
                "kind": "sensitivity",
                "statement": (
                    f"Under this scenario ({scenario_id}: {scenario_desc}), simulated xG for "
                    f"{home_team} vs {away_team} shifts from {base_hl:.2f}-{base_al:.2f} to "
                    f"{sim_hl:.2f}-{sim_al:.2f} ({sim_total:.2f} total), producing 1X2 sensitivity "
                    f"deltas of Home {delta_h_pp:+.1f}pp, Draw {delta_d_pp:+.1f}pp, Away {delta_a_pp:+.1f}pp "
                    f"and Over 2.5 {delta_o25_pp:+.1f}pp / BTTS {delta_btts_pp:+.1f}pp."
                ),
                "detail": {
                    "scenario_id": scenario_id,
                    "home_mult": home_mult,
                    "away_mult": away_mult,
                    "baseline_xg": {"home": round(base_hl, 3), "away": round(base_al, 3)},
                    "simulated_xg": {"home": sim_hl, "away": sim_al, "total": sim_total},
                    "delta_pp": {
                        "home": delta_h_pp,
                        "draw": delta_d_pp,
                        "away": delta_a_pp,
                        "over_2_5": delta_o25_pp,
                        "btts": delta_btts_pp,
                    },
                },
            },
            {
                "kind": "divergence",
                "statement": (
                    f"The simulation indicates {unc_level} outcome uncertainty and {disagree_level} "
                    f"cross-model disagreement around the {core_h:.1f}% / {core_d:.1f}% / {core_a:.1f}% "
                    f"baseline 1X2 profile (Over 2.5 baseline {base_o25:.1f}%, BTTS {base_btts:.1f}%)."
                ),
                "detail": {
                    "scenario_id": scenario_id,
                    "uncertainty_level": unc_level,
                    "model_disagreement": disagree_level,
                    "baseline_1x2_pct": {"home": core_h, "draw": core_d, "away": core_a},
                },
            },
            {
                "kind": "caveat",
                "statement": (
                    f"This scenario was associated with {comp_str} pre-match data completeness; "
                    f"outputs represent qualitative tactical stress-testing only and do not alter "
                    f"statistical predictions."
                ),
                "detail": {
                    "scenario_id": scenario_id,
                    "data_completeness": comp_str,
                    "mode": "qualitative_simulation",
                },
            },
        ]

        narrative = (
            f"Under this scenario ({scenario_id}), the simulation indicates that {home_team} "
            f"(simulated xG {sim_hl:.2f}) and {away_team} (simulated xG {sim_al:.2f}) experience "
            f"a {delta_o25_pp:+.1f}pp shift in Over 2.5 sensitivity and {delta_h_pp:+.1f}pp / "
            f"{delta_a_pp:+.1f}pp swing in home/away win balance. The simulated environment produced "
            f"this stress-test relative to the {core_h:.1f}%-{core_d:.1f}%-{core_a:.1f}% statistical "
            f"baseline with {unc_level} uncertainty and {comp_str} data coverage."
        )

        return {
            "contract_version": "mirofish_contract_v1",
            "match_id": match_id,
            "cutoff": cutoff,
            "scenario_id": scenario_id,
            "scenario_hash": scenario_hash,
            "baseline_prediction_hash": baseline_prediction_hash,
            "intelligence_snapshot_hash": intelligence_snapshot_hash,
            "provider": self.name,
            "structured_observations": observations,
            "narrative": narrative,
            "warnings": [],
            "provenance": {
                "provider": self.name,
                "mode": "local_simulation",
                "scenario_id": scenario_id,
            },
        }


def select_provider() -> MiroFishProvider:
    """Provider selection from trusted configuration only (never user input)."""
    config = config_mod.load_config()
    if not config.enabled or not config.endpoint:
        return DisabledProvider()
    if config.endpoint in ("local", "internal", "simulated"):
        return LocalSimulationProvider(config)
    return HttpProvider(config)


class HttpProvider(MiroFishProvider):
    name = "http"

    def __init__(self, config=None):
        self._config = config or config_mod.load_config()

    def _auth_headers(self) -> Dict[str, str]:
        # Secret is read here and used only on the wire; it is never logged.
        # Diagnostics elsewhere report presence only.
        from app.config import get_settings
        api_key = get_settings().MIROFISH_API_KEY.strip()
        headers = {"Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        return headers

    async def run_scenario(self, request_json: str) -> Dict[str, Any]:
        import httpx

        config = self._config
        if len(request_json.encode()) > config.response_max_bytes * 4:
            raise MiroFishError(PROVIDER_ERROR, "request exceeds size budget")
        last_error: Optional[MiroFishError] = None
        for attempt in range(max(1, config.retry_attempts + 1)):
            try:
                async with httpx.AsyncClient(
                        timeout=config.timeout_seconds) as client:
                    response = await client.post(
                        config.endpoint, content=request_json,
                        headers=self._auth_headers())
                if response.status_code == 429:
                    last_error = MiroFishError(
                        PROVIDER_RATE_LIMITED,
                        f"provider rate limited (HTTP 429, attempt {attempt + 1})")
                elif 500 <= response.status_code < 600:
                    last_error = MiroFishError(
                        PROVIDER_ERROR,
                        f"provider server error (HTTP {response.status_code})")
                elif 400 <= response.status_code < 500:
                    # Client/contract errors must not be retried.
                    raise MiroFishError(
                        CONTRACT_MISMATCH,
                        f"provider rejected request (HTTP {response.status_code})")
                else:
                    raw = response.content
                    if len(raw) > config.response_max_bytes:
                        raise MiroFishError(
                            RESPONSE_TOO_LARGE,
                            f"response {len(raw)} bytes exceeds "
                            f"{config.response_max_bytes}")
                    try:
                        decoded = json.loads(raw.decode("utf-8"))
                    except Exception:
                        raise MiroFishError(INVALID_RESPONSE, "malformed JSON")
                    if not isinstance(decoded, dict):
                        raise MiroFishError(INVALID_RESPONSE,
                                            "top-level JSON is not an object")
                    return decoded
            except MiroFishError as exc:
                if exc.code in (CONTRACT_MISMATCH, RESPONSE_TOO_LARGE,
                                INVALID_RESPONSE):
                    raise
                last_error = exc
            except (asyncio.TimeoutError, TimeoutError):
                last_error = MiroFishError(
                    PROVIDER_TIMEOUT,
                    f"provider timed out after {config.timeout_seconds}s")
            except Exception as exc:
                last_error = MiroFishError(
                    PROVIDER_ERROR, f"transport failure: {type(exc).__name__}")
            if attempt < config.retry_attempts:
                await asyncio.sleep(config.retry_base_seconds * (2 ** attempt))
        raise last_error or MiroFishError(PROVIDER_ERROR, "unknown provider failure")


def provider_status() -> Dict[str, str]:
    """Machine-readable availability without touching the network."""
    config = config_mod.load_config()
    if not config.enabled:
        return {"status": "unavailable", "reason": PROVIDER_DISABLED}
    if not config.endpoint:
        return {"status": "unavailable", "reason": PROVIDER_NOT_CONFIGURED}
    if config.endpoint in ("local", "internal", "simulated"):
        return {"status": "configured", "reason": "local simulation engine"}
    return {"status": "configured", "reason": "endpoint present"}
