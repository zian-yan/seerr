import { type RTRating } from '@server/api/rating/rottentomatoes';

/**
 * The IMDb rating used to be proxied through Radarr. That integration was
 * removed, so the field stays in the payload shape for API compatibility but
 * is never populated - clients simply hide the IMDb badge.
 */
export interface IMDbRating {
  criticsScore: number;
  criticsScoreCount: number;
  url?: string;
}

export interface RatingResponse {
  rt?: RTRating;
  imdb?: IMDbRating;
}
