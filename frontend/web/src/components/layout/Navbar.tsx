'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { OfficialBanner } from './OfficialBanner';
import './Navbar.css';

export const Navbar: React.FC = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  return (
    <>
      <header className="univ-portal-header-wrapper">
        {/* OFFICIAL TOP BANNER WITH LARGE ACSCE & VTU EMBLEMS */}
        <OfficialBanner />
      </header>

      {/* 3. SOLID INSTITUTIONAL NAVIGATION BAR (Fixed to Top of Screen on Scroll) */}
      <nav className="univ-main-nav">
        <div className="univ-nav-inner">
          {/* Menu Links */}
          <div className="univ-nav-menu">
            <Link
              href="/"
              className={`univ-nav-link ${pathname === '/' ? 'active' : ''}`}
            >
              <span>Home</span>
            </Link>
            <a href="/#host-college" className="univ-nav-link">
              <span>About Us</span>
            </a>
            <a href="/#about-vtu" className="univ-nav-link">
              <span>About VTU</span>
            </a>
            <a href="/#rules" className="univ-nav-link">
              <span>Regulations</span>
            </a>
            <a href="/#schedule" className="univ-nav-link">
              <span>Discipline Schedule</span>
            </a>
            <Link href="/results" className={`univ-nav-link ${pathname === '/results' ? 'active' : ''}`}>
              <span>Live Results</span>
            </Link>
            <Link href="/result-sheets" className={`univ-nav-link ${pathname === '/result-sheets' ? 'active' : ''}`}>
              <span>Result Sheets</span>
            </Link>
            <a href="/#venue" className="univ-nav-link">
              <span>Stadium &amp; Transit</span>
            </a>
            <a href="/#gallery" className="univ-nav-link">
              <span>Championship Gallery</span>
            </a>
          </div>

          {/* Direct Portal Access Logins */}
          <div className="univ-nav-auth">
            <Link href="/login/squad" className="univ-btn-portal univ-btn-squad" id="nav-btn-squad">
              <span>Institutional Student Registration Portal</span>
            </Link>

            <Link href="/login/admin" className="univ-btn-portal univ-btn-admin" id="nav-btn-admin">
              <span>Directorate Admin</span>
            </Link>

            {/* Mobile Toggle */}
            <button
              type="button"
              className="univ-mobile-hamburger"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle Navigation"
            >
              {isMobileMenuOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>
        {/* Mobile Drawer */}
        {isMobileMenuOpen && (
          <div className="univ-mobile-dropdown">
            <Link href="/" className="univ-mobile-link" onClick={() => setIsMobileMenuOpen(false)}>Home</Link>
            <a href="/#host-college" className="univ-mobile-link" onClick={() => setIsMobileMenuOpen(false)}>About Us</a>
            <a href="/#about-vtu" className="univ-mobile-link" onClick={() => setIsMobileMenuOpen(false)}>About VTU</a>
            <a href="/#rules" className="univ-mobile-link" onClick={() => setIsMobileMenuOpen(false)}>Regulations &amp; Quotas</a>
            <a href="/#schedule" className="univ-mobile-link" onClick={() => setIsMobileMenuOpen(false)}>Discipline Schedule</a>
            <Link href="/results" className="univ-mobile-link" onClick={() => setIsMobileMenuOpen(false)}>Live Results</Link>
            <Link href="/result-sheets" className="univ-mobile-link" onClick={() => setIsMobileMenuOpen(false)}>Result Sheets</Link>
            <a href="/#venue" className="univ-mobile-link" onClick={() => setIsMobileMenuOpen(false)}>Stadium &amp; Transit</a>
            <a href="/#gallery" className="univ-mobile-link" onClick={() => setIsMobileMenuOpen(false)}>Championship Gallery</a>
            <div style={{ borderTop: '1px solid #1e3a8a', margin: '0.5rem 0' }} />
            <Link href="/login/squad" className="univ-mobile-link" style={{ background: '#1e3a8a', color: '#ffffff', fontWeight: 700 }} onClick={() => setIsMobileMenuOpen(false)}>
              Institutional Student Registration Portal
            </Link>
            <Link href="/login/admin" className="univ-mobile-link" style={{ background: '#0f172a', color: '#ffffff', fontWeight: 700 }} onClick={() => setIsMobileMenuOpen(false)}>
              Directorate Admin Login
            </Link>
          </div>
        )}
      </nav>

      {/* 4. SCROLLING DIRECTORATE CIRCULARS NOTICE TICKER */}
      <div className="univ-ticker-strip">
        <div className="univ-ticker-badge">
          <span className="univ-ticker-pulse" />
          <span>LIVE CIRCULARS &amp; NOTICES</span>
        </div>
        <div className="univ-ticker-content">
          <div className="univ-ticker-track">
            <span>&bull; Dr. ACS-AURA 2026 has concluded. Thank you to every athlete, PED, official and volunteer who made the 28th VTU Athletic Meet a success.</span>
            <span>&bull; Official results are published: download the medal winners (top 3 of all 45 events, with photos) from the home page.</span>
            <span>&bull; The medal winners are also in the AURA Athletes app, with filters and Save as PDF.</span>
          </div>
        </div>
      </div>
    </>
  );
};
