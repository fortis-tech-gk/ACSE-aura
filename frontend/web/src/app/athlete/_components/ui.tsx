'use client';
/**
 * AURA Athletes UI kit, website version of frontend/mobile/src/components/ui.tsx — same building
 * blocks and props, drawn with the classes in ../athlete.css.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useNow } from '@/lib/athlete-app/hooks';
import { Icon, type IconName } from './Icon';

export { Icon, type IconName } from './Icon';
export { useNow } from '@/lib/athlete-app/hooks';

export const colors = {
  navy: '#0f1e3d',
  blue: '#1f3f86',
  blueSoft: '#e7ecf7',
  gold: '#c9a24a',
  goldBright: '#e9c768',
  goldDeep: '#9a7426',
  goldSoft: '#f7eed6',
  text: '#141b2d',
  muted: '#6b7280',
  border: '#e8e1d1',
  green: '#0f7a4f',
  greenSoft: '#dcf3e7',
  amber: '#a35a07',
  amberSoft: '#fdf0d5',
  red: '#c62828',
  redSoft: '#fde4e1',
  onNavyMuted: '#b9c3da',
};

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ---------------------------------------------------------------------------------------------
// Page frame
// ---------------------------------------------------------------------------------------------

/** A screen: optional navy header band, then the page column (720 px wide at most) */
export function Screen({ children, header, maxWidth, className }: { children: React.ReactNode; header?: React.ReactNode; maxWidth?: number; className?: string }) {
  return (
    <div className={cx('aa-screen', className)}>
      {header}
      <div className="aa-content" style={maxWidth ? { maxWidth } : undefined}>
        {children}
      </div>
    </div>
  );
}

/** Back to the previous screen, or to `fallback` when the app was opened on this page */
export function useGoBack(fallback = '/athlete') {
  const router = useRouter();
  return () => {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.replace(fallback);
  };
}

/**
 * Navy header band: small gold eyebrow, Cinzel title, optional subtitle, back button and right slot.
 * `onRefresh` adds a refresh button (the app refreshes by pulling down).
 */
export function AppHeader({
  eyebrow,
  title,
  subtitle,
  right,
  back,
  children,
  maxWidth,
  onRefresh,
  refreshing,
}: {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  /** Show a back arrow: pass a label ("More") or true */
  back?: string | boolean;
  children?: React.ReactNode;
  maxWidth?: number;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const goBack = useGoBack(typeof back === 'string' && back === 'More' ? '/athlete/more' : '/athlete');
  return (
    <header className="aa-header">
      <div className="aa-header-inner" style={maxWidth ? { maxWidth } : undefined}>
        {back ? (
          <button type="button" onClick={goBack} className="aa-back" aria-label={typeof back === 'string' ? `Back to ${back}` : 'Back'}>
            <Icon name="back" size={18} color={colors.goldBright} />
            <span>{typeof back === 'string' ? back : 'Back'}</span>
          </button>
        ) : null}
        <div className="aa-header-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            {!!eyebrow && <div className="aa-eyebrow">{eyebrow}</div>}
            {!!title && <h1 className="aa-header-title">{title}</h1>}
            {!!subtitle && <div className="aa-header-sub">{subtitle}</div>}
          </div>
          {right}
          {onRefresh ? (
            <button type="button" className={cx('aa-icon-btn', refreshing && 'spinning')} onClick={onRefresh} aria-label="Refresh" disabled={refreshing}>
              <Icon name="refresh" size={20} color={colors.goldBright} />
            </button>
          ) : null}
        </div>
        {children}
      </div>
    </header>
  );
}

// ---------------------------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------------------------

export function Card({ children, style, className, gap }: { children: React.ReactNode; style?: React.CSSProperties; className?: string; gap?: number }) {
  return (
    <div className={cx('aa-card', className)} style={gap != null ? { display: 'flex', flexDirection: 'column', gap, ...style } : style}>
      {children}
    </div>
  );
}

/** In-page heading in the display face */
export function Title({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <h2 className="aa-title" style={style}>
      {children}
    </h2>
  );
}

/** Small gold-ruled section label: "── TODAY'S MEALS" */
export function SectionLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="aa-section">
      <div className="aa-section-bar" />
      <div className="aa-section-text">{children}</div>
      <div style={{ flex: 1 }} />
      {right}
    </div>
  );
}

export function Muted({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <p className="aa-muted" style={style}>
      {children}
    </p>
  );
}

export type Tone = 'blue' | 'green' | 'amber' | 'red' | 'grey' | 'gold' | 'navy';
const toneMap: Record<Tone, { bg: string; fg: string }> = {
  blue: { bg: colors.blueSoft, fg: colors.blue },
  green: { bg: colors.greenSoft, fg: colors.green },
  amber: { bg: colors.amberSoft, fg: colors.amber },
  red: { bg: colors.redSoft, fg: colors.red },
  grey: { bg: '#efece4', fg: '#5b6170' },
  gold: { bg: colors.goldSoft, fg: colors.goldDeep },
  navy: { bg: colors.navy, fg: colors.goldBright },
};

export function Pill({ label, tone = 'grey', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const t = toneMap[tone];
  return (
    <span className="aa-pill" style={{ background: t.bg, color: t.fg }}>
      {icon ? <Icon name={icon} size={13} color={t.fg} /> : null}
      {label}
    </span>
  );
}

type Variant = 'primary' | 'gold' | 'secondary' | 'danger' | 'ghost';
const variantFg: Record<Variant, string> = { primary: '#fff', gold: colors.navy, secondary: colors.navy, danger: colors.red, ghost: colors.blue };

/** primary = navy · gold = main call to action · secondary = outlined · danger · ghost = text only. `href` makes it a link. */
export function Button({
  title,
  onPress,
  href,
  external,
  variant = 'primary',
  loading,
  disabled,
  icon,
  iconRight,
  style,
}: {
  title: string;
  onPress?: () => void;
  href?: string;
  external?: boolean;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  style?: React.CSSProperties;
}) {
  const fg = variantFg[variant];
  const inner = loading ? (
    <span className="aa-spinner sm" style={{ color: fg }} />
  ) : (
    <>
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <span>{title}</span>
      {iconRight ? <Icon name={iconRight} size={20} color={fg} /> : null}
    </>
  );
  if (href) {
    return external ? (
      <a className={cx('aa-btn', variant)} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" style={style}>
        {inner}
      </a>
    ) : (
      <Link className={cx('aa-btn', variant)} href={href} style={style}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" className={cx('aa-btn', variant)} onClick={onPress} disabled={disabled || loading} aria-busy={!!loading} style={style}>
      {inner}
    </button>
  );
}

/** Tappable list row: icon tile, title + subtitle, chevron. `href` makes it a link. */
export function ListRow({
  icon,
  title,
  subtitle,
  onPress,
  href,
  external,
  right,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  href?: string;
  external?: boolean;
  right?: React.ReactNode;
}) {
  const body = (
    <>
      <div className="aa-list-icon">
        <Icon name={icon} size={20} color={colors.navy} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="aa-list-title">{title}</div>
        {!!subtitle && <div className="aa-list-sub">{subtitle}</div>}
      </div>
      {right ?? (onPress || href ? <Icon name="chevron" size={18} color={colors.muted} /> : null)}
    </>
  );
  if (href) {
    return external ? (
      <a className="aa-list-row" href={href} target="_blank" rel="noopener noreferrer">
        {body}
      </a>
    ) : (
      <Link className="aa-list-row" href={href}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" className="aa-list-row" onClick={onPress} disabled={!onPress}>
      {body}
    </button>
  );
}

/** Value + label tile (counters, ranks) */
export function Stat({ label, value, tone = 'light' }: { label: string; value: string; tone?: 'light' | 'navy' }) {
  return (
    <div className={cx('aa-stat', tone === 'navy' && 'dark')}>
      <div className="aa-stat-value">{value}</div>
      <div className="aa-stat-label">{label}</div>
    </div>
  );
}

/** Segmented control (tabs inside a page) */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="aa-segment" role="tablist">
      {options.map((o) => {
        const active = value === o.key;
        return (
          <button key={o.key} type="button" role="tab" aria-selected={active} onClick={() => onChange(o.key)} className={cx('aa-seg-btn', active && 'active')}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Bottom sheet over a dimmed page; tapping outside closes it */
export function Sheet({ children, onClose, cream }: { children: React.ReactNode; onClose: () => void; cream?: boolean }) {
  return (
    <div className="aa-backdrop" onClick={onClose} role="presentation">
      <div className={cx('aa-sheet', cream && 'cream')} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        {children}
      </div>
    </div>
  );
}

export type SelectOption<T extends string> = { value: T; label: string; sub?: string; icon?: IconName };

/** Dropdown field: shows the chosen option; tapping opens a sheet with the choices */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Choose…',
}: {
  label: string;
  value: T | null;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value);
  return (
    <div>
      <div className="aa-field-label">{label}</div>
      <button type="button" onClick={() => setOpen(true)} aria-label={`${label}: ${cur ? cur.label : placeholder}. Tap to change.`} className="aa-field aa-select">
        {cur?.icon ? <Icon name={cur.icon} size={20} color={colors.navy} /> : null}
        <span className="aa-select-text" style={!cur ? { color: '#9aa1ae', fontWeight: 600 } : undefined}>
          {cur ? cur.label : placeholder}
        </span>
        <Icon name="chevronDown" size={18} color={colors.muted} />
      </button>
      {open ? (
        <Sheet onClose={() => setOpen(false)}>
          <div className="aa-sheet-title">{label}</div>
          {options.map((o) => {
            const active = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className={cx('aa-option', active && 'active')}
              >
                {o.icon ? (
                  <div className="aa-list-icon" style={active ? { background: colors.navy } : undefined}>
                    <Icon name={o.icon} size={20} color={active ? colors.goldBright : colors.navy} />
                  </div>
                ) : null}
                <div style={{ flex: 1 }}>
                  <div className="aa-option-title">{o.label}</div>
                  {!!o.sub && <div className="aa-list-sub">{o.sub}</div>}
                </div>
                {active ? <Icon name="check" size={20} color={colors.gold} /> : null}
              </button>
            );
          })}
        </Sheet>
      ) : null}
    </div>
  );
}

export function OfflineBanner({ offline, lastSyncedAt, note = '' }: { offline: boolean; lastSyncedAt: number | null; note?: string }) {
  const now = useNow();
  if (!offline) return null;
  const mins = lastSyncedAt ? Math.max(0, Math.round((now - lastSyncedAt) / 60000)) : null;
  return (
    <div className="aa-banner" role="alert">
      <Icon name="offline" size={18} color={colors.amber} />
      <span style={{ flex: 1 }}>
        {mins === null
          ? 'Offline — nothing saved here yet. It loads as soon as you are back online.'
          : `Offline — showing saved info from ${mins < 1 ? 'just now' : `${mins} min ago`}.${note ? ` ${note}` : ''}`}
      </span>
    </div>
  );
}

export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="aa-error" role="alert">
      <Icon name="warning" size={18} color={colors.red} />
      <span style={{ flex: 1 }}>{children}</span>
    </div>
  );
}

export function Loading() {
  return (
    <div className="aa-center-load">
      <div className="aa-spinner" />
    </div>
  );
}

/** On / off switch */
export function Switch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={value} aria-label={label} className={cx('aa-switch', value && 'on')} onClick={() => onChange(!value)} />;
}

/** Screens that need an athlete login send a signed-out visitor to the login (like the app's <Redirect>) */
export function useRequireAthlete(status: 'loading' | 'signedOut' | 'signedIn', when = true) {
  const router = useRouter();
  React.useEffect(() => {
    if (when && status === 'signedOut') router.replace('/athlete/login');
  }, [when, status, router]);
}
