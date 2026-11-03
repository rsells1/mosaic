import { Link } from 'react-router-dom';
import { ArrowUpRight, FolderOpen, Settings, Coins } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { getDisplayName, initialsFor } from '@/lib/profile';

export default function UserMenu() {
  const name = getDisplayName();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Your menu"
        className="grid h-9 w-9 place-items-center rounded-full bg-brand-soft t-caption text-ink transition-opacity hover:opacity-80"
      >
        {initialsFor(name)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-card border-line bg-raised p-1">
        <DropdownMenuLabel className="t-caption text-ink-muted">{name}</DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-line" />
        <DropdownMenuItem asChild className="rounded-chip t-body-sm text-ink focus:bg-tint">
          <Link to="/projects">
            <FolderOpen size={20} strokeWidth={1.75} className="mr-2 text-ink-muted" />
            Projects
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="rounded-chip t-body-sm text-ink focus:bg-tint">
          <Link to="/credits">
            <Coins size={20} strokeWidth={1.75} className="mr-2 text-ink-muted" />
            Credits & billing
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="rounded-chip t-body-sm text-ink focus:bg-tint">
          <Link to="/settings">
            <Settings size={20} strokeWidth={1.75} className="mr-2 text-ink-muted" />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-line" />
        <DropdownMenuItem asChild className="rounded-chip t-body-sm text-ink focus:bg-tint">
          <Link to="/">
            <ArrowUpRight size={20} strokeWidth={1.75} className="mr-2 text-ink-muted" />
            Back to site
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}