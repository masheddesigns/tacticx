"""Extensible multi-sport catalog and Cricket tournament registry."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Dict, List


@dataclass(frozen=True)
class SportDefinition:
    id: str
    name: str
    slug: str
    status: str  # "active" | "coming_soon"
    route: str
    formats: List[str]
    description: str


@dataclass(frozen=True)
class CricketTournament:
    id: str
    espn_league_id: str
    name: str
    short_name: str
    scope: str  # "international" | "domestic"
    format: str  # "TEST" | "ODI" | "T20" | "MULTI"
    region: str


SPORTS_CATALOG: List[SportDefinition] = [
    SportDefinition(
        id="football",
        name="Football",
        slug="football",
        status="active",
        route="/",
        formats=["League", "Cup", "UCL", "International"],
        description="Poisson, Dixon-Coles & Elo match intelligence across 16 global leagues and cups.",
    ),
    SportDefinition(
        id="cricket",
        name="Cricket",
        slug="cricket",
        status="active",
        route="/cricket",
        formats=["TEST", "ODI", "T20", "T10"],
        description="International Tests, ODIs, T20Is, T10 and major domestic tournaments with live win-probability modeling.",
    ),
    SportDefinition(
        id="basketball",
        name="Basketball",
        slug="basketball",
        status="active",
        route="/basketball",
        formats=["NBA", "EuroLeague", "FIBA", "NCAA", "WNBA"],
        description="Four-Factors possession pace, Elo spread, quarter markets, and player PRA props (NBA, EuroLeague, FIBA, NCAA).",
    ),
    SportDefinition(
        id="tennis",
        name="Tennis",
        slug="tennis",
        status="active",
        route="/tennis",
        formats=["ATP", "WTA", "Grand Slam"],
        description="Surface-adjusted Elo, serve/return hold-break probabilities, set betting, and total games markets.",
    ),
]


CURATED_CRICKET_TOURNAMENTS: List[CricketTournament] = [
    # International
    CricketTournament("icc_tests", "8039", "ICC Test Championship & Bilateral Tests", "Tests", "international", "TEST", "Global"),
    CricketTournament("icc_odi", "8038", "ICC Men's & Women's ODIs", "ODIs", "international", "ODI", "Global"),
    CricketTournament("icc_t20i", "8604", "ICC Men's & Women's T20Is", "T20Is", "international", "T20", "Global"),
    CricketTournament("icc_cwc_q", "21320", "ICC Cricket World Cup Qualifier", "CWC Qualifier", "international", "ODI", "Global"),
    # Main Domestic T20 Franchises & Cups
    CricketTournament("ipl", "8048", "Indian Premier League", "IPL", "domestic", "T20", "India"),
    CricketTournament("bbl", "8044", "Big Bash League", "BBL", "domestic", "T20", "Australia"),
    CricketTournament("psl", "8679", "Pakistan Super League", "PSL", "domestic", "T20", "Pakistan"),
    CricketTournament("sa20", "21258", "SA20", "SA20", "domestic", "T20", "South Africa"),
    CricketTournament("ilt20", "20921", "International League T20", "ILT20", "domestic", "T20", "UAE"),
    CricketTournament("cpl", "8642", "Caribbean Premier League", "CPL", "domestic", "T20", "West Indies"),
    CricketTournament("smat", "8661", "Syed Mushtaq Ali Trophy", "SMAT", "domestic", "T20", "India"),
    CricketTournament("hundred", "19601", "The Hundred", "The Hundred", "domestic", "T20", "England"),
    CricketTournament("super_smash", "8655", "Super Smash", "Super Smash", "domestic", "T20", "New Zealand"),
    CricketTournament("bpl", "8653", "Bangladesh Premier League", "BPL", "domestic", "T20", "Bangladesh"),
    CricketTournament("abu_dhabi_t10", "19572", "Abu Dhabi T10 League", "Abu Dhabi T10", "domestic", "T10", "UAE"),
    CricketTournament("wpl", "21275", "Women's Premier League", "WPL", "domestic", "T20", "India"),
    CricketTournament("wbbl", "8665", "Women's Big Bash League", "WBBL", "domestic", "T20", "Australia"),
    CricketTournament("t20_blast", "8051", "Vitality T20 Blast", "T20 Blast", "domestic", "T20", "England"),
    CricketTournament("lpl", "19574", "Lanka Premier League", "LPL", "domestic", "T20", "Sri Lanka"),
    CricketTournament("mlc", "21304", "Major League Cricket", "MLC", "domestic", "T20", "USA"),
    CricketTournament("npl", "22001", "Nepal Premier League", "NPL", "domestic", "T20", "Nepal"),
    # Main Domestic First-Class & List A
    CricketTournament("sheffield_shield", "8043", "Sheffield Shield", "Sheffield Shield", "domestic", "TEST", "Australia"),
    CricketTournament("county_champ", "8050", "County Championship", "County Champ", "domestic", "TEST", "England"),
    CricketTournament("ranji_trophy", "8054", "Ranji Trophy", "Ranji Trophy", "domestic", "TEST", "India"),
    CricketTournament("csa_4day", "21185", "CSA 4-Day Series", "CSA 4-Day", "domestic", "TEST", "South Africa"),
]


def get_sports_catalog() -> List[Dict]:
    return [asdict(s) for s in SPORTS_CATALOG]


def get_cricket_tournaments() -> List[Dict]:
    return [asdict(t) for t in CURATED_CRICKET_TOURNAMENTS]


@dataclass(frozen=True)
class BasketballTournament:
    key: str
    espn_slug: str
    name: str
    short_name: str
    tier: str
    region: str


CURATED_BASKETBALL_TOURNAMENTS: List[BasketballTournament] = [
    BasketballTournament("nba", "nba", "National Basketball Association", "NBA", "pro", "USA"),
    BasketballTournament("euroleague", "euroleague", "EuroLeague Basketball", "EuroLeague", "pro", "Europe"),
    BasketballTournament("fiba", "fiba", "FIBA World Cup & Qualifiers", "FIBA", "international", "Global"),
    BasketballTournament("ncaa_m", "mens-college-basketball", "NCAA Division I Men's Basketball", "NCAA M", "college", "USA"),
    BasketballTournament("wnba", "wnba", "Women's National Basketball Association", "WNBA", "pro", "USA"),
]


def get_basketball_tournaments() -> List[Dict]:
    return [asdict(t) for t in CURATED_BASKETBALL_TOURNAMENTS]


@dataclass(frozen=True)
class TennisTournament:
    key: str
    espn_slug: str
    name: str
    short_name: str
    tier: str


CURATED_TENNIS_TOURNAMENTS: List[TennisTournament] = [
    TennisTournament("atp", "atp", "ATP Tour & Next Gen Finals", "ATP", "tour"),
    TennisTournament("wta", "wta", "WTA Tour & Challenger", "WTA", "tour"),
]


def get_tennis_tournaments() -> List[Dict]:
    return [asdict(t) for t in CURATED_TENNIS_TOURNAMENTS]
