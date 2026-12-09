import { Skeleton } from "@workspace/ui/components/skeleton"

/** Placeholder rows shaped like the list that is loading. */
export function ListSkeleton({
  rows = 8,
  avatar = true,
}: {
  rows?: number
  avatar?: boolean
}) {
  return (
    <div aria-busy className="flex flex-col">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          {avatar && <Skeleton className="size-10 rounded-full" />}
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  )
}
