import { describe, expect, it } from "vitest";
import { parseLinksCsv, verifyLinks } from "../../src/ratings/links.js";

describe("parseLinksCsv", () => {
  it("parses MovieLens links and pads IMDb IDs", () => {
    expect(parseLinksCsv("movieId,imdbId,tmdbId\r\n296,110912,680\n")).toEqual([
      { movieLensId: 296, imdbId: "tt0110912", tmdbId: 680 },
    ]);
  });
  it("skips rows without a TMDB or IMDb ID", () => {
    expect(parseLinksCsv("movieId,imdbId,tmdbId\n2,0113497,\n3,,5\n")).toEqual([]);
  });
  it("rejects a wrong header", () => {
    expect(() => parseLinksCsv("id,tmdb\n1,2\n")).toThrow(/header/);
  });
  it("rejects a MovieLens ID listed twice, even with different targets", () => {
    expect(() => parseLinksCsv("movieId,imdbId,tmdbId\n296,0110912,680\n1,0114709,862\n296,0181852,296\n")).toThrow(
      /MovieLens ID 296 more than once \(lines 2 and 4\)/,
    );
  });
  it("rejects a duplicate MovieLens ID even when one row has no TMDB ID", () => {
    expect(() => parseLinksCsv("movieId,imdbId,tmdbId\n2,0113497,\n2,0113497,8844\n")).toThrow(/more than once/);
  });
  it("rejects malformed rows with their line number", () => {
    expect(() => parseLinksCsv("movieId,imdbId,tmdbId\n1,2,3\nx,2,3\n")).toThrow(/line 3/);
  });
});

describe("verifyLinks", () => {
  const catalog = new Map<number, string | null>([
    [680, "tt0110912"],
    [278, "tt0111161"],
  ]);
  it("splits verified, rejected and unlinked", () => {
    const result = verifyLinks(
      [
        { movieLensId: 296, imdbId: "tt0110912", tmdbId: 680 },
        { movieLensId: 318, imdbId: "tt9999999", tmdbId: 278 },
        { movieLensId: 5, imdbId: "tt0000005", tmdbId: 999 },
      ],
      catalog,
      [296, 318, 593],
    );
    expect(result.verified.map((l) => l.movieLensId)).toEqual([296]);
    expect(result.rejected.map((l) => l.movieLensId)).toEqual([318, 5]);
    expect(result.unlinkedRatedIds).toEqual([593]);
    // Coverage counts rated IDs only: 5 is rejected but unrated.
    expect(result.coverage).toEqual({ ratedMovies: 3, linked: 1, rejected: 1 });
  });
});
