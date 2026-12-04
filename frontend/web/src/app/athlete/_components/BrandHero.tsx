/**
 * Login hero: the meet banner in miniature — ACS crest left, VTU seal right, the meet line, and
 * DR. ACS / AURA / 2026 in the ID card's gold display type (same as the app's BrandHero).
 */
/* eslint-disable @next/next/no-img-element -- small static logos, no optimisation needed */
import React from 'react';
import { MEET } from '@/lib/athlete-app/config';

export function BrandHero({ app = 'ATHLETES' }: { app?: string }) {
  return (
    <div className="aa-hero">
      <div className="aa-hero-logos">
        <img src="/aura-athletes/acs-logo.png" className="aa-hero-logo" alt="Dr. ACS College of Engineering" />
        <div className="aa-hero-lines">
          <div className="aa-hero-univ">Visvesvaraya Technological University</div>
          <div className="aa-hero-meet">VTU&apos;s 28th Inter-Collegiate Athletic Meet</div>
        </div>
        <img src="/aura-athletes/vtu-logo.png" className="aa-hero-logo" alt="Visvesvaraya Technological University" />
      </div>
      <div className="aa-hero-dr">DR. ACS</div>
      <h1 className="aa-hero-aura">AURA</h1>
      <div className="aa-hero-year">
        <div className="aa-hero-rule" />
        2026
        <div className="aa-hero-rule" />
      </div>
      <div className="aa-hero-tag">{app}</div>
      <div className="aa-hero-dates">{MEET.dates} · Bengaluru</div>
    </div>
  );
}
