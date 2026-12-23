// What every material in the attic shares: noise, a few clocks, and a way to add lines to the built-in shaders.
import type { Material } from 'three';

/** Shared by reference: change the value once and every material sees it. */
export const world = {
  uTime: { value: 0 },
  /** Fairy lights, 0 to 1. */
  uTree: { value: 1 },
  /** Morning, 0 to 1. */
  uDawn: { value: 0 },
  /** The flashlight, for things that are not lit in the normal way: frost, dust, glass. */
  uLampPos: { value: [0, 0, 0] as [number, number, number] },
  uLampDir: { value: [0, 0, -1] as [number, number, number] },
  uLampOn: { value: 1 },
  /** Snow that has found its way in. */
  uSnow: { value: 0 },
};

export const NOISE = /* glsl */ `
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float hash13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float vnoise3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm2(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + 17.1; a *= .5; } return s; }
float fbm3(vec3 p){ float s = 0., a = .5; for(int i=0;i<3;i++){ s += a*vnoise3(p); p = p*2.03 + 17.1; a *= .5; } return s; }
`;

/** Turns a height that was computed in the shader into a bump. `hgt` is in metres. */
const BUMP = /* glsl */ `
vec3 bumped(vec3 n, float hgt, float faceDir){
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * faceDir;
  vec2 dh = clamp(vec2(dFdx(hgt), dFdy(hgt)), -.02, .02);
  return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
}
`;

interface Patch {
  key: string;
  uniforms?: Record<string, { value: unknown }>;
  vertexHead?: string;
  /** May change `transformed`. */
  vertex?: string;
  fragmentHead?: string;
  color?: string;
  roughness?: string;
  metalness?: string;
  /** Sets `float hgt`, in metres. */
  height?: string;
  emissive?: string;
}

/**
 * Adds our own lines to one of the built-in materials, so its light and shadows keep working.
 * Shaders get vO (position in the object), vN (normal in the object) and vW (position in the room).
 */
export function patch<T extends Material>(m: T, p: Patch): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, world, p.uniforms ?? {});
    const uni = 'uniform float uTime, uTree, uDawn, uSnow;\nvarying vec3 vO, vN2, vW;\n';
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${uni}${NOISE}${p.vertexHead ?? ''}`)
      .replace(
        '#include <project_vertex>',
        `vO = position; vN2 = normal;\n${p.vertex ?? ''}\n#include <project_vertex>\n{ vec4 wp = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwp = instanceMatrix * wp;\n#endif\nvW = (modelMatrix * wp).xyz; }`,
      );
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${uni}${NOISE}${p.fragmentHead ?? ''}`);
    if (p.height) f = f.replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${BUMP}`);
    if (p.color) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${p.color}`);
    if (p.roughness) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${p.roughness}`);
    if (p.metalness) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${p.metalness}`);
    if (p.height) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ float hgt = 0.;\n${p.height}\nnormal = bumped(normal, hgt, faceDirection); }`);
    if (p.emissive) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${p.emissive}`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => p.key;
  return m;
}
