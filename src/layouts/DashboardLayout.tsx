import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, PanelLeftClose, PanelLeftOpen, UserRound, X } from 'lucide-react';
import { useSidebarCollapsed } from '../utils/useSidebarCollapsed';
import { useAuthStore } from '../stores/authStore';
import { useTranslation } from '../i18n';
import { useQuery } from '@tanstack/react-query';
import { getTokenWalletBalance, getUserSubscription } from '../services/subscriptionService';
import { navGroupLabels, type NavItem } from '../constants/navigation';
import { getNotifications } from '../services/notificationService';
import { CcvLogo } from '../components/brand/CcvLogo';
import { SiteFooter } from '../components/common/SiteFooter';

const ROOT_PATHS = ['/candidate', '/consultant', '/admin', '/manager'];

/**
 * Picks the single nav item that best matches the current URL.
 * Items may carry a query string (e.g. /admin/users?role=...), so a plain
 * NavLink match would light up both /admin/users and its filtered variant.
 */
function findActiveTo(nav: NavItem[], pathname: string, search: string) {
  const current = new URLSearchParams(search);
  let best: { to: string; score: number } | null = null;

  for (const item of nav) {
    const [path, query = ''] = item.to.split('?');
    const params = new URLSearchParams(query);
    const isRoot = ROOT_PATHS.includes(path);
    const pathMatches = pathname === path || (!isRoot && pathname.startsWith(`${path}/`));
    if (!pathMatches) continue;

    let queryMatches = true;
    params.forEach((value, key) => {
      if (current.get(key) !== value) queryMatches = false;
    });
    if (!queryMatches) continue;

    const score = path.length + [...params.keys()].length * 1000;
    if (!best || score > best.score) best = { to: item.to, score };
  }

  return best?.to ?? null;
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  const first = parts[0].charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : parts[0].charAt(1);
  return `${first}${last ?? ''}`.toUpperCase();
}

export function DashboardLayout({ nav, area }: { nav: NavItem[]; area: string }) {
  const [open, setOpen] = useState(false);
  // Thu gọn chỉ áp dụng trên desktop; menu mobile luôn hiện đầy đủ.
  const [collapsed, toggleCollapsed] = useSidebarCollapsed('ccv.sidebar.collapsed');
  /** Ẩn phần tử khi sidebar thu gọn (desktop). */
  const full = collapsed ? 'lg:hidden' : '';
  const { user, role, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, isVietnamese, toggleLanguage } = useTranslation();
  const areaKey = area.toLowerCase();
  const isCandidate = areaKey === 'candidate';
  const isAdmin = areaKey === 'admin';

  const { data: unreadNotifications = [] } = useQuery({
    queryKey: ['notifications', 'unread-badge'],
    queryFn: () => getNotifications(true),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const basePath = `/${areaKey}`;
  const notificationPath = ['admin', 'manager'].includes(areaKey)
    ? `${basePath}/notifications?tab=inbox`
    : `${basePath}/inbox`;

  const { data: subscription } = useQuery({
    queryKey: ['userSubscription'],
    queryFn: getUserSubscription,
    enabled: isCandidate,
    staleTime: 60_000,
  });
  const { data: walletBalance = 0 } = useQuery({
    queryKey: ['tokenWallet'],
    queryFn: getTokenWalletBalance,
    enabled: isCandidate,
    staleTime: 30_000,
  });

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const signOut = () => {
    logout();
    navigate('/login');
  };

  const areaLabel = (() => {
    switch (areaKey) {
      case 'candidate':
        return isVietnamese ? 'Không gian ứng viên' : 'Candidate workspace';
      case 'consultant':
        return isVietnamese ? 'Không gian tư vấn viên' : 'Consultant workspace';
      case 'manager':
        return isVietnamese ? 'Quản lý vận hành' : 'Operations management';
      case 'staff':
        return isVietnamese ? 'Nhân viên vận hành' : 'Operations staff';
      case 'admin':
        return isVietnamese ? 'Quản trị hệ thống' : 'System administration';
      default:
        return `${area} workspace`;
    }
  })();

  const roleLabel = (() => {
    switch (areaKey) {
      case 'candidate':
        return isVietnamese ? 'Ứng viên' : 'Candidate';
      case 'consultant':
        return isVietnamese ? 'Tư vấn viên' : 'Consultant';
      case 'manager':
        return isVietnamese ? 'Quản lý' : 'Manager';
      case 'staff':
        return isVietnamese ? 'Nhân viên' : 'Staff';
      case 'admin':
        return isVietnamese ? 'Quản trị viên' : 'Administrator';
      default:
        return area;
    }
  })();

  // The admin mockup shows the role as the display name.
  const displayName = isAdmin ? roleLabel : user?.name || roleLabel;
  const userSubtitle = isAdmin ? user?.email || roleLabel : [roleLabel, user?.email].filter(Boolean).join(' · ');
  const avatarInitials = isAdmin ? (isVietnamese ? 'QT' : 'AD') : initialsOf(displayName);

  const activeTo = findActiveTo(nav, location.pathname, location.search);

  const groups = useMemo(() => {
    const result: { group: NavItem['group']; items: NavItem[] }[] = [];
    for (const item of nav) {
      const last = result[result.length - 1];
      if (last && last.group === item.group) last.items.push(item);
      else result.push({ group: item.group, items: [item] });
    }
    return result;
  }, [nav]);

  const tokenLimit = subscription?.tokenLimit ?? 0;
  const planTokensLeft = Math.max(0, tokenLimit - (subscription?.tokensUsed ?? 0));
  const tokensLeft = planTokensLeft + walletBalance;
  const tokenPercent = tokenLimit > 0 ? Math.min(100, Math.round((planTokensLeft / tokenLimit) * 100)) : 0;
  const number = (value: number) => value.toLocaleString(isVietnamese ? 'vi-VN' : 'en-US');

  const textLink =
    'border-b border-slate-400 pb-px text-[13px] text-slate-700 transition-colors hover:border-ink hover:text-ink';

  return (
    <div className={`min-h-[var(--vh100)] bg-canvas text-ink transition-[padding] duration-200 ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-[300px]'}`}>
      <button
        type="button"
        className={`fixed inset-0 z-40 bg-ink/30 transition-opacity lg:hidden ${
          open ? 'visible opacity-100' : 'invisible opacity-0'
        }`}
        onClick={() => setOpen(false)}
        aria-label={t('layout.closeMenu')}
        tabIndex={open ? 0 : -1}
      />

      <aside
        id="workspace-sidebar"
        aria-label={areaLabel}
        className={`invisible fixed inset-y-0 left-0 z-50 flex h-[var(--vh100)] w-[300px] max-w-[86vw] -translate-x-full flex-col border-r border-border bg-canvas transition-[transform,width] duration-200 ease-out lg:visible lg:translate-x-0 ${
          collapsed ? 'lg:w-[76px]' : ''
        } ${
          open ? 'visible translate-x-0' : ''
        }`}
      >
        <div className={`flex shrink-0 items-start px-6 pb-7 pt-9 ${collapsed ? 'lg:flex-col lg:items-center lg:gap-4 lg:px-0' : ''}`}>
          <div className="min-w-0">
            <Link
              to="/"
              aria-label="CCV"
              className="inline-flex rounded-control focus-visible:outline-offset-4"
            >
              <span className={full}>
                <CcvLogo height={36} />
              </span>
              {collapsed && (
                <span className="hidden lg:inline">
                  <CcvLogo height={32} markOnly />
                </span>
              )}
            </Link>
            <p className={`mt-2.5 text-[13px] text-slate-600 ${full}`}>{areaLabel}</p>
          </div>
          <button
            type="button"
            onClick={toggleCollapsed}
            className={`hidden h-9 w-9 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink lg:grid ${collapsed ? '' : '-mr-2 ml-auto'}`}
            aria-label={collapsed ? (isVietnamese ? 'Mở rộng thanh bên' : 'Expand sidebar') : isVietnamese ? 'Thu gọn thanh bên' : 'Collapse sidebar'}
            title={collapsed ? (isVietnamese ? 'Mở rộng thanh bên' : 'Expand sidebar') : isVietnamese ? 'Thu gọn thanh bên' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="-mr-2 ml-auto grid h-9 w-9 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink lg:hidden"
            aria-label={t('layout.closeMenu')}
            onClick={() => setOpen(false)}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <nav aria-label={areaLabel} className={`flex-1 overflow-y-auto px-6 pb-6 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 hover:[&::-webkit-scrollbar-thumb]:bg-slate-400 ${collapsed ? 'lg:px-3' : ''}`}>
          {groups.map(({ group, items }, groupIndex) => (
            <div key={`${group}-${groupIndex}`} className={groupIndex === 0 ? '' : 'mt-5'}>
              {(groupIndex > 0 || ((areaKey === 'admin' || areaKey === 'manager' || areaKey === 'staff') && group === 'main')) && (
                <p className={`pb-1.5 pl-[15px] text-[12px] text-slate-500 ${full}`}>
                  {isVietnamese ? navGroupLabels[group].vi : navGroupLabels[group].en}
                </p>
              )}
              <ul className={collapsed ? 'border-l border-border lg:border-l-0 lg:border-t lg:pt-2' : 'border-l border-border'}>
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.to === activeTo;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        aria-current={isActive ? 'page' : undefined}
                        title={collapsed ? (isVietnamese ? item.labelVi : item.label) : undefined}
                        className={`relative -ml-px flex min-h-[37px] items-center gap-2.5 border-l-2 py-1.5 pl-[14px] pr-2 text-[15px] transition-colors duration-150 focus-visible:outline-offset-2 ${
                          collapsed ? 'lg:ml-0 lg:justify-center lg:rounded-lg lg:border-l-0 lg:px-0 lg:hover:bg-slate-100' : ''
                        } ${isActive && collapsed ? 'lg:bg-brand-50' : ''} ${
                          isActive
                            ? 'border-brand font-medium text-brand'
                            : 'border-transparent text-slate-800 hover:text-brand'
                        }`}
                      >
                        <Icon
                          size={17}
                          strokeWidth={1.6}
                          className={`shrink-0 ${isActive ? 'text-brand' : 'text-slate-500'}`}
                        />
                        <span className={`min-w-0 truncate ${full}`}>
                          {isVietnamese ? item.labelVi : item.label}
                        </span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {collapsed && (
          <div className="hidden shrink-0 flex-col items-center gap-2 border-t border-border py-4 lg:flex">
            <span
              title={displayName}
              className="mb-1 grid h-10 w-10 place-items-center rounded-full border border-ink text-[13px] font-medium text-ink"
            >
              {avatarInitials}
            </span>
            <Link
              to={notificationPath}
              title={isVietnamese ? 'Thông báo' : 'Notifications'}
              aria-label={isVietnamese ? 'Thông báo' : 'Notifications'}
              className="relative grid h-9 w-9 place-items-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-ink"
            >
              <Bell size={17} strokeWidth={1.6} />
              {unreadNotifications.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-brand" />}
            </Link>
            <Link
              to={`${basePath}/account`}
              title={isVietnamese ? 'Tài khoản' : 'Account'}
              aria-label={isVietnamese ? 'Tài khoản' : 'Account'}
              className="grid h-9 w-9 place-items-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-ink"
            >
              <UserRound size={17} strokeWidth={1.6} />
            </Link>
            <button
              type="button"
              onClick={signOut}
              title={t('nav.signOut')}
              aria-label={t('nav.signOut')}
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-ink"
            >
              <LogOut size={17} strokeWidth={1.6} />
            </button>
          </div>
        )}

        <div className={`shrink-0 px-6 pb-6 ${full}`}>
          <div className="border-t border-border pt-5">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-ink text-[13px] font-medium text-ink">
                {avatarInitials}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-medium text-ink">{displayName}</span>
                <span className="block truncate text-[12px] text-slate-600">{userSubtitle}</span>
              </span>
            </div>

            <div className="mt-4 flex items-center gap-5 text-[13px]">
              <Link to={notificationPath} className={textLink}>
                {isVietnamese ? 'Thông báo' : 'Notifications'}
                {unreadNotifications.length > 0 && (
                  <span className="ml-1 rounded-full bg-brand px-1.5 text-[11px] leading-5 text-white tabular-nums">{unreadNotifications.length}</span>
                )}
              </Link>
              <Link to={`${basePath}/account`} className={textLink}>
                {isVietnamese ? 'Tài khoản' : 'Account'}
              </Link>
            </div>

            {isCandidate && subscription && (
              <div className="mt-5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[13px] text-slate-700">
                    {isVietnamese ? 'Tổng token còn dùng' : 'Total tokens available'}
                  </span>
                  <Link
                    to="/candidate/subscription#token-topup"
                    onClick={() => {
                      // Already on the page: the router may not re-run the page's hash effect, so scroll here.
                      document.getElementById('token-topup')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="border-b border-brand pb-px text-[13px] text-brand transition-colors hover:text-brand-800"
                  >
                    {isVietnamese ? 'Nạp thêm' : 'Top up'}
                  </Link>
                </div>
                <p className="mt-1 flex items-baseline gap-1 tabular-nums">
                  <span className="text-[24px] leading-tight text-ink">{number(tokensLeft)}</span>
                </p>
                <p className="mt-1 text-[11px] leading-4 text-slate-600">
                  {isVietnamese
                    ? `Gói còn ${number(planTokensLeft)} · Ví ${number(walletBalance)}`
                    : `Plan ${number(planTokensLeft)} · Wallet ${number(walletBalance)}`}
                </p>
                <div
                  className="mt-2 h-[3px] w-full bg-slate-200"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={tokenLimit}
                  aria-valuenow={planTokensLeft}
                  aria-label={isVietnamese ? 'Quota gói còn lại' : 'Plan quota remaining'}
                >
                  <div className="h-full bg-brand" style={{ width: `${tokenPercent}%` }} />
                </div>
              </div>
            )}

            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={toggleLanguage}
                className={textLink}
                title={t('layout.switchLanguage')}
                aria-label={`${t('layout.switchLanguage')}: ${isVietnamese ? 'English' : 'Tiếng Việt'}`}
              >
                {isVietnamese ? 'Tiếng Việt' : 'English'}
              </button>
              <button type="button" onClick={signOut} className={textLink}>
                {t('nav.signOut')}
              </button>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-h-[var(--vh100)] min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-canvas px-4 sm:px-5 lg:hidden">
          <button
            type="button"
            className="-ml-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 hover:text-ink"
            onClick={() => setOpen(true)}
            aria-label={t('layout.openMenu')}
            aria-expanded={open}
            aria-controls="workspace-sidebar"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <Link to="/" aria-label="CCV" className="inline-flex">
            <CcvLogo height={28} />
          </Link>
          <span className="ml-auto truncate text-[13px] text-slate-600">{areaLabel}</span>
        </header>

        <main id="workspace-main" className="mx-auto w-full max-w-[1680px] flex-1 px-5 pt-8 md:px-8 lg:px-[clamp(2rem,4vw,5rem)] lg:pt-10">
          <Outlet />
        </main>
        <div className="mx-auto w-full max-w-[1680px] px-5 md:px-8 lg:px-[clamp(2rem,4vw,5rem)]">
          <SiteFooter variant="workspace" role={role} />
        </div>
      </div>
    </div>
  );
}

export default DashboardLayout;
