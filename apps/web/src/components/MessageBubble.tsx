import { useState } from "react"
import type { Message } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { party } from "@/lib/riksdag"

/** Speeches longer than this start folded, so a debate stays scannable. */
const FOLD_AT = 700

interface MessageBubbleProps {
  message: Message
  /** The phone's owner wrote it: right side, owner colour. */
  mine: boolean
  /** Same speaker as the message above: skip the name. */
  continued: boolean
  replyTo?: Message
  onJumpTo: (nr: number) => void
}

export function MessageBubble({
  message,
  mine,
  continued,
  replyTo,
  onJumpTo,
}: MessageBubbleProps) {
  const length = message.paras.reduce((n, p) => n + p.length, 0)
  const [open, setOpen] = useState(length <= FOLD_AT)
  const meta = party(message.party)

  return (
    <article
      id={`m-${message.nr}`}
      aria-label={`${message.name}, anförande ${message.nr}`}
      className={cn(
        "flex w-full scroll-mt-24 flex-col",
        mine ? "items-end" : "items-start",
        continued ? "mt-1" : "mt-3",
        message.applause && "mb-3"
      )}
    >
      <div
        className={cn(
          "relative max-w-[min(36rem,88%)] rounded-2xl px-3.5 pt-2 pb-1.5 shadow-[0_1px_0.5px_rgb(26_31_41/0.08)] transition-colors target:bg-accent",
          mine ? "rounded-tr-md bg-bubble-me" : "rounded-tl-md bg-bubble-them"
        )}
      >
        {!mine && !continued && (
          <header
            className="mb-0.5 flex items-baseline gap-1.5 text-[13px] font-semibold"
            style={{ color: meta.ink }}
          >
            {message.name}
            <span className="font-medium opacity-70">{message.party}</span>
          </header>
        )}

        {replyTo && (
          <button
            type="button"
            onClick={() => onJumpTo(replyTo.nr)}
            className="mb-1.5 block w-full rounded-lg border-l-[3px] bg-black/[0.04] px-2.5 py-1.5 text-left hover:bg-black/[0.07]"
            style={{ borderLeftColor: party(replyTo.party).color }}
          >
            <span
              className="block text-xs font-semibold"
              style={{ color: party(replyTo.party).ink }}
            >
              {replyTo.name}
            </span>
            <span className="line-clamp-2 text-[13px] text-muted-foreground">
              {replyTo.paras[0]}
            </span>
          </button>
        )}

        <div
          className={cn(
            "space-y-2 text-[15px] leading-[1.45] text-pretty",
            !open &&
              "max-h-44 overflow-hidden [mask-image:linear-gradient(to_bottom,black_60%,transparent)]"
          )}
        >
          {message.paras.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>

        <footer className="mt-1 flex items-center justify-end gap-3 text-[11px] text-muted-foreground">
          {!open && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="mr-auto text-[13px] font-semibold text-primary hover:underline"
            >
              Läs hela
            </button>
          )}
          {message.url ? (
            <a
              href={message.url}
              target="_blank"
              rel="noreferrer"
              className="hover:underline"
            >
              Anf. {message.nr}
            </a>
          ) : (
            <span>Anf. {message.nr}</span>
          )}
        </footer>

        {message.applause && (
          <span
            className={cn(
              "absolute -bottom-3 rounded-full bg-card px-1.5 py-0.5 text-xs shadow-[0_0_0_1px_var(--border)]",
              mine ? "right-3" : "left-3"
            )}
            title="Applåder i kammaren"
          >
            👏
          </span>
        )}
      </div>
    </article>
  )
}
