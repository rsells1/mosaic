import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import { ThemeProvider } from '@/lib/theme';
import Landing from '@/pages/Landing';
import Pricing from '@/pages/Pricing';
import AppShell from '@/components/AppShell';
import Projects from '@/pages/Projects';
import Create from '@/pages/Create';
import CreateImage from '@/pages/CreateImage';
import ProjectDetail from '@/pages/ProjectDetail';
import Credits from '@/pages/Credits';
import Settings from '@/pages/Settings';
import Creators from '@/pages/Creators';
import Templates from '@/pages/Templates';
import BrandKits from '@/pages/BrandKits';
import Library from '@/pages/Library';
import Billing from '@/pages/Billing';
import ScriptEditor from '@/pages/ScriptEditor';
import AdStudio from '@/pages/AdStudio';
import StudioNew from '@/pages/StudioNew';
import StudioCampaign from '@/pages/StudioCampaign';
import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router-dom';
import ProtectedRoute from '@/components/ProtectedRoute';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import Mfa from '@/pages/Mfa';

// The layer studio carries three.js, so it loads only when opened.
const StudioEditor = lazy(() => import('@/pages/StudioEditor'));
// Add page imports here

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Routes>
      {/* Add your page Route elements here */}
      <Route path="/" element={<Landing />} />
      <Route path="/pricing" element={<Pricing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/mfa" element={<Mfa />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to={`/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`} replace />} />}>
      <Route
        path="/studio/:id/edit/:creativeId"
        element={
          <Suspense fallback={<div className="fixed inset-0 bg-[#07070b]" />}>
            <StudioEditor />
          </Suspense>
        }
      />
      <Route element={<AppShell />}>
        <Route path="/studio" element={<AdStudio />} />
        <Route path="/studio/new" element={<StudioNew />} />
        <Route path="/studio/:id" element={<StudioCampaign />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:id" element={<ProjectDetail />} />
        <Route path="/create" element={<Create />} />
        <Route path="/create/image" element={<CreateImage />} />
        <Route path="/creators" element={<Creators />} />
        <Route path="/templates" element={<Templates />} />
        <Route path="/brand-kits" element={<BrandKits />} />
        <Route path="/library" element={<Library />} />
        <Route path="/billing" element={<Billing />} />
        <Route path="/script-editor" element={<ScriptEditor />} />
        <Route path="/credits" element={<Credits />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <ThemeProvider>
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
    </ThemeProvider>
  )
}

export default App