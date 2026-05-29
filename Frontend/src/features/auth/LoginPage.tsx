import { useState, type FormEvent, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "./AuthContext";

const DEMO_EMAIL = "test@plannavigator.app";
const DEMO_PASSWORD = "Test1234!";

function getSavedAccounts(): string[] {
  const saved = localStorage.getItem("saved_accounts");
  return saved ? JSON.parse(saved) : [];
}

function addSavedAccount(email: string) {
  const accounts = getSavedAccounts();
  if (!accounts.includes(email)) {
    accounts.push(email);
    localStorage.setItem("saved_accounts", JSON.stringify(accounts));
  }
}

export function LoginPage() {
  const navigate = useNavigate();
  const { state, signIn, signUp, switchUser } = useAuth();
  const [email, setEmail] = useState(DEMO_EMAIL);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [showPassword, setShowPassword] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<string[]>([]);
  const hasLoggedInAccounts = state.allUsers.length > 0;

  // Combine unique accounts from the active session and persistent storage
  const allAvailableAccounts = Array.from(new Set([...state.allUsers.map(u => u.email), ...savedAccounts]));

  useEffect(() => {
    setSavedAccounts(getSavedAccounts());
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    try {
      if (isSignUp) {
        await signUp(email, password);
      } else {
        await signIn(email, password);
      }
      addSavedAccount(email);
      navigate("/");
    } catch (error: unknown) {
      const message =
        typeof error === "object" && error !== null && "message" in error
          ? String((error as { message: string }).message)
          : "Authentication failed";
      if (message.toLowerCase().includes("user not found")) {
        setIsSignUp(true);
        setPassword("");
      }
      console.error("Auth error:", message);
    }
  };

  const handleQuickSwitch = async (savedEmail: string) => {
    // 1. If the user is already authenticated in the current session (multi-account support)
    const existingSession = state.allUsers.find(u => u.email === savedEmail);
    if (existingSession) {
      switchUser(savedEmail);
      navigate("/");
      return;
    }

    // 2. For the demo account, we can sign in directly using the known password
    if (savedEmail === DEMO_EMAIL) {
      try {
        await signIn(DEMO_EMAIL, DEMO_PASSWORD);
        navigate("/");
        return;
      } catch (err) {
        console.error("Quick switch demo login failed:", err);
      }
    }

    // 3. Fallback: populate the email for manual password entry
    setEmail(savedEmail);
    setPassword("");
    setIsSignUp(false);
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <header>
          <h1>Plan Navigator</h1>
          <p>{isSignUp ? "Create a new account" : "Sign in to your account"}</p>
        </header>

        {allAvailableAccounts.length > 0 && !isSignUp && (
          <div className="saved-accounts">
            <p className="saved-accounts-label">Quick switch:</p>
            <div className="saved-accounts-buttons">
              {allAvailableAccounts.map((account) => (
                <button
                  key={account}
                  type="button"
                  className="quick-switch-btn"
                  onClick={() => handleQuickSwitch(account)}
                  title={`Switch to ${account}`}
                >
                  {account}
                </button>
              ))}
            </div>
          </div>
        )}

        {hasLoggedInAccounts && (
          <div className="login-info">
            You are already signed in with {state.allUsers.length} account{state.allUsers.length > 1 ? "s" : ""}.
            Signing in here will keep existing sessions so you can switch between accounts.
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="username"
            />
          </label>

          <label>
            Password
            <div className="password-input-wrapper">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                autoComplete={isSignUp ? "new-password" : "current-password"}
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </label>

          {state.error ? <div className="form-error">{state.error}</div> : null}

          <button type="submit" disabled={state.loading}>
            {state.loading ? (isSignUp ? "Creating account..." : "Signing in...") : (isSignUp ? "Create Account" : "Sign in")}
          </button>
        </form>

        <div className="login-toggle">
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              // Reset error when toggling
            }}
            className="toggle-button"
          >
            {isSignUp ? "Already have an account? Sign in" : "Don't have an account? Sign up"}
          </button>
        </div>

        <div className="login-hint">
          <strong>Demo credentials</strong>
          <p style={{ color: "var(--gray-3)" }}>Email: {DEMO_EMAIL}</p>
          <p style={{ color: "var(--gray-3)" }}>Password: {DEMO_PASSWORD}</p>
          <p>
            Use these credentials to test the application. Passwords are securely hashed using Passlib (bcrypt) and stored locally.
          </p>
        </div>
      </div>
    </div>
  );
}
