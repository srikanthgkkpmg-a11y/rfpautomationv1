import { NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { isAdminEmail } from "../../lib/user";
import { useFilters, SPONSORS } from "../filters/FilterContext";

const links = [
  { to: "/plan-checkup", label: "Plan Check-Up" },
  { to: "/plan-health-tests", label: "Plan Health Tests" },
  { to: "/operations-tests", label: "Operations Tests" },
  { to: "/recommendations", label: "Recommendations" },
  { to: "/participant-education", label: "Participant Education" },
  { to: "/documents", label: "Documents" },
  { to: "/what-if-simulator", label: "What-If Simulator" },
  { to: "/retirement-ai", label: "RetirementAI" },
  { to: "/usage", label: "Usage" },
  { to: "/data-schema", label: "Data Schema" }
];

export function Sidebar() {
  const { state } = useAuth();
  const isAdmin = isAdminEmail(state.user?.email);
  const { selectedSponsor, setSelectedSponsor, selectedPlanType, setSelectedPlanType, planTypes } =
    useFilters();

  const visibleLinks = links.filter((link) => {
    if (!isAdmin && ["/usage", "/data-schema"].includes(link.to)) {
      return false;
    }
    return true;
  });

  return (
    <aside className="sidebar-shell">
      <div className="sidebar-filters">
        <div className="filter-group">
          <label className="filter-label">Sponsor</label>
          <select
            className="filter-select"
            value={selectedSponsor ?? ""}
            onChange={(e) => setSelectedSponsor(e.target.value || null)}
          >
            <option value="">All Sponsors</option>
            {SPONSORS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label className="filter-label">Plan Type</label>
          <select
            className="filter-select"
            value={selectedPlanType ?? ""}
            onChange={(e) => setSelectedPlanType(e.target.value || null)}
          >
            <option value="">All Plan Types</option>
            {planTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      <nav className="sidebar-nav">
        {visibleLinks.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) =>
              isActive ? "sidebar-link active" : "sidebar-link"
            }
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

