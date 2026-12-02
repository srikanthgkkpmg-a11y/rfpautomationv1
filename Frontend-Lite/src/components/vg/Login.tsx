import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button, TextField } from "@/components/ui";
import { login } from "@/lib/auth";

export function LoginPage() {
  const router = useRouter();
  const navigate = useNavigate();
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await login({ data: { userId, password } });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      await router.invalidate();
      await navigate({ to: "/scorecard" });
    } catch {
      setError("Sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="card login-card" onSubmit={submit} noValidate>
        <div className="brand">
          <span className="brand-mark">V</span>
          <div className="stack" style={{ gap: 0 }}>
            <span className="h-card serif">Vanguard</span>
            <span className="tiny muted">Workplace Solutions · Institutional Sales Hub</span>
          </div>
        </div>
        <div className="stack" style={{ gap: "var(--spacing-size-1)" }}>
          <h1 className="h-display">Sign in</h1>
          <span className="small muted">Use your sales hub user ID and password.</span>
        </div>
        <TextField label="User ID" value={userId} onChange={setUserId} autoComplete="username" />
        <TextField label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        {error && <div className="login-error small" role="alert">{error}</div>}
        <Button type="submit" variant="primary" size="small" label={busy ? "Signing in…" : "Sign in"} disabled={busy || !userId || !password} />
      </form>
    </div>
  );
}
