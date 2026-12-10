import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import {
  ChartColumnIcon,
  FileTextIcon,
  MessageCircleIcon,
  MessageCircleQuestionIcon,
  MicIcon,
} from "lucide-react"
import type { Story } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { queries } from "@/lib/queries"
import { formatShortDate } from "@/lib/riksdag"

const STORY_ICON: Record<Story["kind"], typeof MicIcon> = {
  vote: ChartColumnIcon,
  debate: MicIcon,
  ip: MessageCircleIcon,
  prop: FileTextIcon,
  fr: MessageCircleQuestionIcon,
}

/** "Idag i Riksdagen": one ring per thing that happened, like stories. */
export function StoriesBar() {
  const today = useQuery(queries.today())
  if (!today.data?.stories.length) return null
  return (
    <section aria-label="Idag i Riksdagen" className="pt-3">
      <h2 className="flex items-baseline px-4 text-[15px] font-semibold">
        <span className="flex-1">
          {today.data.date === new Date().toLocaleDateString("sv-SE")
            ? "Idag i Riksdagen"
            : "Senast i Riksdagen"}
        </span>
        <span className="text-xs font-normal text-muted-foreground">
          {formatShortDate(today.data.date)}
        </span>
      </h2>
      <ul className="flex gap-3 overflow-x-auto px-4 pt-2 pb-1 [scrollbar-width:none]">
        {today.data.stories.map((s, i) => {
          const Icon = STORY_ICON[s.kind]
          return (
            <li key={i}>
              <Link
                to="/idag"
                search={{ i }}
                className="flex w-[68px] flex-col items-center gap-1 text-center"
              >
                <span className="grid size-[62px] place-items-center rounded-full border-[2.5px] border-primary p-[2px]">
                  <span
                    className={cn(
                      "grid size-full place-items-center rounded-full text-white",
                      s.kind === "vote" ? "bg-[#8a6a1f]" : "bg-[#1f2933]"
                    )}
                  >
                    <Icon className="size-6" />
                  </span>
                </span>
                <span className="w-full truncate text-[11px] leading-tight">
                  {s.label}
                </span>
                <span className="w-full truncate text-[11px] leading-tight text-muted-foreground">
                  {s.kind === "vote" || s.kind === "debate"
                    ? s.detail
                    : `${s.count} ${s.count === 1 ? "ny" : "nya"}`}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
