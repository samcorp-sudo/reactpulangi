import { useState } from 'react';
import { ArrowRight, Menu, Radio, ShieldCheck, Users, X } from 'lucide-react';

const items = [
  { type: 'Preparedness', title: 'Community readiness session', description: 'A sample update for sharing practical household preparation and local guidance.', icon: ShieldCheck },
  { type: 'Communications', title: 'Radio network check-in', description: 'A sample update for a scheduled equipment check and communications practice.', icon: Radio },
  { type: 'Volunteers', title: 'Volunteer orientation', description: 'A sample update for welcoming volunteers and sharing ways to contribute.', icon: Users },
];
const filters = ['All updates', 'Preparedness', 'Communications', 'Volunteers'];

export default function Activities() {
  const [filter, setFilter] = useState('All updates');
  const [menuOpen, setMenuOpen] = useState(false);
  const visibleItems = filter === 'All updates' ? items : items.filter((item) => item.type === filter);
  const closeMenu = () => setMenuOpen(false);

  return <>
    <header className="site-header">
      <a className="brand" href="/" onClick={closeMenu} aria-label="REACT Philippines home"><img className="brand-logo" src="/react-logo.jpg" alt="" /><span>REACT <b>PULANGI</b></span></a>
      <button className="activity-menu-toggle" type="button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}>{menuOpen ? <X size={19} /> : <Menu size={19} />}</button>
      <nav className={menuOpen ? 'activity-page-nav is-open' : 'activity-page-nav'} aria-label="Main navigation"><a href="/#network" onClick={closeMenu}>The network</a><a className="current" href="/activities.html" aria-current="page" onClick={closeMenu}>Activities</a><a href="/#compare" onClick={closeMenu}>Why connect</a><a href="/#details" onClick={closeMenu}>Details</a><a href="/members.html" onClick={closeMenu}>Member login</a><a className="nav-cta" href="/#connect" onClick={closeMenu}>Get involved <ArrowRight size={15} /></a></nav>
    </header>
    <main className="activities-page">
      <div className="activity-page-intro"><a className="back-link" href="/">← REACT Philippines home</a><span className="eyebrow">From the network</span><h1>Community activity.</h1><p>A simple place for group updates, practice sessions, and volunteer news.</p><span className="demo-tag">DEMO CONTENT · SAMPLE UPDATES</span></div>
      <section className="activity-feed" aria-label="Community activity updates">
        <div className="activity-filters" aria-label="Filter activity updates">{filters.map((option) => <button type="button" key={option} className={filter === option ? 'is-active' : ''} aria-pressed={filter === option} onClick={() => setFilter(option)}>{option}</button>)}</div>
        <div className="activity-list">{visibleItems.map(({ type, title, description, icon: Icon }) => <article className="activity-row" key={title}><div className="activity-icon"><Icon size={18} strokeWidth={1.7} /></div><div className="activity-copy"><span>{type} <i>·</i> Sample update</span><h2>{title}</h2><p>{description}</p></div><span className="activity-arrow" aria-hidden="true"><ArrowRight size={17} /></span></article>)}</div>
      </section>
    </main>
    <footer className="activity-page-footer"><span>REACT Philippines · Community-led, locally focused</span><a href="/">Back to top ↑</a></footer>
  </>;
}
