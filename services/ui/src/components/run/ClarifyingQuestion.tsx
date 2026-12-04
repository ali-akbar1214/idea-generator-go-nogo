import { useState, type FormEvent } from "react";
import type { QuestionPayload } from "../../api/types";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";

interface ClarifyingQuestionProps {
  question: QuestionPayload;
  onSubmitAnswer: (questionId: string, answer: string) => void;
  isSubmitting?: boolean;
  error?: string | null;
}

export function ClarifyingQuestion({
  question,
  onSubmitAnswer,
  isSubmitting = false,
  error = null,
}: ClarifyingQuestionProps) {
  const [textAnswer, setTextAnswer] = useState("");
  const [selectedOption, setSelectedOption] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const hasOptions =
    Boolean(question.options && question.options.length > 0) &&
    question.input_type !== "text";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const answer = hasOptions ? selectedOption.trim() : textAnswer.trim();
    if (!answer) {
      setValidationError("Select or enter an answer to resume the run.");
      return;
    }
    setValidationError(null);
    onSubmitAnswer(question.question_id, answer);
  };

  return (
    <section
      aria-label="Clarifying question"
      className="rounded-panel border border-accent bg-surface p-5"
    >
      <span className="eyebrow block">Clarification needed</span>
      <h2 className="mt-1 font-serif text-20 font-medium text-ink">
        {question.text}
      </h2>

      <div className="mt-3 rounded-control border border-line bg-bg px-3.5 py-2.5">
        <span className="eyebrow block">Why this matters</span>
        <p className="measure mt-1 text-13 text-ink">
          {question.why_it_matters}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3" noValidate>
        {hasOptions && question.options ? (
          <fieldset className="space-y-2">
            <legend className="text-13 font-medium text-ink">
              Choose one option
            </legend>
            {question.options.map((opt) => (
              <label
                key={opt}
                className={`flex cursor-pointer items-center gap-2.5 rounded-control border px-3 py-2 text-14 transition-dossier ${
                  selectedOption === opt
                    ? "border-accent bg-bg font-medium text-ink"
                    : "border-line bg-surface text-ink hover:border-ink-muted"
                }`}
              >
                <input
                  type="radio"
                  name={`question-${question.question_id}`}
                  value={opt}
                  checked={selectedOption === opt}
                  onChange={() => setSelectedOption(opt)}
                />
                <span>{opt}</span>
              </label>
            ))}
          </fieldset>
        ) : (
          <Input
            label="Your answer"
            value={textAnswer}
            onChange={(e) => setTextAnswer(e.target.value)}
            placeholder="Provide concise scope detail"
            error={validationError ?? undefined}
          />
        )}

        {(validationError && hasOptions) || error ? (
          <p role="alert" className="text-12 text-nogo">
            {error ?? validationError}
          </p>
        ) : null}

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            loadingLabel="Resuming run..."
          >
            Submit answer & resume
          </Button>
        </div>
      </form>
    </section>
  );
}
