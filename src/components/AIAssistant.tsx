/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from "react";
import { Send, Sparkles, AlertCircle, RefreshCw, Trash2, HelpCircle } from "lucide-react";
import { ChatMessage, ReadingTheme } from "../types";

interface AIAssistantProps {
  documentContent: string;
  theme: ReadingTheme;
  injectedMessages?: ChatMessage[];
  onClearInjectedMessages?: () => void;
}

const QUICK_PROMPTS = [
  { label: "Summarize", text: "Please provide a brief, elegant executive summary of this document." },
  { label: "Key Takeaways", text: "List the top 5 high-impact, actionable takeaways from this text." },
  { label: "Define Terms", text: "Identify any complex jargon or terms in this page and explain them simply." },
  { label: "Action Plan", text: "Reconstruct this document's instructions into a clear, step-by-step action plan." }
];

export default function AIAssistant({ 
  documentContent, 
  theme, 
  injectedMessages, 
  onClearInjectedMessages 
}: AIAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "👋 Hello! I am your AI Reading Companion. I've analyzed this Notion page. Ask me to summarize it, explain concepts, translate sections, or answer any questions you have!",
      timestamp: new Date().toISOString()
    }
  ]);

  // Handle injected messages from contextual AI selection actions
  useEffect(() => {
    if (injectedMessages && injectedMessages.length > 0) {
      setMessages(prev => {
        // Filter out any messages that already exist in the state by checking ID
        const newMsgs = injectedMessages.filter(
          injected => !prev.some(m => m.id === injected.id)
        );
        if (newMsgs.length === 0) return prev;
        return [...prev, ...newMsgs];
      });
      if (onClearInjectedMessages) {
        onClearInjectedMessages();
      }
    }
  }, [injectedMessages, onClearInjectedMessages]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleSendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || isLoading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: "user",
      content: textToSend,
      timestamp: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/slate-notes/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document: documentContent,
          messages: [...messages, userMsg].map(m => ({ role: m.role, content: m.content }))
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "Failed to generate AI response.");
      }

      const data = await response.json();
      
      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: "assistant",
        content: data.response,
        timestamp: new Date().toISOString()
      };

      setMessages(prev => [...prev, assistantMsg]);
    } catch (err: any) {
      console.error("AI Assistant error:", err);
      setError(err.message || "An unexpected error occurred. Please check your connection.");
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        content: "👋 Hello! I am your AI Reading Companion. I've analyzed this Notion page. Ask me to summarize it, explain concepts, translate sections, or answer any questions you have!",
        timestamp: new Date().toISOString()
      }
    ]);
    setError(null);
  };

  return (
    <div className="flex flex-col h-full border-t border-inherit lg:border-t-0" id="ai-assistant">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-inherit select-none">
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
          <span>AI Companion</span>
        </div>
        {messages.length > 1 && (
          <button 
            onClick={clearChat}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 opacity-60 hover:opacity-100 transition-all"
            title="Clear Chat History"
            id="btn-clear-chat"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[300px] max-h-[50vh] lg:max-h-[calc(100vh-320px)] scrollbar-thin">
        {messages.map((msg) => (
          <div 
            key={msg.id}
            className={`flex flex-col max-w-[85%] ${msg.role === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'}`}
          >
            <div 
              className={`p-3 rounded-lg text-xs leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? `bg-black/5 dark:bg-white/10 rounded-br-none border ${theme.borderColor}`
                  : `${theme.cardBg} rounded-bl-none border ${theme.borderColor} ${theme.text}`
              }`}
            >
              {msg.content}
            </div>
            <span className="text-[10px] opacity-40 mt-1 px-1">
              {msg.role === 'user' ? 'You' : 'Companion'}
            </span>
          </div>
        ))}

        {isLoading && (
          <div className="flex flex-col items-start max-w-[85%]">
            <div className={`p-3 rounded-lg text-xs flex items-center gap-2 ${theme.cardBg} rounded-bl-none border ${theme.borderColor}`}>
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-500" />
              <span className="font-mono tracking-wider opacity-60 animate-pulse">companion is reading...</span>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <div className="space-y-1">
              <p>{error}</p>
              <button 
                onClick={() => handleSendMessage(messages[messages.length - 1].content)}
                className="font-semibold underline hover:text-red-400 transition-colors"
                id="btn-retry-ai"
              >
                Retry Request
              </button>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompts */}
      <div className="p-2 border-t border-inherit bg-black/[0.01] dark:bg-white/[0.01]">
        <div className="grid grid-cols-2 gap-1.5">
          {QUICK_PROMPTS.map((qp, idx) => (
            <button
              key={idx}
              onClick={() => handleSendMessage(qp.text)}
              disabled={isLoading}
              className={`py-1.5 px-2 rounded border border-dashed text-[10px] text-left transition-all ${
                theme.borderColor
              } ${
                isLoading 
                  ? 'opacity-40 cursor-not-allowed' 
                  : 'hover:bg-black/5 dark:hover:bg-white/5 opacity-85 hover:opacity-100 hover:scale-[1.01]'
              }`}
              id={`quick-prompt-${idx}`}
            >
              <div className="font-semibold flex items-center gap-1">
                <HelpCircle className="w-2.5 h-2.5" />
                {qp.label}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <form 
        onSubmit={(e) => { e.preventDefault(); handleSendMessage(input); }}
        className="p-3 border-t border-inherit flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question about this page..."
          disabled={isLoading}
          className={`flex-1 text-xs px-3 py-2 rounded border focus:outline-none focus:ring-1 focus:ring-amber-500 ${
            theme.cardBg
          } ${theme.borderColor} ${theme.text}`}
          id="ai-input"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className={`p-2 rounded flex items-center justify-center transition-all ${
            isLoading || !input.trim()
              ? 'opacity-40 cursor-not-allowed bg-black/10 dark:bg-white/10'
              : 'bg-black/10 dark:bg-white/20 hover:bg-black/20 dark:hover:bg-white/30 hover:scale-105 active:scale-95'
          }`}
          id="btn-send-ai"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
