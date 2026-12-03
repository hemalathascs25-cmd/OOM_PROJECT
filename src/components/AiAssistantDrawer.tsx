import { useState, type FormEvent } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { api } from '../api/client';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface AiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
}

const SUGGESTED_QUESTIONS = [
  'Which service should I apply for to get an Income Certificate?',
  'What documents are required for the Scholarship Application?',
  'How do I apply for the Skill Development Scheme?',
  'How does consent-based data sharing work on this portal?',
];

export function AiAssistantDrawer({ open, onClose }: AiAssistantDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'model',
      text: 'Hello. I am the GovConnect India Service Assistant. Ask me about available services, eligibility criteria, required documents, or how to submit and track an application in this demo portal.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function sendQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const historySnapshot = [...messages];
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const res = await api.askAssistant(trimmed, historySnapshot);
      setMessages((prev) => [...prev, { role: 'model', text: res.answer }]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to contact the service assistant right now.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendQuestion(input);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
      <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 bg-[#0F2942] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="w-4 h-4 text-teal-300" />
            <div>
              <h2 className="text-sm font-semibold">AI Service Assistant</h2>
              <p className="text-[11px] text-slate-300">
                Grounded in GovConnect India Demo Catalog
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-200 hover:text-white rounded cursor-pointer"
            aria-label="Close AI Service Assistant"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#0F2942] text-white'
                    : 'bg-white border border-slate-200 text-slate-800'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-500">
                Checking portal service catalog...
              </div>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2 text-xs">
              {error}
            </div>
          )}

          {messages.length <= 2 && (
            <div className="pt-2 space-y-2">
              <div className="text-[11px] font-medium text-slate-500">
                Suggested Questions
              </div>
              <div className="flex flex-col gap-1.5">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendQuestion(q)}
                    className="text-left px-3 py-2 text-xs text-[#0F2942] bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-3 border-t border-slate-200 bg-white flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about services, documents, or eligibility..."
            className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2942]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
