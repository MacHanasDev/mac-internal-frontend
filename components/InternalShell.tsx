"use client";

import type { ReactNode } from "react";
import { useSyncExternalStore } from "react";
import {
  BarChart3,
  Sparkles,
  ClipboardList,
  Banknote,
  Landmark,
  FileClock,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  UserRoundCog,
  Users
} from "lucide-react";
import { clearToken, type UserProfile } from "@/lib/api";

type InternalShellProps = {
  children: ReactNode;
  user: UserProfile;
  active: "hr" | "finance" | "loans" | "personal-loans" | "scenarios" | "org" | "policies" | "reports" | "users";
};

const sidebarKey = "mac-internal.sidebar-collapsed";
function subscribeSidebar(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}
const sidebarCollapsed = () => localStorage.getItem(sidebarKey) === "true";
const sidebarServerSnapshot = () => false;

export default function InternalShell({ children, user, active }: InternalShellProps) {
  const collapsed = useSyncExternalStore(subscribeSidebar, sidebarCollapsed, sidebarServerSnapshot);
  function logout() {
    clearToken();
    window.location.href = "/login";
  }

  const normalizeRole = (roleValue?: string | null) => String(roleValue || "").toUpperCase().replace(/-/g, "_").trim();
  const role = normalizeRole(user.role);
  const roles = [role, ...(user.roles || []).map(normalizeRole)].filter(Boolean);
  const canUseFinance = roles.includes("SUPERADMIN") || roles.includes("FIN_ACCOUNTS");

  return (
    <div className={`app-shell${collapsed ? " sidebar-collapsed" : ""}`}>
      <aside className="sidebar" aria-label="Sidebar">
        <div>
          <div className="sidebar-heading">
          <div className="brand">
            <div className="brand-mark">MI</div>
            <div className="brand-copy">
              <strong>Mac Internal</strong>
              <span className="small">Org operations</span>
            </div>
          </div>
          <button className="icon-btn sidebar-toggle" type="button" aria-expanded={!collapsed} aria-controls="sidebar-navigation"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => {
              localStorage.setItem(sidebarKey, String(!collapsed));
              window.dispatchEvent(new Event("storage"));
            }}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          </div>

          <nav className="nav-stack" id="sidebar-navigation" aria-label="Main navigation">
            <a className={`nav-link ${active === "hr" ? "active" : ""}`} href="/hr" aria-label="HR Workspace" title={collapsed ? "HR Workspace" : undefined}>
              <Users size={18} />
              <span>HR Workspace</span>
            </a>
            {canUseFinance ? (
              <a className={`nav-link ${active === "finance" ? "active" : ""}`} href="/finance" aria-label="Financial Cockpit" title={collapsed ? "Financial Cockpit" : undefined}>
                <Landmark size={18} />
                <span>Financial Cockpit</span>
              </a>
            ) : (
              <button className="nav-link disabled" type="button">
                <Landmark size={18} />
                <span>Financial Cockpit</span>
              </button>
            )}
            {canUseFinance && ["finance", "loans", "personal-loans", "scenarios"].includes(active) ? (<>
              <a className={`nav-link nav-child ${active === "loans" ? "active" : ""}`} href="/finance/loans" aria-label="Institutional Loans" title={collapsed ? "Institutional Loans" : undefined}>
                <Banknote size={18} />
                <span>Institutional Loans</span>
              </a>
              <a className={`nav-link nav-child ${active === "personal-loans" ? "active" : ""}`} href="/finance/personal-loans" aria-label="Personal Loans" title={collapsed ? "Personal Loans" : undefined}>
                <Banknote size={18} />
                <span>Personal Loans</span>
              </a>
              <a className={`nav-link nav-child ${active === "scenarios" ? "active" : ""}`} href="/finance/scenarios" aria-label="Scenarios and Projections" title={collapsed ? "Scenarios and Projections" : undefined}>
                <Sparkles size={18} />
                <span>Scenarios &amp; Projections</span>
              </a>
            </>) : null}
            {role === "SUPERADMIN" && <a className={`nav-link ${active === "users" ? "active" : ""}`}
              href="/users" aria-current={active === "users" ? "page" : undefined} aria-label="Users" title={collapsed ? "Users" : undefined}>
              <UserRoundCog size={18} /><span>Users</span>
            </a>}
            <button className="nav-link disabled" type="button">
              <ClipboardList size={18} />
              <span>Org Actions</span>
            </button>
            <button className="nav-link disabled" type="button">
              <FileClock size={18} />
              <span>Policies</span>
            </button>
            <button className="nav-link disabled" type="button">
              <BarChart3 size={18} />
              <span>Reports</span>
            </button>
          </nav>
        </div>

        <div>
          <div className="compact-row sidebar-account">
            <div className="button-row" style={{ justifyContent: "space-between" }}>
              <ShieldCheck size={18} />
              <span className="status-pill good">{role || "USER"}</span>
            </div>
            <strong style={{ display: "block", marginTop: 10 }}>
              {user.full_name || user.username}
            </strong>
            <p className="small muted" style={{ marginBottom: 12 }}>
              {user.username}
            </p>
            <button className="btn secondary" type="button" onClick={logout} aria-label="Logout" title={collapsed ? "Logout" : undefined}>
              <LogOut size={15} /><span>Logout</span>
            </button>
          </div>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
