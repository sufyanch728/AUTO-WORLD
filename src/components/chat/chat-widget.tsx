"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * The floating chat assistant. The conversation lives in this tab only (sessionStorage),
 * and each send posts the visible conversation to /api/chat for one reply.
 */

type Message = { role: "user" | "assistant"; content: string };

const STORAGE_KEY = "chat-assistant:v1";
const MAX_CHARS = 1000;

/** Splits text into plain runs and links to our own pages or https URLs. */
const LINK =
  /(https:\/\/[^\s<>()]+[^\s<>().,!?]|\/cars(?:\/[\w\-%]+)?(?:\?[^\s<>()]*[^\s<>().,!?])?)/g;

function RichText({ text }: { text: string }) {
  return text.split(LINK).map((part, i) => {
    if (i % 2 === 0) return part;
    const internal = part.startsWith("/");
    return internal ? (
      <Link key={i} href={part} className="text-electric-300 underline underline-offset-2">
        {part}
      </Link>
    ) : (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="text-electric-300 underline underline-offset-2"
      >
        {part}
      </a>
    );
  });
}

function loadMessages(): Message[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    return Array.isArray(saved) ? (saved as Message[]).slice(-40) : [];
  } catch {
    return [];
  }
}

export function ChatWidget({ dealershipName }: { dealershipName: string }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  const greeting: Message = {
    role: "assistant",
    content: `Hi! I'm the ${dealershipName} assistant. Tell me your budget or the car you're after, and I'll check our stock. I can also request a test drive for you.`,
  };

  useEffect(() => {
    if (!open) return;
    if (!loaded.current) {
      loaded.current = true;
      setMessages(loadMessages());
    }
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (loaded.current) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, sending]);

  async function send() {
    const text = draft.trim();
    if (!text || sending) return;
    const next: Message[] = [...messages, { role: "user", content: text.slice(0, MAX_CHARS) }];
    setMessages(next);
    setDraft("");
    setError(null);
    setSending(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-20) }),
      });
      const body = (await response.json().catch(() => null)) as
        | { success: true; data: { reply: string } }
        | { success: false; error: { message: string } }
        | null;
      if (body?.success) {
        setMessages((m) => [...m, { role: "assistant", content: body.data.reply }]);
      } else {
        setError(body?.error.message ?? "Sorry, something went wrong. Please try again.");
      }
    } catch {
      setError("You seem to be offline. Check your connection and try again.");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function startOver() {
    setMessages([]);
    setError(null);
    inputRef.current?.focus();
  }

  const shown = [greeting, ...messages];

  return (
    <div className="print:hidden">
      {open && (
        <section
          id={panelId}
          role="dialog"
          aria-label={`Chat with the ${dealershipName} assistant`}
          className="border-line bg-ink-900 rounded-card fixed right-3 bottom-22 left-3 z-40 flex h-[min(36rem,calc(100dvh-7.5rem))] flex-col overflow-hidden border shadow-2xl sm:left-auto sm:w-[24rem]"
        >
          <header className="border-line flex items-center gap-3 border-b px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{dealershipName} assistant</p>
              <p className="text-text-subtle text-xs">
                Automated replies. Our team confirms bookings.
              </p>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={startOver}
                className="text-text-muted hover:text-text rounded-full px-2 py-1 text-xs"
              >
                Start over
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="text-text-muted hover:bg-navy-850 hover:text-text grid size-9 place-items-center rounded-full"
            >
              <svg
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </header>

          <div
            ref={logRef}
            role="log"
            aria-live="polite"
            className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
          >
            {shown.map((m, i) => (
              <p
                key={i}
                className={cn(
                  "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-line",
                  m.role === "user"
                    ? "bg-electric-500 text-ink-950 ml-auto rounded-br-md"
                    : "bg-navy-850 text-text rounded-bl-md",
                )}
              >
                {m.role === "assistant" ? <RichText text={m.content} /> : m.content}
              </p>
            ))}
            {sending && (
              <p className="bg-navy-850 text-text-muted w-fit rounded-2xl rounded-bl-md px-3.5 py-2.5 text-sm">
                <span className="sr-only">The assistant is typing</span>
                <span aria-hidden="true" className="animate-pulse">
                  ● ● ●
                </span>
              </p>
            )}
            {error && (
              <p role="alert" className="text-danger text-sm">
                {error}
              </p>
            )}
          </div>

          <form
            className="border-line flex items-end gap-2 border-t p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <label htmlFor={`${panelId}-input`} className="sr-only">
              Your message
            </label>
            <textarea
              id={`${panelId}-input`}
              ref={inputRef}
              rows={1}
              value={draft}
              maxLength={MAX_CHARS}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder="e.g. Automatic SUV under 60 lakh"
              className="bg-ink-950 border-line text-text placeholder:text-text-subtle/70 focus:border-electric-400 focus-visible:ring-electric-400/40 max-h-32 min-h-11 flex-1 resize-none rounded-xl border px-3.5 py-2.5 text-base focus:outline-none focus-visible:ring-2 sm:text-sm"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Send message"
              className="bg-electric-500 text-ink-950 hover:bg-electric-400 grid size-11 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
                <path d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a.99.99 0 00-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z" />
              </svg>
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? "Close chat" : "Chat with us"}
        className="bg-electric-500 text-ink-950 hover:bg-electric-400 shadow-glow fixed right-4 bottom-4 z-40 grid size-14 place-items-center rounded-full transition-colors"
      >
        {open ? (
          <svg
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
            <path d="M12 3C6.48 3 2 6.92 2 11.75c0 2.55 1.25 4.85 3.25 6.45L4.5 21.5l4.02-2.02c1.1.32 2.27.5 3.48.5 5.52 0 10-3.92 10-8.75S17.52 3 12 3zm-4 10a1.25 1.25 0 110-2.5A1.25 1.25 0 018 13zm4 0a1.25 1.25 0 110-2.5A1.25 1.25 0 0112 13zm4 0a1.25 1.25 0 110-2.5A1.25 1.25 0 0116 13z" />
          </svg>
        )}
      </button>
    </div>
  );
}
