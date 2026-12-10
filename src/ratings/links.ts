/**
 * The ratings data is keyed by MovieLens movie IDs, while movies.movieId is a TMDB ID. They can
 * only be joined through a MovieLens links file (movieId,imdbId,tmdbId) from the same release
 * as the ratings. This module parses that file and verifies it against both databases.
 */

export interface MovieLink {
  movieLensId: number;
  /** tt-prefixed, e.g. "tt0110912". */
  imdbId: string;
  tmdbId: number;
}

export function parseLinksCsv(text: string): MovieLink[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  const header = lines.shift()?.trim();
  if (header !== "movieId,imdbId,tmdbId") {
    throw new Error(`Links file must start with header "movieId,imdbId,tmdbId", got "${header ?? ""}"`);
  }
  const links: MovieLink[] = [];
  // A MovieLens ID must map to at most one film, or its ratings would be attributed to several.
  const lineByMovieLensId = new Map<number, number>();
  lines.forEach((line, i) => {
    const [ml, imdb, tmdb, ...rest] = line.split(",").map((s) => s.trim());
    if (rest.length || !ml || !/^\d+$/.test(ml) || (imdb && !/^\d+$/.test(imdb)) || (tmdb && !/^\d+$/.test(tmdb))) {
      throw new Error(`Links file line ${i + 2} is malformed: "${line}"`);
    }
    const firstLine = lineByMovieLensId.get(Number(ml));
    if (firstLine !== undefined) {
      throw new Error(`Links file lists MovieLens ID ${ml} more than once (lines ${firstLine} and ${i + 2})`);
    }
    lineByMovieLensId.set(Number(ml), i + 2);
    // Some MovieLens rows have no TMDB or IMDb id; they cannot be linked and are skipped.
    if (!imdb || !tmdb) return;
    links.push({ movieLensId: Number(ml), imdbId: `tt${imdb.padStart(7, "0")}`, tmdbId: Number(tmdb) });
  });
  return links;
}

export interface LinkVerification {
  /** Links whose IMDb ID agrees with the catalog entry for their TMDB ID. */
  verified: MovieLink[];
  /** Rated MovieLens IDs with no row in the links file: the file is from a different release. */
  unlinkedRatedIds: number[];
  /** Links whose IMDb ID disagrees with the catalog, or whose TMDB ID is not in the catalog. */
  rejected: MovieLink[];
  /** How many distinct rated MovieLens IDs ended up with a verified link vs. a rejected one. */
  coverage: RatingsCoverage;
}

export interface RatingsCoverage {
  ratedMovies: number;
  linked: number;
  rejected: number;
}

export function verifyLinks(
  links: MovieLink[],
  catalogImdbByTmdbId: ReadonlyMap<number, string | null>,
  ratedMovieLensIds: Iterable<number>,
): LinkVerification {
  const ratedIds = new Set(ratedMovieLensIds);
  const linkedIds = new Set(links.map((l) => l.movieLensId));
  const unlinkedRatedIds = [...ratedIds].filter((id) => !linkedIds.has(id));
  const verified: MovieLink[] = [];
  const rejected: MovieLink[] = [];
  for (const link of links) {
    (catalogImdbByTmdbId.get(link.tmdbId) === link.imdbId ? verified : rejected).push(link);
  }
  const countRated = (ls: MovieLink[]) => new Set(ls.filter((l) => ratedIds.has(l.movieLensId)).map((l) => l.movieLensId)).size;
  const coverage = { ratedMovies: ratedIds.size, linked: countRated(verified), rejected: countRated(rejected) };
  return { verified, unlinkedRatedIds, rejected, coverage };
}
