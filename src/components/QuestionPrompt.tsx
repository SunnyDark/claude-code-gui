import { useState } from "react";
import type { PendingQuestion } from "@/types/claude";
import { cn } from "@/lib/utils";

interface QuestionPromptProps {
  pendingQuestion: PendingQuestion;
  onSubmit: (answers: { question: string; label: string; description: string }[]) => void;
}

export function QuestionPrompt({
  pendingQuestion,
  onSubmit,
}: QuestionPromptProps) {
  const [selections, setSelections] = useState<Record<number, { label: string; description: string }>>(
    {}
  );

  const totalQuestions = pendingQuestion.questions.length;
  const allAnswered = Object.keys(selections).length === totalQuestions;

  const handleSelect = (qi: number, label: string, description: string) => {
    // Single question: submit immediately on click
    if (totalQuestions === 1) {
      onSubmit([{
        question: pendingQuestion.questions[0].question,
        label,
        description,
      }]);
      return;
    }
    setSelections((prev) => ({ ...prev, [qi]: { label, description } }));
  };

  const handleSubmit = () => {
    if (!allAnswered) return;
    const answers = pendingQuestion.questions.map((q, qi) => ({
      question: q.question,
      label: selections[qi].label,
      description: selections[qi].description,
    }));
    onSubmit(answers);
  };

  return (
    <div className="border-t border-border px-3 py-3 bg-muted/30">
      <div className="max-w-4xl mx-auto space-y-3">
        {pendingQuestion.questions.map((q, qi) => (
          <div key={qi} className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground bg-muted px-2 py-0.5 rounded">
                {q.header}
              </span>
            </div>
            <p className="text-sm text-foreground">{q.question}</p>
            <div className="flex flex-wrap gap-2">
              {q.options.map((opt, oi) => {
                const isSelected = selections[qi]?.label === opt.label;
                return (
                  <button
                    key={oi}
                    onClick={() => handleSelect(qi, opt.label, opt.description)}
                    title={opt.description}
                    className={cn(
                      "px-3 py-1.5 text-sm rounded-md border transition-colors cursor-pointer",
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background border-input hover:bg-primary hover:text-primary-foreground"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {totalQuestions > 1 && (
          <div className="flex justify-end pt-1">
            <button
              onClick={handleSubmit}
              disabled={!allAnswered}
              className={cn(
                "px-4 py-1.5 text-sm rounded-md",
                "bg-primary text-primary-foreground",
                "hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
              )}
            >
              Submit answers
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
