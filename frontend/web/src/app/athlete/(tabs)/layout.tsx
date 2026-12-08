'use client';
import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { useRulesAccepted } from '@/lib/athlete-app/misc';
import { Icon, Loading, colors, type IconName } from '../_components/ui';
import { FeedbackPrompt } from '../_components/FeedbackPrompt';

const TABS: { href: string; title: string; icon: IconName }[] = [
  { href: '/athlete/pass', title: 'My Pass', icon: 'pass' },
  { href: '/athlete/events', title: 'Events', icon: 'calendar' },
  { href: '/athlete/performance', title: 'Results', icon: 'medal' },
  { href: '/athlete/leaderboard', title: 'Standings', icon: 'standings' },
  { href: '/athlete/more', title: 'More', icon: 'menu' },
];

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  const { status } = useAthleteSession();
  const rulesAccepted = useRulesAccepted();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (status === 'signedOut') router.replace('/athlete/login');
    // First open after login: rules & code of conduct before anything else
    else if (status === 'signedIn' && rulesAccepted === false) router.replace('/athlete/rules?first=1');
  }, [status, rulesAccepted, router]);

  if (status !== 'signedIn' || !rulesAccepted) return <Loading />;

  return (
    <div className="aa-tabs">
      <FeedbackPrompt role="athlete" href="/athlete/feedback" />
      {children}
      <nav className="aa-tabbar" aria-label="AURA Athletes">
        <div className="aa-tabbar-inner">
          {TABS.map((t) => {
            const active = path === t.href;
            return (
              <Link key={t.href} href={t.href} className={`aa-tab${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
                <Icon name={t.icon} size={24} color={active ? colors.goldBright : '#8d98b3'} />
                {t.title}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
