// The data files of the page: the folders are those of AREAS in src/data/areas.ts (areas.test.ts compares them), and three files serve the whole map.
export const FOLDERS = ["", "old-city/"];
export const DATA_FILES = [...FOLDERS.flatMap((folder) => ["base", "buildings", "lines", "areas", "edges", "street"].map((name) => folder + name)), "trees", "buses", "shelters"];
