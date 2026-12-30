import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  History,
  Home,
  LayoutTemplate,
  Monitor,
  Moon,
  PenLine,
  Plus,
  Settings,
  Sparkles,
  Sun,
  User,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../lib/cn';
import { useThemeStore, type ThemeMode } from '../stores/theme-store';
import { ThemeSync } from './ThemeSync';
import { ToastViewport } from './ToastViewport';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const SIDE_NAV: NavItem[] = [
  { to: '/', label: '今日', icon: Home, end: true },
  { to: '/diary', label: '日记', icon: BookOpen },
  { to: '/on-this-day', label: '去年今日', icon: History },
  { to: '/stats', label: '统计', icon: BarChart3 },
  { to: '/templates', label: '模板', icon: LayoutTemplate },
  { to: '/ai', label: 'AI 问日记', icon: Sparkles },
  { to: '/settings', label: '设置', icon: Settings },
];

const THEME_LABELS: Record<ThemeMode, string> = {
  dark: '暗色',
  light: '亮色',
  system: '跟随系统',
};

const NEXT_THEME: Record<ThemeMode, ThemeMode> = {
  dark: 'light',
  light: 'system',
  system: 'dark',
};

function ThemeIcon({ theme }: { theme: ThemeMode }) {
  if (theme === 'light') return <Sun size={18} />;
  if (theme === 'system') return <Monitor size={18} />;
  return <Moon size={18} />;
}

function useThemeCycle() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const next = NEXT_THEME[theme];
  return {
    theme,
    next,
    cycle: () => setTheme(next),
    label: `当前主题：${THEME_LABELS[theme]}，点击切换为${THEME_LABELS[next]}`,
  };
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="brand" aria-label="Glitch Diary 首页">
      <span className="brand-mark" aria-hidden="true">
        G/
      </span>
      {!compact && (
        <span className="brand-name">
          <strong>GLITCH//DIARY</strong>
          <span>AI 日记本 · LOCAL</span>
        </span>
      )}
      {compact && (
        <span className="brand-name">
          <strong>GLITCH//DIARY</strong>
        </span>
      )}
    </Link>
  );
}

function SideNavLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) => cn('side-nav-link', isActive && 'active')}
    >
      <Icon size={19} aria-hidden="true" />
      <span>{item.label}</span>
    </NavLink>
  );
}

function MobileNavLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) => cn('mobile-nav-link', isActive && 'active')}
    >
      <Icon aria-hidden="true" />
      <span>{item.label}</span>
    </NavLink>
  );
}

export function AppLayout() {
  const location = useLocation();
  const { theme, cycle, label } = useThemeCycle();
  const isMineSection = ['/settings', '/on-this-day', '/templates', '/ai'].some((path) =>
    location.pathname.startsWith(path),
  );

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <ThemeSync />

      <aside className="desktop-sidebar" aria-label="侧边导航">
        <Brand />
        <Link to="/diary/new" className="btn btn-primary btn-block">
          <PenLine size={18} aria-hidden="true" />
          写日记
        </Link>
        <nav className="side-nav" aria-label="主导航">
          {SIDE_NAV.map((item) => (
            <SideNavLink key={item.to} item={item} />
          ))}
        </nav>
        <div className="sidebar-footer">
          <button type="button" className="btn btn-secondary btn-block" onClick={cycle} title={label}>
            <ThemeIcon theme={theme} />
            主题 · {THEME_LABELS[theme]}
          </button>
          <p className="mono dim m-0 px-1 text-[11px] leading-relaxed">
            NODE v1.0 // POSTGRESQL + MILVUS
            <br />
            SIGNAL: MOBILE-FIRST / GLITCH UI
          </p>
        </div>
      </aside>

      <div className="app-main-wrap">
        <header className="mobile-header">
          <Brand compact />
          <button
            type="button"
            className="icon-btn"
            onClick={cycle}
            title={label}
            aria-label={label}
          >
            <ThemeIcon theme={theme} />
          </button>
        </header>

        <main id="main-content" className="app-main" tabIndex={-1}>
          <Outlet />
        </main>

        <nav className="mobile-bottom-nav" aria-label="移动端主导航">
          <MobileNavLink item={{ to: '/', label: '今日', icon: Home, end: true }} />
          <MobileNavLink item={{ to: '/diary', label: '日记', icon: BookOpen }} />
          <Link to="/diary/new" className="mobile-nav-fab" aria-label="写日记">
            <Plus size={24} aria-hidden="true" />
            <span>写日记</span>
          </Link>
          <MobileNavLink item={{ to: '/stats', label: '统计', icon: BarChart3 }} />
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              cn('mobile-nav-link', (isActive || isMineSection) && 'active')
            }
          >
            <User aria-hidden="true" />
            <span>我的</span>
          </NavLink>
        </nav>
      </div>

      <ToastViewport />
    </div>
  );
}
