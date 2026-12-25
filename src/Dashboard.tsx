import { ArrowRight, Bell, CalendarDays, Check, ChevronRight, CircleHelp, Radio, ShieldCheck, Users } from 'lucide-react';

const recentActivity = [
  { type: 'Communications', title: 'Radio network check-in', detail: 'Sample update · Practice and equipment check', icon: Radio },
  { type: 'Preparedness', title: 'Community readiness session', detail: 'Sample update · Household readiness guidance', icon: ShieldCheck },
  { type: 'Volunteers', title: 'Volunteer orientation', detail: 'Sample update · Group onboarding', icon: Users },
];

export default function Dashboard() {
  return <>
    <header className="site-header dashboard-header">
      <a className="brand" href="/" aria-label="REACT Philippines home"><img className="brand-logo" src="/react-logo.jpg" alt="" /><span>REACT <b>PULANGI</b></span></a>
      <nav className="activity-page-nav" aria-label="Member navigation"><a className="current" href="/dashboard.html" aria-current="page">Dashboard</a><a href="/activities.html">Activities</a><a href="/#details">Group details</a><a href="/#connect">Support</a><a className="nav-cta" href="/members.html">Sign out <ArrowRight size={15} /></a></nav>
    </header>
    <main className="dashboard-page">
      <div className="dashboard-welcome"><div><span className="eyebrow light">MEMBER SPACE · DEMO</span><h1>Welcome to your<br />community hub.</h1><p>A simple home for REACT Philippines member updates and useful links.</p></div><div className="dashboard-welcome-mark"><Radio size={31} strokeWidth={1.4} /><span>LOCAL RESPONSE<br />CONNECTED</span></div></div>
      <div className="dashboard-content">
        <div className="dashboard-title"><div><span className="eyebrow">Member overview</span><h2>Your network at a glance.</h2></div><span className="dashboard-demo"><span /> PROTOTYPE CONTENT</span></div>
        <section className="dashboard-tiles" aria-label="Member shortcuts">
          <a className="dashboard-tile" href="/activities.html"><div className="tile-icon red"><Bell size={18} /></div><span className="tile-arrow"><ChevronRight size={16} /></span><h3>Activity feed</h3><p>View community updates and sample group news.</p></a>
          <a className="dashboard-tile" href="/activities.html"><div className="tile-icon blue"><CalendarDays size={18} /></div><span className="tile-arrow"><ChevronRight size={16} /></span><h3>Group activities</h3><p>See the activity page prototype and browse by topic.</p></a>
          <a className="dashboard-tile" href="/#details"><div className="tile-icon green"><CircleHelp size={18} /></div><span className="tile-arrow"><ChevronRight size={16} /></span><h3>Member support</h3><p>Find group information and ways to get in touch.</p></a>
        </section>
        <section className="dashboard-lower">
          <div className="dashboard-activity"><div className="dashboard-section-heading"><div><span className="eyebrow">From the network</span><h2>Recent activity</h2></div><a href="/activities.html">View all <ArrowRight size={14} /></a></div><div className="dashboard-activity-list">{recentActivity.map(({ type, title, detail, icon: Icon }) => <a className="dashboard-activity-row" href="/activities.html" key={title}><span className="dashboard-activity-icon"><Icon size={17} /></span><span className="dashboard-activity-copy"><small>{type} · Sample item</small><strong>{title}</strong><span>{detail}</span></span><ChevronRight size={16} /></a>)}</div></div>
          <aside className="dashboard-ready"><span className="ready-icon"><Check size={17} /></span><span className="eyebrow">A useful reminder</span><h2>Stay ready.<br />Stay connected.</h2><p>Keep your local contact details up to date and follow guidance from local authorities.</p><a href="/#connect">Group information <ArrowRight size={14} /></a></aside>
        </section>
      </div>
    </main>
    <footer className="activity-page-footer"><span>REACT Philippines · Member dashboard prototype</span><a href="/">Back to home ↑</a></footer>
  </>;
}
