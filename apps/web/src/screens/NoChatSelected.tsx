/** The empty right pane on wide screens, before a chat is opened. */
export function NoChatSelected() {
  return (
    <div className="hidden h-full place-items-center bg-wallpaper p-8 text-center md:grid">
      <div className="max-w-xs">
        <p className="font-semibold">Välj en chatt</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Varje debatt är en gruppchatt. Interpellationer är privata samtal med
          en minister.
        </p>
      </div>
    </div>
  )
}
