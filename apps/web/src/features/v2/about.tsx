/**
 * Om and AI-app: the two layers that are only text. Their words live in
 * @workspace/shared (pages.ts), since the Worker writes them too.
 */
import { useState } from "react"
import { ArrowUpRightIcon, CheckIcon, CopyIcon } from "lucide-react"
import { AI, MCP_URL, OM } from "@workspace/shared"

import {
  LayerHeader,
  OpenItem,
  OpenList,
  OpenRow,
  Section,
} from "@/components/system"

import type { Nav } from "./screens"

export function Om({ nav }: { nav: Nav }) {
  return (
    <div className="pb-12">
      <LayerHeader question={OM.question} title={OM.title}>
        <p className="mt-3 text-reading">{OM.lead}</p>
        <p className="mt-2 text-footnote text-muted-foreground">{OM.note}</p>
      </LayerHeader>
      <Section title={OM.why.title}>
        {OM.why.paragraphs.map((t) => (
          <p key={t} className="mt-2 text-reading">
            {t}
          </p>
        ))}
      </Section>
      <Section title={OM.what.title}>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-callout marker:text-muted-foreground">
          {OM.what.points.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <p className="mt-3 text-footnote text-muted-foreground">{OM.source}</p>
      </Section>
      <Section title="Börja här">
        <OpenList>
          <OpenRow
            href="/"
            onOpen={() => nav.push({ kind: "hem", week: null })}
          >
            <span className="text-subhead">Se veckans beslut</span>
          </OpenRow>
          <OpenRow href="/sok" onOpen={() => nav.push({ kind: "sok" })}>
            <span className="text-subhead">Sök efter en fråga</span>
          </OpenRow>
        </OpenList>
        <OpenItem
          href="/ai"
          onOpen={() => nav.push({ kind: "ai" })}
          action="Så kopplar du Claude eller ChatGPT"
        >
          <p className="text-subhead text-muted-foreground">
            Fråga med egna ord i AI-appen du redan har.
          </p>
        </OpenItem>
      </Section>
    </div>
  )
}

/** Copies on a tap, and says so. */
function useCopy(text: string) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      return // not allowed here: the text can still be selected
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }
  return { copied, copy }
}

function Address() {
  const { copied, copy } = useCopy(MCP_URL)
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 border-y border-foreground py-3">
      <code className="min-w-0 flex-1 text-footnote select-all sm:text-callout">
        {/* On a phone it breaks after the scheme, not inside the name. */}
        https://
        <wbr />
        {MCP_URL.replace("https://", "")}
      </code>
      <button
        type="button"
        onClick={() => void copy()}
        className="flex min-h-11 items-center gap-1.5 bg-foreground px-4 text-subhead font-medium text-background"
      >
        {copied ? (
          <CheckIcon className="size-4" />
        ) : (
          <CopyIcon className="size-4" />
        )}
        <span aria-live="polite">{copied ? "Kopierad" : "Kopiera"}</span>
      </button>
    </div>
  )
}

function Question({ text }: { text: string }) {
  const { copied, copy } = useCopy(text)
  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="flex min-h-11 w-full items-center gap-3 border-b border-hairline py-2.5 text-left text-callout last:border-0"
    >
      <span className="min-w-0 flex-1">{text}</span>
      <span
        aria-live="polite"
        className="flex shrink-0 items-center gap-1 text-caption text-muted-foreground"
      >
        {copied ? (
          <CheckIcon className="size-4" />
        ) : (
          <CopyIcon className="size-4" />
        )}
        {copied ? "Kopierad" : "Kopiera"}
      </span>
    </button>
  )
}

export function Ai() {
  return (
    <div className="pb-12">
      <LayerHeader question={AI.question} title={AI.title}>
        <p className="mt-3 text-reading">{AI.lead}</p>
        <Address />
      </LayerHeader>
      {AI.apps.map((app) => (
        <Section key={app.name} title={app.name}>
          <a
            href={app.open.href}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center gap-1.5 text-subhead font-medium"
          >
            <span className="link">{app.open.label}</span>
            <ArrowUpRightIcon className="size-4" />
          </a>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-callout marker:text-muted-foreground">
            {app.steps.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          <p className="mt-3 text-footnote text-muted-foreground">{app.note}</p>
        </Section>
      ))}
      <Section title="Prova att fråga">
        {AI.questions.map((q) => (
          <Question key={q} text={q} />
        ))}
      </Section>
      <Section title="Bra att veta">
        <p className="mt-1 text-callout">{AI.safe}</p>
        <p className="mt-2 text-callout">{AI.other}</p>
      </Section>
    </div>
  )
}
