/**
 * InteractiveQuestionCard — Human-in-the-Loop UI
 *
 * Renders when the agent pauses execution to ask the user
 * a clarifying question. Supports:
 *   - boolean: Yes/No button pair
 *   - options: Radio tile selection + Submit button
 *   - text: Inline text input with submit
 *   - batch mode: "1 of X" pagination with collected answers
 *
 * Once the user responds, calls `onAnswer(answer)` which
 * feeds the answer back into the agentic loop.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HelpCircle, Check, ChevronRight, ChevronLeft } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import type { HumanQuestion, QuestionItem } from '../../types';
import { CARD_VARIANTS, SLIDE_VARIANTS } from './constants';
import { QuestionRenderer } from './QuestionRenderer';
import { getTextDirection, getRTLFontClass } from '../../../../../utils/rtl';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

interface InteractiveQuestionCardProps {
    question: HumanQuestion;
    onAnswer: (toolCallId: string, answer: string) => void;
    disabled?: boolean;
}

// ═══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════

export const InteractiveQuestionCard = ({
    question,
    onAnswer,
    disabled = false,
}: InteractiveQuestionCardProps) => {
    // Determine if we're in batch mode
    const batchQuestions = question.questions;
    const isBatch = !!batchQuestions && batchQuestions.length > 1;
    const totalQuestions = isBatch ? batchQuestions!.length : 1;

    // Pagination state
    const [currentIndex, setCurrentIndex] = useState(0);
    const [direction, setDirection] = useState(0);
    const [batchAnswers, setBatchAnswers] = useState<Record<number, string>>(
        question.answers || {}
    );
    const cardRef = useRef<HTMLDivElement>(null);

    // Sync batchAnswers from question.answers when it changes
    // (e.g. after submitHumanAnswer populates it, or on reload from Supabase)
    useEffect(() => {
        if (question.answers && Object.keys(question.answers).length > 0) {
            setBatchAnswers(question.answers);
        }
    }, [question.answers]);

    // Keep card visible when navigating questions
    useEffect(() => {
        if (isBatch && cardRef.current) {
            setTimeout(() => {
                cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 100);
        }
    }, [currentIndex, isBatch]);

    const isFullyAnswered = question.answered;
    const isDisabled = disabled || !!isFullyAnswered;

    // Current question to display
    const currentQuestion: QuestionItem = isBatch
        ? batchQuestions![currentIndex]
        : { question: question.question, type: question.type, options: question.options };

    const currentAnswered = isBatch ? !!batchAnswers[currentIndex] : !!isFullyAnswered;
    const currentAnswer = isBatch ? batchAnswers[currentIndex] : question.answer;

    // Count how many batch questions are answered
    const answeredCount = isBatch
        ? Object.keys(batchAnswers).length
        : (isFullyAnswered ? 1 : 0);

    // Navigate between questions
    const goNext = useCallback(() => {
        if (currentIndex < totalQuestions - 1) {
            setDirection(1);
            setCurrentIndex((prev) => prev + 1);
        }
    }, [currentIndex, totalQuestions]);

    const goPrev = useCallback(() => {
        if (currentIndex > 0) {
            setDirection(-1);
            setCurrentIndex((prev) => prev - 1);
        }
    }, [currentIndex]);

    // Handle individual question answer
    const handleQuestionAnswer = useCallback((answer: string) => {
        if (isBatch) {
            const newAnswers = { ...batchAnswers, [currentIndex]: answer };
            setBatchAnswers(newAnswers);

            // Check if all questions are answered
            const allAnswered = batchQuestions!.every((_, i) => newAnswers[i] !== undefined);

            if (allAnswered) {
                // Build combined answer JSON and fire
                const combinedAnswer = JSON.stringify(
                    batchQuestions!.map((q, i) => ({
                        question: q.question,
                        answer: newAnswers[i],
                    }))
                );
                onAnswer(question.toolCallId, combinedAnswer);
            } else {
                // Auto-advance to next unanswered question
                const nextUnanswered = batchQuestions!.findIndex((_, i) => i > currentIndex && !newAnswers[i]);
                if (nextUnanswered !== -1) {
                    setTimeout(() => {
                        setDirection(1);
                        setCurrentIndex(nextUnanswered);
                    }, 400);
                }
            }
        } else {
            // Single question mode — fire immediately
            onAnswer(question.toolCallId, answer);
        }
    }, [isBatch, batchAnswers, batchQuestions, currentIndex, onAnswer, question.toolCallId]);

    // ── FULLY ANSWERED STATE — show summary ──
    if (isFullyAnswered) {
        return (
            <motion.div
                variants={CARD_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
                className={cn(
                    'relative rounded-2xl overflow-hidden w-full',
                    'bg-gradient-to-br from-emerald-500/[0.04] via-emerald-500/[0.02] to-cyan-500/[0.04]',
                    'border border-emerald-500/20',
                    'p-3 sm:p-4 opacity-80'
                )}
            >
                {/* Header — Answered */}
                <div className="flex items-start gap-2 sm:gap-2.5">
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-emerald-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-emerald-400/70">
                                Answered
                            </span>
                            {isBatch && (
                                <span className="text-[9px] sm:text-[10px] font-medium text-emerald-400/50 bg-emerald-500/10 px-1.5 py-0.5 rounded-md">
                                    {totalQuestions} questions
                                </span>
                            )}
                        </div>

                        {/* Single question answered */}
                        {!isBatch && (
                            <div className="space-y-1.5">
                                <p
                                    dir={getTextDirection(question.question)}
                                    className={cn("text-xs sm:text-sm text-zinc-400 leading-relaxed", getRTLFontClass(question.question))}
                                >
                                    {question.question}
                                </p>
                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/15">
                                    <Check className="w-3 h-3 text-emerald-400 flex-shrink-0" />
                                    <span
                                        dir={getTextDirection(question.answer)}
                                        className={cn("text-[11px] sm:text-xs text-emerald-300 font-medium truncate", getRTLFontClass(question.answer))}
                                    >
                                        {question.answer}
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* Batch answered summary — show all Q&A pairs */}
                        {isBatch && batchQuestions && (
                            <div className="space-y-2 mt-1">
                                {batchQuestions.map((q, i) => {
                                    const ans = batchAnswers[i];
                                    return (
                                        <motion.div
                                            key={i}
                                            initial={{ opacity: 0, y: 4 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: i * 0.08 }}
                                            className="flex flex-col gap-1"
                                        >
                                            <p
                                                dir={getTextDirection(q.question)}
                                                className={cn("text-[11px] sm:text-xs text-zinc-500 leading-snug", getRTLFontClass(q.question))}
                                            >
                                                {i + 1}. {q.question}
                                            </p>
                                            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/8 border border-emerald-500/12">
                                                <Check className="w-2.5 h-2.5 text-emerald-400 flex-shrink-0" />
                                                <span
                                                    dir={ans ? getTextDirection(ans) : undefined}
                                                    className={cn("text-[10px] sm:text-[11px] text-emerald-300/90 font-medium truncate", ans && getRTLFontClass(ans))}
                                                >
                                                    {ans || '—'}
                                                </span>
                                            </div>
                                        </motion.div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </motion.div>
        );
    }

    // ── ACTIVE STATE — show interactive inputs ──
    return (
        <motion.div
            ref={cardRef}
            variants={CARD_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
            className={cn(
                'relative rounded-2xl overflow-hidden w-full',
                'bg-gradient-to-br from-blue-500/[0.06] via-purple-500/[0.04] to-cyan-500/[0.06]',
                'border border-blue-500/20',
                'p-3 sm:p-4'
            )}
        >
            {/* Subtle glow ring when awaiting */}
            <motion.div
                className="absolute inset-0 rounded-2xl pointer-events-none"
                animate={{
                    boxShadow: [
                        '0 0 0px rgba(59, 130, 246, 0)',
                        '0 0 15px rgba(59, 130, 246, 0.1)',
                        '0 0 0px rgba(59, 130, 246, 0)',
                    ],
                }}
                transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
            />

            {/* Header */}
            <div className="flex items-start gap-2 sm:gap-2.5 relative z-10">
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-blue-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <HelpCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-blue-400" />
                </div>

                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-blue-400/70">
                            Question
                        </span>

                        {/* Batch counter: "1 of 3" */}
                        {isBatch && (
                            <span className="text-[9px] sm:text-[10px] font-medium text-zinc-500 bg-white/[0.05] px-1.5 py-0.5 rounded-md">
                                {currentIndex + 1} of {totalQuestions}
                            </span>
                        )}

                        {/* Progress dots for batch */}
                        {isBatch && (
                            <div className="flex items-center gap-1 ml-auto">
                                {batchQuestions!.map((_, i) => (
                                    <span
                                        key={i}
                                        className={cn(
                                            'w-1.5 h-1.5 rounded-full transition-colors duration-200',
                                            i === currentIndex
                                                ? 'bg-blue-400'
                                                : batchAnswers[i] !== undefined
                                                    ? 'bg-emerald-400'
                                                    : 'bg-zinc-600'
                                        )}
                                    />
                                ))}
                            </div>
                        )}

                        {/* Live dot for single question */}
                        {!isBatch && (
                            <motion.span
                                className="w-1.5 h-1.5 rounded-full bg-blue-400"
                                animate={{ opacity: [1, 0.3, 1] }}
                                transition={{ duration: 1.5, repeat: Infinity }}
                            />
                        )}
                    </div>

                    {/* Question text — paginated in batch mode */}
                    <AnimatePresence mode="wait" custom={direction}>
                        <motion.p
                            key={isBatch ? currentIndex : 'single'}
                            custom={direction}
                            variants={isBatch ? SLIDE_VARIANTS : undefined}
                            initial={isBatch ? 'enter' : undefined}
                            animate={isBatch ? 'center' : undefined}
                            exit={isBatch ? 'exit' : undefined}
                            transition={{ duration: 0.25, ease: 'easeOut' }}
                            className={cn("text-xs sm:text-sm text-zinc-200 leading-relaxed", getRTLFontClass(currentQuestion.question))}
                            dir={getTextDirection(currentQuestion.question)}
                        >
                            {currentQuestion.question}
                        </motion.p>
                    </AnimatePresence>
                </div>
            </div>

            {/* Input Area — paginated */}
            <div className="relative z-10">
                <AnimatePresence mode="wait" custom={direction}>
                    <motion.div
                        key={isBatch ? `input-${currentIndex}` : 'single-input'}
                        custom={direction}
                        variants={isBatch ? SLIDE_VARIANTS : undefined}
                        initial={isBatch ? 'enter' : { opacity: 0 }}
                        animate={isBatch ? 'center' : { opacity: 1 }}
                        exit={isBatch ? 'exit' : { opacity: 0 }}
                        transition={{ duration: 0.25, ease: 'easeOut' }}
                    >
                        <QuestionRenderer
                            q={currentQuestion}
                            onSubmit={handleQuestionAnswer}
                            disabled={isDisabled || currentAnswered}
                            isAnswered={currentAnswered}
                            answer={currentAnswer}
                        />
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* Batch navigation arrows */}
            {isBatch && totalQuestions > 1 && (
                <div className="flex items-center justify-between mt-3 relative z-10">
                    <button
                        type="button"
                        onClick={goPrev}
                        disabled={currentIndex === 0}
                        className={cn(
                            'flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] sm:text-xs transition-all',
                            currentIndex === 0
                                ? 'opacity-30 cursor-not-allowed text-zinc-600'
                                : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer'
                        )}
                    >
                        <ChevronLeft className="w-3 h-3" />
                        <span className="hidden sm:inline">Previous</span>
                    </button>

                    {/* Answered count */}
                    <span className="text-[10px] sm:text-xs text-zinc-500">
                        {answeredCount}/{totalQuestions} answered
                    </span>

                    <button
                        type="button"
                        onClick={goNext}
                        disabled={currentIndex === totalQuestions - 1}
                        className={cn(
                            'flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] sm:text-xs transition-all',
                            currentIndex === totalQuestions - 1
                                ? 'opacity-30 cursor-not-allowed text-zinc-600'
                                : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer'
                        )}
                    >
                        <span className="hidden sm:inline">Next</span>
                        <ChevronRight className="w-3 h-3" />
                    </button>
                </div>
            )}
        </motion.div>
    );
};
