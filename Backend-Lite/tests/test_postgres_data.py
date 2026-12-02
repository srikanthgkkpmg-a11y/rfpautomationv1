"""Offline tests: no database or cloud services are contacted."""
import os
import sqlite3
import unittest
from datetime import date
from unittest.mock import MagicMock, patch

import openpyxl
import psycopg
from fastapi import HTTPException

from db import load_data, settings, vanguard_db
from services.scorecard import build_scorecard
from services.users import USERS


class PostgresDataTests(unittest.TestCase):
    def test_connection_settings_precedence_and_escaping(self):
        with patch.dict(os.environ, {
            "POSTGRES_HOST": "localhost", "POSTGRES_PORT": "5433",
            "POSTGRES_DB": "sales db", "POSTGRES_USER": "a@b", "POSTGRES_PASSWORD": "x:/?#",
        }, clear=True):
            self.assertEqual(settings.database_url(), "postgresql://a%40b:x%3A%2F%3F%23@localhost:5433/sales%20db")
            os.environ["DATABASE_URL"] = "postgresql://override/sales"
            self.assertEqual(settings.database_url(), "postgresql://override/sales")

    def test_read_only_schema_and_connection_failure(self):
        connection = MagicMock()
        with patch.object(psycopg, "connect") as connect:
            connect.return_value.__enter__.return_value = connection
            list(vanguard_db.get_db())
            self.assertEqual(connection.execute.call_args_list[0].args, ("SET TRANSACTION READ ONLY",))
            self.assertEqual(connection.execute.call_args_list[1].args[1], (f'"{settings.VANGUARD_SCHEMA}", pg_catalog',))
        with patch.object(psycopg, "connect", side_effect=psycopg.OperationalError("offline")):
            with self.assertRaises(HTTPException) as error:
                list(vanguard_db.get_db())
            self.assertEqual(error.exception.status_code, 503)

    def test_numeric_results_are_plain_numbers(self):
        loader = vanguard_db.NumericLoader(0, None)
        self.assertEqual(loader.load(b"17540000000"), 17540000000)
        self.assertIsInstance(loader.load(b"17540000000.0000"), int)
        self.assertEqual(loader.load(b"87.8333"), 87.8333)
        self.assertIsInstance(loader.load(b"87.8333"), float)

    def test_import_uses_bigint_and_transactional_upserts(self):
        connection = MagicMock()
        connection.execute.return_value.fetchone.return_value = ("mapped-client",)
        with patch.object(load_data, "create_engine") as create_engine:
            create_engine.return_value.raw_connection.return_value.driver_connection = connection
            counts = load_data.load(load_data.DEFAULT_EXCEL)
            self.assertEqual(counts["sales_reps"], 17)
            self.assertEqual(counts["clients"], 104)
            self.assertEqual(sum(counts.values()), 4984)
            self.assertNotIn("rep_client_map", counts)
            statements = [call.args[0].as_string() for call in connection.execute.call_args_list
                          if isinstance(call.args[0], psycopg.sql.Composable)]
            self.assertTrue(any('"annual_quota_usd" BIGINT' in query for query in statements))
            uploads = connection.cursor.return_value.__enter__.return_value.executemany.call_args_list
            self.assertTrue(all("ON CONFLICT (id) DO UPDATE" in call.args[0].as_string() for call in uploads))
            self.assertFalse(any("DROP TABLE" in query for query in statements))
            self.assertFalse(any("DELETE FROM" in query for query in statements))
            self.assertTrue(create_engine.call_args.args[0].startswith("postgresql+psycopg://"))
            connection.commit.assert_called_once_with()
            connection.rollback.assert_not_called()

    def test_replacement_removes_only_obsolete_imported_rows(self):
        connection = MagicMock()
        with patch.object(load_data, "create_engine") as create_engine:
            create_engine.return_value.raw_connection.return_value.driver_connection = connection
            counts = load_data.load(load_data.DEFAULT_EXCEL, replace=True)
        deletes = [call for call in connection.execute.call_args_list
                   if str(call.args[0]).startswith("DELETE FROM") or
                   (isinstance(call.args[0], psycopg.sql.Composable) and call.args[0].as_string().startswith("DELETE FROM"))]
        self.assertEqual(len(deletes), len(counts))
        client_delete = next(call for call in deletes if isinstance(call.args[0], psycopg.sql.Composable)
                             and '"clients"' in call.args[0].as_string())
        self.assertEqual(len(client_delete.args[1][0]), 104)
        mapping_writes = [call for call in connection.execute.call_args_list
                          if isinstance(call.args[0], str) and call.args[0].startswith("INSERT INTO client_map")]
        self.assertEqual(len(mapping_writes), 4)
        self.assertLess(connection.execute.call_args_list.index(mapping_writes[-1]),
                        connection.execute.call_args_list.index(client_delete))
        connection.commit.assert_called_once_with()

    def test_import_failure_rolls_back(self):
        with patch.object(load_data, "create_engine") as create_engine:
            connection = create_engine.return_value.raw_connection.return_value.driver_connection
            connection.cursor.return_value.__enter__.return_value.executemany.side_effect = ValueError("invalid row")
            with self.assertRaisesRegex(ValueError, "invalid row"):
                load_data.load(load_data.DEFAULT_EXCEL)
            connection.rollback.assert_called_once_with()
            connection.commit.assert_not_called()


class WorkbookScorecardTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = sqlite3.connect(":memory:")
        cls.db.row_factory = sqlite3.Row
        cls.tables = {}
        wb = openpyxl.load_workbook(load_data.DEFAULT_EXCEL, read_only=True, data_only=True)
        try:
            for ws in wb:
                if ws.title in load_data.SKIP_SHEETS:
                    continue
                rows = iter(ws.values)
                headers = next(rows)
                data = list(rows)
                cls.tables[ws.title] = [dict(zip(headers, row)) for row in data]
                columns = ", ".join(f'"{header}"' for header in headers)
                cls.db.execute(f'CREATE TABLE "{ws.title}" ({columns})')
                marks = ", ".join("?" for _ in headers)
                cls.db.executemany(f'INSERT INTO "{ws.title}" VALUES ({marks})', data)
        finally:
            wb.close()

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def execute(self, query, params=()):
        return self.db.execute(query.replace("%s", "?"), params)

    def test_each_login_sees_only_assigned_clients_and_values(self):
        seen = set()
        for _, name in USERS.values():
            with self.subTest(rep=name):
                rep = next(r for r in self.tables["sales_reps"] if r["full_name"] == name)
                data = build_scorecard(self, rep, date(2026, 11, 19))
                clients = [c for c in self.tables["clients"] if c["rep_id"] == rep["id"]]
                current = [c for c in clients if c["status"] == "current"]
                ids = {c["id"] for c in clients}
                self.assertEqual({c["id"] for c in data["clients"]}, ids)
                self.assertTrue(seen.isdisjoint(ids))
                seen.update(ids)
                self.assertEqual(data["rep"]["scope"], "individual")
                self.assertEqual(data["rep"]["repCount"], 1)
                self.assertEqual(data["kpis"]["bookAumM"], round(sum(c["aum_usd"] for c in current) / 1e6))
                self.assertEqual(data["kpis"]["currentPlans"], len(current))
                self.assertEqual(data["kpis"]["prospects"], len(clients) - len(current))
                self.assertEqual(data["kpis"]["quotaUsdM"], round(rep["annual_quota_usd"] / 1e6))
                sales = [s for s in self.tables["sales_results"] if s["rep_id"] == rep["id"] and s["quarter"].startswith("2026")]
                self.assertEqual(data["kpis"]["newAumUsdM"], round(sum(s["actual_usd"] for s in sales) / 1e6))
                actions = [n for n in self.tables["next_best_actions"] if n["rep_id"] == rep["id"]]
                self.assertEqual(data["nba"]["total"], len(actions))
                self.assertEqual(data["nba"]["completed"], sum(bool(n["completed_at"]) for n in actions))

    def test_leadership_covers_all_reps_without_hierarchy(self):
        all_names = {r["full_name"] for r in self.tables["sales_reps"]}
        payloads = []
        for _, name in USERS.values():
            rep = next(r for r in self.tables["sales_reps"] if r["full_name"] == name)
            team = build_scorecard(self, rep, date(2026, 11, 19))["team"]
            self.assertEqual({r["name"] for r in team["reps"]}, all_names)
            self.assertEqual(team["repCount"], len(all_names))
            self.assertNotIn("reporting to", team["label"])
            payloads.append(team)
        self.assertTrue(all(team == payloads[0] for team in payloads))
        for forecast in payloads[0]["forecast"]:
            sales = [s for s in self.tables["sales_results"] if s["quarter"] == f'2026-{forecast["q"]}']
            self.assertEqual(forecast["actual"], round(sum(s["actual_usd"] for s in sales) / 1e9, 2))
            self.assertEqual(forecast["commit"], round(sum(s["commit_usd"] for s in sales) / 1e9, 2))


if __name__ == "__main__":
    unittest.main()
