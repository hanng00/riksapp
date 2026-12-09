import { useNavigate } from "@tanstack/react-router"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"

import { CURRENT_RM, useRiksmote } from "@/lib/search"

const YEARS = Array.from({ length: 6 }, (_, i) => {
  const start = Number(CURRENT_RM.slice(0, 4)) - i
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}`
})

/** Which parliamentary year the phone shows. */
export function RiksmoteSelect() {
  const rm = useRiksmote()
  const navigate = useNavigate()
  return (
    <Select
      value={rm}
      onValueChange={(next) =>
        navigate({
          to: ".",
          search: (s) => ({ ...s, rm: next === CURRENT_RM ? undefined : next }),
        })
      }
    >
      <SelectTrigger
        size="sm"
        aria-label="Riksmöte"
        className="w-auto gap-1 border-none bg-transparent shadow-none"
      >
        <SelectValue>{rm}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        {YEARS.map((y) => (
          <SelectItem key={y} value={y}>
            Riksmöte {y}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
