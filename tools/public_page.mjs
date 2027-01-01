// Makes dist-public/: the folder for a public web page, such as GitHub Pages. Only the built page, its data and the licences go in.
// usage: npm run build:public
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { DATA_FILES, FOLDERS } from "./data_files.mjs";

const OUT = "dist-public";
const swap = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`Expected exactly one: ${from}`);
  return text.replace(from, () => to);
};

let page = readFileSync("dist/index.html", "utf8");
const search = /<meta name="claude:search"[^>]*>/.exec(page)?.[0];
if (!search) throw new Error("dist/index.html has no search text. Run npm run build first.");
// Search engines are asked to stay away: invented records on real streets should not turn up in a search for an address.
page = swap(page, search, '<meta name="robots" content="noindex, nofollow">');
page = swap(page, "<title>מפת ירושלים</title>", "<title>מפת ירושלים, הדגמה עם נתונים מומצאים</title>");
page = swap(page, "</footer>", ' · <a href="licences.txt">רישיונות</a></footer>');

rmSync(OUT, { recursive: true, force: true });
for (const folder of FOLDERS) mkdirSync(`${OUT}/data/${folder}`, { recursive: true });
writeFileSync(`${OUT}/index.html`, page);
for (const name of DATA_FILES) copyFileSync(`dist/data/${name}.json`, `${OUT}/data/${name}.json`);
copyFileSync("tools/public_licences.txt", `${OUT}/licences.txt`);
// Without this file GitHub runs the folder through Jekyll.
writeFileSync(`${OUT}/.nojekyll`, "");
writeFileSync(`${OUT}/README.md`, `<div dir="rtl">

# מפת ירושלים, הדגמה

מפה תלת־ממדית של מרכז ירושלים והעיר העתיקה. זה פרויקט אישי, לא פרויקט ולא אתר של עיריית ירושלים.

- **מומצא:** התושבים והגילים של כל מבנה, הארנונה, העסקים, הסתירות, הפניות למוקד, הניקיון, גני הילדים והמשפחתונים. אין כאן רישום אמיתי של אף מבנה או אדם.
- **המחשה:** רוב הגבהים, החזיתות, החנויות, המכוניות, הרכבת הקלה, האנשים והנוסעים, הדלתות והעצירות של האוטובוסים בתחנות, ורוב העצים.
- **אמיתי:** קווי המתאר של המבנים והרחובות, ממפות פתוחות, מיקומי האוטובוסים, באיחור של כמה דקות, והמקלטים הציבוריים, נכון ליוני 2025. המקלטים לא מיועדים לשעת חירום. גם שכבות הגילים (2024) והעולים (2022) אמיתיות, לפי אזור בלבד, מהלשכה המרכזית לסטטיסטיקה.

קובצי המפה בתיקייה \`data\` נגזרו מ־OpenStreetMap ומ־Overture Maps, ואפשר להשתמש בהם לפי [רישיון ODbL](https://opendatacommons.org/licenses/odbl/1-0/). \`shelters.json\` נגזר מהנתונים הפתוחים של עיריית ירושלים, באותו רישיון. \`ages.json\` ו־\`immigrants.json\` נגזרו מנתוני הלמ״ס, לפי רישיון השימוש שלה. \`trees.json\` נוצר ב־EZ-Tree, ו־\`buses.json\` הוא הקלטה קצרה של מיקומי אוטובוסים ממשרד התחבורה דרך הסדנא לידע ציבורי. כל המקורות והרישיונות: [licences.txt](licences.txt).

</div>
`);
console.log(`${OUT}/ is ready`);
