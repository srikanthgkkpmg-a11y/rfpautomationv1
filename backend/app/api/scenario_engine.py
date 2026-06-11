import pandas as pd
from typing import Dict, List
import re


class ScenarioEngine:
    def __init__(self, csv_path: str):
        self.df = pd.read_csv(csv_path, on_bad_lines="skip")
        self.index = self._build_index()

    # -----------------------------------------
    # ✅ Build scenario clusters
    # -----------------------------------------
    def _build_index(self):
        print("\n" + "="*100)
        print("Building Scenario Clusters....")

        scenarios = {}
        print(f"\n Current Scenarios : {scenarios}")


        for _, row in self.df.iterrows():
            prompt = row["Prompt"].strip()
            print(f"\n Prompt : {prompt}")
            metric = row["Metric"].strip()
            print(f" Metric : {metric}")

            if prompt not in scenarios:
                scenarios[prompt] = {
                    "summary": row["Summary"],
                    "metrics": {}
                }

            scenarios[prompt]["metrics"][metric] = {
                "current": row["Current"],
                "projected": row["Projected"],
                "delta": row["Delta"],
                "direction": row["Direction"],
                "rationale": row["Rationale"]
            }
        print(f"Updated Scenarios : {scenarios}")
        print( "="*100 + "\n")
        return scenarios

    # -----------------------------------------
    # ✅ Find closest matching scenario
    # -----------------------------------------
    def match_scenario(self, query: str) -> Dict:
        query = query.lower()

        best_match = None
        best_score = 0

        for prompt in self.index.keys():
            score = self._similarity(query, prompt.lower())

            if score > best_score:
                best_score = score
                best_match = prompt

        if best_match:
            return {
                "matched_prompt": best_match,
                "confidence": best_score,
                "data": self.index[best_match]
            }
            print(f"matched_prompt:  {best_match},\nconfidence:  {best_score}, \ndata:  {self.index[best_match]}")

        return {}

    # -----------------------------------------
    # ✅ Simple similarity (can upgrade later)
    # -----------------------------------------
    def _similarity(self, q1: str, q2: str) -> float:
        set1 = set(re.findall(r"\w+", q1))
        set2 = set(re.findall(r"\w+", q2))

        if not set1 or not set2:
            return 0.0

        return len(set1 & set2) / len(set1 | set2)