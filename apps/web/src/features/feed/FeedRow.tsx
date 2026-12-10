import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { FileTextIcon, GavelIcon } from "lucide-react"
import type { FeedItem } from "@workspace/shared"

import { Face } from "@/components/Face"
import { formatShortDate, lastName } from "@/lib/riksdag"

const today = () => new Date().toLocaleDateString("sv-SE")

const KIND_LABEL: Record<FeedItem["kind"], string> = {
  bet: "Ärende",
  prop: "Proposition",
  ip: "Interpellation",
  fr: "Skriftlig fråga",
}

/** «hit» → <mark>hit</mark>, for a search snippet. */
function Snippet({ text }: { text: string }) {
  return text.split(/(«[^»]*»)/).map((part, i) =>
    part.startsWith("«") ? (
      <mark key={i} className="rounded-sm bg-highlight px-0.5 text-foreground">
        {part.slice(1, -1)}
      </mark>
    ) : (
      part
    )
  )
}

/** One ärende or question in a list, as a chat row. */
export function FeedRow({ item }: { item: FeedItem }) {
  const dm = item.kind === "ip" || item.kind === "fr"
  const done = item.done && item.done <= today() ? item.done : null
  const when = done ?? item.date
  const [asker, minister] = [item.from ?? "", item.to ?? ""]
  const partyOf = (s: string) => s.match(/\(([^)]+)\)$/)?.[1] ?? ""
  const nameOf = (s: string) => s.replace(/\s*\([^)]*\)$/, "")

  const title = dm
    ? `${lastName(nameOf(asker))} → ${minister ? lastName(nameOf(minister)) : "minister"}`
    : item.kind === "bet"
      ? item.preview
      : item.title
  const status = dm
    ? done
      ? `Besvarad · ${item.title}`
      : item.title
    : item.kind === "bet"
      ? `${done ? "Beslutat" : "Inte beslutat än"} · ${item.title}`
      : "Från regeringen"

  return (
    <Link
      to={dm ? "/dm/$dokId" : "/arende/$dokId"}
      params={{ dokId: item.id }}
      className="press flex min-h-[72px] items-center gap-3 px-4 py-2.5 hover:bg-muted data-[status=active]:bg-muted"
    >
      {dm ? (
        <span className="relative block size-[52px] shrink-0">
          <Face
            name={nameOf(asker)}
            partyCode={partyOf(asker)}
            className="absolute top-0 left-0 size-[34px] border-2 border-card text-xs"
          />
          <Face
            name={nameOf(minister) || "?"}
            partyCode={partyOf(minister)}
            className="absolute right-0 bottom-0 size-[34px] border-2 border-card text-xs"
          />
        </span>
      ) : (
        <span className="grid size-[52px] shrink-0 place-items-center rounded-full bg-[#6b4fbb] text-white">
          {item.kind === "bet" ? (
            <GavelIcon className="size-6" />
          ) : (
            <FileTextIcon className="size-6" />
          )}
        </span>
      )}
      <span className="-mb-2.5 min-w-0 flex-1 self-stretch border-b pb-2.5">
        <span className="flex items-baseline gap-2">
          <span className="flex-1 truncate text-[15px] font-semibold">
            {title}
          </span>
          <time
            dateTime={when}
            className="shrink-0 text-[13px] text-muted-foreground"
          >
            {formatShortDate(when)}
          </time>
        </span>
        <span className="line-clamp-2 text-sm text-muted-foreground">
          <Pill>{KIND_LABEL[item.kind]}</Pill>
          {item.snippet ? <Snippet text={item.snippet} /> : status}
        </span>
      </span>
    </Link>
  )
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="mr-1.5 inline-block rounded bg-muted px-1.5 text-[11px] leading-[18px] font-semibold">
      {children}
    </span>
  )
}
