import { lazy, Suspense } from 'react';
import { Link, Outlet, Route, Routes } from 'react-router-dom';
import DashboardLayout from './components/layout/DashboardLayout.jsx';
import ApiStatus from './pages/ApiStatus.jsx';
import HomePage from './pages/HomePage.jsx';
import AuthPage from './pages/auth/AuthPage.jsx';
import DashboardPage from './pages/dashboard/DashboardPage.jsx';
import EventsPage from './pages/events/EventsPage.jsx';
import { WorkspaceLoading } from './components/common/WorkspaceStates.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';

const EventParticipantsPage = lazy(() => import('./pages/events/EventParticipantsPage.jsx'));
const EventManagementPage = lazy(() => import('./pages/events/EventManagementPage.jsx'));
const EventEditorPage = lazy(() => import('./pages/events/EventEditorPage.jsx'));
const LandingPageEditor = lazy(() => import('./pages/events/LandingPageEditor.jsx'));
const RegistrationFormEditor = lazy(() => import('./pages/events/RegistrationFormEditor.jsx'));
const TicketSettingsPage = lazy(() => import('./pages/events/TicketSettingsPage.jsx'));
const EventPublishingPage = lazy(() => import('./pages/events/EventPublishingPage.jsx'));
const PublicEventPage = lazy(() => import('./pages/public/PublicEventPage.jsx'));
const RegistrationConfirmationPage = lazy(() => import('./pages/public/RegistrationConfirmationPage.jsx'));

function MissingPage() {
  return (
    <main className="container eventflow-shell">
      <h1 className="h2">Page unavailable</h1>
      <Link to="/" className="btn eventflow-button mt-3">Back to EventFlow</Link>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/status" element={<ApiStatus />} />
      <Route path="/event/:slug" element={
        <Suspense fallback={
          <main className="page-loading-shell page-loading-shell-wide"><WorkspaceLoading layout="event">Loading event…</WorkspaceLoading></main>
        }><PublicEventPage /></Suspense>
      } />
      <Route path="/event/:slug/confirmation/:registrationId" element={
        <Suspense fallback={
          <main className="page-loading-shell"><WorkspaceLoading>Loading confirmation…</WorkspaceLoading></main>
        }><RegistrationConfirmationPage /></Suspense>
      } />
      <Route element={<ProtectedRoute guestOnly />}>
        <Route path="/login" element={<AuthPage key="login" mode="login" />} />
        <Route path="/register" element={<AuthPage key="register" mode="register" />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="events" element={<EventsPage />} />
          <Route element={<Suspense fallback={<WorkspaceLoading layout="form">Loading event editor…</WorkspaceLoading>}><Outlet /></Suspense>}>
            <Route path="events/new" element={<EventEditorPage />} />
            <Route path="events/:eventId" element={<EventManagementPage />} />
            <Route path="events/:eventId/edit" element={<EventEditorPage />} />
            <Route path="events/:eventId/landing" element={<LandingPageEditor />} />
            <Route path="events/:eventId/registration-form" element={<RegistrationFormEditor />} />
            <Route path="events/:eventId/tickets" element={<TicketSettingsPage />} />
            <Route path="events/:eventId/publishing" element={<EventPublishingPage />} />
            <Route path="events/:eventId/participants/:participantId?" element={<EventParticipantsPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<MissingPage />} />
    </Routes>
  );
}
