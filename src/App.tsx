import { useState } from "react";
import { Accessibility, Bell, Menu, Search, X } from "lucide-react";

const primary = ["NEWS", "GLOBAL NATION", "BUSINESS", "LIFESTYLE", "ENTERTAINMENT", "TECHNOLOGY", "SPORTS", "OPINION"];
const channels = ["USA & CANADA", "BANDERA", "CDN DIGITAL", "POP", "PREEN", "NOLI SOLI", "SCOUT PH", "RELENTLESS@25", "TODAY’S PAPER", "PROPERTY", "VIDEOS", "LOTTO RESULTS", "F&B", "ESPORTS", "MULTISPORT", "MOBILITY", "PROJECT REBOUND", "ADVERTISE", "SM SUPERMALLS AT 40"];

function App() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="news-app">
      <header className="news-header">
        <button className="header-icon menu-button" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu /></button>
        <a className="news-logo" href="#top">INQUIRER<span>.NET</span></a>
        <button className="header-icon" aria-label="Search"><Search /></button>
      </header>
      <main id="top">
        <section className="year-banner" aria-label="Inquirer yearend report"><span>2026</span><strong>INQUIRER<br />YEAREND<br />REPORT</strong></section>
        <section className="lead-story"><div className="lead-image" /><div className="lead-shade" /><div className="lead-copy"><span className="story-label">BUSINESS</span><h1>Peso sets new record low of 64.3 vs dollar</h1></div></section>
        <section className="ad-placeholder" aria-label="Advertisement"><span>ADVERTISEMENT</span></section>
        <section className="secondary-story"><div className="secondary-image" /><div className="secondary-copy"><span className="story-label">LOTTO RESULTS</span><h2>Winning numbers and the latest results</h2></div></section>
      </main>
      <button className="floating-control notification" aria-label="Notifications"><Bell /></button><button className="floating-control access" aria-label="Accessibility"><Accessibility /></button>
      <div className={menuOpen ? "menu-backdrop is-open" : "menu-backdrop"} onClick={() => setMenuOpen(false)} />
      <aside className={menuOpen ? "side-menu is-open" : "side-menu"} aria-hidden={!menuOpen}>
        <div className="drawer-head"><a className="drawer-logo" href="#top" onClick={() => setMenuOpen(false)}>INQUIRER<span>.NET</span></a><button onClick={() => setMenuOpen(false)} aria-label="Close menu"><X /></button></div>
        <div className="drawer-rule" /><nav className="drawer-grid" aria-label="News categories">{primary.map((item) => <a href="#top" key={item}>{item}</a>)}</nav>
        <div className="drawer-rule" /><nav className="drawer-grid channels" aria-label="More channels">{channels.map((item) => <a href="#top" key={item}>{item}</a>)}</nav>
        <div className="drawer-rule" /><div className="follow"><strong>FOLLOW US:</strong><div className="socials"><span>f</span><span>𝕏</span><span>▶</span><span>◎</span><span>♪</span></div></div>
        <div className="drawer-rule" /><form className="newsletter" onSubmit={(event) => event.preventDefault()}><label>SUBSCRIBE TO OUR DAILY NEWSLETTER</label><input type="email" placeholder="EMAIL ADDRESS" aria-label="Email address" /><p>By providing an email address, I agree to the <a href="#top">Terms of Use</a> and acknowledge that I have read the <a href="#top">Privacy Policy.</a></p><button type="submit">SUBMIT</button></form>
      </aside>
    </div>
  );
}

export default App;
