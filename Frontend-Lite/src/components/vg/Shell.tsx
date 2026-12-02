import { Link, Outlet, useNavigate, useRouteContext, useRouter, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { Avatar, Button, GlobalNotification, Icon, SelectDropdown, Switch } from "@/components/ui";
import { logout } from "@/lib/auth";
import { CLIENTS, type ClientId } from "@/lib/vanguard-data";
import { HubProvider, useHub } from "./store";
import { CoPilot } from "./CoPilot";

const NAV = [
  { to: "/scorecard", label: "Territory Scorecard", icon: <Icon name="star" /> },
  { to: "/", label: "Client 360", icon: <Icon name="account" /> },
  { to: "/meetings", label: "Meetings", icon: <Icon name="check" /> },
  { to: "/rfp", label: "RFP Studio Hub", icon: <Icon name="mail" /> },
  { to: "/coach", label: "AI Sales Coach", icon: <Icon name="settings" /> },
  { to: "/market", label: "Market Intel", icon: <Icon name="info" /> },
  { to: "/opportunities", label: "Opportunity Engine", icon: <Icon name="search" /> },
] as const;

export function HubShell() {
  return <HubProvider><ShellInner /></HubProvider>;
}

function RfpRunPicker() {
  const { rfps, rfpsFailed, selectedRfp, setRfpId } = useHub();
  if (!rfps?.length || !selectedRfp) {
    const placeholder = rfps === null ? "Loading RFP runs…" : rfpsFailed ? "RFP Orchestrator unreachable" : "No RFP runs";
    return <SelectDropdown label="RFP run" items={[{ id: "", label: placeholder }]} selectedIds={[""]} disabled />;
  }
  return (
    <SelectDropdown
      label="RFP run"
      items={rfps.map((r) => ({ id: r.id, label: r.name }))}
      selectedIds={[selectedRfp.id]}
      onSelectionChange={(ids: string[]) => ids[0] && setRfpId(ids[0])}
    />
  );
}

function ShellInner() {
  const { tourOn, setTourOn, clientId, setClientId, copilotOpen, setCopilotOpen, toasts, dismissToast, cards } = useHub();
  const [collapsed, setCollapsed] = useState(false);
  const { user } = useRouteContext({ from: "/_hub" });
  const router = useRouter();
  const navigate = useNavigate();
  const signOut = async () => {
    await logout();
    await router.invalidate();
    await navigate({ to: "/login" });
  };
  const pending = cards.filter((c) => c.status === "pending").length;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Only these pages read the top-bar selection; every other page hides it.
  const picker = pathname === "/rfp" ? "rfp" : pathname === "/" ? "sponsor" : null;
  return (
    <div className="hub">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">V</span>
          <div className="stack" style={{ gap: 0 }}>
            <span className="h-card serif">Vanguard</span>
            <span className="tiny muted">Workplace Solutions · Institutional Sales Hub</span>
          </div>
        </div>
        {picker && (
          <div style={{ minWidth: "calc(var(--spacing-size-14) * 3)" }}>
            {picker === "rfp" ? <RfpRunPicker /> : (
              <SelectDropdown
                label="Plan sponsor"
                items={CLIENTS.map((c) => ({ id: c.id, label: c.name }))}
                selectedIds={[clientId]}
                onSelectionChange={(ids: string[]) => ids[0] && setClientId(ids[0] as ClientId)}
              />
            )}
          </div>
        )}
        <div className="topbar-spacer" />
        <label className="tour-toggle small strong"><Switch size="small" checked={tourOn} onCheckedChange={setTourOn} aria-label="Show value tour" />Value Tour</label>
        <span className="sync-pill"><span className="pulse" />Dynamics 365: Live Synced</span>
        <Button variant={copilotOpen ? "secondary" : "primary"} size="small" label={copilotOpen ? "Hide AI Co-Pilot" : `AI Co-Pilot${pending ? ` (${pending})` : ""}`} onClick={() => setCopilotOpen(!copilotOpen)} />
        <div className="row" style={{ gap: "var(--spacing-size-2)" }}>
          <Avatar size={32} label={user.initials} />
          <div className="stack" style={{ gap: 0 }}>
            <span className="small strong">{user.name}</span>
            <span className="tiny muted">{user.title}</span>
          </div>
          <Button variant="secondary" size="small" label="Sign out" onClick={signOut} />
        </div>
      </header>
      <nav className="sidenav" aria-label="Main">
        {NAV.map((n) => (
          <Link key={n.to} to={n.to} className="navlink" activeProps={{ className: "navlink active" }} activeOptions={{ exact: true }} title={n.label}>
            {n.icon}{!collapsed && <span>{n.label}</span>}
          </Link>
        ))}
        <div className="nav-toggle">
          <Button variant="text" size="small" iconOnly icon={<Icon name={collapsed ? "chevron-right" : "chevron-left"} />} aria-label={collapsed ? "Expand navigation" : "Collapse navigation"} onClick={() => setCollapsed(!collapsed)} />
        </div>
      </nav>
      <main className="main"><Outlet /></main>
      {copilotOpen ? <CoPilot /> : <span />}
      <div className="toast-stack">
        {toasts.map((t) => (
          <GlobalNotification key={t.id} type="toast" variant={t.variant} message={t.title} title={t.title} subtitle={t.subtitle} onDismiss={() => dismissToast(t.id)} />
        ))}
      </div>
    </div>
  );
}
