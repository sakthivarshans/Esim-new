import React from 'react';
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Circle, RotateCcw, X } from 'lucide-react';
import { GUIDED_LESSONS, LessonDef } from '../lessons/lessonsCatalog';

interface LessonPanelProps {
  lesson: LessonDef;
  completedStepIds: Set<string>;
  onSelectLesson: (lessonId: string) => void;
  onResetLesson: () => void;
  onClose: () => void;
}

export const LessonPanel: React.FC<LessonPanelProps> = ({
  lesson,
  completedStepIds,
  onSelectLesson,
  onResetLesson,
  onClose,
}) => {
  const totalSteps = lesson.steps.length;
  const doneCount = lesson.steps.filter((s) => completedStepIds.has(s.id)).length;
  const allDone = doneCount === totalSteps && totalSteps > 0;
  const lessonIdx = GUIDED_LESSONS.findIndex((l) => l.id === lesson.id);
  const prevLesson = lessonIdx > 0 ? GUIDED_LESSONS[lessonIdx - 1] : null;
  const nextLesson = lessonIdx >= 0 && lessonIdx < GUIDED_LESSONS.length - 1 ? GUIDED_LESSONS[lessonIdx + 1] : null;

  return (
    <aside
      aria-label="Guided Lesson Panel"
      className="panel-surface flex w-[290px] shrink-0 flex-col rounded-2xl overflow-hidden bg-white"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E4E0F0] px-3.5 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#6C3BE8]">
            <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Lesson {lesson.number} of {GUIDED_LESSONS.length}
            </span>
          </div>
          <h2 className="mt-0.5 text-[13.5px] font-semibold leading-snug text-[#1B1530]">
            {lesson.title}
          </h2>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#6E6A85]">
            <span>{lesson.topic}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num font-medium text-[#1B1530]">
              {doneCount}/{totalSteps} checks
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close lesson guide"
          title="Close lesson guide"
          className="rounded-lg p-1 text-[#6E6A85] transition-colors hover:bg-[#F6F5FB] hover:text-[#1B1530] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Progress Track */}
      <div className="border-b border-[#E4E0F0] bg-[#F6F5FB]/60 px-3.5 py-2">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E4E0F0]" aria-hidden="true">
          <div
            className={`h-full transition-all duration-200 ${
              allDone ? 'bg-[#1FA971]' : 'bg-[#6C3BE8]'
            }`}
            style={{ width: `${totalSteps > 0 ? (doneCount / totalSteps) * 100 : 0}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#6E6A85]">{lesson.summary}</p>
      </div>

      {/* Steps List */}
      <div className="thin-scroll flex-1 space-y-2.5 overflow-y-auto p-3.5">
        {lesson.steps.map((step, index) => {
          const done = completedStepIds.has(step.id);
          return (
            <div
              key={step.id}
              className={`rounded-xl border p-2.5 transition-colors ${
                done
                  ? 'border-[#1FA971]/45 bg-[#EFFAF5]'
                  : 'border-[#E4E0F0] bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  {done ? (
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#158457]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#6E6A85]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-num text-[10px] font-semibold uppercase text-[#6E6A85]">
                        Step {index + 1}
                      </span>
                      <span
                        className={`font-mono-num text-[10px] font-semibold uppercase ${
                          done ? 'text-[#158457]' : 'text-[#6E6A85]'
                        }`}
                      >
                        · {done ? 'Complete' : 'Pending'}
                      </span>
                    </div>
                    <h3 className="mt-0.5 text-[12px] font-semibold leading-snug text-[#1B1530]">
                      {step.title}
                    </h3>
                  </div>
                </div>
              </div>
              <p className="mt-1.5 pl-6 text-[11.5px] leading-relaxed text-[#1B1530]">
                {step.instruction}
              </p>
              <p className="mt-1 pl-6 text-[11px] leading-relaxed text-[#6E6A85]">
                Hint: {step.hint}
              </p>
            </div>
          );
        })}

        {allDone && (
          <div
            role="status"
            className="rounded-xl border border-[#1FA971]/45 bg-[#EFFAF5] p-3 text-[12px] text-[#158457]"
          >
            <div className="font-semibold">Lesson {lesson.number} Complete</div>
            <p className="mt-0.5 text-[11.5px] text-[#1B1530]">
              All checks passed. {nextLesson ? `Continue to Lesson ${nextLesson.number}: ${nextLesson.title}.` : 'All 7 guided lessons completed!'}
            </p>
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="flex items-center justify-between gap-1.5 border-t border-[#E4E0F0] bg-[#F6F5FB]/60 px-3 py-2.5">
        <button
          type="button"
          onClick={onResetLesson}
          title="Reload this lesson's starting circuit"
          className="flex whitespace-nowrap shrink-0 items-center gap-1 rounded-lg border border-[#E4E0F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#1B1530] transition-colors hover:bg-[#EFEAFD] hover:text-[#6C3BE8] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>Reset</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!prevLesson}
            onClick={() => prevLesson && onSelectLesson(prevLesson.id)}
            aria-label="Previous lesson"
            className="flex whitespace-nowrap shrink-0 items-center gap-0.5 rounded-lg border border-[#E4E0F0] bg-white px-2 py-1.5 text-[11px] font-medium text-[#1B1530] transition-colors hover:bg-[#EFEAFD] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            disabled={!nextLesson}
            onClick={() => nextLesson && onSelectLesson(nextLesson.id)}
            aria-label="Next lesson"
            className={`flex whitespace-nowrap shrink-0 items-center gap-0.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#6C3BE8] ${
              allDone && nextLesson
                ? 'bg-[#6C3BE8] text-white hover:bg-[#5B2DD0]'
                : 'border border-[#E4E0F0] bg-white text-[#1B1530] hover:bg-[#EFEAFD]'
            }`}
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
};
