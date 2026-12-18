/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from "react";
import { Send, Sparkles, AlertCircle, RefreshCw, Trash2, HelpCircle } from "lucide-react";
import { ChatMessage, ReadingTheme } from "../types";
import { aiGate } from "../lib/aiGate";

interface AIAssistantProps {
  /** W1.7: canonical document identity; each document keeps its own chat. */
  conversationKey: string;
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

const welcomeMessage = (): ChatMessage => ({
  id: "welcome",
  role: "assistant",
  content: "👋 Hello! I am your AI Reading Companion. I've analyzed this Notion page. Ask me to summarize it, explain concepts, translate sections, or answer any questions you have!",
  timestamp: new Date().toISOString()
});

/* W1.7: conversations live outside the component, keyed by document, so
 * switching documents neither shows nor sends another document's chat, and a
 * reply that arrives after a switch is filed under the document that asked. */
const conversations = new Map<string, ChatMessage[]>();

export default function AIAssistant({ 
  conversationKey,
  documentContent, 
  theme, 
  injectedMessages, 
  onClearInjectedMessages 
}: AIAssistantProps) {
  const [messages, setMessagesState] = useState<ChatMessage[]>(() => conversations.get(conversationKey) ?? [welcomeMessage()]);
  const keyRef = useRef(conversationKey);
  keyRef.current = conversationKey;
  const updateConversation = (key: string, change: (prev: ChatMessage[]) => ChatMessage[]) => {
    const next = change(conversations.get(key) ?? [welcomeMessage()]);
    conversations.set(key, next);
    if (keyRef.current === key) setMessagesState(next);
  };
  const setMessages = (change: (prev: ChatMessage[]) => ChatMessage[]) => updateConversation(keyRef.current, change);
  useEffect(() => {
    setMessagesState(conversations.get(conversationKey) ?? [welcomeMessage()]);
  }, [conversationKey]);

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

    const allowed = await aiGate.request({
      operation: "AI Chat",
      operationKey: "ai-chat",
      reason: "User message",
      provider: "Local AI (Ollama)",
      model: "llama",
      documentsUsed: [],
      estimatedTokens: 300,
      estimatedCost: "Free (local)",
      isLocal: true,
    });
    if (!allowed) return;

    setError(null);
    const requestKey = keyRef.current;
    const history = conversations.get(requestKey) ?? messages;
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: "user",
      content: textToSend,
      timestamp: new Date().toISOString()
    };

    updateConversation(requestKey, prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/slate-notes/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document: documentContent,
          messages: [...history, userMsg].map(m => ({ role: m.role, content: m.content }))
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

      updateConversation(requestKey, prev => [...prev, assistantMsg]);
    } catch (err: any) {
      console.error("AI Assistant error:", err);
      setError(err.message || "An unexpected error occurred. Please check your connection.");
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    setMessages(() => [welcomeMessage()]);
    setError(null);
  };

  return (
    <div className="glass-companion-card flex flex-col h-full rounded-xl border border-white/[0.09] bg-[#202124]/80 backdrop-blur-xl overflow-hidden" id="ai-assistant">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-white/[0.07] select-none bg-white/[0.02]">
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider font-semibold text-[#F1F1F1]">
          <Sparkles className="w-3.5 h-3.5 text-[#FF8C32]" />
          <span>AI Companion</span>
        </div>
        {messages.length > 1 && (
          <button 
            onClick={clearChat}
            className="p-1 rounded hover:bg-white/10 text-[#A0A0A0] hover:text-[#F1F1F1] transition-all cursor-pointer"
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
              className={`p-3 rounded-xl text-xs leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? `bg-[rgba(255,140,50,0.14)] text-[#F1F1F1] rounded-br-none border border-[#FF8C32]/30`
                  : `bg-[#151618] rounded-bl-none border border-white/[0.08] text-[#F1F1F1]`
              }`}
            >
              {msg.content}
            </div>
            <span className="text-[10px] text-[#585A60] mt-1 px-1">
              {msg.role === 'user' ? 'You' : 'Companion'}
            </span>
          </div>
        ))}

        {isLoading && (
          <div className="flex flex-col items-start max-w-[85%]">
            <div className="p-3 rounded-xl text-xs flex items-center gap-2 bg-[#151618] rounded-bl-none border border-white/[0.08]">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#FF8C32]" />
              <span className="font-mono tracking-wider text-[#A0A0A0]">companion is reading...</span>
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
      <div className="p-2 border-t border-white/[0.07] bg-white/[0.01]">
        <div className="grid grid-cols-2 gap-1.5">
          {QUICK_PROMPTS.map((qp, idx) => (
            <button
              key={idx}
              onClick={() => handleSendMessage(qp.text)}
              disabled={isLoading}
              className={`py-1.5 px-2 rounded-lg border border-white/[0.08] bg-[#151618]/60 text-[10px] text-left transition-all text-[#A0A0A0] ${
                isLoading 
                  ? 'opacity-40 cursor-not-allowed' 
                  : 'hover:bg-[#292B2E] hover:text-[#F1F1F1] hover:border-[#FF8C32]/30 cursor-pointer'
              }`}
              id={`quick-prompt-${idx}`}
            >
              <div className="font-semibold flex items-center gap-1">
                <HelpCircle className="w-2.5 h-2.5 text-[#FF8C32]" />
                <span>{qp.label}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <form 
        onSubmit={(e) => { e.preventDefault(); handleSendMessage(input); }}
        className="p-3 border-t border-white/[0.07] flex gap-2 bg-[#18191B]/60"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question about this page..."
          disabled={isLoading}
          className="flex-1 text-xs px-3 py-2 rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#FF8C32] bg-[#151618] border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60]"
          id="ai-input"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className={`p-2 rounded-lg flex items-center justify-center transition-all ${
            isLoading || !input.trim()
              ? 'opacity-40 cursor-not-allowed bg-[#292B2E] text-[#A0A0A0]'
              : 'bg-[#FF8C32] hover:bg-[#ff9a4a] text-[#101112] hover:scale-105 active:scale-95 cursor-pointer'
          }`}
          id="btn-send-ai"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
