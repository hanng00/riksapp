import type { ReactNode } from "react"

/**
 * The app is a phone. On a wide screen it stands in a frame next to a short
 * note on what you are looking at; on a phone it simply is the screen.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh items-start justify-center gap-10 sm:px-4 sm:py-6">
      <aside className="sticky top-6 hidden w-80 pt-2 lg:block">
        <p className="text-[13px] text-muted-foreground">
          Riksdagen, som en telefon
        </p>
        <h1 className="mt-2 mb-3 text-[40px] leading-[1.05] font-bold tracking-tight">
          RiksApp
        </h1>
        <p className="text-muted-foreground">
          Logga in som en riksdagsledamot och läs deras år som chattar. Debatter
          är gruppchattar, interpellationer är samtal med en minister och
          voteringar är reaktioner.
        </p>
        <p className="mt-4 text-[13px] text-muted-foreground">
          Allt är ordagrant från riksdagens öppna data. Det är inte någons
          riktiga telefon.
        </p>
      </aside>
      <main className="relative flex h-svh w-full flex-col overflow-hidden bg-card sm:h-[min(900px,calc(100svh-48px))] sm:w-[430px] sm:rounded-[44px] sm:shadow-[0_0_0_10px_var(--bezel),0_30px_60px_rgb(0_0_0/0.25)]">
        {children}
      </main>
    </div>
  )
}
