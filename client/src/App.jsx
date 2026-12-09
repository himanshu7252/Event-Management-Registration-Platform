import { Link, Route, Routes } from 'react-router-dom';
import DashboardLayout from './components/layout/DashboardLayout.jsx';
import ApiStatus from './pages/ApiStatus.jsx';
import HomePage from './pages/HomePage.jsx';
import AuthPage from './pages/auth/AuthPage.jsx';
import DashboardPage from './pages/dashboard/DashboardPage.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';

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
      <Route element={<ProtectedRoute guestOnly />}>
        <Route path="/login" element={<AuthPage key="login" mode="login" />} />
        <Route path="/register" element={<AuthPage key="register" mode="register" />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<DashboardPage />} />
        </Route>
      </Route>
      <Route path="*" element={<MissingPage />} />
    </Routes>
  );
}
