// Posproceso propio de la v3 (sin librerías nuevas): la escena se pinta en una textura y un cuadro a pantalla completa le aplica la
// gradación de color: sombras hacia el azul frío, luces hacia el ámbar, naranjas más saturados, curva de tono y viñeta suave.
// Curva de tono: ajuste ACES de Krzysztof Narkowicz («ACES Filmic Tone Mapping Curve», 2016, dominio público).
// Se puede apagar en Opciones (tecla O): entonces el juego pinta directo en pantalla, como en la v2.
import * as THREE from "/juegos/_vendor/three.module.min.js";

const FRAG = /* glsl */`
uniform sampler2D tEscena; uniform float uFrio, uFuerza, uGris; varying vec2 vUv;
vec3 aces(vec3 x) { return clamp((x*(2.51*x + 0.03))/(x*(2.43*x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = texture2D(tEscena, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // sombras frías, luces ámbar (más marcado en la estación fría)
  float k = uFuerza*(0.75 + 0.25*uFrio), luz = smoothstep(0.04, 0.55, lum);
  c *= mix(vec3(1.0), mix(vec3(0.90, 0.97, 1.12), vec3(1.09, 1.01, 0.90), luz), k);
  // naranjas y ocres más saturados; el resto, un punto más
  float naranja = clamp((c.r - c.b)*2.2, 0.0, 1.0)*step(c.g, c.r)*step(c.b, c.g);
  c = mix(vec3(lum), c, 1.0 + (0.08 + 0.30*naranja)*uFuerza - uGris); // con lluvia o nieve, colores más apagados
  c *= mix(vec3(1.0), vec3(0.94, 0.99, 1.05), uGris*2.0);
  c = aces(c*1.32);
  c = pow(c, vec3(1.0/2.2));
  vec2 d = vUv - 0.5; c *= 1.0 - 0.22*uFuerza*dot(d, d)*1.6;
  gl_FragColor = vec4(c, 1.0);
}`;
export function crearPost(renderer) {
  const tam = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(tam.x, tam.y, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true });
  const uniforms = { tEscena: { value: rt.texture }, uFrio: { value: 0 }, uFuerza: { value: 1 }, uGris: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, fragmentShader: FRAG, toneMapped: false,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }" });
  const cuadro = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); cuadro.frustumCulled = false;
  const escenaCuadro = new THREE.Scene(); escenaCuadro.add(cuadro); const cam = new THREE.Camera();
  const api = { activo: true, uniforms, pasadas: 0,
    tamano() { renderer.getDrawingBufferSize(tam); rt.setSize(tam.x, tam.y); },
    pintar(escena, camara) {
      if (!api.activo) { renderer.setRenderTarget(null); renderer.render(escena, camara); return; }
      renderer.setRenderTarget(rt); renderer.render(escena, camara); const llamadas = renderer.info.render.calls, tris = renderer.info.render.triangles;
      renderer.setRenderTarget(null); renderer.render(escenaCuadro, cam); api.llamadas = llamadas; api.triangulos = tris; api.pasadas++;
    } };
  return api;
}
