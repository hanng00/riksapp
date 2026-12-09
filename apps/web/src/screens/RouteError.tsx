import { Link, type ErrorComponentProps } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"

/** A screen failed to load: say why and offer a way out. */
export function RouteError({ error, reset }: ErrorComponentProps) {
  return (
    <main
      role="alert"
      className="grid min-h-svh place-items-center p-6 text-center"
    >
      <div className="flex max-w-sm flex-col items-center gap-3">
        <h1 className="text-xl font-semibold">Telefonen gick inte att öppna</h1>
        <p className="text-muted-foreground">
          {error instanceof Error ? error.message : "Något gick fel."}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={reset}>
            Försök igen
          </Button>
          <Button asChild>
            <Link to="/">Välj en annan ledamot</Link>
          </Button>
        </div>
      </div>
    </main>
  )
}
