/*
SunCalc 2.1.4 subset, https://github.com/mourner/suncalc
Copyright (c) 2026, Volodymyr Agafonkin
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are
permitted provided that the following conditions are met:

   1. Redistributions of source code must retain the above copyright notice, this list of
      conditions and the following disclaimer.

   2. Redistributions in binary form must reproduce the above copyright notice, this list
      of conditions and the following disclaimer in the documentation and/or other materials
      provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE
COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION)
HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR
TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
*/
/** Degrees. Azimuth clockwise from north. The three shares add up to 1 and change smoothly: they mix the three lights that the map has. */
export interface SunNow { azimuth: number; height: number; day: number; sunset: number; night: number }
const RAD = Math.PI / 180, DAY_MS = 86_400_000, J1970 = 2440588, J2000 = 2451545;
const LAT = 31.783, LNG = 35.217, PHI = LAT * RAD, LW = -LNG * RAD;
const smooth = (edge0: number, edge1: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0))); return t * t * (3 - 2 * t);
};
const wrapPi = (angle: number): number => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));
const toDays = (ms: number): number => ms / DAY_MS - 0.5 + J1970 - J2000;
const fromDays = (days: number): number => (days + J2000 + 0.5 - J1970) * DAY_MS;
const deltaT = (days: number): number => {
  const year = 2000 + days / 365.2425, t = year - 2000;
  return year < 2050 ? 62.92 + t * (0.32217 + t * 0.005589) : -20 + 32 * ((year - 1820) / 100) ** 2 - 0.5628 * (2150 - year);
};
const sunCoords = (days: number): { ra: number; dec: number } => {
  const t = days / 36525, mean = RAD * (357.52911 + t * (35999.05029 - t * 0.0001537));
  const centre = RAD * ((1.914602 - t * (0.004817 + t * 0.000014)) * Math.sin(mean) + (0.019993 - 0.000101 * t) * Math.sin(2 * mean) + 0.000289 * Math.sin(3 * mean));
  const node = RAD * (125.04 - 1934.136 * t);
  const lon = RAD * (280.46646 + t * (36000.76983 + t * 0.0003032)) + centre - RAD * (0.00569 + 0.00478 * Math.sin(node));
  const obl = RAD * (23.439291 - t * (0.0130042 + t * (0.00000016 - t * 0.000000504))) + RAD * 0.00256 * Math.cos(node);
  return { ra: Math.atan2(Math.cos(obl) * Math.sin(lon), Math.cos(lon)), dec: Math.asin(Math.sin(obl) * Math.sin(lon)) };
};
const sidereal = (days: number): number => RAD * (280.46061837 + 360.98564736629 * days) - LW;
const altitude = (hour: number, dec: number): number => Math.asin(Math.sin(PHI) * Math.sin(dec) + Math.cos(PHI) * Math.cos(dec) * Math.cos(hour));
const refraction = (height: number): number => { const h = height < 0 ? 0 : height; return 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179)); };
const position = (ms: number): { azimuth: number; height: number } => {
  const days = toDays(ms), coords = sunCoords(days + deltaT(days) / 86400), hour = sidereal(days) - coords.ra, raw = altitude(hour, coords.dec);
  return { azimuth: (Math.atan2(Math.sin(hour), Math.cos(hour) * Math.sin(PHI) - Math.tan(coords.dec) * Math.cos(PHI)) / RAD + 540) % 360, height: (raw + refraction(raw)) / RAD };
};
const solarTransit = (days: number): number => {
  let transit = days;
  for (let i = 0; i < 3; i++) transit -= wrapPi(sidereal(transit) - sunCoords(transit + deltaT(transit) / 86400).ra) / (2 * Math.PI);
  return transit;
};
const setJulian = (h0: number, start: number, end: number, startSin: number, endSin: number, transit: number, dec: number): number => {
  const target = Math.sin(h0), rising = startSin < endSin;
  if ((startSin - target) * (endSin - target) > 0) return Number.NaN;
  const cosH0 = (target - Math.sin(PHI) * Math.sin(dec)) / (Math.cos(PHI) * Math.cos(dec));
  const hour0 = cosH0 <= -1 ? Math.PI : cosH0 >= 1 ? 0 : Math.acos(cosH0);
  let days = transit + (rising ? -hour0 : hour0) / (2 * Math.PI), stepLimit = end - start, left = start, right = end;
  for (;;) {
    const coords = sunCoords(days + deltaT(days) / 86400), hour = sidereal(days) - coords.ra;
    const slope = Math.cos(PHI) * Math.cos(coords.dec);
    const value = Math.sin(PHI) * Math.sin(coords.dec) + slope * Math.cos(hour) - target;
    if ((value < 0) === rising) left = days; else right = days;
    const step = value / (2 * Math.PI * slope * Math.sin(hour));
    if (days + step > left && days + step < right && Math.abs(step) <= Math.abs(stepLimit) / 2) {
      stepLimit = step; days += step; if (Math.abs(step) < 1e-5) return days;
    } else {
      stepLimit = (right - left) / 2; days = left + stepLimit; if (right - left < 1e-8) return days;
    }
  }
};
const lastSunday = (year: number, month: number): number => { const last = Date.UTC(year, month + 1, 0); return last - new Date(last).getUTCDay() * DAY_MS; };
const jerusalemOffsetMin = (ms: number): number => {
  const year = new Date(ms).getUTCFullYear(), start = lastSunday(year, 2) - 2 * DAY_MS, end = lastSunday(year, 9) - DAY_MS + 23 * 3_600_000;
  return ms >= start && ms < end ? 180 : 120;
};
/** Sunrise and sunset of the day in Jerusalem that this moment belongs to. */
export const sunTimes = (ms: number): { rise: number; set: number } => {
  if (!Number.isFinite(ms)) return { rise: Number.NaN, set: Number.NaN };
  const offset = jerusalemOffsetMin(ms), midnight = Math.floor((ms + offset * 60_000) / DAY_MS) * DAY_MS - offset * 60_000;
  const noon = midnight + DAY_MS / 2, days = toDays(noon);
  const transit = solarTransit(Math.round(days - (0.0009 + LW / (2 * Math.PI))) + (0.0009 + LW / (2 * Math.PI)));
  const dec = sunCoords(transit + deltaT(transit) / 86400).dec;
  const riseJ = setJulian(-0.833 * RAD, transit - 0.5, transit, -Math.cos(PHI + sunCoords(transit - 0.5 + deltaT(transit - 0.5) / 86400).dec), Math.cos(PHI - dec), transit, dec);
  const setJ = setJulian(-0.833 * RAD, transit, transit + 0.5, Math.cos(PHI - dec), -Math.cos(PHI + sunCoords(transit + 0.5 + deltaT(transit + 0.5) / 86400).dec), transit, dec);
  return { rise: fromDays(riseJ), set: fromDays(setJ) };
};
/** The sun over Jerusalem (31.783, 35.217) at a moment, in milliseconds since 1970. */
export const sunAt = (ms: number): SunNow => {
  const { azimuth, height } = position(ms);
  const day = smooth(0, 12, height), night = 1 - smooth(-14, -1, height);
  return { azimuth, height, day, sunset: 1 - day - night, night };
};
