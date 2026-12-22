"""Check published transfer comparisons against the saved FPL API responses."""

import csv
import json
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "drafty/data"
PUBLISHED = ROOT / "public/data"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def number(value):
    return int(value) if value not in (None, "") else None


class TransferIntegrityTests(unittest.TestCase):
    def test_all_published_moves_match_api_transactions_and_player_scores(self):
        transactions = read_json(SOURCE / "transactions.json")["transactions"]
        players = {
            player["id"]: player["web_name"]
            for player in read_json(SOURCE / "bootstrap-static.json")["elements"]
        }
        teams = {
            entry["entry_id"]: entry["entry_name"]
            for entry in read_json(SOURCE / "details.json")["league_entries"]
        }
        with (PUBLISHED / "standings_ts.csv").open(
            encoding="utf-8", newline=""
        ) as handle:
            latest = max(int(row["gw"]) for row in csv.DictReader(handle))
        self.assertGreater(latest, 0, "No published gameweeks to verify")

        for gw in range(1, latest + 1):
            with self.subTest(gw=gw):
                scores = read_json(SOURCE / "gw" / f"{gw}_live.json")["elements"]
                expected = []
                for move in transactions:
                    if move["event"] != gw or move["result"] != "a":
                        continue
                    incoming = (
                        scores.get(str(move["element_in"]), {})
                        .get("stats", {})
                        .get("total_points")
                    )
                    outgoing = (
                        scores.get(str(move["element_out"]), {})
                        .get("stats", {})
                        .get("total_points")
                    )
                    net = (
                        incoming - outgoing
                        if incoming is not None and outgoing is not None
                        else None
                    )
                    expected.append(
                        (
                            teams[move["entry"]],
                            move["kind"],
                            gw,
                            gw,
                            players[move["element_in"]],
                            incoming,
                            players[move["element_out"]],
                            outgoing,
                            net,
                        )
                    )
                with (PUBLISHED / f"blunders_{gw}.csv").open(
                    encoding="utf-8", newline=""
                ) as handle:
                    actual = [
                        (
                            row["team"],
                            row["waiver_or_free"],
                            number(row["waiver_gw"]),
                            number(row["scored_gw"]),
                            row["player_in"],
                            number(row["player_in_pts"]),
                            row["player_out"],
                            number(row["player_out_pts"]),
                            number(row["net_pts"]),
                        )
                        for row in csv.DictReader(handle)
                    ]
                self.assertCountEqual(
                    actual,
                    expected,
                    f"GW{gw} transfer export differs from the saved API transactions or scores. "
                    f"Missing/incorrect: {list((Counter(expected) - Counter(actual)).elements())}; "
                    f"unexpected: {list((Counter(actual) - Counter(expected)).elements())}",
                )


if __name__ == "__main__":
    unittest.main()
