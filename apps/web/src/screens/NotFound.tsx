import { Link } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"

export function NotFound() {
  return (
    <main className="grid min-h-svh place-items-center p-6 text-center">
      <div className="flex flex-col items-center gap-3">
        <h1 className="text-xl font-semibold">Den här sidan finns inte</h1>
        <p className="text-muted-foreground">
          Länken kan vara fel eller gammal.
        </p>
        <Button asChild>
          <Link to="/">Välj en ledamot</Link>
        </Button>
      </div>
    </main>
  )
}
