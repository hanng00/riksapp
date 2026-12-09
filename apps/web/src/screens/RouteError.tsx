import { Link, type ErrorComponentProps } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"

/** A screen failed to load: say why and offer a way out. */
export function RouteError({ error, reset }: ErrorComponentProps) {
  return (
    <div
      role="alert"
      className="grid h-full place-items-center p-6 text-center"
    >
      <div className="flex max-w-sm flex-col items-center gap-3">
        <h1 className="text-xl font-semibold">Det gick inte att öppna</h1>
        <p className="text-muted-foreground">
          {error instanceof Error ? error.message : "Något gick fel."}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={reset}>
            Försök igen
          </Button>
          <Button asChild>
            <Link to="/">Till startsidan</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
