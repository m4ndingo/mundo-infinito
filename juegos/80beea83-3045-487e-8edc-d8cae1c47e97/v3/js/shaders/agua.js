// Agua de charcas y lagunas (v3): reflejo del cielo según el ángulo de la vista, espuma en el borde, placas de hielo junto a la orilla en la
// estación fría y lámina helada completa en las charcas altas.
// Placas de hielo (struct Floe, deposit, field), hash y noise2:
// adaptado de glsl-studies/ice/lib/06_pancake_ice_with_raised_rims.glsl (MIT). El hash es «Hash without Sine» de David Hoskins (MIT),
// ver THIRD_PARTY_NOTICES.md de glsl-studies.
import * as THREE from "/juegos/_vendor/three.module.min.js";

const VERT = /* glsl */`
varying vec2 vP; varying vec3 vMundo;
#include <fog_pars_vertex>
void main() {
  vP = position.xy;
  vec4 m = modelMatrix * vec4(position, 1.0); vMundo = m.xyz;
  vec4 mvPosition = viewMatrix * m; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
uniform float uT, uFrio, uHelada, uLuz; uniform vec3 uCielo, uAgua;
varying vec2 vP; varying vec3 vMundo;
#include <fog_pars_fragment>
float hash(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031,.11369,.13787)); q += dot(q, q.yzx + 19.19); return fract((q.x + q.y) * q.z); }
float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.0), f.x), f.y); }
float sq(float x) { return x*x; }
mat2 rotate2(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
struct Floe { float h; float salt; float rim; float surface; float shadow; };
void deposit(inout Floe hit, float radius, vec2 d, float seed, float jag, float slush) {
  float shape = length(d) + .06*radius*sin(3.0*atan(d.y, d.x) + seed*8.0) + (.15*jag - .072)*radius;
  float margin = radius - shape;
  float ridgeWidth = radius*(.061 + .075*seed)*(.83 + .41*slush);
  float ridge = exp(-sq((margin - .86*ridgeWidth)/ridgeWidth));
  float wall = smoothstep(-.014, .017, margin);
  float h = (.034 + .065*seed + .08*ridge)*wall;
  hit.shadow = max(hit.shadow, exp(-sq((margin + .034)/.047)));
  if (h > .001 && (hit.h < .001 || seed > hit.salt)) hit = Floe(h, seed, ridge, smoothstep(.005, .031, margin), hit.shadow);
}
Floe field(vec2 p) { // una sola escala de placas (el estudio usa dos): basta para un estanque visto de lejos
  Floe h = Floe(0.0, 0.0, 0.0, 0.0, 0.0);
  float jag = noise2(p*11.0), slush = noise2(p*14.0);
  vec2 grid = p/1.12;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = floor(grid) + vec2(i, j); float s = hash(id + 5.2);
    vec2 center = id + .5 + .76*(vec2(hash(id + 2.8), hash(id + 4.1)) - .5);
    vec2 d = rotate2(s*6.28)*((grid - center)*1.12); d.y *= .90 + .27*hash(id + 7.3);
    deposit(h, 1.12*(.28 + .40*s), d, s, jag, slush);
  }
  return h;
}
void main() {
  float r = length(vP); vec2 w = vMundo.xz;
  vec3 V = normalize(cameraPosition - vMundo); float fres = pow(1.0 - max(V.y, 0.0), 3.0);
  float ond = noise2(w*0.9 + uT*0.25)*0.6 + noise2(w*2.3 - uT*0.4)*0.4;
  vec3 col = mix(uAgua, uCielo, clamp(0.16 + 0.78*fres + (ond - 0.5)*0.3, 0.0, 1.0));
  float alfa = 0.84;
  // espuma en el borde, que va y viene
  float borde = r + 0.035*sin(uT*1.2 + atan(vP.y, vP.x)*6.0) + 0.05*(noise2(w*1.6 + uT*0.2) - 0.5);
  float esp = smoothstep(0.86, 0.97, borde);
  col = mix(col, vec3(0.78, 0.84, 0.86), esp*0.8*(1.0 - uHelada));
  // hielo: placas junto a la orilla (estación fría) o lámina completa (charca helada)
  float cubre = uHelada > 0.5 ? 1.0 : uFrio*smoothstep(0.42, 0.78, r + 0.16*(noise2(w*0.3) - 0.5));
  if (cubre > 0.01) {
    Floe f = field(w*0.6); float placa = f.surface*step(0.001, f.h);
    vec3 hielo = mix(vec3(0.40, 0.50, 0.60), vec3(0.62, 0.70, 0.76), f.rim);
    if (uHelada > 0.5) { vec3 base = vec3(0.30, 0.44, 0.57) - 0.08*f.shadow + 0.06*fres; col = mix(base, hielo, placa*0.85); alfa = 0.98; }
    else { col = mix(col, hielo, placa*cubre); alfa = mix(alfa, 0.97, placa*cubre); }
  }
  gl_FragColor = vec4(col*uLuz, alfa);
  #include <fog_fragment>
}`;
export const uAgua = { uT: { value: 0 }, uFrio: { value: 0 }, uLuz: { value: 1 }, uCielo: { value: new THREE.Color(0xcfe0e8) }, uAgua: { value: new THREE.Color(0x2f7f96) } };
function material(helada) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, fog: true, depthWrite: !!helada,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: uAgua.uT, uFrio: uAgua.uFrio, uLuz: uAgua.uLuz, uCielo: uAgua.uCielo, uAgua: uAgua.uAgua, uHelada: { value: helada ? 1 : 0 } } });
}
export const matCharcaAgua = material(false), matCharcaHelada = material(true);
