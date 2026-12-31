/** The pictures of shops, in the order in which shopPaint.ts paints them. */
export const SHOP_KINDS = ["clothes", "shoes", "books", "cafe", "bakery", "grocery", "jewellery", "gifts", "pharmacy", "barber", "home", "flowers", "hall"] as const;
export type ShopKind = (typeof SHOP_KINDS)[number];

/** What signs say: the trade, never the name of a business. The shops themselves are invented. */
const WORDS: Record<Exclude<ShopKind, "hall">, readonly string[]> = {
  clothes: ["בגדים", "אופנה", "אופנת נשים", "חליפות", "כובעים"],
  shoes: ["נעליים", "תיקים ונעליים", "סנדלים"],
  books: ["ספרים", "ספרי קודש", "חנות ספרים"],
  cafe: ["קפה", "בית קפה", "מסעדה", "פיצה", "פלאפל", "חומוס", "שווארמה", "גלידה"],
  bakery: ["מאפייה", "לחם טרי", "עוגות"],
  grocery: ["מכולת", "ירקות ופירות", "פיצוחים", "תבלינים", "יין ומשקאות"],
  jewellery: ["תכשיטים", "שעונים", "אופטיקה"],
  gifts: ["יודאיקה", "מתנות", "מזכרות", "תשמישי קדושה"],
  pharmacy: ["בית מרקחת", "קוסמטיקה", "טבע ובריאות"],
  barber: ["מספרה", "עיצוב שיער"],
  home: ["כלי בית", "חשמל ותאורה", "סלולר", "צעצועים", "כלי כתיבה"],
  flowers: ["פרחים", "פרחים ומתנות"],
};

export interface Sign { kind: ShopKind; text: string }
/** One row of the sign picture for each entry. The first word of every kind comes twice, in two styles. */
export const SIGNS: readonly Sign[] = (Object.entries(WORDS) as [ShopKind, readonly string[]][])
  .flatMap(([kind, words]) => [...words, words[0]].map((text) => ({ kind, text })));

type Mix = readonly (readonly [kind: ShopKind, share: number])[];
const CENTRE: Mix = [["clothes", 17], ["shoes", 9], ["books", 7], ["cafe", 24], ["bakery", 7], ["grocery", 7], ["jewellery", 9], ["gifts", 9], ["pharmacy", 5], ["barber", 3], ["home", 8], ["flowers", 2]];
const MARKET: Mix = [["grocery", 40], ["bakery", 16], ["cafe", 24], ["home", 9], ["gifts", 4], ["flowers", 3], ["barber", 4]];
const MEA_SHEARIM: Mix = [["books", 24], ["gifts", 20], ["grocery", 17], ["bakery", 12], ["home", 15], ["shoes", 6], ["jewellery", 6]];
const MIXES: Record<string, Mix> = { "אגריפס": MARKET, "מחנה יהודה": MARKET, "עץ חיים": MARKET, "מאה שערים": MEA_SHEARIM, "מלכי ישראל": MEA_SHEARIM };

/** Which trades are common in a street. A guess about its character, not a survey. */
export function shopKindFor(street: string, luck: number): ShopKind {
  const mix = MIXES[street] ?? CENTRE;
  let left = luck * mix.reduce((sum, [, share]) => sum + share, 0);
  for (const [kind, share] of mix) {
    left -= share;
    if (left < 0) return kind;
  }
  return mix[0][0];
}
