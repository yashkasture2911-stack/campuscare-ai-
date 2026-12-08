import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { auth, signInWithGoogle, signOutUser, testConnection } from './firebase';
import {
  AdminProfile,
  AppPage,
  CampusAnnouncement,
  CampusReport,
  SensitiveReport,
  UserProfile,
  UserRole,
  UserSubmissionRef,
} from './types';
import { DEMO_ANNOUNCEMENTS, DEMO_REPORTS, DEMO_SENSITIVE_REPORTS } from './data/demoData';
import {
  checkCurrentUserAdminAccess,
  fetchAnnouncements,
  fetchPublicReports,
  fetchSensitiveReports,
  fetchUserProfile,
  fetchUserSubmissions,
  upvotePublicReport,
} from './services/reportService';
import { HeaderNav } from './components/HeaderNav';
import { LandingPage } from './components/LandingPage';
import { PrnLoginPage } from './components/PrnLoginPage';
import { RoleSelectionPage } from './components/RoleSelectionPage';
import { ReportSubmissionPage } from './components/ReportSubmissionPage';
import { TrackReportPage } from './components/TrackReportPage';
import { UserDashboardPage } from './components/UserDashboardPage';
import { AdminDashboardPage } from './components/AdminDashboardPage';
import { SensitiveReviewPage } from './components/SensitiveReviewPage';
import { AnalyticsPage } from './components/AnalyticsPage';
import { AboutPrivacyPage } from './components/AboutPrivacyPage';

const VALID_PAGES: AppPage[] = [
  'landing',
  'login',
  'roles',
  'submit',
  'track',
  'dashboard',
  'admin',
  'sensitive',
  'analytics',
  'about',
];

const AUTH_GATED_PAGES: AppPage[] = ['roles', 'submit', 'track', 'dashboard', 'analytics'];

function getInitialPage(): AppPage {
  const raw = window.location.hash.replace('#', '').split('?')[0] as AppPage;
  return VALID_PAGES.includes(raw) ? raw : 'landing';
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>(getInitialPage);
  const [selectedRole, setSelectedRole] = useState<UserRole>('student');
  const [trackTargetId, setTrackTargetId] = useState<string>('');
  const [pendingPageAfterLogin, setPendingPageAfterLogin] = useState<AppPage>('dashboard');

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [mySubmissions, setMySubmissions] = useState<UserSubmissionRef[]>([]);

  const [reports, setReports] = useState<CampusReport[]>([]);
  const [announcements, setAnnouncements] = useState<CampusAnnouncement[]>([]);
  const [sensitiveReports, setSensitiveReports] = useState<SensitiveReport[]>([]);

  const [authLoading, setAuthLoading] = useState(true);
  const [firestorePermissionDenied, setFirestorePermissionDenied] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [canViewSensitive, setCanViewSensitive] = useState(false);
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);

  const isCampusAuthenticated = Boolean(firebaseUser && (userProfile || isAdmin));
  const needsProfileCompletion = Boolean(firebaseUser && !userProfile && !isAdmin && !authLoading);

  const navigate = useCallback(
    (page: AppPage, trackingId?: string) => {
      if (trackingId !== undefined) {
        setTrackTargetId(trackingId);
      }
      if (AUTH_GATED_PAGES.includes(page) && !isCampusAuthenticated) {
        setPendingPageAfterLogin(page);
        setCurrentPage('login');
        window.location.hash = '#login';
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (page === 'login' && isCampusAuthenticated) {
        setCurrentPage('dashboard');
        window.location.hash = '#dashboard';
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setCurrentPage(page);
      window.location.hash = page === 'landing' ? '' : `#${page}`;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isCampusAuthenticated]
  );

  useEffect(() => {
    const onHashChange = () => {
      setCurrentPage(getInitialPage());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const refreshPublicData = useCallback(async (signedIn: boolean) => {
    if (!signedIn) {
      setReports([]);
      setAnnouncements([]);
      return;
    }
    try {
      const [liveReports, liveAnnouncements] = await Promise.all([
        fetchPublicReports(),
        fetchAnnouncements(),
      ]);
      setReports(liveReports.length > 0 ? liveReports : DEMO_REPORTS);
      setAnnouncements(liveAnnouncements.length > 0 ? liveAnnouncements : DEMO_ANNOUNCEMENTS);
    } catch (err) {
      console.error('Failed to load Firestore public records:', err);
      setReports(DEMO_REPORTS);
      setAnnouncements(DEMO_ANNOUNCEMENTS);
    }
  }, []);

  const refreshUserSubmissions = useCallback(async (uid: string | undefined) => {
    if (!uid) {
      setMySubmissions([]);
      return;
    }
    try {
      const subs = await fetchUserSubmissions(uid);
      setMySubmissions(subs);
    } catch (err) {
      console.error('Failed to load user submission references:', err);
      setMySubmissions([]);
    }
  }, []);

  const refreshSensitiveData = useCallback(async (allowed: boolean) => {
    if (!allowed) {
      setSensitiveReports([]);
      return;
    }
    try {
      const liveSensitive = await fetchSensitiveReports();
      setSensitiveReports(liveSensitive.length > 0 ? liveSensitive : DEMO_SENSITIVE_REPORTS);
    } catch (err) {
      console.error('Failed to load sensitive reports:', err);
      setSensitiveReports([]);
    }
  }, []);

  const refreshAllData = useCallback(async () => {
    await Promise.all([
      refreshPublicData(Boolean(auth.currentUser)),
      refreshUserSubmissions(auth.currentUser?.uid),
      refreshSensitiveData(canViewSensitive),
    ]);
  }, [refreshPublicData, refreshUserSubmissions, refreshSensitiveData, canViewSensitive]);

  const syncAuthenticatedUser = useCallback(
    async (user: FirebaseUser) => {
      setFirebaseUser(user);
      setUserEmail(user.email);
      setFirestorePermissionDenied(false);

      const [profileResult, accessResult] = await Promise.all([
        fetchUserProfile(user.uid).catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          if (
            msg.includes('FIRESTORE_PERMISSION_DENIED') ||
            msg.includes('Missing or insufficient permissions') ||
            msg.includes('permission-denied')
          ) {
            setFirestorePermissionDenied(true);
            return null;
          }
          console.error('User profile fetch error:', err);
          return null;
        }),
        checkCurrentUserAdminAccess().catch((err) => {
          console.error('Admin verification error:', err);
          return { isAdmin: false, canViewSensitive: false, isSuperAdmin: false, profile: null };
        }),
      ]);

      setUserProfile(profileResult);
      if (profileResult) {
        setSelectedRole(profileResult.role);
      }

      setIsAdmin(accessResult.isAdmin);
      setIsSuperAdmin(accessResult.isSuperAdmin);
      setCanViewSensitive(accessResult.canViewSensitive);
      setAdminProfile(accessResult.profile);

      if (profileResult || accessResult.isAdmin) {
        await Promise.all([
          refreshPublicData(true),
          refreshUserSubmissions(user.uid),
          refreshSensitiveData(accessResult.canViewSensitive),
        ]);
      }
    },
    [refreshPublicData, refreshUserSubmissions, refreshSensitiveData]
  );

  useEffect(() => {
    void testConnection();

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthLoading(true);
      try {
        if (!user) {
          setFirebaseUser(null);
          setUserProfile(null);
          setMySubmissions([]);
          setFirestorePermissionDenied(false);
          setUserEmail(null);
          setIsAdmin(false);
          setIsSuperAdmin(false);
          setCanViewSensitive(false);
          setAdminProfile(null);
          setReports([]);
          setAnnouncements([]);
          setSensitiveReports([]);
          return;
        }
        await syncAuthenticatedUser(user);
      } catch (err) {
        console.error('Auth state verification error:', err);
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, [syncAuthenticatedUser]);

  const handleRetryConnection = useCallback(async () => {
    if (!auth.currentUser) return;
    setAuthLoading(true);
    try {
      await syncAuthenticatedUser(auth.currentUser);
    } finally {
      setAuthLoading(false);
    }
  }, [syncAuthenticatedUser]);

  useEffect(() => {
    if (!authLoading && isCampusAuthenticated && currentPage === 'login') {
      const dest =
        pendingPageAfterLogin && pendingPageAfterLogin !== 'login' ? pendingPageAfterLogin : 'dashboard';
      setCurrentPage(dest);
      window.location.hash = `#${dest}`;
    }
  }, [authLoading, isCampusAuthenticated, currentPage, pendingPageAfterLogin]);

  const handleSignIn = async () => {
    await signInWithGoogle();
  };

  const handleSignOut = async () => {
    const stayOnAdmin = currentPage === 'admin' || currentPage === 'sensitive';
    await signOutUser();
    if (stayOnAdmin) {
      setCurrentPage('admin');
      window.location.hash = '#admin';
    } else {
      setCurrentPage('landing');
      window.location.hash = '';
    }
  };

  const handleUpvote = async (reportId: string) => {
    await upvotePublicReport(reportId);
    setReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, upvotes: r.upvotes + 1 } : r))
    );
  };

  const handleReportSubmitted = (trackingId: string) => {
    setTrackTargetId(trackingId);
    void refreshAllData();
  };

  const handleProfileSaved = (saved: UserProfile) => {
    setFirestorePermissionDenied(false);
    setUserProfile(saved);
    setSelectedRole(saved.role);
    void refreshPublicData(true);
    void refreshUserSubmissions(saved.uid);
    const dest =
      pendingPageAfterLogin && pendingPageAfterLogin !== 'login' ? pendingPageAfterLogin : 'dashboard';
    setCurrentPage(dest);
    window.location.hash = `#${dest}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const needsAuthGate = AUTH_GATED_PAGES.includes(currentPage) && !isCampusAuthenticated;
  const pageLabels: Partial<Record<AppPage, string>> = {
    roles: 'Role Selection',
    submit: 'Report Submission',
    track: 'Report Tracking',
    dashboard: 'Campus Dashboard & Completed Issues',
    analytics: 'Campus Analytics',
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col pb-14 md:pb-0">
      <HeaderNav
        currentPage={currentPage}
        onNavigate={(page) => navigate(page)}
        isAdmin={isAdmin}
        canViewSensitive={canViewSensitive}
        prnLoggedIn={isCampusAuthenticated}
      />

      {isCampusAuthenticated && currentPage !== 'landing' && (
        <div className="bg-navy-900 text-white border-b border-navy-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-blue-100">
              <span>
                Signed in as{' '}
                <strong className="text-white">
                  {userProfile?.displayName || adminProfile?.displayName || userEmail}
                </strong>
              </span>
              {userProfile?.prn && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    PRN <strong className="font-mono text-white">{userProfile.prn}</strong>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="capitalize">{userProfile?.role || (isAdmin ? 'Admin' : 'Member')}</span>
              <span aria-hidden="true">·</span>
              <span className="hidden sm:inline text-blue-200">Identity hidden from all reports</span>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="text-blue-200 hover:text-white font-semibold underline underline-offset-2"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {currentPage === 'landing' && (
          <LandingPage
            reports={reports}
            isAuthenticated={isCampusAuthenticated}
            onNavigate={(page) => navigate(page)}
          />
        )}

        {(currentPage === 'login' || needsAuthGate) &&
          (authLoading ? (
            <div className="max-w-xl mx-auto px-4 py-20 flex flex-col items-center justify-center gap-3 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-navy-900" />
              <p className="text-sm font-medium">Checking NMIET session...</p>
            </div>
          ) : (
            <PrnLoginPage
              firebaseUser={firebaseUser}
              needsProfileCompletion={needsProfileCompletion}
              firestorePermissionDenied={firestorePermissionDenied}
              intendedLabel={pageLabels[needsAuthGate ? currentPage : pendingPageAfterLogin]}
              onProfileSaved={handleProfileSaved}
              onRetryConnection={handleRetryConnection}
            />
          ))}

        {!needsAuthGate && currentPage === 'roles' && (
          <RoleSelectionPage
            selectedRole={selectedRole}
            onSelectRole={setSelectedRole}
            onNavigate={(page) => navigate(page)}
            isAdmin={isAdmin}
          />
        )}

        {!needsAuthGate && currentPage === 'submit' && (
          <ReportSubmissionPage
            defaultRole={selectedRole}
            ownerUid={firebaseUser?.uid}
            prnNumber={userProfile?.prn}
            existingReports={reports}
            onReportSubmitted={handleReportSubmitted}
            onNavigate={navigate}
          />
        )}

        {!needsAuthGate && currentPage === 'track' && (
          <TrackReportPage initialTrackingId={trackTargetId} isAdmin={isAdmin} />
        )}

        {!needsAuthGate && currentPage === 'dashboard' && (
          <UserDashboardPage
            reports={reports}
            announcements={announcements}
            userProfile={userProfile}
            mySubmissions={mySubmissions}
            onUpvote={handleUpvote}
            onNavigate={navigate}
          />
        )}

        {currentPage === 'admin' && (
          <AdminDashboardPage
            reports={reports}
            sensitiveCount={sensitiveReports.length}
            userEmail={userEmail}
            isAdmin={isAdmin}
            isSuperAdmin={isSuperAdmin}
            canViewSensitive={canViewSensitive}
            adminProfile={adminProfile}
            authLoading={authLoading}
            firestorePermissionDenied={firestorePermissionDenied}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onRefreshData={refreshAllData}
            onNavigate={(page) => navigate(page)}
          />
        )}

        {currentPage === 'sensitive' && (
          <SensitiveReviewPage
            sensitiveReports={sensitiveReports}
            canViewSensitive={canViewSensitive}
            userEmail={userEmail}
            onRefreshData={refreshAllData}
            onNavigate={(page) => navigate(page)}
          />
        )}

        {!needsAuthGate && currentPage === 'analytics' && (
          <AnalyticsPage reports={reports} isAdmin={isAdmin} />
        )}

        {currentPage === 'about' && (
          <AboutPrivacyPage onNavigate={(page) => navigate(page)} />
        )}
      </main>
    </div>
  );
}
