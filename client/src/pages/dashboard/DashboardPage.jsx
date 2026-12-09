import { Building2, Mail, Phone } from 'lucide-react';
import { useAuth } from '../../context/auth-context.js';

export default function DashboardPage() {
  const { organization } = useAuth();

  return (
    <div className="workspace-content">
      <header className="workspace-heading">
        <h1>Workspace overview</h1>
        <p>Welcome, {organization.name}.</p>
      </header>
      <section className="card workspace-panel" aria-labelledby="organization-title">
        <div className="workspace-panel-heading">
          <span className="profile-mark"><Building2 size={23} aria-hidden="true" /></span>
          <div>
            <h2 id="organization-title">Organization profile</h2>
          </div>
        </div>
        {organization.description && <p className="workspace-description">{organization.description}</p>}
        <dl className="workspace-details">
          <div>
            <dt><Mail size={16} aria-hidden="true" /> Email address</dt>
            <dd>{organization.email}</dd>
          </div>
          <div>
            <dt><Phone size={16} aria-hidden="true" /> Phone number</dt>
            <dd>{organization.phone}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
