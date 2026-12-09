import { Link } from 'react-router-dom';
import Logo from '@/components/brand/Logo';
import Btn from '@/components/Btn';
import ThemeToggle from '@/components/ThemeToggle';

export default function MarketingHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-veil backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-4 md:h-[72px] md:px-6">
        <Link to="/" aria-label="Mosaic home" className="shrink-0">
          <Logo />
        </Link>
        <nav className="ml-auto flex items-center gap-1 md:gap-2">
          <Link
            to="/pricing"
            className="rounded-btn px-3 py-2 t-label text-ink-muted transition-colors hover:text-ink"
          >
            Pricing
          </Link>
          <Link
            to="/login?returnTo=%2Fprojects"
            className="hidden rounded-btn px-3 py-2 t-label text-ink-muted transition-colors hover:text-ink sm:block"
          >
            Sign in
          </Link>
          <ThemeToggle className="mr-1" />
          <Btn as={Link} to="/create" size="sm" className="px-4">
            Start free
          </Btn>
        </nav>
      </div>
    </header>
  );
}