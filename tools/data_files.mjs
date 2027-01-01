// The data files of the page: the folders are those of AREAS in src/data/areas.ts (areas.test.ts compares them), and four files serve the whole map. Ages and immigrants are real numbers by area, downloaded on demand.
export const FOLDERS = ["", "old-city/"];
export const DATA_FILES = [...FOLDERS.flatMap((folder) => ["base", "buildings", "lines", "areas", "edges", "street", "ages", "immigrants"].map((name) => folder + name)), "trees", "buses", "shelters", "hills"];
