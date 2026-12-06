import { type FormEvent, useState } from "react";
import { login } from "@/client/api-client";
import styles from "./screen.module.css";

// onLoggedIn runs the sync; this screen stays until that sync no longer asks for a login.
export function Login({ onLoggedIn }: { onLoggedIn: () => Promise<void> }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(password);
      await onLoggedIn();
    } catch (failed) {
      setError((failed as Error).message);
    }
    setBusy(false);
  }

  return (
    <section className={styles.screen}>
      <form className={styles.login} onSubmit={(event) => void submit(event)}>
        <h1>Accords</h1>
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>
    </section>
  );
}
