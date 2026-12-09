/** Riksdag words, explained in one sentence each, for tap-to-explain. */
export const GLOSSARY = {
  proposition:
    "Ett lagförslag eller annat förslag från regeringen till riksdagen.",
  motion:
    "Ett förslag från en eller flera ledamöter. En följdmotion svarar på en proposition.",
  betänkande:
    "Utskottets genomgång av förslagen och dess eget förslag till beslut, som kammaren sedan röstar om.",
  utskott:
    "En grupp ledamöter från alla partier som förbereder besluten inom ett område, till exempel socialutskottet.",
  reservation:
    "Ett eget förslag från de partier i utskottet som vill något annat än utskottets majoritet. Det kan vinna i omröstningen.",
  "utskottets förslag":
    "Det beslut som majoriteten i utskottet föreslår. Ja i omröstningen betyder ja till det.",
  punkt:
    "Ett betänkande delas upp i punkter som kammaren tar ställning till en i taget.",
  "förberedande votering":
    "Finns det flera reservationer på en punkt röstar kammaren först om vilken av dem som får möta utskottets förslag.",
  anförande:
    "Ett inlägg i en debatt i kammaren. De är numrerade i protokollet.",
  replik:
    "Ett kort svar direkt på någon annans anförande, högst två per person och anförande.",
  interpellation:
    "En fråga från en ledamot till en minister, som ministern svarar på i en debatt i kammaren.",
  "skriftlig fråga":
    "En fråga från en ledamot till en minister, som ministern svarar på skriftligt inom ungefär en vecka.",
  acklamation:
    "Beslut utan omröstning: talmannen frågar och kammaren svarar ja i kör.",
  avstår: "Ledamoten var på plats och tryckte på avstå-knappen.",
} as const

export type GlossaryWord = keyof typeof GLOSSARY
