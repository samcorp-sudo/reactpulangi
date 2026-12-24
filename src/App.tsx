import { useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  Check,
  Menu,
  X,
} from "lucide-react";

const capabilities = [
  {
   
    
    title: "Stay connected",
    text: "A local communications network helps people share verified updates when everyday channels are under pressure.",
  },
  {
    
    
    title: "Prepare with purpose",
    text: "Practical readiness guidance makes the next useful step clear for households and communities.",
  },
  {
   
   
    title: "Show up together",
    text: "A coordinated volunteer community can turn local knowledge into steady, useful support.",
  },
];

const specs = [
  ["Network", "Community-led, locally focused"],
  ["What it supports", "Communication · preparedness · volunteer coordination"],
  ["Who it is for", "Neighbors, volunteers, and response partners"],
  ["Where it starts", "Pulangi communities"],
  [
    "How to join",
    "Connect with the local group for current orientation details",
  ],
];

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <header className="site-header">
        <a
          className="brand"
          href="#home"
          onClick={closeMenu}
          aria-label="REACT Pulangi home"
        >
          <img className="brand-logo" src="/react-logo.jpg" alt="" />
          <span>
            REACT <b>PULANGI</b>
          </span>
        </a>
        <button
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
        >
          {menuOpen ? <X /> : <Menu />}
        </button>
        <nav
          className={menuOpen ? "main-nav is-open" : "main-nav"}
          aria-label="Main navigation"
        >
          <a href="#network" onClick={closeMenu}>
            The network
          </a>
          <a href="/activities.html">
            Activities
          </a>
          <a href="#compare" onClick={closeMenu}>
            Why connect
          </a>
          <a href="#details" onClick={closeMenu}>
            Details
          </a>
          <a href="/members.html">Member login</a>
          <a className="nav-cta" href="#connect" onClick={closeMenu}>
            Get involved <ArrowRight size={15} />
          </a>
        </nav>
      </header>

      <main>
        <section className="hero" id="home">
          <div
            className="hero-image"
            role="img"
            aria-label="Aerial view of a river winding through a green valley"
          />
          <div className="hero-shade" />
          <div className="hero-content">
            <h1>
              When the river
              <br />
              shapes our home,
              <br />
              <em>we prepare together.</em>
            </h1>
            <p>
              Local people. Reliable communication. A more prepared Pulangi.
            </p>
            <div className="hero-actions">
              <a className="button accent" href="#network">
                Meet the network <ArrowRight size={16} />
              </a>
              <a className="hero-scroll" href="#network">
                Explore <ArrowDown size={15} />
              </a>
            </div>
          
          </div>
          <div className="hero-aside">PULANGI · PHILIPPINES</div>
        </section>

        <section className="intro" id="network">
          <div className="intro-heading">
            <h2>
              One local network.
              <br />
              <span>More ways to be ready.</span>
            </h2>
            <p>
              REACT Pulangi brings communication, preparedness, and volunteer
              support into one community-led effort—built around the people who
              know this place best.
            </p>
          </div>
          <div className="capability-grid">
            {capabilities.map(({title, text }) => (
              <article className="capability">
                <div className="capability-top">
                  
                
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
                <a
                  href="#connect"
                  aria-label={`Learn how to ${title.toLowerCase()}`}
                >
                  Explore <ArrowRight size={14} />
                </a>
              </article>
            ))}
          </div>
        </section>

        <section className="showcase" aria-label="How the network works">
          <div className="showcase-sticky">
            <div
              className="showcase-photo"
              role="img"
              aria-label="Community members meet beside the Pulangi river"
            />
            <div className="showcase-overlay" />
            <div className="showcase-copy">
              <h2>
                Local knowledge
                <br />
                moves us forward.
              </h2>
              <p>
                Built around people, place, and the everyday work of being
                prepared.
              </p>
              <a className="button outline" href="#details">
                See how it works <ArrowRight size={15} />
              </a>
            </div>
            <span className="showcase-caption">
              PULANGI COMMUNITY · READINESS IN ACTION
            </span>
          </div>
        </section>

        <section className="compare" id="compare">
          <div className="compare-heading">
            <h2>
              Preparedness is stronger
              <br />
              when it is <em>shared.</em>
            </h2>
            <p>
              When local people and response partners can work from the same
              page, useful information can travel further.
            </p>
          </div>
          <div className="comparison-grid">
            <div className="compare-label">A more connected approach</div>
            <div className="compare-label">What that makes possible</div>
            {[
              [
                "Community knowledge",
                "Useful guidance shaped around local context",
              ],
              [
                "Clear communication",
                "Updates shared with care and coordination",
              ],
              [
                "Volunteer connection",
                "People ready to contribute where needed",
              ],
              [
                "Everyday readiness",
                "Small, practical steps before they matter",
              ],
            ].map(([left, right]) => (
              <div className="comparison-row" key={left}>
                <div>
                  <Check size={16} />
                  {left}
                </div>
                <div>{right}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="specs" id="details">
          <div className="spec-layout">
            <h2>Good to know.</h2>
            <dl>
              {specs.map(([label, value]) => (
                <div className="spec-row" key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <p className="spec-note">
            Schedules, contact details, and membership information are shared by
            group coordinators as they are confirmed.
          </p>
        </section>

        <section className="connect" id="connect">
          <div className="connect-inner">
            <h2>
              Good neighbors
              <br />
              make a strong network.
            </h2>
            <p>
              Interested in volunteering or learning more? Connect with the
              Pulangi group and find your next step.
            </p>
            <a className="button accent" href="#details">
              Explore group details <ArrowRight size={16} />
            </a>
            
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#home">
          <img className="brand-logo" src="/react-logo.jpg" alt="" />
          <span>
            REACT <b>PULANGI</b>
          </span>
        </a>
        <div className="footer-columns">
          <div>
            <span>EXPLORE</span>
            <a href="#network">The network</a>
            <a href="#compare">Why connect</a>
            <a href="#details">At a glance</a>
          </div>
          <div>
            <span>GET INVOLVED</span>
            <a href="#connect">Connect with the group</a>
            <a href="#home">Community readiness</a>
          </div>
          <div>
            <span>ABOUT</span>
            <p>
              Focused on local preparedness and volunteer service in Pulangi.
            </p>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© REACT Pulangi · Community-led, locally focused</span>
          <a href="#home">Back to top ↑</a>
        </div>
      </footer>
    </>
  );
}

export default App;
