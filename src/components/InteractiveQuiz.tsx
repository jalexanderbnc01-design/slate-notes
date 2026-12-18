import { useState } from "react";
import { Sparkles, CheckCircle2, XCircle, ChevronRight, HelpCircle, Trophy, RefreshCw } from "lucide-react";
import { QuizQuestion, ReadingTheme } from "../types";
import { aiGate } from "../lib/aiGate";

interface InteractiveQuizProps {
  documentContent: string;
  theme: ReadingTheme;
}

export default function InteractiveQuiz({ documentContent, theme }: InteractiveQuizProps) {
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [currentStep, setCurrentStep] = useState(0); // 0 to questions.length
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswerSubmitted, setIsAnswerSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  const handleGenerateQuiz = async () => {
    if (isLoading) return;
    const allowed = await aiGate.request({
      operation: "Quiz Generation",
      operationKey: "quiz",
      reason: "User requested quiz",
      provider: "Local AI (Ollama)",
      model: "llama",
      documentsUsed: [],
      estimatedTokens: 1200,
      estimatedCost: "Free (local)",
      isLocal: true,
    });
    if (!allowed) return;
    setIsLoading(true);
    setError(null);
    setQuestions([]);
    setCurrentStep(0);
    setSelectedOption(null);
    setIsAnswerSubmitted(false);
    setScore(0);
    setQuizFinished(false);

    try {
      const res = await fetch("/api/slate-notes/generate-quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: documentContent })
      });

      if (!res.ok) {
        throw new Error("Failed to generate questions. Please try again.");
      }

      const data = await res.json();
      if (!data.questions || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error("Invalid response format from AI quiz generator.");
      }

      setQuestions(data.questions);
    } catch (err: any) {
      console.error("Quiz generation failed:", err);
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOptionSelect = (index: number) => {
    if (isAnswerSubmitted) return;
    setSelectedOption(index);
  };

  const handleSubmitAnswer = () => {
    if (selectedOption === null || isAnswerSubmitted) return;
    setIsAnswerSubmitted(true);
    
    if (selectedOption === questions[currentStep].correctAnswerIndex) {
      setScore(prev => prev + 1);
    }
  };

  const handleNextQuestion = () => {
    setSelectedOption(null);
    setIsAnswerSubmitted(false);

    if (currentStep < questions.length - 1) {
      setCurrentStep(prev => prev + 1);
    } else {
      setQuizFinished(true);
    }
  };

  const handleResetQuiz = () => {
    setQuestions([]);
    setCurrentStep(0);
    setSelectedOption(null);
    setIsAnswerSubmitted(false);
    setScore(0);
    setQuizFinished(false);
  };

  const currentQuestion = questions[currentStep];

  return (
    <div className={`glass-companion-card p-4 rounded-xl border border-white/[0.09] bg-[#202124]/80 backdrop-blur-xl text-[#F1F1F1] ${theme.shadow} space-y-4 font-sans select-none`} id="active-quiz-widget">
      
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
        <div className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider font-semibold text-[#FF8C32]">
          <HelpCircle className="w-4 h-4" />
          <span>Active Recall Quiz</span>
        </div>
        {questions.length > 0 && !quizFinished && (
          <span className="text-[10px] font-mono text-[#A0A0A0] tabular-nums">
            Q: {currentStep + 1} / {questions.length}
          </span>
        )}
      </div>

      {/* State 1: Generation Pitch */}
      {questions.length === 0 && !isLoading && (
        <div className="text-center py-4 space-y-3">
          <p className="text-xs leading-relaxed text-[#A0A0A0]">
            Generate a 3-question active recall comprehension test based on this page to test retention.
          </p>
          {error && (
            <p className="text-[11px] text-red-400 bg-red-500/10 p-2 rounded border border-red-500/20">{error}</p>
          )}
          <button
            onClick={handleGenerateQuiz}
            className="w-full py-2 px-3 rounded-lg bg-[#FF8C32] hover:bg-[#ff9a4a] text-[#101112] font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
            id="btn-generate-recall-quiz"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generate Quiz (AI)</span>
          </button>
        </div>
      )}

      {/* State 2: Loading Generation */}
      {isLoading && (
        <div className="text-center py-8 space-y-3">
          <RefreshCw className="w-6 h-6 animate-spin text-[#FF8C32] mx-auto" />
          <div className="space-y-1">
            <span className="text-xs font-mono text-[#F1F1F1] block">Analyzing document...</span>
            <p className="text-[10px] text-[#A0A0A0]">Formulating recall scenarios...</p>
          </div>
        </div>
      )}

      {/* State 3: Active Question Display */}
      {questions.length > 0 && !quizFinished && currentQuestion && (
        <div className="space-y-4 animate-fade-in">
          {/* Question Title */}
          <h4 className="text-xs font-semibold leading-relaxed text-[#F1F1F1]">
            {currentQuestion.question}
          </h4>

          {/* Options list */}
          <div className="space-y-2">
            {currentQuestion.options.map((option, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrect = idx === currentQuestion.correctAnswerIndex;
              
              let optionStyle = "border-white/[0.08] bg-[#18191B] hover:bg-[#292B2E] text-[#F1F1F1]";
              if (isAnswerSubmitted) {
                if (isCorrect) {
                  optionStyle = "border-emerald-500 bg-emerald-500/10 text-emerald-200 font-semibold";
                } else if (isSelected) {
                  optionStyle = "border-red-500 bg-red-500/10 text-red-200";
                } else {
                  optionStyle = "opacity-50 border-white/5";
                }
              } else if (isSelected) {
                optionStyle = "border-[#FF8C32] bg-[rgba(255,140,50,0.12)] text-[#FF8C32] font-medium";
              }

              return (
                <button
                  key={idx}
                  onClick={() => handleOptionSelect(idx)}
                  disabled={isAnswerSubmitted}
                  className={`w-full p-2.5 rounded-lg border text-left text-xs transition-all flex items-start gap-2 ${optionStyle} ${!isAnswerSubmitted ? "cursor-pointer" : ""}`}
                  id={`quiz-option-${idx}`}
                >
                  <span className="font-mono text-[10px] uppercase opacity-50 shrink-0 mt-0.5">
                    {String.fromCharCode(65 + idx)}.
                  </span>
                  <span>{option}</span>
                </button>
              );
            })}
          </div>

          {/* Feedback & Actions */}
          <div className="space-y-3 pt-2">
            {!isAnswerSubmitted ? (
              <button
                onClick={handleSubmitAnswer}
                disabled={selectedOption === null}
                className={`w-full py-2 rounded-lg text-xs font-mono uppercase tracking-wider font-bold transition-all ${
                  selectedOption !== null
                    ? "bg-[#FF8C32] hover:bg-[#ff9a4a] text-[#101112] cursor-pointer"
                    : "bg-[#18191B] text-[#585A60] cursor-not-allowed border border-white/[0.07]"
                }`}
                id="btn-quiz-submit"
              >
                Submit Answer
              </button>
            ) : (
              <div className="space-y-3 animate-fade-in">
                {/* Visual result indicator */}
                <div className={`p-3 rounded-lg text-xs leading-relaxed border ${
                  selectedOption === currentQuestion.correctAnswerIndex
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-red-500/10 border-red-500/30 text-red-300"
                }`}>
                  <div className="flex items-center gap-1.5 font-bold mb-1 uppercase tracking-wider font-mono text-[10px]">
                    {selectedOption === currentQuestion.correctAnswerIndex ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Correct Response</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Incorrect Response</span>
                      </>
                    )}
                  </div>
                  <p>{currentQuestion.explanation}</p>
                </div>

                {/* Continue navigation */}
                <button
                  onClick={handleNextQuestion}
                  className="w-full py-2 rounded-lg bg-[#292B2E] hover:bg-white/15 text-[#F1F1F1] text-xs font-mono uppercase tracking-wider font-bold border border-white/[0.09] flex items-center justify-center gap-1 cursor-pointer"
                  id="btn-quiz-next"
                >
                  <span>{currentStep === questions.length - 1 ? "Finish Quiz" : "Next Question"}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* State 4: Quiz Completed */}
      {quizFinished && (
        <div className="text-center py-4 space-y-4 animate-fade-in">
          <div className="flex justify-center">
            <Trophy className="w-10 h-10 text-[#FF8C32]" />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold font-mono text-[#FF8C32]">Quiz Completed!</h4>
            <p className="text-xs text-[#A0A0A0] tabular-nums">
              Your Recall Score: <span className="font-bold text-[#F1F1F1] text-sm">{score} / {questions.length}</span> ({Math.round((score / questions.length) * 100)}%)
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleGenerateQuiz}
              className="py-2 px-2.5 rounded-lg text-xs font-mono font-medium border border-white/[0.09] bg-[#151618] hover:bg-[#292B2E] flex items-center justify-center gap-1 cursor-pointer"
              id="btn-quiz-regenerate"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#FF8C32]" />
              <span>New Quiz</span>
            </button>
            <button
              onClick={handleResetQuiz}
              className="py-2 px-2.5 rounded-lg text-xs font-mono font-medium border border-white/[0.09] bg-[#151618] hover:bg-[#292B2E] flex items-center justify-center gap-1 cursor-pointer"
              id="btn-quiz-exit"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
