import { useId, useState, type ReactNode } from "react"

import { GLOSSARY, type GlossaryWord } from "@/lib/glossary"

/**
 * A Riksdag word with a dotted underline: tap it to read what it means, tap
 * again (or press Escape) to close. Keeps jargon in place without leaving
 * newcomers behind.
 */
export function Term({
  word,
  children,
}: {
  word: GlossaryWord
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <span className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={(e) => {
          e.stopPropagation()
          setOpen(!open)
        }}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        onBlur={() => setOpen(false)}
        className="cursor-help [text-transform:inherit] underline decoration-current/40 decoration-dotted underline-offset-[3px]"
      >
        {children ?? word}
      </button>
      {open && (
        <span
          id={id}
          role="note"
          className="absolute top-full left-0 z-30 mt-1 block w-64 rounded-xl bg-foreground px-3 py-2 text-left text-[13px] leading-snug font-normal text-background normal-case shadow-lg"
        >
          <b className="font-semibold first-letter:uppercase">{word}:</b>{" "}
          {GLOSSARY[word]}
        </span>
      )}
    </span>
  )
}
