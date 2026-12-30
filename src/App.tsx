import { useState } from "react";
import { Accessibility, Bell, Menu, Search, X } from "lucide-react";

const sections = [
  "COMMUNITY",
  "PREPAREDNESS",
  "LOCAL STORIES",
  "UPDATES",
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
            <small>REACT PHILIPPINES</small>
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
            <span className="story-label">COMMUNITY UPDATE</span>
            <h1>
              Prepared communities begin with people who look out for one
              another.
            </h1>
            <p>Local knowledge. Clear communication. A stronger Pulangi.</p>
          </div>
        </section>
        <section className="ad-placeholder">
          <span>COMMUNITY NOTICE</span>
        </section>
        <section className="story-grid">
          <article>
            <div className="story-photo photo-one" />
            <span className="story-label green">FIELD NOTES</span>
            <h2>Small steps that make a difference before an emergency.</h2>
          </article>
          <article>
            <div className="story-photo photo-two" />
            <span className="story-label blue">GET INVOLVED</span>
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
            <a href="#top" key={item}>
              {item}
            </a>
          ))}
        </nav>
        <div className="drawer-rule" />
        <nav className="drawer-grid channels">
          {links.map((item) => (
            <a href="#top" key={item}>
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
