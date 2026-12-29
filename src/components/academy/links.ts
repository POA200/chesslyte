import type { AcademyTrack } from "@/modules/academy/curriculum";

export function academyTrackBase(track: AcademyTrack): string {
  return track === "middlegame" ? "/learn/middlegame" : "/learn/endgames";
}

export function academyPracticeHref(
  track: AcademyTrack,
  slug: string,
): string {
  const base = academyTrackBase(track);
  return track === "middlegame" ? `${base}/${slug}/exercise` : `${base}/${slug}/practice`;
}
