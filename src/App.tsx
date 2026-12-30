import { useState } from "react";
import { Accessibility, ArrowRight, Bell, CalendarDays, Menu, Search, ShieldCheck, Users, Radio, X } from "lucide-react";

const sections = [
  "COMMUNITY",
  "PREPAREDNESS",
  "LOCAL STORIES",
  "2026 NEWS & ACTIVITIES",
  "VOLUNTEER",
  "RESOURCES",
  "CHAPTERS",
  "CONTACT",
];
const links = [
  "ABOUT PULANGI",
  "OUR NETWORK",
  "FIELD NOTES",
  "TRAINING",
  "ACTIVITIES",
  "PHOTO JOURNAL",
  "PARTNERS",
  "MEMBER PORTAL",
  "JOIN THE TEAM",
  "FAQ",
];
const updates = [
  { date: "JAN 18, 2026", type: "Preparedness", title: "Community readiness session", summary: "Members shared practical household preparation tips and reviewed local response plans.", icon: ShieldCheck },
  { date: "FEB 07, 2026", type: "Communications", title: "Pulangi radio network check-in", summary: "Volunteer operators practiced clear check-ins and tested chapter communication links.", icon: Radio },
  { date: "MAR 14, 2026", type: "Volunteers", title: "New volunteer orientation", summary: "An introduction to REACT, community service, and ways to support local activities.", icon: Users },
];

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="news-app">
      <header className="news-header">
        <button
          className="header-icon"
          onClick={() => setMenuOpen(true)}
          aria-label="Open navigation"
        >
          <Menu />
        </button>
        <a className="news-logo" href="#top">
          <img src="/react-logo.jpg" alt="" />
          <span>
            REACT <b>PHILIPPINES</b>
          </span>
        </a>
        <button className="header-icon" aria-label="Search">
          <Search />
        </button>
      </header>
      <main id="top">
        <section className="edition-banner">
          <div>
            <small>REACT PHILIPPINES · 2026</small>
            <strong>
              READY
              <br />
              TOGETHER
            </strong>
            <p>People, places, and practical action.</p>
          </div>
        </section>
        <section className="lead-story">
          <div className="lead-image" />
          <div className="lead-shade" />
          <div className="lead-copy">
            <span className="story-label">2026 COMMUNITY NEWS</span>
            <h1>
              Building a stronger response network, one community at a time.
            </h1>
            <p>Updates and activities from REACT chapters across the Philippines.</p>
          </div>
        </section>
        <section className="news-section" id="updates">
          <div className="feed-heading"><div><span className="feed-kicker">FROM OUR COMMUNITY</span><h2>News &amp; activities</h2><p>See what REACT members are learning, practicing, and doing together in 2026.</p></div><a className="all-updates" href="/activities.html">All activities <ArrowRight size={17} /></a></div>
          <div className="update-list">{updates.map(({date,type,title,summary,icon:Icon})=><article className="update-card" key={title}><div className="update-icon"><Icon size={21}/></div><div className="update-content"><span className="update-meta"><CalendarDays size={14}/>{date}<i>·</i>{type}</span><h3>{title}</h3><p>{summary}</p></div><ArrowRight className="update-arrow" size={18}/></article>)}</div>
        </section>
        <section className="story-grid">
          <article>
            <div className="story-photo photo-one" />
            <span className="story-label green">FIELD NOTES</span>
            <h2>Preparedness starts with people who know their community best.</h2>
          </article>
          <article>
            <div className="story-photo photo-two" />
            <span className="story-label blue">JOIN REACT</span>
            <h2>Find your chapter and take part in the network.</h2>
          </article>
        </section>
      </main>
      <button
        className="floating-control notification"
        aria-label="Notifications"
      >
        <Bell />
      </button>
      <button className="floating-control access" aria-label="Accessibility">
        <Accessibility />
      </button>
      <div
        className={menuOpen ? "menu-backdrop is-open" : "menu-backdrop"}
        onClick={() => setMenuOpen(false)}
      />
      <aside
        className={menuOpen ? "side-menu is-open" : "side-menu"}
        aria-hidden={!menuOpen}
      >
        <div className="drawer-head">
          <a
            className="drawer-logo"
            href="#top"
            onClick={() => setMenuOpen(false)}
          >
            <img src="/react-logo.jpg" alt="" />
            <span>
              REACT <b>PHILIPPINES</b>
            </span>
          </a>
          <button
            onClick={() => setMenuOpen(false)}
            aria-label="Close navigation"
          >
            <X />
          </button>
        </div>
        <div className="drawer-rule" />
        <nav className="drawer-grid">
          {sections.map((item) => (
            <a href={item.includes("NEWS") ? "#updates" : "#top"} onClick={() => setMenuOpen(false)} key={item}>
              {item}
            </a>
          ))}
        </nav>
        <div className="drawer-rule" />
        <nav className="drawer-grid channels">
          {links.map((item) => (
            <a href={item === "ACTIVITIES" ? "/activities.html" : "#top"} onClick={() => setMenuOpen(false)} key={item}>
              {item}
            </a>
          ))}
        </nav>
        <div className="drawer-rule" />
        <div className="follow">
          <strong>CONNECT WITH US</strong>
          <div className="socials">
            <span>f</span>
            <span>𝕏</span>
            <span>◎</span>
            <span>▶</span>
          </div>
        </div>
        <div className="drawer-rule" />
        <form
          className="newsletter"
          onSubmit={(event) => event.preventDefault()}
        >
          <label>GET COMMUNITY UPDATES</label>
          <input
            type="email"
            placeholder="YOUR EMAIL ADDRESS"
            aria-label="Email address"
          />
          <p>
            Receive practical updates and local stories from the REACT Philippines
            network.
          </p>
          <button type="submit">SIGN UP</button>
        </form>
      </aside>
    </div>
  );
}
