import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { fetchPlanDetails, type PlanDetail } from "../../lib/dataApi";

export const SPONSORS = [
  "Vanguard",
  "Fidelity",
  "Charles Schwab",
  "T. Rowe Price",
] as const;

interface FilterContextType {
  selectedSponsor: string | null;
  setSelectedSponsor: (s: string | null) => void;
  selectedPlanType: string | null;
  setSelectedPlanType: (t: string | null) => void;
  /** All plan_ids that belong to the selected plan_type. Empty set means "show all". */
  activePlanIds: Set<string>;
  plans: PlanDetail[];
  planTypes: string[];
}

const FilterContext = createContext<FilterContextType>({
  selectedSponsor: null,
  setSelectedSponsor: () => {},
  selectedPlanType: null,
  setSelectedPlanType: () => {},
  activePlanIds: new Set(),
  plans: [],
  planTypes: [],
});

export function FilterProvider({ children }: { children: ReactNode }) {
  const [selectedSponsor, setSelectedSponsor] = useState<string | null>(null);
  const [selectedPlanType, setSelectedPlanType] = useState<string | null>(null);
  const [plans, setPlans] = useState<PlanDetail[]>([]);

  useEffect(() => {
    fetchPlanDetails().then(setPlans).catch(() => setPlans([]));
  }, []);

  const planTypes = useMemo(
    () =>
      Array.from(
        new Set(plans.map((p) => p.plan_type).filter((t): t is string => !!t))
      ).sort(),
    [plans]
  );

  const activePlanIds = useMemo(() => {
    if (!selectedPlanType) return new Set<string>();
    return new Set(
      plans
        .filter((p) => p.plan_type === selectedPlanType)
        .map((p) => p.plan_id)
    );
  }, [plans, selectedPlanType]);

  return (
    <FilterContext.Provider
      value={{
        selectedSponsor,
        setSelectedSponsor,
        selectedPlanType,
        setSelectedPlanType,
        activePlanIds,
        plans,
        planTypes,
      }}
    >
      {children}
    </FilterContext.Provider>
  );
}

export function useFilters() {
  return useContext(FilterContext);
}
