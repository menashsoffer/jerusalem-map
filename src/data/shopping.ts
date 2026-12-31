import type { Building } from "./cityData";

/** Streets known for their shops. A list made by hand, not a survey. */
export const SHOPPING_STREETS = new Set([
  "יפו", "בן יהודה", "המלך ג'ורג'", "המלך ג׳ורג׳", "אגריפס", "הלל", "שלומציון המלכה", "מחנה יהודה", "עץ חיים", "יואל משה סלומון",
  "מאה שערים", "מלכי ישראל", "שמאי", "יוסף ריבלין", "שטראוס", "קרן היסוד", "ממילא",
]);

export const hasShops = (building: Building): boolean => building.street !== null && SHOPPING_STREETS.has(building.street);
