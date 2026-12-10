import { Column, Entity, PrimaryColumn } from "typeorm";

@Entity({ name: "ratings", synchronize: false })
export class Rating {
  @PrimaryColumn({ type: "integer" })
  ratingId!: number;

  @Column({ type: "integer" })
  userId!: number;

  @Column({ type: "integer" })
  movieId!: number;

  @Column({ type: "real" })
  rating!: number;

  @Column({ type: "integer" })
  timestamp!: number;
}
