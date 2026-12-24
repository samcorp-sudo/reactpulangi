import { FormEvent, useState } from 'react';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Radio, ShieldCheck } from 'lucide-react';

export default function Members() {
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    window.location.href = '/dashboard.html';
  }

  return <>
    <header className="site-header">
      <a className="brand" href="/" aria-label="REACT Pulangi home"><img className="brand-logo" src="/react-logo.jpg" alt="" /><span>REACT <b>PULANGI</b></span></a>
      <nav className="activity-page-nav" aria-label="Main navigation"><a href="/#network">The network</a><a href="/activities.html">Activities</a><a href="/#compare">Why connect</a><a href="/#details">Details</a><a className="current" href="/members.html" aria-current="page">Member login</a><a className="nav-cta" href="/#connect">Get involved <ArrowRight size={15} /></a></nav>
    </header>
    <main className="member-page">
      <section className="member-login" aria-labelledby="member-title">
        <div className="member-aside"><span className="member-symbol"><Radio size={27} strokeWidth={1.5} /></span><span className="eyebrow light">REACT PULANGI · MEMBERS</span><h1>Connected<br />starts here.</h1><p>A dedicated space for the people who help keep our local network moving.</p><div className="member-aside-note"><ShieldCheck size={17} /><span>Member access<br /><small>For registered REACT Pulangi members</small></span></div></div>
        <div className="member-form-wrap"><div className="member-form-head"><span className="eyebrow">Member portal</span><h2 id="member-title">Welcome back.</h2><p>Sign in with your member details.</p></div>
          <form className="member-form" onSubmit={handleSubmit}>
            <label htmlFor="member-email">Email or member ID</label><input id="member-email" name="member" type="text" autoComplete="username" placeholder="Enter your email or member ID" required />
            <div className="password-label"><label htmlFor="member-password">Password</label><a href="/#connect">Forgot password?</a></div>
            <div className="password-field"><input id="member-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" required /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
            <label className="remember-field"><input type="checkbox" /> <span>Keep me signed in on this device</span></label>
            <button className="member-submit" type="submit">Sign in <ArrowRight size={16} /></button>
          </form>
          <div className="member-help"><LockKeyhole size={15} /><p>Need member access? <a href="/#connect">Contact the local group</a> for orientation and account details.</p></div>
          <p className="member-prototype-note">LOGIN UI PROTOTYPE · AUTHENTICATION NOT CONNECTED</p>
        </div>
      </section>
    </main>
    <footer className="activity-page-footer"><span>REACT Pulangi · Community-led, locally focused</span><a href="/">Back to home ↑</a></footer>
  </>;
}
