import { MeshStandardMaterial, type CanvasTexture } from "three";
import { SHOP_KINDS } from "./shopKinds";
import { ROOM_COLUMNS, ROOM_M, ROOM_ROWS } from "./shopPaint";

/** Added to the number of a kind for a shop with its shutter down. */
export const SHUT = 32;
const HALL = SHOP_KINDS.indexOf("hall");

const number = (value: number): string => value.toFixed(3);

/**
 * Shop windows with a room behind them. Every pane is one flat face; the picture follows the eye through the glass
 * to the floor, the shelves and the display, so the shop has depth while walking past and costs no extra corners.
 * The pane carries `shop`: its width, its height, its kind, and a steady number of its own.
 */
export function createShopGlass(rooms: CanvasTexture): { material: MeshStandardMaterial; /** Call after `surroundings.apply`. */ dress(): void; /** `open`: share of the shops that are still lit, beside the early evening. */ setNight(amount: number, open: number): void } {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.05 }), shopNight = { value: 0 }, shopDark = { value: 0.3 };
  const dress = (): void => {
    const before = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, { shopRooms: { value: rooms }, shopNight, shopDark });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 shop; varying vec4 vShop; varying vec2 vPane; varying vec3 vFront;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShop = shop; vPane = uv; vFront = normal;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          uniform sampler2D shopRooms; uniform float shopNight; uniform float shopDark;
          varying vec4 vShop; varying vec2 vPane; varying vec3 vFront;
          float shopRough = 0.05; vec3 shopLight = vec3(0.0);
          vec4 shopPicture(float cell, vec2 at, vec2 across, vec2 down) {
            vec2 grid = vec2(${number(ROOM_COLUMNS)}, ${number(ROOM_ROWS)}), place = vec2(mod(cell, grid.x), grid.y - 1.0 - floor(cell / grid.x));
            return textureGrad(shopRooms, (place + 0.012 + vec2(fract(at.x), clamp(at.y, 0.0, 1.0)) * 0.976) / grid, across / grid, down / grid);
          }
          float shopBar(float where, float half_, float soft) { return 1.0 - smoothstep(half_ - soft, half_ + soft, abs(where)); }`)
        .replace("#include <map_fragment>", `{
          float wide = vShop.x, tall = vShop.y, luck = vShop.w, isShut = step(${number(SHUT - 0.5)}, vShop.z), kind = floor(vShop.z - isShut * ${number(SHUT)} + 0.5);
          float isHall = step(${number(HALL - 0.5)}, kind);
          vec2 soft = max(fwidth(vPane), vec2(0.004));
          vec3 front = normalize(vFront), sight = normalize(vCity - cameraPosition), right = vec3(front.z, 0.0, -front.x);
          vec3 ray = vec3(dot(sight, right), sight.y, max(-dot(sight, front), 0.03));
          ray.xy += vec2(lessThan(abs(ray.xy), vec2(1e-4))) * 1e-4;
          float deep = 2.8 + fract(luck * 7.3) * 2.4;
          vec3 reach = vec3((step(0.0, ray.x) * wide - vPane.x) / ray.x, (step(0.0, ray.y) * tall - vPane.y) / ray.y, deep / ray.z);
          float hit = min(reach.x, min(reach.y, reach.z));
          vec3 spot = vec3(vPane, 0.0) + ray * hit;
          float away = max(distance(vCity, cameraPosition), 0.5), grow = (away + hit) / away;
          vec2 size = vec2(${number(ROOM_M.wide)}, ${number(ROOM_M.tall)}), across = dFdx(vPane) / size * grow, down = dFdy(vPane) / size * grow;
          vec3 floorTone = mix(vec3(0.30, 0.27, 0.23), vec3(0.42, 0.30, 0.19), step(0.5, fract(luck * 13.1)));
          vec3 room;
          if (reach.z <= hit) room = shopPicture(kind * 2.0, vec2(spot.x / size.x + luck, spot.y / size.y), across, down).rgb;
          else if (reach.x <= hit) room = shopPicture(kind * 2.0, vec2(spot.z / size.x + luck * 3.0, spot.y / size.y), across, down).rgb * 0.72;
          else if (ray.y < 0.0) {
            vec2 tile = fract(spot.xz / 0.6);
            room = floorTone * (1.0 - 0.25 * step(0.95, max(tile.x, tile.y)) * (1.0 - smoothstep(6.0, 25.0, away)));
          } else room = mix(vec3(0.55), vec3(2.2, 2.1, 1.9), step(abs(fract(spot.z / 1.4) - 0.5), 0.12) * step(0.3, spot.x) * step(spot.x, wide - 0.3));
          room *= 1.12 - 0.13 * spot.z;

          float doorWide = mix(1.0, wide, isHall), doorAt = isHall > 0.5 ? wide * 0.5 : (luck < 0.5 ? 0.5 : wide - 0.5);
          float isDoor = step(abs(vPane.x - doorAt), doorWide * 0.5);
          float near = 0.55 / ray.z;
          vec2 shown = vPane + ray.xy * near;
          if (near < hit && abs(shown.x - doorAt) > doorWide * 0.5 && isHall < 0.5) {
            vec4 display = shopPicture(kind * 2.0 + 1.0, vec2(shown.x / size.x + fract(luck * 5.0), shown.y / size.y), across, down);
            room = mix(room, display.rgb / max(display.a, 0.02) * 1.05, display.a);
          }

          // The frame: posts, a bar over the door, and a solid foot under the glass.
          float glassWide = wide - doorWide, panes = max(1.0, ceil(glassWide / 1.7)), glassFrom = luck < 0.5 ? doorWide : 0.0;
          float along = (vPane.x - glassFrom) / max(glassWide, 0.01) * panes, post = isHall > 0.5 ? 1.0 : abs(along - floor(along + 0.5)) * glassWide / panes;
          float frame = max(shopBar(vPane.x, 0.06, soft.x), shopBar(vPane.x - wide, 0.06, soft.x));
          frame = max(frame, max(shopBar(vPane.y - tall, 0.07, soft.y), shopBar(vPane.y - 2.18, 0.04, soft.y)));
          frame = max(frame, mix(shopBar(post, 0.035, soft.x), max(shopBar(abs(vPane.x - doorAt) - doorWide * 0.5, 0.05, soft.x), isHall * shopBar(vPane.x - doorAt, 0.04, soft.x)), isDoor));
          float foot = mix(0.34 * step(0.35, fract(luck * 3.7)) + 0.06, mix(0.16, 0.95, isHall), isDoor);
          frame = max(frame, 1.0 - smoothstep(foot - soft.y, foot + soft.y, vPane.y));
          float handle = isDoor * shopBar(vPane.x - doorAt - doorWide * mix(0.36, 0.06, isHall), 0.018, soft.x) * shopBar(vPane.y - 1.05, 0.22, soft.y);
          float tone = fract(luck * 23.0);
          vec3 metal = tone < 0.3 ? vec3(0.03) : tone < 0.5 ? vec3(0.5, 0.51, 0.52) : tone < 0.68 ? vec3(0.62, 0.6, 0.55) : tone < 0.84 ? vec3(0.16, 0.09, 0.05) : vec3(0.05, 0.11, 0.09);

          vec3 slat = (tone < 0.55 ? vec3(0.42, 0.43, 0.43) : tone < 0.8 ? vec3(0.17, 0.25, 0.32) : vec3(0.2, 0.27, 0.22)) * (0.86 + 0.14 * sin(vPane.y * 62.0) * (1.0 - smoothstep(0.02, 0.05, soft.y)));
          slat *= 0.75 + 0.25 * smoothstep(0.0, 0.5, vPane.y);
          float solid = max(max(frame, handle), isShut);
          diffuseColor.rgb = vColor.rgb * mix(vec3(0.012), mix(mix(metal, vec3(0.55), handle), slat, isShut), solid);
          shopRough = mix(0.05, 0.55, solid);
          float lit = mix(1.0, step(shopDark, fract(luck * 31.0)), shopNight * 0.999);
          shopLight = room * (1.0 - solid) * mix(vec3(0.42), mix(vec3(0.05), vec3(1.25, 1.02, 0.74), max(lit, isHall * 0.35)), shopNight);
        }`)
        .replace("#include <color_fragment>", "")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = shopRough;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += shopLight;");
    };
    material.customProgramCacheKey = () => `${key} shop`;
  };
  return { material, dress, setNight: (amount, open) => { shopNight.value = amount; shopDark.value = 1 - 0.7 * open; } };
}
