/** YYYY-MM-DD in Stockholm, the Riksdag's clock. */
export const stockholmDay = (d = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(d)
