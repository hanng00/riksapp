/**
 * Raw zips in R2: one dated copy per change, so any load can be replayed.
 * A file that changes daily would grow without end, so only the newest
 * copies are kept; one that stopped changing keeps its last copy for good.
 */

/** How many copies of each file to keep: a week of daily rebuilds. */
export const RAW_KEEP = 7

type RawFile = { dataset: string; file: string }

/** Every copy of one file starts with this. */
export const rawPrefix = (f: RawFile) => `raw/${f.dataset}/${f.file}@`

/** `raw/votering/votering-202425.json.zip@20261103T065229.zip` */
export const rawKey = (f: RawFile & { updated: string }) =>
  `${rawPrefix(f)}${f.updated.replace(/-|:/g, "").replace(" ", "T")}.zip`

/** The copies to delete: all but the `keep` newest. Keys sort by date. */
export const staleCopies = (keys: string[], keep = RAW_KEEP): string[] =>
  keys.toSorted().reverse().slice(keep)
