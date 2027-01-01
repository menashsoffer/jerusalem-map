# Third-party work

| What | Licence | Where it is used |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) | MIT | Draws the map. Part of the page. |
| [EZ-Tree](https://github.com/dgreenheck/ez-tree) 1.1.0 | MIT | `tools/build_trees.mjs` ran its generator once to make the branches of six kinds of trees in `public/data/trees.json`. Its code, textures and presets are not in the page. |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) through [Overture Maps](https://docs.overturemaps.org/attribution/) | ODbL | Buildings, streets, crossings and the other mapped things. |
| [Microsoft ML Buildings](https://github.com/microsoft/GlobalMLBuildingFootprints) through Overture Maps | ODbL | 467 of the building outlines. The building card names it. |
| [Assistant](https://fonts.google.com/specimen/Assistant) | SIL Open Font License | The font of the page, loaded from Google Fonts. |
| [Photograph of an Urbos 100 in Jerusalem](https://en.wikipedia.org/wiki/File:UrbosJerusalemCrop.jpg) by Alexlal24 | CC0 | Looked at while modelling the tram. Not in the page. |
| Bus positions and line names from the Israeli Ministry of Transport, through [Open Bus Stride](https://github.com/hasadna/open-bus-stride-api) of the Public Knowledge Workshop | No explicit licence found on 2026-12-31, see `docs/live-buses.md`. The code of the API is MIT and is not in the page. | Live buses, and the short recording in `public/data/buses.json`. |
| [Public shelters](https://jerusalem.datacity.org.il/dataset/public-shelters), open data portal of Jerusalem, June 2025 | ODbL 1.0 | The 55 shelters inside the map, in `public/data/shelters.json`, which is offered under the same licence. See `docs/shelters.md`. |
| Ages by statistical area: [population 2024 by the areas of 2022](https://www.cbs.gov.il/he/publications/DocLib/2022/%D7%A7%D7%98%D7%9C%D7%95%D7%92/1.%20%D7%99%D7%99%D7%A9%D7%95%D7%91%D7%99%D7%9D%20%D7%95%D7%97%D7%9C%D7%95%D7%A7%D7%95%D7%AA%20%D7%92%D7%90%D7%95%D7%92%D7%A8%D7%A4%D7%99%D7%95%D7%AA/statisticalareas_demography2024.gdb.zip), Israel Central Bureau of Statistics | [Licence of the Bureau, version 2.1](https://www.cbs.gov.il/he/Pages/%D7%A8%D7%99%D7%A9%D7%99%D7%95%D7%9F-%D7%A9%D7%99%D7%9E%D7%95%D7%A9.aspx) | `public/data/ages.json` and `public/data/old-city/ages.json`. Shares counted by us, borders cut to the map. Full credit [below](#credit-of-the-central-bureau-of-statistics), see `docs/real-areas.md`. |
| Immigrants by statistical area: [census of 2022, selected data](https://www.cbs.gov.il/he/publications/LochutTlushim/2025/Selected%20data%2C%20by%20localities%20and%20statistical%20areas%20-%20the%202022%20Census.xlsx), Israel Central Bureau of Statistics | The same | `public/data/immigrants.json` and `public/data/old-city/immigrants.json`, in the same way. |
| [Dictionary of statistical areas](https://data.gov.il/he/datasets/cio/data-dictionary-asset/6dcd0362-93dc-440f-86bf-ed50e96ea877), Israel National Digital Agency | Other (Open), as its page says | The names of the areas, shortened by us. |
| Photographs of the landmarks on Wikimedia Commons, listed [below](#photographs-of-the-landmarks) | Public domain, CC BY, CC BY-SA | Looked at and measured while modelling. None of them, and no texture made from them, is in the page. |
| [Private and commercial vehicles](https://data.gov.il/dataset/private-and-commercial-vehicles), Israeli Ministry of Transport | Licence not checked. Only shares counted from it are used, no records. | How common each kind and colour of car is, see `docs/vehicles.md`. |
| [SunCalc](https://github.com/mourner/suncalc) 2.1.4, part of it, by Volodymyr Agafonkin | BSD 2-Clause, the notice is in `src/data/sun.ts` and in `tools/public_licences.txt` | Where the sun stands over Jerusalem, `src/data/sun.ts`. |
| Weather now: [Open-Meteo](https://open-meteo.com/) | CC BY 4.0. The free service is for non-commercial use. | Temperature, sky, rain, wind and view over Jerusalem, asked for by the browser only while the weather is switched on. The label on the map carries the credit. See `docs/weather.md`. |
| [Living Boston](https://github.com/RealMithrandir/living-boston), its reading of Open-Meteo, its idea of rain in one drawing call and its idea of notices that point at their facts, and its idea of riding with a vehicle | MIT, Copyright (c) 2026 Living Boston contributors, the notice is in `tools/public_licences.txt` | `src/data/weather.ts`. `src/scene/falling.ts` and `src/scene/weatherLook.ts` were written for this map after looking at it. So was `src/findings/notices.ts`, after its `rules.ts`. |
| [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) | Public domain, with credit: SRTM and GMTED2010 data courtesy of the U.S. Geological Survey; global ETOPO1 terrain data: U.S. National Oceanic and Atmospheric Administration. More on its attribution page. | Heights of the ground, and of the hills around the map in `public/data/hills.json`. |
| Short formulas in wide use: FNV-1a and mulberry32 (`src/data/random.ts`), value noise, its hash numbers and layered noise in the shaders (`sky.ts`, `surroundings.ts`, `stoneAge.ts`) | Known formulas of a line or two. Who wrote each first was not checked. | Repeatable random numbers, clouds and grain of the stone. |

Sources of facts and measurements are named in `docs/`. No text or pictures of theirs are used.

Tools that are not part of the page: Vite, Vitest and TypeScript build and test it (versions in `package-lock.json`); the Python libraries in `tools/requirements.txt` build the map data.

Looked at and not used: osm2streets, JakSim, osm_3d_model and Streets GL (our own rules for Israeli roads were needed), 3DStreet (AGPL), Kenney's Car Kit (not checked). Nothing was taken from Google Maps, Street View or Google Earth, whose terms forbid it.

## Credit of the Central Bureau of Statistics

The wording that its licence asks for. The Bureau has not approved this map and does not stand behind it.

- הלשכה המרכזית לסטטיסטיקה (הלמ"ס), אזורים סטטיסטיים 2022, אוכלוסייה 2024, (1.1.2027), ניתן לצפייה באתר: <https://www.cbs.gov.il/he/publications/DocLib/2022/%D7%A7%D7%98%D7%9C%D7%95%D7%92/1.%20%D7%99%D7%99%D7%A9%D7%95%D7%91%D7%99%D7%9D%20%D7%95%D7%97%D7%9C%D7%95%D7%A7%D7%95%D7%AA%20%D7%92%D7%90%D7%95%D7%92%D7%A8%D7%A4%D7%99%D7%95%D7%AA/statisticalareas_demography2024.gdb.zip> מועתק ומופץ כמות שהוא – as is – על פי רישיון שימוש של הלמ"ס בכתובת אתר האינטרנט <https://www.cbs.gov.il/he/Pages/%D7%A8%D7%99%D7%A9%D7%99%D7%95%D7%9F-%D7%A9%D7%99%D7%9E%D7%95%D7%A9.aspx>.
- הלשכה המרכזית לסטטיסטיקה (הלמ"ס), מפקד האוכלוסין 2022, נתונים נבחרים לפי אזור סטטיסטי, (1.1.2027), ניתן לצפייה באתר: <https://www.cbs.gov.il/he/publications/LochutTlushim/2025/Selected%20data%2C%20by%20localities%20and%20statistical%20areas%20-%20the%202022%20Census.xlsx> מועתק ומופץ כמות שהוא – as is – על פי רישיון שימוש של הלמ"ס בכתובת אתר האינטרנט <https://www.cbs.gov.il/he/Pages/%D7%A8%D7%99%D7%A9%D7%99%D7%95%D7%9F-%D7%A9%D7%99%D7%9E%D7%95%D7%A9.aspx>.

## Photographs of the landmarks

Reference only. Nothing of them is in the page.

| What | By | Licence |
|---|---|---|
| [YMCA building, 1933, from the east](https://commons.wikimedia.org/wiki/File:YMCA_BUILDING_JERUSALEM_1933_from_East.jpg) | GPO photographer | Public domain |
| [Jerusalem YMCA building](https://commons.wikimedia.org/wiki/File:Jerusalem_YMCA_building.jpg) | Nettadi | CC BY 3.0 |
| [King David Hotel 090815](https://commons.wikimedia.org/wiki/File:King_David_Hotel_090815.jpg) | Oren Rozen | CC BY-SA 3.0 |
| [Hotel King David, from the YMCA](https://commons.wikimedia.org/wiki/File:Hotel_king_david_jeruslaem_efi_elian.JPG) | Mapah | CC BY-SA 3.0 |
| [King David Hotel in Jerusalem](https://commons.wikimedia.org/wiki/File:King_David_Hotel_in_Jerusalem_(3597251829).jpg) | zeevveez | CC BY 2.0 |
| [King David Hotel P1140870](https://commons.wikimedia.org/wiki/File:Jerusalem_-_King_David_Hotel_P1140870.JPG) | Deror avi | CC BY-SA 3.0 |
| Photographs of the hotel in the series Holy Land 2018 and Holy Land 2019 | Fallaner | CC BY-SA 4.0 |
| [Jaffa Gate 03](https://commons.wikimedia.org/wiki/File:Jaffa_Gate_Jerusalem_03.JPG) | Cucaracha (assumed by Commons) | CC BY-SA 3.0 |
| [Jaffa Gate and Tower of David (2)](https://commons.wikimedia.org/wiki/File:Jaffa_Gate_and_Tower_of_David_(2).jpg) | Radosław Botev | CC BY 3.0 pl |
| [Jaffa Gate, Tower of David and western wall of the Old City](https://commons.wikimedia.org/wiki/File:Jaffa_Gate,_Tower_of_David_and_Western_Wall_Old_City,_Jerusalem.jpg) | Beko | CC BY-SA 4.0 |
| [Old City walls and Tower of David, 2019](https://commons.wikimedia.org/wiki/File:Old_City_Walls_and_Tower_of_David_in_Jerusalem_(2019)_03.jpg) | Pudelek | CC BY-SA 4.0 |
| [Damascus Gate](https://commons.wikimedia.org/wiki/File:Jerusalem_Damaskustor_BW_1.jpg) | Berthold Werner | CC BY-SA 3.0 |
| [New Gate, 2006](https://commons.wikimedia.org/wiki/File:Jerusalem_New_Gate_2006.jpg) | Abraham Sobkowski OFM | CC BY 3.0 |
| [Zion Gate](https://commons.wikimedia.org/wiki/File:Jerusalem,_Zion_Gate.JPG) | Juandev | CC BY-SA 3.0 |
| Aerial photograph of the citadel, Library of Congress, matpc.22146 | Matson collection | Public domain |
| Plan of the citadel, Ordnance Survey of Jerusalem, 1865 | Ordnance Survey | Public domain by age |
| [Russian Compound](https://commons.wikimedia.org/wiki/File:RussianCompound.jpg) | Magister, Hebrew Wikipedia (uploaded by Shaul1) | Attribution |
| [Holy Trinity Cathedral, Russian Compound](https://commons.wikimedia.org/wiki/File:Holy_Trinity_Cathedral,_Russian_Compound,_Jerusalem.JPG) | DiggerDina | CC BY-SA 3.0 |
| [Russian Compound, church 01](https://commons.wikimedia.org/wiki/File:Jerusalem,_Russian_Compound,_church_01.jpg) | Daniel Baránek | CC BY-SA 3.0 |
| [Russian Compound 24](https://commons.wikimedia.org/wiki/File:Russian_Compound,_Jerusalem,_Israel_24.jpg) | Hoshvilim | CC BY-SA 4.0 |
| [Russian Compound 25](https://commons.wikimedia.org/wiki/File:Russian_Compound,_Jerusalem,_Israel_25.jpg) | Hoshvilim | CC BY-SA 4.0 |
| [Knesset front side, 2022](https://commons.wikimedia.org/wiki/File:Knesset_front_side_-_2022.jpg) | Clema12 | CC BY-SA 4.0 |
| [The Knesset building from the air](https://commons.wikimedia.org/wiki/File:Flickr_-_Government_Press_Office_(GPO)_-_The_Knesset_Building_in_Jerusalem.jpg) | Tsvika Israeli, GPO | CC BY-SA 3.0 |
| [Knesset building, P146](https://commons.wikimedia.org/wiki/File:Holy_Land_2018_(2)_P146_Jerusalem_Knesset_building.jpg) | Fallaner | CC BY-SA 4.0 |
| [Jerusalem Great Synagogue 05](https://commons.wikimedia.org/wiki/File:Jerusalem_Great_Synagogue05.jpg) | Martin Vines | CC BY-SA 3.0 |
| [Great Synagogue](https://commons.wikimedia.org/wiki/File:Great_Synagogue_Jerusalem.jpg) | Not named on Commons | Public domain |
| [Heichal Shlomo and the Great Synagogue](https://commons.wikimedia.org/wiki/File:היכל_שלמה_ובית_הכנסת_הגדול.JPG) | Ariel Horowitz | CC BY 2.5 |
| [Mahane Yehuda roof 1](https://commons.wikimedia.org/wiki/File:Mahane_Yehuda_roof_1.JPG) | -jkb- | CC BY-SA 3.0 |
| [Mahane Yehuda roof 3](https://commons.wikimedia.org/wiki/File:Mahane_Yehuda_roof_3.JPG) | -jkb- | CC BY-SA 3.0 |
| [Market from Agripas Street, 2025](https://commons.wikimedia.org/wiki/File:Mahne_Yehuda_Market_viewed_from_Agripas_Street,_Jerusalem,_April_2025_01.jpg) | מקף־עברי | CC BY-SA 4.0 |
| [Dome of the Rock from the south east, 2013](https://commons.wikimedia.org/wiki/File:Jerusalem-2013(2)-Temple_Mount-Dome_of_the_Rock_(SE_exposure).jpg) | Andrew Shiva (Godot13) | CC BY-SA 4.0 |
| [Al-Aqsa Mosque from the north east, 2013](https://commons.wikimedia.org/wiki/File:Jerusalem-2013-Temple_Mount-Al-Aqsa_Mosque_(NE_exposure).jpg) | Andrew Shiva (Godot13) | CC BY-SA 4.0 |
| [The Temple Mount from the air, from the south, 2013](https://commons.wikimedia.org/wiki/File:Jerusalem-2013(2)-Aerial-Temple_Mount-(south_exposure).jpg) | Andrew Shiva (Godot13) | CC BY-SA 4.0 |
| [Al-Aqsa Mosque from the air, from the east, 2013](https://commons.wikimedia.org/wiki/File:Jerusalem-2013(2)-Aerial-Temple_Mount-Al-Aqsa_Mosque_(east_exposure).jpg) | Andrew Shiva (Godot13) | CC BY-SA 4.0 |
| [Church of the Holy Sepulchre, 2010](https://commons.wikimedia.org/wiki/File:Church_of_the_Holy_Sepulchre_by_Gerd_Eichmann_(cropped).jpg) | Gerd Eichmann | CC BY-SA 4.0 |
| [Domes of the Church of the Holy Sepulchre, 2012](https://commons.wikimedia.org/wiki/File:Domes_of_the_Church_of_the_Holy_Sepulchre.jpg) | israeltourism | CC BY-SA 2.0 |
| [Golden Gate, 2016](https://commons.wikimedia.org/wiki/File:East_Gate_Jerusalem_or_Golden_Gate.jpg) | Thomasccnawiki | CC BY-SA 4.0 |
| [Lions' Gate](https://commons.wikimedia.org/wiki/File:Jerusalem,_lions_gate.jpg) | Eitan Ferman | CC BY-SA 3.0 |
| [Rooftops of Old Jerusalem, 2011](https://commons.wikimedia.org/wiki/File:Jerusalem_Rooftops_of_Old_Jerusalem_(6035790503).jpg) | brionv | CC BY-SA 2.0 |
| [Old City of Jerusalem, 2017](https://commons.wikimedia.org/wiki/File:Old_City_of_Jerusalem_in_2017s.jpg) | Yazan Jwailes | CC BY-SA 4.0 |
| [Shops in El-Wad street, 2008](https://commons.wikimedia.org/wiki/File:Jerusalem_market.jpg) | Kriplozoik | Public domain |
| [Hurva Synagogue, 2010](https://commons.wikimedia.org/wiki/File:Hahurva_Mertz_2010.jpg) | Ranbar | CC BY-SA 3.0 |
| [Hurva Synagogue, 2018](https://commons.wikimedia.org/wiki/File:Hurva_Synagogue_01.jpg) | Immanuel Giel | CC BY-SA 4.0 |
| [Ethiopian Church, 2013](https://commons.wikimedia.org/wiki/File:375_Jerusalem.jpg) | Dns1979 | CC BY-SA 4.0 |
| [Ethiopian Church](https://commons.wikimedia.org/wiki/File:The_Ethiopian_Church.jpg) | RonAlmog | CC BY 2.0 |
| [Ethiopian Church](https://commons.wikimedia.org/wiki/File:Ethiopian_Abyssinian_Church,_Jerusalem_2.jpg) | Deror avi | CC BY-SA 3.0 |
| [The Abyssinian church, 1898](https://commons.wikimedia.org/wiki/File:PikiWiki_Israel_70293_the_abyssinian_church.jpg) | PikiWiki Israel | Public domain |
| [Notre Dame Center, 2015](https://commons.wikimedia.org/wiki/File:Jerusalem_NotreDamCenter_9175.jpg) | Ludvig14 | CC BY-SA 4.0 |
| [Notre Dame of Jerusalem Center](https://commons.wikimedia.org/wiki/File:Notre_Dame_of_Jerusalem_Center.jpg) | Anton 17 | CC BY-SA 3.0 |
| [Notre Dame de France](https://commons.wikimedia.org/wiki/File:Jerusalem_Notre_Dame_de_France.jpg) | Djampa | CC BY-SA 4.0 |
| [Generali building in Jerusalem](https://commons.wikimedia.org/wiki/File:Generali_building_in_Jerusalem.jpg) | Avi1111 dr. avishai teicher | CC BY-SA 4.0 |
| [Generali Building, Jaffa Street](https://commons.wikimedia.org/wiki/File:Generali_Building_Jaffa_Street_Jerusalem.jpg) | Rimonah Traub | CC BY-SA 3.0 |
| [Winged lion, Generali Building](https://commons.wikimedia.org/wiki/File:Winged_Lion-_Generali_Building,_Jerusalem_(4404425560).jpg) | zeevveez | CC BY 2.0 |
| [Bell tower and Italian Hospital](https://commons.wikimedia.org/wiki/File:PikiWiki_Israel_67622_bell_tower_and_italian_hospital.jpg) | Tsilla Nahari | CC BY 2.5 |
| [Italian Hospital](https://commons.wikimedia.org/wiki/File:Italian_Hospital_(9198090287).jpg) | someone10x | CC BY 2.0 |
| [Kikar Safra, City hall 01](https://commons.wikimedia.org/wiki/File:Jerusalem,_Kikar_Safra,_City_hall_01.jpg) | Daniel Baránek | CC BY-SA 3.0 |
| [City Hall Jerusalem](https://commons.wikimedia.org/wiki/File:City_Hall_Jerusalem_IMG_9805.jpg) | ושמחת בחגך | CC BY-SA 4.0 |
| [Safra Square, City Hall](https://commons.wikimedia.org/wiki/File:117876_safra_square_jerusalem_city_hall_jerusalem_PikiWiki_Israel.jpg) | Baruch Niv | CC BY 2.5 |
| [Jerusalem from the air, 2013](https://commons.wikimedia.org/wiki/File:WikiAir_IL-13-06_024_-_Jerusalem.JPG) | Neukoln | CC BY-SA 3.0 |

## EZ-Tree licence

MIT License

Copyright (c) 2024 Daniel Greenheck

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## three.js licence

The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
