/**
 * How a member voted, as Riksdagen writes it. Both the model's rows and the
 * vote rules use it, so it sits below them both.
 */
import { z } from "zod"

export const VoteChoice = z.enum(["Ja", "Nej", "Avstår", "Frånvarande"])
export type VoteChoice = z.infer<typeof VoteChoice>
