// Weather Chaos: every weather the wheel can land on in the Weather Chaos game mode.
//
// Effects (1 = normal): spd = everyone's speed, fum = fumble chance, miss = how far throws miss,
// green = width of the kick bar's green zone, wind = [min, max] push on passes and kicks
// (direction is random each game), gust = the wind comes and goes.
//
// fx = what you see on the field (render.js drawWeather):
//   tint  = a color laid over the field        cloud = drifting cloud shadows (how many)
//   sun   = bright sunshine in the corner       fog   = how thick the fog/haze is (0-1), fogc = its color
//   rain  = raindrops (how many)                rs    = drop speed (1 = normal), rc = drop color
//   snow  = snowflakes (how many)               hail  = hailstones/pellets (how many), hs = their size
//   dust  = blowing dust color                  streak = wind streaks (how many)
//   bolt  = lightning (bigger = more often)     rumble = thunder: the sky flickers dark
//   tornado, rainbow, shimmer (heat waves), frost (icy edges), virga (rain that vanishes before landing)
const G = 'rgba(60,70,85,';
export const CHAOS = {
  // General
  c_clear: { name: 'CLEAR SKIES', fx: { sun: 1 } },
  c_msunny: { name: 'MOSTLY SUNNY', fx: { sun: 1, cloud: 3 } },
  c_pcloudy: { name: 'PARTLY CLOUDY', fx: { cloud: 6 } },
  c_mcloudy: { name: 'MOSTLY CLOUDY', miss: 1.03, fx: { cloud: 10, tint: G + '0.1)' } },
  c_overcast: { name: 'OVERCAST', miss: 1.05, green: 0.95, fx: { cloud: 14, tint: G + '0.22)' } },
  c_hazy: { name: 'HAZY', miss: 1.06, fx: { fog: 0.45, fogc: '226,206,165' } },
  c_fog: { name: 'FOG', fx: { fog: 0.9 } },
  c_mist: { name: 'MIST', fx: { fog: 0.55, fogc: '215,225,235' } },
  c_smog: { name: 'SMOG', spd: 0.97, miss: 1.06, fx: { fog: 0.62, fogc: '150,138,105', tint: 'rgba(120,100,50,0.12)' } },
  // Rain, snow and ice
  c_lrain: { name: 'LIGHT RAIN', spd: 0.99, fum: 1.2, miss: 1.08, fx: { rain: 70 } },
  c_mrain: { name: 'MODERATE RAIN', spd: 0.97, fum: 1.5, miss: 1.2, green: 0.92, fx: { rain: 160, tint: G + '0.14)' } },
  c_hrain: { name: 'HEAVY RAIN', spd: 0.94, fum: 2, miss: 1.4, green: 0.85, fx: { rain: 320, rs: 1.25, tint: G + '0.26)' } },
  c_drizzle: { name: 'DRIZZLE', fum: 1.1, miss: 1.04, fx: { rain: 110, rs: 0.5, tint: G + '0.08)' } },
  c_showers: { name: 'SHOWERS', fum: 1.4, miss: 1.15, fx: { rain: 180, cloud: 7, tint: G + '0.12)' } },
  c_tstorm: { name: 'THUNDERSTORMS', spd: 0.95, fum: 1.8, miss: 1.35, green: 0.85, wind: [1, 2], fx: { rain: 250, bolt: 1, tint: G + '0.3)' } },
  c_sleet: { name: 'SLEET', spd: 0.93, fum: 1.6, miss: 1.25, green: 0.88, fx: { rain: 110, hail: 70, hs: 2, rc: '210,225,240' } },
  c_flurries: { name: 'SNOW FLURRIES', spd: 0.98, fum: 1.1, miss: 1.05, fx: { snow: 50 } },
  c_lsnow: { name: 'LIGHT SNOW', spd: 0.95, fum: 1.15, miss: 1.1, green: 0.95, fx: { snow: 110, tint: 'rgba(230,240,255,0.08)' } },
  c_msnow: { name: 'MODERATE SNOW', spd: 0.9, fum: 1.25, miss: 1.15, green: 0.9, fx: { snow: 190, tint: 'rgba(230,240,255,0.14)' } },
  c_hsnow: { name: 'HEAVY SNOW', spd: 0.84, fum: 1.4, miss: 1.25, green: 0.85, fx: { snow: 340, tint: 'rgba(235,242,255,0.24)' } },
  c_frain: { name: 'FREEZING RAIN', spd: 0.9, fum: 2, miss: 1.3, green: 0.85, fx: { rain: 190, rc: '200,235,255', frost: 1, tint: 'rgba(180,215,240,0.12)' } },
  c_pellets: { name: 'ICE PELLETS', spd: 0.92, fum: 1.5, miss: 1.2, green: 0.9, fx: { hail: 140, hs: 2 } },
  c_graupel: { name: 'GRAUPEL', spd: 0.93, fum: 1.3, miss: 1.15, green: 0.9, fx: { hail: 80, hs: 3, snow: 70 } },
  c_hail: { name: 'HAIL', spd: 0.9, fum: 1.6, miss: 1.3, green: 0.85, fx: { hail: 170, hs: 4, tint: G + '0.18)' } },
  // Wind
  c_breezy: { name: 'BREEZY', green: 0.9, wind: [1, 1.8], fx: { streak: 18 } },
  c_windy: { name: 'WINDY', miss: 1.1, green: 0.75, wind: [2.4, 3.6], fx: { streak: 40 } },
  c_gusty: { name: 'GUSTY WINDS', miss: 1.15, green: 0.7, wind: [2, 4], gust: 1, fx: { streak: 50 } },
  c_strong: { name: 'STRONG WINDS', spd: 0.97, miss: 1.25, green: 0.6, wind: [4, 5.5], fx: { streak: 85 } },
  c_calm: { name: 'CALM', miss: 0.95, green: 1.1, fx: {} },
  c_dust: { name: 'DUST STORM', spd: 0.95, miss: 1.2, green: 0.7, wind: [3, 4.5], fx: { dust: '176,140,90', fog: 0.55, fogc: '186,150,100', streak: 30 } },
  c_sand: { name: 'SANDSTORM', spd: 0.92, miss: 1.3, green: 0.6, wind: [4, 5.5], fx: { dust: '222,186,116', fog: 0.72, fogc: '220,185,120', streak: 40 } },
  c_bsnow: { name: 'BLOWING SNOW', spd: 0.9, fum: 1.25, miss: 1.2, green: 0.7, wind: [3, 4.5], fx: { snow: 220, fog: 0.4, fogc: '235,240,248', streak: 20 } },
  // Hot and cold
  c_heat: { name: 'HEATWAVE', spd: 0.9, fx: { sun: 1, shimmer: 1, tint: 'rgba(255,140,40,0.12)' } },
  c_cold: { name: 'COLD WAVE', spd: 0.93, fum: 1.15, fx: { frost: 1, tint: 'rgba(120,170,255,0.12)' } },
  c_frost: { name: 'FROST', spd: 0.97, fum: 1.1, fx: { frost: 1, tint: 'rgba(235,245,255,0.08)' } },
  c_hfreeze: { name: 'HARD FREEZE', spd: 0.92, fum: 1.3, green: 0.9, fx: { frost: 2, tint: 'rgba(120,170,255,0.18)' } },
  c_humid: { name: 'HUMID', spd: 0.95, fum: 1.2, fx: { fog: 0.3, fogc: '205,225,205', tint: 'rgba(120,160,120,0.08)' } },
  c_dry: { name: 'DRY', fum: 0.8, fx: { sun: 1, tint: 'rgba(230,190,120,0.1)' } },
  c_wchill: { name: 'WIND CHILL', spd: 0.94, fum: 1.15, green: 0.8, wind: [2, 3], fx: { streak: 30, frost: 1, tint: 'rgba(120,170,255,0.08)' } },
  c_hindex: { name: 'HEAT INDEX', spd: 0.9, fum: 1.15, fx: { shimmer: 1, sun: 1, tint: 'rgba(255,120,40,0.16)' } },
  // Severe
  c_sstorm: { name: 'SEVERE THUNDERSTORMS', spd: 0.92, fum: 2, miss: 1.45, green: 0.75, wind: [2.5, 4], gust: 1, fx: { rain: 330, rs: 1.3, bolt: 2, streak: 20, tint: G + '0.36)' } },
  c_tornado: { name: 'TORNADO', spd: 0.95, fum: 1.4, miss: 1.35, green: 0.6, wind: [3, 5], gust: 1, fx: { tornado: 1, cloud: 12, dust: '120,110,100', tint: G + '0.22)' } },
  c_hurricane: { name: 'HURRICANE', spd: 0.88, fum: 2.2, miss: 1.5, green: 0.5, wind: [5, 6.5], gust: 1, fx: { rain: 340, rs: 1.4, streak: 60, tint: G + '0.34)' } },
  c_tropical: { name: 'TROPICAL STORM', spd: 0.92, fum: 1.9, miss: 1.35, green: 0.65, wind: [3.5, 5], fx: { rain: 270, rs: 1.2, streak: 30, tint: G + '0.26)' } },
  c_blizzard: { name: 'BLIZZARD', spd: 0.82, fum: 1.5, miss: 1.35, green: 0.6, wind: [4, 5.5], fx: { snow: 400, fog: 0.6, fogc: '240,244,250', streak: 25 } },
  c_icestorm: { name: 'ICE STORM', spd: 0.86, fum: 2.2, miss: 1.3, green: 0.8, fx: { rain: 170, rc: '200,235,255', hail: 40, hs: 2, frost: 2, tint: 'rgba(160,200,235,0.16)' } },
  c_microburst: { name: 'MICROBURST', miss: 1.3, green: 0.6, wind: [5, 6.5], gust: 1, fx: { rain: 220, rs: 1.6, streak: 50, tint: G + '0.2)' } },
  c_lightning: { name: 'LIGHTNING', fx: { bolt: 2, cloud: 8, tint: G + '0.18)' } },
  // Other
  c_rainbow: { name: 'RAINBOW', fum: 0.9, fx: { rainbow: 1, sun: 1 } },
  c_virga: { name: 'VIRGA', fx: { virga: 1, rain: 120, cloud: 8 } },
  c_dthunder: { name: 'DRY THUNDER', fx: { rumble: 1, cloud: 10, tint: G + '0.16)' } },
  c_lake: { name: 'LAKE-EFFECT SNOW', spd: 0.88, fum: 1.3, miss: 1.2, green: 0.85, wind: [1.5, 2.5], fx: { snow: 280, tint: 'rgba(230,240,255,0.16)' } },
};
for (const w of Object.values(CHAOS)) {
  w.spd = w.spd ?? 1; w.fum = w.fum ?? 1; w.miss = w.miss ?? 1; w.green = w.green ?? 1;
  w.chaos = true;
}
export const CHAOS_ORDER = Object.keys(CHAOS);

// What a weather does, in words (shown when the wheel stops and in the clear-weather vote)
export function wxInfo(w) {
  if (!w) return '';
  const out = [];
  if (w.spd < 0.93) out.push('EVERYONE IS A LOT SLOWER'); else if (w.spd < 1) out.push('A LITTLE SLOWER');
  if (w.fum >= 1.8) out.push('VERY SLIPPERY BALL'); else if (w.fum > 1.05) out.push('SLIPPERY BALL'); else if (w.fum < 1) out.push('EASIER TO HOLD ON TO THE BALL');
  if (w.miss >= 1.3) out.push('WILD THROWS'); else if (w.miss > 1.05) out.push('LESS ACCURATE THROWS'); else if (w.miss < 1) out.push('SHARPER THROWS');
  if (w.wind) out.push(w.gust ? 'GUSTS PUSH PASSES AND KICKS' : 'PASSES AND KICKS DRIFT WITH THE WIND');
  if (w.green < 0.8) out.push('MUCH SMALLER KICK GREEN ZONE'); else if (w.green < 1) out.push('SMALLER KICK GREEN ZONE'); else if (w.green > 1) out.push('BIGGER KICK GREEN ZONE');
  if (w.fx && w.fx.fog >= 0.5) out.push('HARD TO SEE FAR DOWNFIELD');
  return out.length ? out.join(' · ') + '.' : 'NO EFFECTS. NICE DAY FOR FOOTBALL!';
}
