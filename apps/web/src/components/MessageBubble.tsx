import { useState } from "react"
import type { Message } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { Face } from "@/components/Face"
import { excerpt, formatNumber, party, wordCount } from "@/lib/riksdag"

interface MessageBubbleProps {
  message: Message
  /** The phone's owner said it: right side, blue. */
  mine: boolean
  /** First of a run by the same speaker: show the name. */
  first: boolean
  /** Last of a run: show the face. */
  last: boolean
  replyTo?: Message
  onJumpTo: (nr: number) => void
}

/**
 * One speech as a chat message. Speeches run to pages, so a bubble shows the
 * opening thought and the reader asks for the rest.
 */
export function MessageBubble({
  message,
  mine,
  first,
  last,
  replyTo,
  onJumpTo,
}: MessageBubbleProps) {
  const text = message.paras.join(" ")
  const short = excerpt(text)
  const [open, setOpen] = useState(short === text)
  const paras = open ? message.paras : [short]

  return (
    <article
      id={`m-${message.nr}`}
      aria-label={`${message.name}, anförande ${message.nr}`}
      className={cn(
        "flex scroll-mt-24 animate-in items-end gap-2 duration-300 fade-in-0 slide-in-from-bottom-1",
        mine && "flex-row-reverse",
        first ? "mt-3" : "mt-0.5"
      )}
    >
      {!mine && (
        <Face
          name={message.name}
          partyCode={message.party}
          className={cn("mb-5", !last && "invisible")}
        />
      )}
      <div
        className={cn(
          "flex max-w-[min(78%,34rem)] flex-col",
          mine ? "items-end" : "items-start"
        )}
      >
        {first && !mine && (
          <p className="mb-0.5 ml-3 text-xs text-muted-foreground">
            <b
              className="font-semibold"
              style={{ color: party(message.party).ink }}
            >
              {message.name}
            </b>{" "}
            ({message.party}){message.replik && " · replik"}
          </p>
        )}

        {replyTo && (
          <button
            type="button"
            onClick={() => onJumpTo(replyTo.nr)}
            className="mb-1 max-w-full border-l-[3px] px-2 py-0.5 text-left text-xs text-muted-foreground"
            style={{ borderLeftColor: party(replyTo.party).color }}
          >
            <b className="font-semibold">{replyTo.name}</b>
            <span className="line-clamp-2">{replyTo.paras[0]}</span>
          </button>
        )}

        <div
          data-bubble
          className={cn(
            "flex flex-col gap-0.5",
            mine ? "items-end" : "items-start"
          )}
        >
          {paras.map((p, i) => (
            <p
              key={i}
              className={cn(
                "rounded-[18px] px-3 py-2 text-[15px] leading-[1.35] break-words",
                mine
                  ? "bg-bubble-me text-white"
                  : "bg-bubble-them shadow-[0_1px_0.5px_rgb(0_0_0/0.08)]"
              )}
            >
              {p}
            </p>
          ))}
        </div>

        <p
          className={cn(
            "flex min-h-5 items-center gap-2 text-[11px] text-muted-foreground",
            mine ? "mr-3" : "ml-3"
          )}
        >
          {!open && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="py-1.5 text-[13px] text-primary"
            >
              Läs hela ({formatNumber(wordCount(text))} ord)
            </button>
          )}
          {message.applause && <span title="Applåder i kammaren">👏</span>}
          {message.url ? (
            <a href={message.url} target="_blank" rel="noreferrer">
              Anf. {message.nr}
            </a>
          ) : (
            <span>Anf. {message.nr}</span>
          )}
        </p>
      </div>
    </article>
  )
}
