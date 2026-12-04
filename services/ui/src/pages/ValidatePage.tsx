import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { startValidate } from "../api/endpoints";
import { RateLimitError, ValidationError } from "../api/errors";
import { Button } from "../components/ui/Button";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { Input } from "../components/ui/Input";
import { RateLimitBanner } from "../components/ui/RateLimitBanner";
import { Textarea } from "../components/ui/Textarea";
import { useAuth } from "../context/AuthContext";

const MIN_SUMMARY_CHARS = 30;
const MAX_SUMMARY_CHARS = 4000;

const ValidateFormSchema = z.object({
  idea_title: z
    .string()
    .max(140, "Title must be 140 characters or fewer.")
    .optional(),
  idea_summary: z
    .string()
    .trim()
    .min(
      MIN_SUMMARY_CHARS,
      `Provide at least ${MIN_SUMMARY_CHARS} characters describing the problem and scope.`,
    )
    .max(
      MAX_SUMMARY_CHARS,
      `Summary cannot exceed ${MAX_SUMMARY_CHARS} characters.`,
    ),
});

type ValidateFormValues = z.infer<typeof ValidateFormSchema>;

export function ValidatePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const prefill =
    (location.state as { idea_title?: string; idea_summary?: string } | null) ??
    null;

  const [serverError, setServerError] = useState<string | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<ValidateFormValues>({
    resolver: zodResolver(ValidateFormSchema),
    defaultValues: {
      idea_title: prefill?.idea_title ?? "",
      idea_summary: prefill?.idea_summary ?? "",
    },
  });

  const summaryValue = watch("idea_summary") ?? "";
  const charCount = summaryValue.length;

  const mutation = useMutation({
    mutationFn: async (values: ValidateFormValues) => {
      if (!profile) {
        throw new Error("Load your profile before running validation.");
      }
      return startValidate({
        idea_title: values.idea_title?.trim() || undefined,
        idea_summary: values.idea_summary.trim(),
        profile,
      });
    },
    onSuccess: (run) => {
      navigate(`/runs/${encodeURIComponent(run.run_id)}`, {
        state: { initialRun: run },
      });
    },
    onError: (err) => {
      if (err instanceof RateLimitError) {
        setRateLimitSeconds(err.retryAfterSeconds);
        return;
      }
      if (err instanceof ValidationError) {
        setServerError(err.message);
        if (err.fieldErrors.idea_summary) {
          setError("idea_summary", { message: err.fieldErrors.idea_summary });
        }
        if (err.fieldErrors.idea_title) {
          setError("idea_title", { message: err.fieldErrors.idea_title });
        }
        return;
      }
      setServerError(
        err instanceof Error ? err.message : "Failed to start validation run.",
      );
    },
  });

  const totalHours = profile
    ? Math.round(profile.hours_per_week * profile.weeks_available)
    : 0;

  return (
    <div className="space-y-8">
      <header className="border-b border-line pb-5">
        <span className="eyebrow">Workflow · Validate</span>
        <h1 className="mt-1 font-serif text-36 font-medium text-ink">
          Validate an idea
        </h1>
        <p className="measure mt-2 text-14 text-ink-muted">
          Submit a project concept for evidence retrieval, six-dimension
          scoring, and deterministic gate evaluation.
        </p>
      </header>

      {profile && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-line bg-surface px-4 py-3 text-13">
          <div className="flex flex-wrap items-center gap-4 text-ink-muted">
            <span>
              Goal: <strong className="font-medium text-ink">{profile.goal}</strong>
            </span>
            <span className="font-mono tabular-nums">
              Capacity: {totalHours} hrs/person · Team {profile.team_size}
            </span>
            <span>Compute: {profile.compute}</span>
          </div>
          <Link to="/profile" className="text-accent underline">
            Edit profile
          </Link>
        </div>
      )}

      {rateLimitSeconds !== null && (
        <RateLimitBanner
          retryAfterSeconds={rateLimitSeconds}
          onCountdownDone={() => setRateLimitSeconds(null)}
        />
      )}

      {serverError && (
        <ErrorBanner title="Validation could not start" message={serverError} />
      )}

      <form
        onSubmit={handleSubmit((vals) => {
          setServerError(null);
          setRateLimitSeconds(null);
          mutation.mutate(vals);
        })}
        noValidate
        className="space-y-5 rounded-panel border border-line bg-surface p-6"
      >
        <Input
          label="Idea title (optional)"
          placeholder="e.g. Deterministic PR Checklist & Migration Guard for Student Teams"
          error={errors.idea_title?.message}
          {...register("idea_title")}
        />

        <div className="space-y-1.5">
          <Textarea
            label="Idea description"
            rows={8}
            placeholder="Example: A local pre-push git hook and VS Code sidebar for university capstone teams that checks SQL schema migrations, missing test updates, and secrets without sending repository code to an external server."
            error={errors.idea_summary?.message}
            {...register("idea_summary")}
          />
          <div className="flex items-center justify-between text-12 text-ink-muted">
            <span>Minimum {MIN_SUMMARY_CHARS} characters. Plain text only.</span>
            <span
              className={`font-mono tabular-nums ${
                charCount > MAX_SUMMARY_CHARS ? "text-nogo" : ""
              }`}
              data-testid="validate-char-count"
            >
              {charCount} / {MAX_SUMMARY_CHARS}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-line pt-4">
          <Button
            type="submit"
            variant="primary"
            loading={mutation.isPending}
            loadingLabel="Starting validation..."
          >
            Run validation
          </Button>
        </div>
      </form>
    </div>
  );
}
