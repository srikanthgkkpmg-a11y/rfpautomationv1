import pandas as pd
import re
from typing import Dict, Any


# -----------------------------------------
# ✅ Simple Logger Utility
# -----------------------------------------
def log(message, level="INFO"):
    print(f"[{level}] {message}")


def log_section(title):
    print("\n" + "=" * 60)
    print(f"🔹 {title}")
    print("=" * 60)


# -----------------------------------------
# ✅ Dependency Extraction
# -----------------------------------------
def extract_dependencies(equation: str, all_formula_names: list):
    """
    Match dependency names based on known formula labels
    instead of splitting by text.
    """

    deps = []

    for name in all_formula_names:
        if name in equation:
            deps.append(name)

    return deps


# -----------------------------------------
# ✅ Load CSV into structured registry
# -----------------------------------------
def load_formula_definitions(csv_path: str) -> Dict:
    log_section("LOADING FORMULA DEFINITIONS")

    df = pd.read_csv(csv_path, on_bad_lines="skip")

    formulas = {}
    all_names = df["What it Calculates"].tolist()

    for _, row in df.iterrows():
        name = row["What it Calculates"].strip()
        equation = row["Equation"].strip()

        # ✅ Extract dependencies using name matching
        dependencies = [n for n in all_names if n in equation]
        invalid_tokens = {"or", "and"}

        dependencies = [d for d in dependencies if d.lower() not in invalid_tokens]
        formulas[name] = {
            "equation": equation,
            "dependencies": dependencies,
        }

        log(f"{name} → deps: {dependencies}", "DEBUG")

    # 🔥 ✅ CRITICAL: FORCE OVERRIDES
    log_section("APPLYING CRITICAL DEPENDENCY OVERRIDES")

    formulas["ADP Spread"] = formulas.get("ADP Spread", {})
    formulas["ADP Spread"]["dependencies"] = ["ADP (NHCE)", "ADP (HCE)"]

    formulas["Participation Rate"]["dependencies"] = [
        "Participants", "Eligible Population"
    ]

    formulas["Eligible Population"]["dependencies"] = [
        "Total Employees", "Eligibility Rate"
    ]

    log("✅ Overrides applied:", "DEBUG")
    log(f"ADP Spread → {formulas['ADP Spread']['dependencies']}", "DEBUG")

    return formulas


# -----------------------------------------
# ✅ Formula Registry Engine
# -----------------------------------------
class FormulaRegistry:
    def __init__(self, formula_defs: Dict):
        log_section("INITIALIZING FORMULA REGISTRY")

        self.formula_defs = formula_defs
        self.functions = {}
        self._register_core_functions()

        log(f"✅ Registered {len(self.functions)} executable formulas")

    # -----------------------------------------
    # ✅ Register executable formulas
    # -----------------------------------------
    def _register_core_functions(self):

        self.functions["Participation Rate"] = lambda ctx: (
            ctx["Participants"] / ctx["Eligible Population"]
        )

        self.functions["Eligible Population"] = lambda ctx: (
            ctx["Total Employees"] * ctx["Eligibility Rate"]
        )

        self.functions["Number of Participants"] = lambda ctx: (
            ctx["Eligible Population"] * ctx["Participation Rate"]
        )

        self.functions["Employee Deferral Rate (with escalation)"] = lambda ctx: min(
            ctx["Default Rate"] + (ctx["Escalation Rate"] * ctx["Years"]),
            ctx["Escalation Cap"]
        )

        self.functions["Employer Match per Participant"] = lambda ctx: (
            min(ctx["Deferral Rate"], ctx["Match Cap"]) *
            ctx["Match Rate"] *
            ctx["Salary"]
        )

        self.functions["Total Employer Match Cost"] = lambda ctx: sum(
            ctx.get("Employer Match per Participant List", [])
        )

        self.functions["ADP (NHCE)"] = lambda ctx: (
            sum(ctx.get("NHCE Deferrals", [])) / max(len(ctx.get("NHCE Deferrals", [])), 1)
        )

        self.functions["ADP (HCE)"] = lambda ctx: (
            sum(ctx.get("HCE Deferrals", [])) / max(len(ctx.get("HCE Deferrals", [])), 1)
        )
        # self.functions["ADP (HCE)"] = lambda ctx: sum(ctx["HCE Deferrals"]) / len(ctx["HCE Deferrals"])

        self.functions["ADP Spread"] = lambda ctx: (
            ctx["ADP (NHCE)"] - ctx["ADP (HCE)"]
        )

    # -----------------------------------------
    # ✅ Compute with dependency tracing
    # -----------------------------------------
    def compute(self, key: str, context: Dict[str, Any]) -> Any:

        log(f"🧮 Computing: {key}", "STEP")

        if key in context:
            log(f"✔ Found in context: {key} = {context[key]}", "DEBUG")
            return context[key]

        if key not in self.functions:
            raise Exception(f"❌ No registered function for: {key}")

        deps = self.formula_defs.get(key, {}).get("dependencies", [])
        inputs = self.formula_defs.get(key, {}).get("inputs", [])

        # ✅ Resolve dependencies
        for dep in deps:
            if dep not in context:
                if dep in self.functions:
                    log(f"→ Resolving dependency: {dep}", "TRACE")
                    context[dep] = self.compute(dep, context)
                else:
                    raise Exception(f"❌ Missing dependency: {dep}")

        # ✅ Validate inputs
        for inp in inputs:
            if inp not in context:
                log(f"⚠️ Missing input (expected in context): {inp}", "WARN")
        # Compute value
        result = self.functions[key](context)

        context[key] = result

        log(f"✅ Computed {key}: {result}", "SUCCESS")

        return result


# -----------------------------------------
# ✅ Simulation Engine (WITH TRACE)
# -----------------------------------------
def simulate_metrics(registry: FormulaRegistry, base_context: Dict, scenario: Dict, years: int = 5):

    log_section("STARTING SIMULATION")

    log("Base Context:")
    for k, v in base_context.items():
        log(f"  {k}: {v}", "DEBUG")

    log(f"Scenario: {scenario}", "INFO")

    trajectory = {
        "participation": [],
        "deferral": [],
        "adp": [],
        "cost": []
    }

    for i in range(years):
        year = 2025 + i

        log_section(f"YEAR {year}")

        ctx_before = base_context.copy()
        ctx_after = base_context.copy()

        # ---------------------------------
        # ✅ Apply Scenario Changes
        # ---------------------------------
        log("Applying scenario changes...", "STEP")

        if scenario.get("type") == "eligibility_reduction":
            old = ctx_after.get("Eligibility Rate", 0.7)
            ctx_after["Eligibility Rate"] = min(1.0, old + 0.1)
            log(f"Eligibility Rate changed: {old} → {ctx_after['Eligibility Rate']}", "DEBUG")

        if scenario.get("type") == "match_increase":
            old = ctx_after.get("Match Rate", 0.5)
            ctx_after["Match Rate"] = old * 2
            log(f"Match Rate changed: {old} → {ctx_after['Match Rate']}", "DEBUG")

        # ---------------------------------
        # ✅ Compute Metrics
        # ---------------------------------
        log("Computing metrics...", "STEP")

        p_before = registry.compute("Participation Rate", ctx_before)
        p_after = registry.compute("Participation Rate", ctx_after)

        ctx_before["Years"] = i

        d_before = registry.compute(
            "Employee Deferral Rate (with escalation)",
            ctx_before
        )
        ctx_after["Years"] = i

        d_after = registry.compute(
            "Employee Deferral Rate (with escalation)",
            ctx_after
        )
        if "auto-escalation" in scenario.get("prompt", "").lower():
            ctx_after["NHCE Deferrals"] = [
                x + (0.005 * i) for x in ctx_after["NHCE Deferrals"]
            ]
        
        ctx_before["Deferral Rate"] = d_before
        ctx_after["Deferral Rate"] = d_after

        adp_before = registry.compute("ADP Spread", ctx_before)
        adp_after = registry.compute("ADP Spread", ctx_after)

        # ✅ Generate per-participant match list (simplified)

        match_before = registry.compute("Employer Match per Participant", ctx_before)
        match_after = registry.compute("Employer Match per Participant", ctx_after)

        cost_before = match_before * ctx_before["Participants"]
        cost_after = match_after * ctx_after["Participants"]


        log(f"Participation: {p_before} → {p_after}", "RESULT")
        log(f"Deferral: {d_before} → {d_after}", "RESULT")
        log(f"ADP: {adp_before} → {adp_after}", "RESULT")
        log(f"Cost: {cost_before} → {cost_after}", "RESULT")

        # ---------------------------------
        # ✅ Append
        # ---------------------------------
        log(f"Appending Participation: year={year}, before={p_before}, after={p_after}", "DEBUG")
        trajectory["participation"].append({
            "year": year,
            "before": p_before,
            "after": p_after
        })

        log(f"Appending Deferral: year={year}, before={d_before}, after={d_after}", "DEBUG")
        trajectory["deferral"].append({
            "year": year,
            "before": d_before,
            "after": d_after
        })

        log(f"Appending ADP: year={year}, before={adp_before}, after={adp_after}", "DEBUG")
        trajectory["adp"].append({
            "year": year,
            "before": adp_before,
            "after": adp_after
        })

        log(f"Appending Cost: year={year}, before={cost_before}, after={cost_after}", "DEBUG")
        trajectory["cost"].append({
            "year": year,
            "before": cost_before,
            "after": cost_after
        })

    log_section("SIMULATION COMPLETED ✅")

    return trajectory