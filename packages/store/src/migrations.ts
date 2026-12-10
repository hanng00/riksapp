/**
 * The D1 schema, as numbered migrations. `migrate()` applies the missing
 * ones in order and records them in `d1_migrations`, the table Cloudflare's
 * own `d1 migrations apply` uses, so either can run them.
 *
 * Never edit a migration that has shipped: add the next one.
 */

export type Migration = { name: string; sql: string[] }

const MODEL: Migration = {
  name: "0001_model.sql",
  sql: [
    `CREATE TABLE dokument (
      dok_id TEXT PRIMARY KEY, rm TEXT NOT NULL, doktyp TEXT NOT NULL,
      beteckning TEXT NOT NULL, organ TEXT NOT NULL, titel TEXT NOT NULL,
      subtitel TEXT NOT NULL, mottagare TEXT NOT NULL, datum TEXT NOT NULL,
      status TEXT NOT NULL, text TEXT)`,
    `CREATE INDEX dokument_typ_rm ON dokument (doktyp, rm, beteckning)`,
    `CREATE TABLE dok_aktivitet (
      dok_id TEXT NOT NULL, ordning INTEGER NOT NULL, kod TEXT NOT NULL,
      namn TEXT NOT NULL, datum TEXT NOT NULL, PRIMARY KEY (dok_id, ordning))`,
    `CREATE TABLE dok_uppgift (
      dok_id TEXT NOT NULL, kod TEXT NOT NULL, text TEXT NOT NULL,
      PRIMARY KEY (dok_id, kod))`,
    `CREATE TABLE dok_intressent (
      dok_id TEXT NOT NULL, ordning INTEGER NOT NULL, roll TEXT NOT NULL,
      intressent_id TEXT NOT NULL, namn TEXT NOT NULL, partibet TEXT NOT NULL,
      PRIMARY KEY (dok_id, ordning))`,
    `CREATE INDEX dok_intressent_person ON dok_intressent (intressent_id, roll)`,
    `CREATE TABLE dok_referens (
      dok_id TEXT NOT NULL, ordning INTEGER NOT NULL, referenstyp TEXT NOT NULL,
      ref_dok_id TEXT NOT NULL, ref_dok_typ TEXT NOT NULL, ref_dok_rm TEXT NOT NULL,
      ref_dok_bet TEXT NOT NULL, ref_dok_titel TEXT NOT NULL,
      ref_dok_subtitel TEXT NOT NULL, PRIMARY KEY (dok_id, ordning))`,
    `CREATE INDEX dok_referens_target ON dok_referens (ref_dok_id, referenstyp)`,
    `CREATE TABLE dok_forslag (
      dok_id TEXT NOT NULL, nummer TEXT NOT NULL, lydelse TEXT NOT NULL,
      PRIMARY KEY (dok_id, nummer))`,
    `CREATE TABLE utskottsforslag (
      dok_id TEXT NOT NULL, punkt TEXT NOT NULL, rubrik TEXT NOT NULL,
      forslag TEXT NOT NULL, beslutstyp TEXT NOT NULL,
      motforslag_nummer TEXT NOT NULL, motforslag_partier TEXT NOT NULL,
      votering_id TEXT, vinnare TEXT NOT NULL,
      PRIMARY KEY (dok_id, punkt))`,
    `CREATE TABLE motforslag (
      dok_id TEXT NOT NULL, nummer TEXT NOT NULL, typ TEXT NOT NULL,
      partier TEXT NOT NULL, punkt TEXT NOT NULL, PRIMARY KEY (dok_id, nummer))`,
    `CREATE TABLE votering (
      votering_id TEXT PRIMARY KEY, rm TEXT NOT NULL, beteckning TEXT NOT NULL,
      punkt TEXT NOT NULL, avser TEXT NOT NULL, datum TEXT)`,
    `CREATE INDEX votering_point ON votering (rm, beteckning, punkt)`,
    `CREATE TABLE rost (
      votering_id TEXT NOT NULL, intressent_id TEXT NOT NULL, namn TEXT NOT NULL,
      parti TEXT NOT NULL, valkrets TEXT NOT NULL, rost TEXT NOT NULL,
      PRIMARY KEY (votering_id, intressent_id))`,
    `CREATE INDEX rost_person ON rost (intressent_id)`,
    `CREATE TABLE person (
      intressent_id TEXT PRIMARY KEY, tilltalsnamn TEXT NOT NULL,
      efternamn TEXT NOT NULL, parti TEXT NOT NULL, valkrets TEXT NOT NULL,
      status TEXT NOT NULL, fodd_ar TEXT NOT NULL, kon TEXT NOT NULL)`,
    // Which source files the model holds, and when Riksdagen built them.
    `CREATE TABLE source_file (
      file TEXT PRIMARY KEY, dataset TEXT NOT NULL, rm TEXT NOT NULL,
      updated TEXT NOT NULL, raw_key TEXT NOT NULL, rows INTEGER NOT NULL,
      rejected TEXT NOT NULL, loaded_at TEXT NOT NULL)`,
  ],
}

const FACTS: Migration = {
  name: "0002_facts.sql",
  sql: [
    `CREATE TABLE vote_fact (
      votering_id TEXT PRIMARY KEY, ja INTEGER NOT NULL, nej INTEGER NOT NULL,
      avstar INTEGER NOT NULL, franvarande INTEGER NOT NULL,
      margin INTEGER NOT NULL, absent_could_change INTEGER NOT NULL)`,
    `CREATE TABLE party_vote (
      votering_id TEXT NOT NULL, parti TEXT NOT NULL, ja INTEGER NOT NULL,
      nej INTEGER NOT NULL, avstar INTEGER NOT NULL,
      franvarande INTEGER NOT NULL, line TEXT,
      PRIMARY KEY (votering_id, parti))`,
    `CREATE TABLE deviation (
      votering_id TEXT NOT NULL, intressent_id TEXT NOT NULL,
      parti TEXT NOT NULL, rost TEXT NOT NULL, line TEXT NOT NULL,
      PRIMARY KEY (votering_id, intressent_id))`,
    `CREATE INDEX deviation_person ON deviation (intressent_id)`,
  ],
}

/**
 * Search: a projection of `dokument` with an FTS5 trigram index over it.
 * Trigram, not words: Swedish glues words together, and a search for
 * "försäljning" has to find "gårdsförsäljning".
 */
const SEARCH: Migration = {
  name: "0003_search.sql",
  sql: [
    `CREATE TABLE docs (
      id TEXT PRIMARY KEY, rm TEXT NOT NULL, kind TEXT NOT NULL,
      title TEXT NOT NULL, preview TEXT NOT NULL, summary TEXT NOT NULL,
      people TEXT NOT NULL, date TEXT NOT NULL, done TEXT,
      from_id TEXT, from_name TEXT, to_id TEXT, to_name TEXT)`,
    `CREATE INDEX docs_kind_date ON docs (kind, date)`,
    `CREATE INDEX docs_pair ON docs (from_id, to_id)`,
    `CREATE VIRTUAL TABLE docs_fts USING fts5(
      title, preview, summary, people, content='docs', tokenize='trigram')`,
    `CREATE TRIGGER docs_ai AFTER INSERT ON docs BEGIN
      INSERT INTO docs_fts (rowid, title, preview, summary, people)
      VALUES (new.rowid, new.title, new.preview, new.summary, new.people); END`,
    `CREATE TRIGGER docs_ad AFTER DELETE ON docs BEGIN
      INSERT INTO docs_fts (docs_fts, rowid, title, preview, summary, people)
      VALUES ('delete', old.rowid, old.title, old.preview, old.summary, old.people); END`,
    `CREATE TRIGGER docs_au AFTER UPDATE ON docs BEGIN
      INSERT INTO docs_fts (docs_fts, rowid, title, preview, summary, people)
      VALUES ('delete', old.rowid, old.title, old.preview, old.summary, old.people);
      INSERT INTO docs_fts (rowid, title, preview, summary, people)
      VALUES (new.rowid, new.title, new.preview, new.summary, new.people); END`,
  ],
}

export const MIGRATIONS: Migration[] = [MODEL, FACTS, SEARCH]
