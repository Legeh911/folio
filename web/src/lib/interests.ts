// Topic list shared by onboarding, settings, profile and Discover.
// Book.category values use the same names so interests can match books and rooms.
export const INTERESTS = [
  "African Literature",
  "Fiction",
  "Technology",
  "Business",
  "Faith",
  "Personal Development",
  "History & Essays",
] as const;

export type Interest = (typeof INTERESTS)[number];
export const MIN_INTERESTS = 3;
