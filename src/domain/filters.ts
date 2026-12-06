export type Filters = {
  favorites: boolean;
  recent: boolean;
  unsynced: boolean;
};

// What the filters look at in a song.
export type Facts = { favorite: boolean; recent: boolean; unsynced: boolean };

export const NO_FILTERS: Filters = {
  favorites: false,
  recent: false,
  unsynced: false,
};

export const filtering = (filters: Filters) =>
  filters.favorites || filters.recent || filters.unsynced;

// A song passes every filter set.
export const passes = (facts: Facts, filters: Filters) =>
  (!filters.favorites || facts.favorite) &&
  (!filters.recent || facts.recent) &&
  (!filters.unsynced || facts.unsynced);
