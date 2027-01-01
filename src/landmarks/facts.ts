import type { CentreName } from "../oldcity/cityCentre";
import type { GateName } from "./oldCity";

export type LandmarkName = "ymca" | "kingDavid" | "citadel" | "cityWall" | "market" | "holyTrinity" | "knesset" | "greatSynagogue" | "westernWall" | "templeMount" | "domeOfTheRock" | "alAqsa" | "holySepulchre" | "redeemer" | "hurva" | "bethesda" | CentreName | GateName;
export interface Fact { label: string; value: string; source: string }
export interface LandmarkFacts {
  title: string;
  /** Public facts about the real place. Never mixed with the demo figures of the card. */
  facts: readonly Fact[];
  /** What in the drawing is not measured. */
  estimated: string;
}

const WIKI = "ויקיפדיה באנגלית", PHOTO = "מדידה בתצלום", YMCA_SITE = "אתר ימק״א", PARISH = "אתר הקהילה", HIMETOP = "Himetop", CENTER_SITE = "אתר נוטרדאם";

/** Holy places, the City Hall and a ministry show public facts only. Invented debts and complaints have no place beside them, not even as a demonstration. */
export const FACTS_ONLY: ReadonlySet<LandmarkName> = new Set<LandmarkName>(["westernWall", "templeMount", "domeOfTheRock", "alAqsa", "holySepulchre", "redeemer", "hurva", "bethesda", "ethiopian", "italianHospital", "notreDame", "cityHall"]);

/** Sources with addresses are in docs/landmarks.md. */
export const LANDMARKS: Record<LandmarkName, LandmarkFacts> = {
  ymca: {
    title: "ימק״א ירושלים",
    facts: [
      { label: "נחנך", value: "18 באפריל 1933", source: YMCA_SITE },
      { label: "אדריכל", value: "ארתור לומיס הרמון", source: YMCA_SITE },
      { label: "גובה המגדל", value: "46 מ׳ (152 רגל)", source: YMCA_SITE },
      { label: "בחצר", value: "12 ברושים ו־40 עמודים", source: YMCA_SITE },
    ],
    estimated: "גובה האולמות והחלונות נמדד בתצלום משנת 1933. האגף האחורי והגגות הם הערכה.",
  },
  kingDavid: {
    title: "מלון המלך דוד",
    facts: [
      { label: "נפתח", value: "1931", source: WIKI },
      { label: "אדריכל", value: "אמיל פוגט", source: WIKI },
      { label: "חומר", value: "אבן גיר ורודה מקומית", source: WIKI },
      { label: "גובה מצד הגן", value: "כ־34 מ׳", source: PHOTO },
    ],
    estimated: "החזית לרחוב נמדדה בתצלומים. חזית הגן, המרפסת והגג הם הערכה.",
  },
  citadel: {
    title: "מגדל דוד",
    facts: [
      { label: "הצריח", value: "נבנה בין 1635 ל־1655", source: WIKI },
      { label: "המגדל הגדול", value: "16 נדבכים מימי הורדוס", source: WIKI },
    ],
    estimated: "קו המתאר ממופה. גובה המגדלים והצריח הוא הערכה לפי תצלומים.",
  },
  market: {
    title: "שוק מחנה יהודה",
    facts: [
      { label: "השכונה", value: "נוסדה ב־1887", source: WIKI },
      { label: "הקירוי הראשון", value: "סוף שנות ה־20, בתקופת המנדט", source: WIKI },
      { label: "השוק העיראקי", value: "1931", source: WIKI },
      { label: "סוחרים", value: "יותר מ־250", source: WIKI },
    ],
    estimated: "קו השוק ותוואי הסמטאות ממופים. החנויות, הגבהים, הדוכנים והשלטים מומצאים לפי תצלומים.",
  },
  holyTrinity: {
    title: "כנסיית השילוש הקדוש",
    facts: [
      { label: "נבנתה", value: "1860 עד 1872", source: WIKI },
      { label: "אדריכל", value: "מרטין אפינגר", source: WIKI },
      { label: "כיפות וצריחים", value: "8, עם צלב על כל אחד", source: WIKI },
      { label: "גובה עד ראש הצלב", value: "כ־27 מ׳", source: PHOTO },
    ],
    estimated: "קו המתאר ממופה. החזית המערבית והפתח בה הם הערכה.",
  },
  knesset: {
    title: "משכן הכנסת",
    facts: [
      { label: "נבנה", value: "1958 עד 1966", source: WIKI },
      { label: "נחנך", value: "30 באוגוסט 1966", source: WIKI },
      { label: "אדריכל", value: "אוסיפ קלרווין", source: WIKI },
      { label: "עמודים בחזית", value: "10", source: PHOTO },
      { label: "גובה מהרחבה", value: "כ־11.5 מ׳", source: PHOTO },
    ],
    estimated: "קו הגג ממופה. החזיתות האחרות, האגף הדרומי והמבנים על הגג הם הערכה.",
  },
  greatSynagogue: {
    title: "בית הכנסת הגדול",
    facts: [
      { label: "נחנך", value: "ט״ו באב תשמ״ב, 1982", source: WIKI },
      { label: "אדריכל", value: "אלכסנדר פרידמן", source: WIKI },
      { label: "מקומות", value: "850 לגברים ו־550 לנשים", source: WIKI },
      { label: "גובה עד ראש הלוחות", value: "כ־29 מ׳", source: PHOTO },
    ],
    estimated: "קו המתאר ממופה. החזית נמדדה בתצלומים. הצדדים והאחור הם הערכה.",
  },
  westernWall: {
    title: "הכותל המערבי",
    facts: [
      { label: "החלק הגלוי ברחבה", value: "57 מ׳ אורך, כ־19 מ׳ גובה", source: WIKI },
      { label: "נדבכים מעל הרחבה", value: "28 מתוך 45", source: WIKI },
      { label: "אבנים מימי הורדוס", value: "7 הנדבכים התחתונים", source: WIKI },
      { label: "אורך הקיר כולו", value: "488 מ׳", source: WIKI },
    ],
    estimated: "קו הכותל ממופה, ומספר הנדבכים אמיתי. גובה כל נדבך, חלוקת האבנים, המחיצה וגשר המוגרבים הם הערכה.",
  },
  templeMount: {
    title: "הר הבית / אל־חרם א־שריף",
    facts: [
      { label: "ארבעה צריחים", value: "הגבוה בצפון־מערב, 38.5 מ׳", source: WIKI },
    ],
    estimated: "החומה, הרמה העליונה, המדרגות והקשתות ממופות. הגבהים ומקום הצריחים הם הערכה.",
  },
  domeOfTheRock: {
    title: "כיפת הסלע",
    facts: [
      { label: "נבנתה", value: "בסוף המאה ה־7, הושלמה ב־691 או 692", source: WIKI },
      { label: "קוטר הכיפה", value: "20.2 מ׳", source: WIKI },
      { label: "האריחים", value: "מימי סולימאן, הוחלפו בשנות ה־60", source: WIKI },
      { label: "חידוש ציפוי הזהב", value: "1993", source: WIKI },
    ],
    estimated: "קו המתאר ומקום הכיפה ממופים. הגבהים נמדדו בתצלומים. דוגמת האריחים מומצאת, והכתובת שמתחת למעקה היא קווים בלי טקסט.",
  },
  alAqsa: {
    title: "מסגד אל־אקצא",
    facts: [
      { label: "מידות", value: "83 על 56 מ׳", source: WIKI },
      { label: "החזית", value: "1065. האכסדרה שלפניה מ־1217", source: WIKI },
      { label: "חלונות", value: "121", source: WIKI },
      { label: "ציפוי הכיפה", value: "עופרת, 1983", source: WIKI },
    ],
    estimated: "קו המתאר ממופה. הגבהים, החלונות והגגות הם הערכה לפי תצלומים.",
  },
  holySepulchre: {
    title: "כנסיית הקבר",
    facts: [
      { label: "נחנכה", value: "13 בספטמבר 335", source: WIKI },
      { label: "נבנתה מחדש", value: "1048, אחרי ההרס ב־1009", source: WIKI },
      { label: "החזית ומגדל הפעמונים", value: "המאה ה־12", source: WIKI },
      { label: "ראש המגדל", value: "קרס ב־1545", source: WIKI },
    ],
    estimated: "קו המתאר ממופה. מקום הכיפות והמגדל וכל הגבהים הם הערכה לפי תצלומים.",
  },
  bethesda: {
    title: "בריכות בית חסדא",
    facts: [{ label: "עומק הבריכה הגדולה", value: "13 מ׳", source: WIKI }, { label: "מעליהן", value: "שרידי כנסייה ביזנטית", source: WIKI }],
    estimated: "קווי הקירות ממופים. הגובה שלהם הוא הערכה, והבור העמוק של הבריכות לא מצויר.",
  },
  hurva: {
    title: "בית הכנסת החורבה",
    facts: [
      { label: "הבניין הקודם", value: "1864, נהרס ב־27 במאי 1948", source: WIKI },
      { label: "נפתח מחדש", value: "15 במרץ 2010", source: WIKI },
      { label: "אדריכל השחזור", value: "נחום מלצר", source: WIKI },
      { label: "גובה", value: "24 מ׳ עד ראש הכיפה", source: WIKI },
    ],
    estimated: "קו המתאר ממופה. הצורה לפי שני תצלומים. רוחב הבניין, הטרסה, המגדלים והחלונות הם הערכה.",
  },
  redeemer: {
    title: "כנסיית הגואל",
    facts: [
      { label: "נבנתה", value: "1893 עד 1898", source: PARISH },
      { label: "נחנכה", value: "31 באוקטובר 1898", source: PARISH },
      { label: "אדריכל", value: "פרידריך אדלר", source: PARISH },
      { label: "גובה המגדל", value: "48 מ׳", source: "BibleWalks" },
    ],
    estimated: "קו המתאר ומקום המגדל ממופים. צורת המגדל לפי תצלום. כל שאר הגבהים, החלונות והכיפה הם הערכה.",
  },
  ethiopian: {
    title: "הכנסייה האתיופית",
    facts: [
      { label: "שם", value: "קידאנה מהרת", source: WIKI },
      { label: "נחנכה", value: "1893", source: WIKI },
      { label: "גובה", value: "כ־30 מ׳", source: WIKI },
      { label: "בפנים", value: "שלוש טבעות זו בתוך זו", source: WIKI },
    ],
    estimated: "קו המתאר העגול ממופה. חלוקת הגובה, החלונות והצלב הם הערכה לפי תצלומים. כיוון הדלתות ומספרן, מספר הגמלונים וצבע הגגות הנמוכים לא אומתו.",
  },
  generali: {
    title: "בניין ג׳נרלי",
    facts: [
      { label: "הושלם", value: "1935", source: WIKI },
      { label: "אדריכל", value: "מרצ׳לו פיאצ׳נטיני", source: WIKI },
      { label: "קומות", value: "5, ובאגף המזרחי 6", source: WIKI },
      { label: "על הגג", value: "האריה של מרקוס הקדוש", source: WIKI },
    ],
    estimated: "קו המתאר ממופה. הגבהים, האריה, החלונות והמקום שבו מתחיל האגף הגבוה הם הערכה לפי תצלומים. הצד האחורי לא אומת.",
  },
  italianHospital: {
    title: "בית החולים האיטלקי",
    facts: [
      { label: "נבנה", value: "1910 עד 1919", source: HIMETOP },
      { label: "אדריכלים", value: "האחים אנטוניו וג׳וליו ברלוצי", source: `${HIMETOP} ו${WIKI}` },
      { label: "מיטות", value: "100", source: HIMETOP },
      { label: "היום", value: "משרד החינוך", source: HIMETOP },
    ],
    estimated: "קו המתאר ממופה. כל הגבהים, מקום המגדל, הקפלה והחלונות הם הערכה לפי תצלומים. הצדדים הצפוני והדרומי לא אומתו.",
  },
  notreDame: {
    title: "מרכז נוטרדאם",
    facts: [
      { label: "אבן הפינה", value: "10 ביוני 1885", source: WIKI },
      { label: "הפסל", value: "6 מ׳, הוצב ב־1904", source: CENTER_SITE },
      { label: "במלחמת 1948", value: "האגף הדרומי נהרס ברובו", source: WIKI },
      { label: "בעלים", value: "הכס הקדוש", source: WIKI },
    ],
    estimated: "קו המתאר ומקום המגדלים ממופים. הגבהים, החלונות והקפלה שבולטת מהחזית הם הערכה לפי תצלומים, ביחס לפסל. הצד האחורי והחזית לאורך הכביש לא אומתו.",
  },
  cityHall: {
    title: "בניין העירייה, כיכר ספרא",
    facts: [
      { label: "המתחם נחנך", value: "1993", source: WIKI },
      { label: "אדריכלים", value: "ג׳ק דיימונד וקולקר, קולקר, אפשטיין", source: WIKI },
      { label: "קומות", value: "6", source: WIKI },
    ],
    estimated: "קו המתאר ממופה. הגבהים, החלונות, הסבכות, גגון המתכת והתוף העגול שמעל הכניסה הם הערכה לפי תצלומים. הצד הצפוני והקצה המזרחי לא אומתו.",
  },
  cityWall: {
    title: "חומות העיר העתיקה",
    facts: [
      { label: "נבנו", value: "1537 עד 1541", source: WIKI },
      { label: "אורך", value: "4,018 מ׳", source: WIKI },
      { label: "גובה ממוצע", value: "12 מ׳", source: WIKI },
      { label: "עובי ממוצע", value: "2.5 מ׳", source: WIKI },
    ],
    estimated: "התוואי ממופה. הגובה בכל קטע הוא הממוצע מעל הקרקע, ולא מדידה במקום.",
  },
  jaffaGate: {
    title: "שער יפו",
    facts: [{ label: "נבנה", value: "1538", source: WIKI }, { label: "הפרצה לידו", value: "1898", source: WIKI }, { label: "גובה המגדל", value: "כ־12 מ׳", source: `${WIKI} ו${PHOTO}` }],
    estimated: "רוחב הפתח וגובה הקשת נמדדו בתצלום.",
  },
  damascusGate: {
    title: "שער שכם",
    facts: [{ label: "נבנה", value: "1537", source: WIKI }],
    estimated: "שני המגדלים ממופים. הגבהים הם הערכה לפי תצלומים.",
  },
  newGate: { title: "השער החדש", facts: [{ label: "נבנה", value: "1887 עד 1889", source: WIKI }], estimated: "המיקום ממופה. הפתח צויר ברוחב 6 מ׳, רחב מהאמיתי, כדי ששני רכבים יעברו בו." },
  zionGate: { title: "שער ציון", facts: [{ label: "נבנה", value: "יולי 1540", source: WIKI }], estimated: "המיקום משוער, בתוך כ־20 מ׳. מידות הפתח הן הערכה לפי תצלום." },
  dungGate: { title: "שער האשפות", facts: [{ label: "נבנה", value: "1538 עד 1540", source: WIKI }], estimated: "המיקום לפי הכביש הממופה שעובר בו. מידות הפתח הן הערכה." },
  goldenGate: { title: "שער הרחמים", facts: [{ label: "נבנה", value: "המאה ה־6 או ה־7, החוקרים חלוקים", source: WIKI }, { label: "היום", value: "אטום", source: WIKI }], estimated: "קו המתאר ממופה. הגבהים הם הערכה לפי תצלום." },
  lionsGate: { title: "שער האריות", facts: [{ label: "נבנה", value: "1538 עד 1539", source: WIKI }], estimated: "קו המתאר ממופה. מידות הפתח והתבליטים הם הערכה לפי תצלום." },
  herodsGate: { title: "שער הפרחים", facts: [{ label: "נבנה", value: "1537", source: WIKI }, { label: "הורחב", value: "1875", source: WIKI }], estimated: "קו המתאר ממופה. מידות הפתח הן הערכה." },
};
