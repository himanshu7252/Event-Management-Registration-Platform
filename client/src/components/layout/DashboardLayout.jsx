import { useState } from 'react';
import { CalendarDays, LayoutDashboard, LogOut, Plus } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import Brand from '../common/Brand.jsx';
import { useAuth } from '../../context/auth-context.js';

function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('').toUpperCase();
}

export default function DashboardLayout() {
  const { organization, signOut } = useAuth();
  const [unavailableLogo, setUnavailableLogo] = useState('');
  const showLogo = organization.logo && organization.logo !== unavailableLogo;

  return (
    <div className="workspace">
      <a className="workspace-skip-link" href="#workspace-main">Skip to main content</a>
      <aside className="workspace-sidebar">
        <Brand to="/dashboard" />
        <nav className="workspace-nav" aria-label="Workspace navigation">
          <NavLink to="/dashboard" end><LayoutDashboard size={19} aria-hidden="true" /> Overview</NavLink>
          <NavLink to="/dashboard/events" end><CalendarDays size={19} aria-hidden="true" /> Events</NavLink>
          <NavLink to="/dashboard/events/new"><Plus size={19} aria-hidden="true" /> Create event</NavLink>
        </nav>
        <div className="workspace-account">
          <div className="workspace-identity">
            {showLogo ? (
              <img className="workspace-avatar workspace-logo" src={organization.logo} alt="" referrerPolicy="no-referrer"
                onError={() => setUnavailableLogo(organization.logo)} />
            ) : <span className="workspace-avatar" aria-hidden="true">{initials(organization.name)}</span>}
            <div className="workspace-identity-text">
              <strong>{organization.name}</strong>
              <small>Organization</small>
            </div>
          </div>
          <button className="btn eventflow-secondary workspace-logout" type="button" onClick={signOut}>
            <LogOut size={17} aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>
      <main className="workspace-main" id="workspace-main" tabIndex={-1}><Outlet /></main>
    </div>
  );
}
