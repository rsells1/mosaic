import { Link, NavLink, Outlet } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import Logo from '@/components/brand/Logo';
import CreditsChip from '@/components/CreditsChip';
import ThemeToggle from '@/components/ThemeToggle';
import UserMenu from '@/components/UserMenu';
import { useAccount } from '@/hooks/useAccount';

const navClass = ({ isActive }) =>
  `rounded-btn px-3 py-2 t-label transition-colors ${
    isActive ? 'bg-tint text-ink' : 'text-ink-muted hover:text-ink'
  }`;

export default function AppShell() {
  const { data } = useAccount();
  const balance = data?.balance;
  const low = !data?.unlimited && typeof balance === 'number' && balance < 20;

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-40 border-b border-line bg-veil backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-2 px-4 md:gap-4 md:px-6">
          <Link to="/projects" aria-label="Mosaic projects" className="shrink-0">
            <Logo />
          </Link>
          <nav className="no-scrollbar ml-1 flex flex-1 items-center gap-0.5 overflow-x-auto md:ml-4">
            <NavLink to="/studio" className={navClass}>
              <span className="inline-flex items-center gap-1.5">
                Ad Studio
                <span className="rounded-full bg-gradient-to-r from-brand to-coral px-1.5 text-[10px] font-semibold leading-4 text-white">
                  New
                </span>
              </span>
            </NavLink>
            <NavLink to="/projects" className={navClass}>
              Projects
            </NavLink>
            <NavLink to="/create" className={navClass}>
              Create
            </NavLink>
            <NavLink to="/creators" className={navClass}>
              Creators
            </NavLink>
            <NavLink to="/templates" className={navClass}>
              UGC library
            </NavLink>
            <NavLink to="/brand-kits" className={navClass}>
              Brand kits
            </NavLink>
            <NavLink to="/library" className={navClass}>
              Library
            </NavLink>
            <NavLink to="/script-editor" className={navClass}>
              Scripts
            </NavLink>
            <NavLink to="/billing" className={navClass}>
              Billing
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <CreditsChip />
            <ThemeToggle className="hidden sm:inline-flex" />
            <UserMenu />
          </div>
        </div>
      </header>

      {low ? (
        <div className="border-b border-line bg-coral-soft">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-2 px-4 py-2 md:px-6">
            <AlertTriangle size={16} strokeWidth={1.75} className="text-ink" />
            <p className="t-body-sm text-ink">You're running low on credits</p>
            <Link
              to="/pricing"
              className="t-body-sm font-medium text-link underline-offset-2 hover:underline"
            >
              Buy credits
            </Link>
          </div>
        </div>
      ) : null}

      <main className="mx-auto max-w-[1200px] px-4 py-8 md:px-6 md:py-12">
        <Outlet />
      </main>
    </div>
  );
}