import { useState } from 'react';
import {
  BarChart3,
  FilePlus2,
  Home,
  LayoutDashboard,
  Menu,
  SearchCheck,
  Shield,
  X,
} from 'lucide-react';
import { AppPage } from '../types';

interface HeaderNavProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  isAdmin: boolean;
  canViewSensitive: boolean;
  prnLoggedIn: boolean;
}

export function HeaderNav({
  currentPage,
  onNavigate,
  isAdmin,
  canViewSensitive,
  prnLoggedIn,
}: HeaderNavProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: AppPage; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'track', label: 'Track Report' },
    { id: 'analytics', label: 'Analytics' },
    { id: 'admin', label: isAdmin ? 'Admin Console' : 'Admin' },
    { id: 'about', label: 'About & Privacy' },
  ];

  const handleNav = (page: AppPage) => {
    setMobileMenuOpen(false);
    onNavigate(page);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single clean wordmark */}
          <button
            type="button"
            onClick={() => handleNav('landing')}
            className="text-lg md:text-xl font-bold tracking-tight text-navy-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md px-1"
          >
            CampusCare AI
          </button>

          {/* Zone 2: 5 concise single-line text links on desktop */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? 'text-navy-900 border-navy-900 font-semibold'
                      : 'text-slate-600 border-transparent hover:text-navy-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA on desktop; menu trigger on mobile */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNav(prnLoggedIn ? 'submit' : 'login')}
              className="hidden md:inline-flex items-center justify-center px-4 py-2 bg-navy-900 text-white text-sm font-semibold rounded-lg hover:bg-navy-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {prnLoggedIn ? 'Report Issue' : 'Sign In / Up'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-navy-900 hover:bg-slate-100 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Slide-Down Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 shadow-lg">
            <button
              type="button"
              onClick={() => handleNav(prnLoggedIn ? 'roles' : 'login')}
              className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-between"
            >
              <span>{prnLoggedIn ? 'Select Campus Role' : 'Sign In / Sign Up'}</span>
            </button>
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                  currentPage === item.id
                    ? 'bg-navy-50 text-navy-900 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}
            {canViewSensitive && (
              <button
                type="button"
                onClick={() => handleNav('sensitive')}
                className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-navy-900 hover:bg-slate-50 flex items-center gap-2"
              >
                <Shield className="w-4 h-4 text-blue-700" />
                <span>Sensitive Review Queue</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Mobile Bottom Thumb-Zone Navigation Bar (compact h-14 = ~7% of mobile height) */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-14"
      >
        {[
          { id: 'landing' as AppPage, label: 'Home', Icon: Home },
          { id: 'dashboard' as AppPage, label: 'Campus', Icon: LayoutDashboard },
          { id: 'submit' as AppPage, label: 'Report', Icon: FilePlus2 },
          { id: 'track' as AppPage, label: 'Track', Icon: SearchCheck },
          { id: 'analytics' as AppPage, label: 'Insights', Icon: BarChart3 },
        ].map(({ id, label, Icon }) => {
          const active = currentPage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleNav(id)}
              className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium transition-colors ${
                active ? 'text-navy-900 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-blue-700' : 'text-slate-500'}`} />
              <span className="mt-0.5 leading-none">{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
