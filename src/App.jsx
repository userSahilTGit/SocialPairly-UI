import { useEffect, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { IS_PHONE_VERIFICATION_MANDATORY, IS_PHONE_SMS_VERIFICATION_ENABLED, PHONE_VERIFY_DISMISS_KEY, useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import PhoneVerificationModal from './components/PhoneVerificationModal'
import SessionTimeoutDialog from './components/SessionTimeoutDialog'
import SupportContactFab from './components/SupportContactFab'
import RateUsPrompt, { RATE_US_OPEN_EVENT } from './components/RateUsPrompt'
import RouteSeo from './components/RouteSeo'
import { userNeedsPhoneVerification } from './utils/verification'
import { GOOGLE_CLIENT_ID } from './config/oauth'
import SignIn from './pages/SignIn'
import SignUp from './pages/SIgnUp'
import ContactSupport from './pages/ContactSupport'
import Home from './pages/Home'
import Profile from './pages/Profile'
import Notifications from './pages/Notifications'
import Subscriptions from './pages/Subscriptions'
import Settings from './pages/Settings'
import AdminDashboard from './pages/AdminDashboard'
import AdminQuestions from './pages/AdminQuestions'
import ProfileMediaPage from './pages/ProfileMediaPage'
import AdminMediaModeration from './pages/AdminMediaModeration'
import AdminIdentityDocuments from './pages/AdminIdentityDocuments'
import AdminPlans from './pages/AdminPlans'
import AdminFinance from './pages/AdminFinance'
import AdminEvents from './pages/AdminEvents'
import AdminCustomerSupport from './pages/AdminCustomerSupport'
import AdminRatings from './pages/AdminRatings'
import AdminRoleAccess from './pages/AdminRoleAccess'
import EventWorkspace from './pages/EventWorkspace'
import { DASHBOARD_KEYS, isEmployeeUser } from './utils/employeeAccess'
import IdentityBackgroundPage from './pages/onboarding/IdentityBackgroundPage'
import PersonalityLifestylePage from './pages/onboarding/PersonalityLifestylePage'
import FaithOnboardingPage from './pages/onboarding/FaithOnboardingPage'
import ComingSoonPage from './pages/onboarding/ComingSoonPage'

export default function App() {
  const { user, loading } = useAuth()
  const [showPhoneModal, setShowPhoneModal] = useState(false)

  useEffect(() => {
    if (!user) {
      setShowPhoneModal(false)
      return
    }

    // Fresh login clears dismiss key. Prompt whenever phone is missing or unverified.
    // Phase 1: SMS is disabled — do not show Phone/SMS modal after email verification.
    const dismissed = sessionStorage.getItem(PHONE_VERIFY_DISMISS_KEY) === '1'
    const needsPhone = userNeedsPhoneVerification(user, {
      smsEnabled: IS_PHONE_SMS_VERIFICATION_ENABLED,
    })
    const shouldShow = needsPhone && !IS_PHONE_VERIFICATION_MANDATORY && !dismissed

    setShowPhoneModal(shouldShow)
  }, [user])

  useEffect(() => {
    const hidePhoneForRating = () => setShowPhoneModal(false)
    window.addEventListener(RATE_US_OPEN_EVENT, hidePhoneForRating)
    return () => window.removeEventListener(RATE_US_OPEN_EVENT, hidePhoneForRating)
  }, [])

  if (loading) {
    return <div className="center">Loading...</div>
  }

  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <RouteSeo />
      <Routes>
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/contact" element={
          <ProtectedRoute>
            <ContactSupport />
          </ProtectedRoute>
        } />

        <Route path="/onboarding/identity" element={
          <ProtectedRoute>
            <IdentityBackgroundPage />
          </ProtectedRoute>
        } />

        <Route path="/onboarding/personality" element={
          <ProtectedRoute>
            <PersonalityLifestylePage />
          </ProtectedRoute>
        } />

        <Route path="/onboarding/faith" element={
          <ProtectedRoute>
            <FaithOnboardingPage />
          </ProtectedRoute>
        } />

        <Route path="/onboarding/coming-soon/:stepId" element={
          <ProtectedRoute>
            <ComingSoonPage />
          </ProtectedRoute>
        } />

        <Route path="/" element={
          <ProtectedRoute>
            <Home />
          </ProtectedRoute>
        } />

        <Route path="/events/:eventId" element={
          <ProtectedRoute>
            <EventWorkspace />
          </ProtectedRoute>
        } />

        <Route path="/profile" element={
          <ProtectedRoute>
            <Profile />
          </ProtectedRoute>
        } />

        <Route path="/notifications" element={
          <ProtectedRoute>
            <Notifications />
          </ProtectedRoute>
        } />

        <Route path="/subscriptions" element={
          <ProtectedRoute>
            <Subscriptions />
          </ProtectedRoute>
        } />

        <Route path="/settings" element={
          <ProtectedRoute>
            <Settings />
          </ProtectedRoute>
        } />

        <Route path="/admin" element={
          <ProtectedRoute adminOnly dashboardKey={DASHBOARD_KEYS.DASHBOARD}>
            <AdminDashboard />
          </ProtectedRoute>
        } />

        <Route path="/admin/questions" element={
          <ProtectedRoute adminOnly dashboardKey={DASHBOARD_KEYS.QUESTIONS}>
            <AdminQuestions />
          </ProtectedRoute>
        } />

        <Route
          path="/profile/media"
          element={
            <ProtectedRoute>
              <ProfileMediaPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/media"
          element={
            <ProtectedRoute adminOnly dashboardKey={DASHBOARD_KEYS.MODERATION}>
              <AdminMediaModeration />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/identity-documents"
          element={
            <ProtectedRoute adminOnly dashboardKey={DASHBOARD_KEYS.IDENTITY_DOCS}>
              <AdminIdentityDocuments />
            </ProtectedRoute>
          }
        />

      <Route path="/admin/finance" element={
        <ProtectedRoute adminOnly dashboardKey={DASHBOARD_KEYS.FINANCE}>
          <AdminFinance />
        </ProtectedRoute>
      } />

        <Route path="/admin/plans" element={
          <ProtectedRoute adminOnly dashboardKey={DASHBOARD_KEYS.PLANS}>
            <AdminPlans />
          </ProtectedRoute>
        } />

        <Route path="/admin/events" element={
          <ProtectedRoute adminOnly dashboardKey={DASHBOARD_KEYS.EVENTS}>
            <AdminEvents />
          </ProtectedRoute>
        } />

        <Route path="/admin/customer-support" element={
          <ProtectedRoute adminOnly dashboardKey={DASHBOARD_KEYS.CUSTOMER_SUPPORT}>
            <AdminCustomerSupport />
          </ProtectedRoute>
        } />

        <Route path="/admin/ratings" element={
          <ProtectedRoute adminOnly dashboardKey={DASHBOARD_KEYS.RATINGS}>
            <AdminRatings />
          </ProtectedRoute>
        } />

        <Route path="/admin/access" element={
          <ProtectedRoute adminOnly dashboardKey={DASHBOARD_KEYS.ROLE_ACCESS}>
            <AdminRoleAccess />
          </ProtectedRoute>
        } />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <PhoneVerificationModal
        open={showPhoneModal}
        onClose={() => setShowPhoneModal(false)}
        onVerified={() => setShowPhoneModal(false)}
      />
      {user && !isEmployeeUser(user) && <SupportContactFab />}
      {user && !isEmployeeUser(user) && <RateUsPrompt />}
      <SessionTimeoutDialog />
    </GoogleOAuthProvider>
  )
}
