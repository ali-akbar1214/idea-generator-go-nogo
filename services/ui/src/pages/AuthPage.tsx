import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { RateLimitError, UnauthorizedError } from "../api/errors";
import { MockBadge } from "../components/layout/MockBadge";
import { Button } from "../components/ui/Button";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { Input } from "../components/ui/Input";
import { RateLimitBanner } from "../components/ui/RateLimitBanner";
import { useAuth } from "../context/AuthContext";
import { ThemeToggle } from "../context/ThemeContext";

const AuthFormSchema = z.object({
  email: z.string().trim().email("Enter a valid university or work email."),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters.")
    .max(128, "Password must be at most 128 characters."),
});

type AuthFormValues = z.infer<typeof AuthFormSchema>;

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { login, register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AuthFormValues>({
    resolver: zodResolver(AuthFormSchema),
    defaultValues: {
      email: "student@cs4032.edu",
      password: "",
    },
  });

  const isRegister = mode === "register";
  const returnTo = searchParams.get("returnTo");

  const onSubmit = async (values: AuthFormValues) => {
    setAuthError(null);
    setRateLimitSeconds(null);
    try {
      const result = isRegister
        ? await registerAccount(values)
        : await login(values);
      if (result.isNew) {
        navigate("/profile", { replace: true });
        return;
      }
      const safeReturn =
        returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")
          ? returnTo
          : "/discover";
      navigate(safeReturn, { replace: true });
    } catch (err) {
      if (err instanceof RateLimitError) {
        setRateLimitSeconds(err.retryAfterSeconds);
        return;
      }
      if (err instanceof UnauthorizedError) {
        setAuthError(
          "Email or password did not match an active account (401).",
        );
        return;
      }
      setAuthError(
        err instanceof Error ? err.message : "Unable to complete sign-in.",
      );
    }
  };

  return (
    <div className="min-h-screen bg-bg px-4 py-12 text-ink">
      <div className="mx-auto flex w-full max-w-[400px] items-center justify-between pb-10">
        <MockBadge />
        <ThemeToggle compact />
      </div>

      <main className="mx-auto w-full max-w-[400px] space-y-6">
        <header className="space-y-2 border-b border-line pb-5">
          <span className="eyebrow">CS4032 · Module M1</span>
          <h1 className="font-serif text-36 font-medium text-ink">
            Idea Generator with Go / No-Go
          </h1>
          <p className="text-14 text-ink-muted">
            Evidence-backed project discovery and deterministic feasibility
            verdicts for student teams.
          </p>
        </header>

        {rateLimitSeconds !== null && (
          <RateLimitBanner
            retryAfterSeconds={rateLimitSeconds}
            onCountdownDone={() => setRateLimitSeconds(null)}
          />
        )}

        {authError && (
          <ErrorBanner
            title={isRegister ? "Registration failed" : "Sign-in failed"}
            message={authError}
          />
        )}

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4 rounded-panel border border-line bg-surface p-6"
        >
          <h2 className="font-serif text-20 font-medium text-ink">
            {isRegister ? "Create an account" : "Sign in"}
          </h2>

          <Input
            label="Email"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register("email")}
          />

          <Input
            label="Password"
            type={showPassword ? "text" : "password"}
            autoComplete={isRegister ? "new-password" : "current-password"}
            error={errors.password?.message}
            endAdornment={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="rounded-control p-1 text-ink-muted transition-dossier hover:text-ink"
              >
                {showPassword ? (
                  <EyeOff size={16} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <Eye size={16} strokeWidth={1.5} aria-hidden="true" />
                )}
              </button>
            }
            {...register("password")}
          />

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            loading={isSubmitting}
            loadingLabel={
              isRegister ? "Creating account..." : "Signing in..."
            }
          >
            {isRegister ? "Create account" : "Sign in"}
          </Button>
        </form>

        <p className="text-center text-13 text-ink-muted">
          {isRegister ? (
            <>
              Already have an account?{" "}
              <Link to="/login" className="text-accent underline">
                Sign in
              </Link>
            </>
          ) : (
            <>
              New to Decision Dossier?{" "}
              <Link to="/register" className="text-accent underline">
                Create an account
              </Link>
            </>
          )}
        </p>
      </main>
    </div>
  );
}
