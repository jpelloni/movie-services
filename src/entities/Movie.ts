import { Column, Entity, PrimaryColumn } from "typeorm";
import {
  type NamedRef,
  namedRefsTransformer,
  nullableNumberTransformer,
  nullableStringTransformer,
} from "./transformers.js";

// Column types are declared explicitly so the mapping does not depend on emitted decorator metadata.
@Entity({ name: "movies", synchronize: false })
export class Movie {
  @PrimaryColumn({ type: "integer" })
  movieId!: number;

  // 17 source rows have a blank imdbId.
  @Column({ type: "text", transformer: nullableStringTransformer })
  imdbId!: string | null;

  @Column({ type: "text" })
  title!: string;

  @Column({ type: "text", nullable: true, transformer: nullableStringTransformer })
  overview!: string | null;

  @Column({ type: "text", nullable: true, transformer: namedRefsTransformer })
  productionCompanies!: NamedRef[];

  @Column({ type: "text", nullable: true, transformer: nullableStringTransformer })
  releaseDate!: string | null;

  @Column({ type: "integer", nullable: true, transformer: nullableNumberTransformer })
  budget!: number | null;

  @Column({ type: "integer", nullable: true, transformer: nullableNumberTransformer })
  revenue!: number | null;

  @Column({ type: "real", nullable: true, transformer: nullableNumberTransformer })
  runtime!: number | null;

  @Column({ type: "text", nullable: true, transformer: nullableStringTransformer })
  language!: string | null;

  @Column({ type: "text", nullable: true, transformer: namedRefsTransformer })
  genres!: NamedRef[];

  @Column({ type: "text", nullable: true, transformer: nullableStringTransformer })
  status!: string | null;
}
