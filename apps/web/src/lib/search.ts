/** Search params shared by routes and screens (kept apart from the route tree to avoid import cycles). */
import { useSearch } from "@tanstack/react-router"
import { z } from "zod"
import { Riksmote, riksmoteFor } from "@workspace/shared"

export const CURRENT_RM = riksmoteFor(new Date())

export const RootSearch = z.object({ rm: Riksmote.optional().catch(undefined) })

export const PhoneTab = z.enum(["chats", "votes", "profile"])
export type PhoneTab = z.infer<typeof PhoneTab>
export const PhoneSearch = z.object({
  tab: PhoneTab.optional().catch(undefined),
})

/** The riksmöte the app is showing: `?rm=`, else the current one. */
export const useRiksmote = () =>
  useSearch({ strict: false, select: (s) => s.rm ?? CURRENT_RM })

export const usePhoneTab = (): PhoneTab =>
  useSearch({ strict: false, select: (s) => s.tab ?? "chats" })

/** The home list: `?kind=` filters it to cases or questions. */
export const FeedKind = z.enum(["arenden", "fragor"])
export type FeedKind = z.infer<typeof FeedKind>
export const HomeSearch = z.object({
  kind: FeedKind.optional().catch(undefined),
})

/** Which story "Idag i Riksdagen" shows, from 0. */
export const StorySearch = z.object({
  i: z.coerce.number().int().min(0).optional().catch(undefined),
})

/** Partierna: `?utskott=KU` narrows the agreement to one committee's votes. */
export const PartiesSearch = z.object({
  utskott: z.string().optional().catch(undefined),
})
