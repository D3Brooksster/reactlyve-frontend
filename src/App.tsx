import React, { Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import PageMetadata from './marketing/PageMetadata';
import ScrollToTop from './components/common/ScrollToTop';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import LoadingSpinner from './components/common/LoadingSpinner';

// Page components using React.lazy
const Home = React.lazy(() => import('./pages/Home'));
const Occasions = React.lazy(() => import('./pages/Occasions'));
const Pricing = React.lazy(() => import('./pages/Pricing'));
const PlanRequest = React.lazy(() => import('./pages/PlanRequest'));
const Login = React.lazy(() => import('./pages/Login'));
const Signup = React.lazy(() => import('./pages/Signup'));
const AuthCallback = React.lazy(() => import('./pages/AuthCallback'));
const Create = React.lazy(() => import('./pages/Create'));
const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const View = React.lazy(() => import('./pages/View'));
const About = React.lazy(() => import('./pages/About'));
const NotFound = React.lazy(() => import('./pages/NotFound'));
const Message = React.lazy(() => import('./pages/Message'));
const Reaction = React.lazy(() => import('./pages/Reaction'));
const ProfilePage = React.lazy(() => import('./pages/Profile'));
const AdminPortalPage = React.lazy(() => import('./pages/AdminPortal'));
const Policy = React.lazy(() => import('./pages/Policy'));

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ScrollToTop />
        <PageMetadata />
        <Suspense
          fallback={
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                height: '100vh',
              }}
            >
              <LoadingSpinner size="lg" />
            </div>
          }
        >
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<Home />} />
            <Route path="/occasions/:slug?" element={<Occasions />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/auth/success" element={<AuthCallback />} />
            <Route path="/about" element={<About />} />
            <Route path="/view/:id" element={<View />} />
            <Route path="/m/:id" element={<View />} />
            <Route path="/terms" element={<Policy kind="terms" />} />
            <Route path="/privacy" element={<Policy kind="privacy" />} />
            <Route path="/cookie-policy" element={<Policy kind="cookies" />} />
            <Route path="/acceptable-use" element={<Policy kind="acceptable" />} />
            <Route path="/ai-use" element={<Policy kind="ai" />} />
            <Route path="/subscription-terms" element={<Policy kind="subscription" />} />

            {/* Protected routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="/pricing/request/:planId" element={<PlanRequest />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/create" element={<Create />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/message/:id" element={<Message />} />
              <Route path="/reaction/:reactionId" element={<Reaction />} />
            </Route>

            {/* Admin routes */}
            <Route element={<ProtectedRoute requireAdmin={true} />}>
              <Route path="/admin" element={<AdminPortalPage />} />
            </Route>

            {/* 404 route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>

        <Toaster
          position="top-right"
          toastOptions={{
            duration: 5000,
            style: {
              background: 'var(--color-neutral-950)',
              borderRadius: '0.875rem',
              fontWeight: 600,
              fontSize: '0.9rem',
              color: '#fff',
            },
            success: {
              iconTheme: {
                primary: '#10B981',
                secondary: '#fff',
              },
            },
            error: {
              iconTheme: {
                primary: '#EF4444',
                secondary: '#fff',
              },
            },
          }}
        />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
