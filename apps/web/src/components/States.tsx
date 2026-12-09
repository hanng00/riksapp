import type { ReactNode } from "react"
import { Button } from "@workspace/ui/components/button"

/** What went wrong and the one thing to do about it. */
export function ErrorState({
  error,
  onRetry,
}: {
  error: Error
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 px-6 py-12 text-center"
    >
      <p className="max-w-xs text-sm text-muted-foreground">{error.message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Försök igen
        </Button>
      )}
    </div>
  )
}

export function EmptyState({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-6 py-12 text-center">
      <p className="font-semibold">{title}</p>
      {children && (
        <p className="max-w-xs text-sm text-muted-foreground">{children}</p>
      )}
    </div>
  )
}
