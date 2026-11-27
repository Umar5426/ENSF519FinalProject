"use client";

import { useEffect, useState } from "react";
import { api, json } from "@/lib/api";

export default function SetupPage() {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    setToken(params.get("token") || "");
    setEmail(params.get("email") || "");
    window.history.replaceState(null, "", "/setup");
  }, []);

  return <div className="container account-page" style={{ maxWidth: 540 }}>
    <span className="eyebrow">ENSF 519 STOREFRONT DEMO</span>
    <h1>Set up your store account.</h1>
    <p className="muted">Choose your password to access the store dashboard. Your private invitation can be used once.</p>
    <form className="form-stack" onSubmit={async event => {
      event.preventDefault(); setBusy(true); setError("");
      try {
        await api("/auth/admin-setup", json("POST", { name, email, password, setup_token: token }));
        window.location.assign("/admin");
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Setup failed. Please try again."); }
      finally { setBusy(false); }
    }}>
      <label>Your name<input autoComplete="name" required minLength={2} maxLength={80} value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Email<input type="email" autoComplete="username" required readOnly value={email} /></label>
      <label>Password<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></label>
      <p className="muted">Use at least eight characters, including a letter and a number.</p>
      {error && <p role="alert">{error}</p>}
      <button className="button primary" type="submit" disabled={!token || busy}>{busy ? "Creating your account…" : "Create administrator account"}</button>
    </form>
  </div>;
}
