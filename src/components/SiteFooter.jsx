import { Link } from 'react-router-dom';
import Logo from '@/components/brand/Logo';

export default function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-[1200px] px-4 py-12 md:px-6 md:py-16">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div>
            <Logo size={24} />
            <p className="mt-3 max-w-[36ch] t-body-sm text-ink-muted">
              Creator-style video ads, generated from a product page.
            </p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-3" aria-label="Footer">
            <Link to="/pricing" className="t-body-sm text-ink-muted transition-colors hover:text-ink">
              Pricing
            </Link>
            <Link to="/projects" className="t-body-sm text-ink-muted transition-colors hover:text-ink">
              Projects
            </Link>
            <Link to="/create" className="t-body-sm text-ink-muted transition-colors hover:text-ink">
              Create
            </Link>
            <Link to="/credits" className="t-body-sm text-ink-muted transition-colors hover:text-ink">
              Credits
            </Link>
          </nav>
        </div>
        <div className="mt-10 border-t border-line pt-6">
          <p className="t-caption text-ink-muted">
            Mosaic generates synthetic media. AI creators are not real people.
          </p>
        </div>
      </div>
    </footer>
  );
}