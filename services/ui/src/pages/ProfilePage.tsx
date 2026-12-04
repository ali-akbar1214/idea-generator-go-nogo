import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { getProfile, putProfile } from "../api/endpoints";
import { RateLimitError, ValidationError } from "../api/errors";
import type { ComputeTier, Goal } from "../api/types";
import { Button } from "../components/ui/Button";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { Input } from "../components/ui/Input";
import { RateLimitBanner } from "../components/ui/RateLimitBanner";
import { DossierSkeleton } from "../components/ui/Skeleton";
import { TokenInput } from "../components/ui/TokenInput";
import { useAuth } from "../context/AuthContext";

const ProfileFormSchema = z.object({
  skills: z.array(z.string()).min(1, "Add at least one technical skill."),
  interests: z.array(z.string()).min(1, "Add at least one interest area."),
  hours_per_week: z.coerce
    .number()
    .positive("Must be greater than 0.")
    .max(100, "Must be 100 hours or less."),
  weeks_available: z.coerce
    .number()
    .positive("Must be greater than 0.")
    .max(104, "Must be 104 weeks or less."),
  team_size: z.coerce
    .number()
    .int("Must be a whole number.")
    .min(1, "Team size must be at least 1.")
    .max(20, "Team size must be 20 or less."),
  compute: z.enum(["laptop", "free_gpu", "paid"]),
  goal: z.enum(["startup", "portfolio", "course_project"]),
});

type ProfileFormValues = z.infer<typeof ProfileFormSchema>;

const GOAL_OPTIONS: { value: Goal; label: string; description: string }[] = [
  {
    value: "portfolio",
    label: "Portfolio",
    description:
      "Prioritizes feasibility (25%) and learning depth (20%) for technical proof.",
  },
  {
    value: "startup",
    label: "Startup",
    description:
      "Weights demand pain, competition, and differentiation more heavily.",
  },
  {
    value: "course_project",
    label: "Course project",
    description:
      "Emphasizes bounded semester scope, low operational risk, and clear rubric fit.",
  },
];

const COMPUTE_OPTIONS: { value: ComputeTier; label: string }[] = [
  { value: "laptop", label: "Laptop only" },
  { value: "free_gpu", label: "Free GPU tier" },
  { value: "paid", label: "Paid cloud GPU" },
];

export function ProfilePage() {
  const queryClient = useQueryClient();
  const { setProfileState } = useAuth();
  const [savedNotice, setSavedNotice] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number | null>(null);

  const profileQuery = useQuery({
    queryKey: ["profile"],
    queryFn: getProfile,
  });

  const {
    control,
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(ProfileFormSchema),
    defaultValues: {
      skills: [],
      interests: [],
      hours_per_week: 10,
      weeks_available: 12,
      team_size: 1,
      compute: "laptop",
      goal: "portfolio",
    },
  });

  useEffect(() => {
    if (profileQuery.data?.profile) {
      const p = profileQuery.data.profile;
      reset({
        skills: p.skills,
        interests: p.interests,
        hours_per_week: p.hours_per_week,
        weeks_available: p.weeks_available,
        team_size: p.team_size,
        compute: p.compute,
        goal: p.goal,
      });
    }
  }, [profileQuery.data, reset]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  const mutation = useMutation({
    mutationFn: async (values: ProfileFormValues) => {
      return putProfile({
        ...values,
        user_id: profileQuery.data?.profile.user_id,
      });
    },
    onSuccess: (res) => {
      setServerError(null);
      setRateLimitSeconds(null);
      setSavedNotice(true);
      setProfileState(res.profile);
      queryClient.setQueryData(["profile"], res);
      reset({
        skills: res.profile.skills,
        interests: res.profile.interests,
        hours_per_week: res.profile.hours_per_week,
        weeks_available: res.profile.weeks_available,
        team_size: res.profile.team_size,
        compute: res.profile.compute,
        goal: res.profile.goal,
      });
    },
    onError: (err) => {
      setSavedNotice(false);
      if (err instanceof RateLimitError) {
        setRateLimitSeconds(err.retryAfterSeconds);
        return;
      }
      if (err instanceof ValidationError) {
        setServerError(err.message);
        for (const [field, msg] of Object.entries(err.fieldErrors)) {
          if (field in ProfileFormSchema.shape) {
            setError(field as keyof ProfileFormValues, { message: msg });
          }
        }
        return;
      }
      setServerError(
        err instanceof Error ? err.message : "Could not save profile.",
      );
    },
  });

  const hoursPerWeek = Number(watch("hours_per_week")) || 0;
  const weeksAvailable = Number(watch("weeks_available")) || 0;
  const teamSize = Number(watch("team_size")) || 1;
  const derivedPersonHours = Math.round(hoursPerWeek * weeksAvailable);
  const derivedTeamHours = Math.round(derivedPersonHours * teamSize);

  if (profileQuery.isLoading) {
    return <DossierSkeleton />;
  }

  if (profileQuery.isError) {
    return (
      <ErrorBanner
        title="Unable to load profile"
        message={
          profileQuery.error instanceof Error
            ? profileQuery.error.message
            : "The gateway did not return your profile."
        }
        onRetry={() => void profileQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-8">
      <header className="border-b border-line pb-5">
        <span className="eyebrow">Student profile · Constraints</span>
        <h1 className="mt-1 font-serif text-36 font-medium text-ink">
          Capacity, skills, and project goal
        </h1>
        <p className="measure mt-2 text-14 text-ink-muted">
          Changes affect later recommendations and deterministic feasibility
          gates. Earlier verdicts retain their recorded profile weight version.
        </p>
      </header>

      {isDirty && (
        <div
          role="status"
          className="rounded-panel border border-pivot bg-surface px-4 py-2.5 text-13 text-ink"
        >
          You have unsaved profile changes. Save before running Discover or
          Validate so updated constraints are applied.
        </div>
      )}

      {rateLimitSeconds !== null && (
        <RateLimitBanner
          retryAfterSeconds={rateLimitSeconds}
          onCountdownDone={() => setRateLimitSeconds(null)}
        />
      )}

      {serverError && (
        <ErrorBanner title="Profile update failed" message={serverError} />
      )}

      {savedNotice && !isDirty && (
        <div
          role="status"
          className="rounded-panel border border-go bg-surface px-4 py-2.5 text-13 text-go"
        >
          Profile saved. Subsequent runs will use these constraints.
        </div>
      )}

      <form
        onSubmit={handleSubmit((vals) => mutation.mutate(vals))}
        noValidate
        className="space-y-8"
      >
        <section className="space-y-4 rounded-panel border border-line bg-surface p-6">
          <h2 className="eyebrow">01 · Project goal</h2>
          <Controller
            control={control}
            name="goal"
            render={({ field }) => (
              <div
                role="radiogroup"
                aria-label="Project goal"
                className="grid grid-cols-1 gap-3 md:grid-cols-3"
              >
                {GOAL_OPTIONS.map((opt) => {
                  const selected = field.value === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => field.onChange(opt.value)}
                      className={`flex flex-col items-start rounded-control border p-4 text-left transition-dossier ${
                        selected
                          ? "border-accent bg-bg"
                          : "border-line bg-surface hover:border-ink-muted"
                      }`}
                    >
                      <span className="text-14 font-medium text-ink">
                        {opt.label}
                      </span>
                      <span className="mt-1 text-12 text-ink-muted">
                        {opt.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          />
          {errors.goal?.message && (
            <p role="alert" className="text-12 text-nogo">
              {errors.goal.message}
            </p>
          )}
        </section>

        <section className="space-y-5 rounded-panel border border-line bg-surface p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="eyebrow">02 · Time & compute budget</h2>
            <div
              className="rounded-control border border-line bg-bg px-3 py-1 font-mono text-13 tabular-nums text-ink"
              data-testid="derived-total-hours"
            >
              Derived total: {derivedPersonHours} hrs
              {teamSize > 1 ? ` (${derivedTeamHours} team hrs)` : ""}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Hours per week"
              type="number"
              step="1"
              min="1"
              max="100"
              error={errors.hours_per_week?.message}
              {...register("hours_per_week")}
            />
            <Input
              label="Weeks available"
              type="number"
              step="1"
              min="1"
              max="104"
              error={errors.weeks_available?.message}
              {...register("weeks_available")}
            />
            <Input
              label="Team size"
              type="number"
              step="1"
              min="1"
              max="20"
              error={errors.team_size?.message}
              {...register("team_size")}
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-13 font-medium text-ink">Compute tier</span>
            <Controller
              control={control}
              name="compute"
              render={({ field }) => (
                <div
                  role="radiogroup"
                  aria-label="Compute tier"
                  className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                >
                  {COMPUTE_OPTIONS.map((opt) => {
                    const selected = field.value === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => field.onChange(opt.value)}
                        className={`rounded-control border px-3 py-2 text-13 transition-dossier ${
                          selected
                            ? "border-accent bg-bg font-medium text-ink"
                            : "border-line bg-surface text-ink-muted hover:border-ink-muted hover:text-ink"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}
            />
          </div>
        </section>

        <section className="space-y-5 rounded-panel border border-line bg-surface p-6">
          <h2 className="eyebrow">03 · Skills & interests</h2>
          <Controller
            control={control}
            name="skills"
            render={({ field }) => (
              <TokenInput
                label="Skills"
                value={field.value}
                onChange={field.onChange}
                placeholder="e.g. TypeScript, Python, SQL"
                helperText="Press Enter or comma to add a skill; Backspace removes the last token."
                error={errors.skills?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="interests"
            render={({ field }) => (
              <TokenInput
                label="Interests"
                value={field.value}
                onChange={field.onChange}
                placeholder="e.g. developer tools, education"
                helperText="Used as default query seeds during Discover runs."
                error={errors.interests?.message}
              />
            )}
          />
        </section>

        <div className="flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            disabled={!isDirty || mutation.isPending}
            onClick={() => {
              if (profileQuery.data?.profile) {
                reset(profileQuery.data.profile);
              }
            }}
          >
            Discard changes
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={mutation.isPending}
            loadingLabel="Saving profile..."
          >
            Save profile
          </Button>
        </div>
      </form>
    </div>
  );
}
