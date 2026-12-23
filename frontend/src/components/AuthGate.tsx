import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
} from "lucide-react";
import { enterAsGuest, loginUser, registerUser } from "../api";
import type { ThemeMode } from "../hooks/useTheme";
import type { AuthResponse } from "../types";

interface AuthGateProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (auth: AuthResponse) => void;
}

type AuthMode = "login" | "register";

function parseApiError(err: unknown): string {
  if (!(err instanceof Error)) return "Authentication failed. Please try again.";
  try {
    const parsed = JSON.parse(err.message) as { detail?: string };
    if (parsed.detail) return parsed.detail;
  } catch {
    // Plain text message
  }
  return err.message || "Authentication failed. Please try again.";
}

export function AuthGate({
  theme,
  onToggleTheme,
  onAuthenticated,
}: AuthGateProps) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth =
        mode === "register"
          ? await registerUser({ name, email, password })
          : await loginUser({ email, password });
      onAuthenticated(auth);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setGuestLoading(true);
    try {
      const auth = await enterAsGuest();
      onAuthenticated(auth);
    } catch {
      // Allow immediate local guest exploration even if backend is waking up
      onAuthenticated({
        token: "local-guest-session",
        user: {
          id: "guest_local",
          name: "Guest Recruiter",
          email: "guest@sophtrix.local",
          role: "guest",
          is_guest: true,
        },
      });
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <div className="aurora-mesh min-h-screen flex items-center justify-center p-4 sm:p-6 text-[var(--text-primary)]">
      {/* Theme Toggle */}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={
          theme === "dark"
            ? "Switch to Lavender Bloom Light Theme"
            : "Switch to Midnight Aurora Dark Theme"
        }
        className="fixed top-5 right-5 z-20 inline-flex h-10 w-10 items-center justify-center rounded-2xl glass-panel hover:border-violet-400/50 transition"
      >
        {theme === "dark" ? (
          <Sun className="h-4 w-4 text-amber-400" />
        ) : (
          <Moon className="h-4 w-4 text-violet-600" />
        )}
      </button>

      <motion.div
        initial={{ opacity: 0, transform: "translateY(14px) scale(0.97)" }}
        animate={{ opacity: 1, transform: "translateY(0px) scale(1)" }}
        transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
        className="relative z-10 w-full max-w-md glass-panel-strong rounded-3xl p-6 sm:p-8 space-y-6"
      >
        {/* Brand */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <img
            src="/sophtrix-logo.png"
            alt="Sophtrix"
            className="h-14 w-14 rounded-2xl object-cover shadow-lg ring-1 ring-white/50 dark:ring-white/15"
          />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Welcome to Sophtrix
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Explainable AI for evidence-grounded candidate evaluation
            </p>
          </div>
        </div>

        {/* One-Click Guest Entry */}
        <button
          type="button"
          onClick={() => void handleGuest()}
          disabled={guestLoading || loading}
          className="w-full flex items-center justify-center gap-2 rounded-2xl btn-aurora-ai px-4 py-3 text-xs font-semibold disabled:opacity-50"
        >
          {guestLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Enter as Guest (Instant Access)
          <ArrowRight className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3 text-[11px] font-medium text-[var(--text-muted)]">
          <div className="h-px flex-1 bg-[var(--border-subtle)]" />
          <span>or sign in with account</span>
          <div className="h-px flex-1 bg-[var(--border-subtle)]" />
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 rounded-2xl glass-subtle p-1">
          {(
            [
              ["login", "Sign In"],
              ["register", "Create Account"],
            ] as const
          ).map(([id, label]) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMode(id);
                  setError(null);
                }}
                className={`relative rounded-xl py-2 text-xs font-semibold transition ${
                  active
                    ? "text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="authModePill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl glass-pill-active"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "register" && (
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-xl glass-subtle pl-9 pr-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Work Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-xl glass-subtle pl-9 pr-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={mode === "register" ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "register" ? "At least 6 characters" : "Enter password"
                }
                className="w-full rounded-xl glass-subtle pl-9 pr-9 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || guestLoading}
            className="w-full flex items-center justify-center gap-2 rounded-2xl glass-pill-active px-4 py-2.5 text-xs font-semibold hover:brightness-105 disabled:opacity-50 transition"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "register" ? "Create Account & Enter" : "Sign In"}
          </button>
        </form>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)] pt-1">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
          <span>Salted scrypt hashing • Signed bearer sessions</span>
        </div>
      </motion.div>
    </div>
  );
}
