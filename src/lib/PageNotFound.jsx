import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Mark } from '@/components/brand/Logo';
import Btn from '@/components/Btn';

export default function PageNotFound() {
  const location = useLocation();
  const pageName = location.pathname.substring(1);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'prerender-status-code';
    meta.content = '404';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-[440px] rounded-panel border border-line bg-raised p-8 text-center">
        <div className="flex justify-center">
          <Mark size={40} />
        </div>
        <p className="mt-6 t-caption text-ink-muted">404</p>
        <h1 className="mt-2 t-h2 text-ink">That page isn't here.</h1>
        <p className="mt-2 t-body-sm text-ink-muted">
          {pageName ? (
            <>
              We couldn't find <span className="text-ink">/{pageName}</span>.
            </>
          ) : (
            'We could not find that page.'
          )}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Btn as={Link} to="/">
            Back to home
          </Btn>
          <Btn as={Link} to="/projects" variant="secondary">
            Your projects
          </Btn>
        </div>
      </div>
    </div>
  );
}