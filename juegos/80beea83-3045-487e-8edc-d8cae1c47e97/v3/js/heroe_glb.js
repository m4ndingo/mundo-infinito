// Explorador a partir del GLB subido (../subidos/modelo-explorador.glb), tramo «GLB tal cual»: sin recolorear ni añadir nada.
// El GLB solo trae el clip de caminar; el resto de animaciones se hacen por código girando sus huesos (24, sin dedos).
// Si el GLB falta o no carga, se usa un explorador procedural.
import * as THREE from "/juegos/_vendor/three.module.min.js";
import { instanciar, hayGLB, precargarGLB } from "./glb.js";
import { crearHeroe, animarHumano } from "./modelos.js";

export const ESTADOS_GLB = ["reposo", "andar", "correr", "saltar", "caer", "rodar", "destello", "interactuar", "dano", "muerte", "victoria"];
// De dónde sale cada animación (para el visor del laboratorio)
export const ORIGEN = { andar: "clip walking_man", correr: "por código", nadar: "clip lento" };
const UN_TIRO = { interactuar: 0.7, dano: 0.4, muerte: 1.0, victoria: 2.4 }; // duración en s

// Poses por código: giros (x, y, z en radianes) que se aplican sobre la pose de reposo del hueso (o sobre el clip, si el estado lo usa).
// Ejes medidos con capturas de trabajo sobre este esqueleto (ver lab/trabajo/explorador-*).
// En este esqueleto: brazo x+ = sube de lado, x− = baja; brazo z = cruza por delante (derecho z+, izquierdo z−); antebrazo z = dobla el codo
// (derecho z+, izquierdo z−); muslo x− = adelante, x+ = atrás; pierna x+ = dobla la rodilla; columna y cabeza x+ = hacia delante.
const POSES = {
  reposo: { RightArm: [-0.55, 0, 0.1], LeftArm: [-0.55, 0, -0.1], RightForeArm: [0, 0, 0.25], LeftForeArm: [0, 0, -0.25] }, // baja los brazos desde la pose en A
  correr: { Spine: [0.22, 0, 0] }, // el braceo de la carrera se hace aparte (ver «correr» en animar)
  // Salto largo (propuesta 3, aprobada por el usuario con su hoja): sube en zancada con brazos de carrera y cae con las piernas por delante y los brazos atrás. Sobre la pose de reposo.
  saltoSube: { Spine: [0.2, 0, 0], RightUpLeg: [-1.15, 0, 0], RightLeg: [1.35, 0, 0], LeftUpLeg: [0.55, 0, 0], LeftLeg: [0.55, 0, 0], LeftArm: [-0.55, 0, -0.95], LeftForeArm: [0, 0, -1.2], RightArm: [-0.55, 0, -0.55], RightForeArm: [0, 0, 0.9] },
  saltoCae: { Spine: [0.38, 0, 0], RightUpLeg: [-1.05, 0, 0], RightLeg: [0.35, 0, 0], LeftUpLeg: [-0.9, 0, 0], LeftLeg: [0.45, 0, 0], LeftArm: [-0.55, 0, 0.5], LeftForeArm: [0, 0, -0.5], RightArm: [-0.55, 0, -0.5], RightForeArm: [0, 0, 0.5] },
  rodar: { Spine: [0.6, 0, 0], Spine01: [0.4, 0, 0], Spine02: [0.4, 0, 0], Head: [0.4, 0, 0], RightUpLeg: [-1.7, 0, 0], LeftUpLeg: [-1.7, 0, 0], RightLeg: [2.0, 0, 0], LeftLeg: [2.0, 0, 0],
    RightArm: [0.25, 0, 0.7], LeftArm: [0.25, 0, -0.7], RightForeArm: [0, 0, 1.15], LeftForeArm: [0, 0, -1.15] },
  // sobre «reposo»: el brazo derecho se estira al frente con la palma abierta y el cuerpo acompaña con un paso
  destello: { RightArm: [2.0, -0.5, 0.65], RightForeArm: [0, 0, -0.25], LeftArm: [0, 0, 0.35], Spine: [0.1, 0, 0], RightUpLeg: [-0.35, 0, 0], RightLeg: [0.3, 0, 0], LeftUpLeg: [0.2, 0, 0] },
  interactuar: { Spine: [0.45, 0, 0], Spine02: [0.3, 0, 0], RightArm: [1.3, -0.5, 0.65], RightForeArm: [0, 0, 0.1], RightUpLeg: [-0.5, 0, 0], LeftUpLeg: [-0.5, 0, 0], RightLeg: [0.9, 0, 0], LeftLeg: [0.9, 0, 0] },
  dano: { Spine: [-0.3, 0, 0], Head: [-0.3, 0, 0], RightArm: [0.85, 0, -0.4], LeftArm: [0.85, 0, 0.4], RightUpLeg: [-0.2, 0, 0] },
  muerte: { RightArm: [0.95, 0, -0.3], LeftArm: [0.95, 0, 0.3], RightUpLeg: [0, 0, 0.15], LeftUpLeg: [0, 0, -0.15], Head: [-0.2, 0, 0] },
  victoria: { RightArm: [2.2, -0.5, 0.65], RightForeArm: [0, 0, -0.25], LeftForeArm: [0, 0, -0.9], Head: [-0.15, 0, 0], Spine: [-0.08, 0, 0] }, // señala el horizonte
};

export function crearHeroeGLB() {
  const grupo = new THREE.Group(); grupo.name = "heroe";
  const proc = crearHeroe(); grupo.add(proc);
  let glb = null, estadoActual = "", tPrev = null, tiro = null, manual = null;
  const reposo = new Map(), actual = new Map(), pistas = [], _q = new THREE.Quaternion(), _e = new THREE.Euler(), _obj = new THREE.Quaternion();
  let durClip = 1, cuerpo = null, hipsY = null, hipsBase = 0, faseBrazos = 0, brazos = null, piernas = null;
  const EJE_X = new THREE.Vector3(1, 0, 0), EJE_Z = new THREE.Vector3(0, 0, 1), _lat = new THREE.Quaternion();

  // Muestra el clip de caminar en el instante t (s) y deja el resultado en «obj» (Map hueso → cuaternión)
  function clipEn(t, obj) {
    const tt = ((t % durClip) + durClip) % durClip;
    for (const p of pistas) { const v = p.interp.evaluate(tt); obj.set(p.hueso, (obj.get(p.hueso) || new THREE.Quaternion()).fromArray(v)); }
    return hipsY ? hipsY.evaluate(tt)[1] : hipsBase;
  }
  const destino = new Map();
  function aplicar(pose, k = 1) { // suma una pose por código (giros sobre lo que ya hay en «destino»)
    for (const [n, g] of Object.entries(pose)) { const h = glb.huesos[n]; if (!h) continue; const q = destino.get(h); q.multiply(_q.setFromEuler(_e.set(g[0] * k, g[1] * k, g[2] * k))); }
  }

  const api = { esGLB: false, clips: [], proc, get estado() { return estadoActual; }, listo: null,
    // posición en el mundo delante de la palma derecha (origen del destello de la gema)
    palma() {
      grupo.updateMatrixWorld(true);
      if (glb && glb.huesos.RightHand) { const p = glb.huesos.RightHand.getWorldPosition(new THREE.Vector3()), d = new THREE.Vector3(0, 0, 1).transformDirection(grupo.matrixWorld); return p.addScaledVector(d, 0.28); }
      return grupo.localToWorld(new THREE.Vector3(-0.25, 1.25, 0.7));
    },
    disparar(nombre) { if (UN_TIRO[nombre]) tiro = { nombre, t: 0, dur: UN_TIRO[nombre], fijo: nombre === "muerte" }; },
    reiniciar() { tiro = null; },
    poseManual(p) { manual = p; }, // solo para pruebas: fija una pose por código
    animar(estado, t, extra = {}) {
      if (!glb) { if (estado) { estadoActual = estado; animarHumano(proc, ({ destello: "golpe", nadar: "andar" })[estado] || (ESTADOS_GLB.includes(estado) && !UN_TIRO[estado] ? estado : "reposo"), t, extra); } return; }
      const ahora = t ?? performance.now() / 1000, dt = tPrev == null ? 0 : Math.min(0.1, Math.max(0, ahora - tPrev)); tPrev = ahora;
      if (!estado) estado = estadoActual || "reposo";
      let p = extra.progreso;
      if (tiro) { tiro.t += dt; if (!tiro.fijo && tiro.t >= tiro.dur) tiro = null; else if (tiro.fijo || estado === "reposo" || estado === "andar" || estado === "correr") { estado = tiro.nombre; p = Math.min(1, tiro.t / tiro.dur); } }
      estadoActual = estado;
      // 1) pose de partida: reposo o un instante del clip
      let y = hipsBase, giroX = 0, alza = 0, rapidez = 14;
      const delClip = (tc) => { y = clipEn(tc, destino); };
      const deReposo = () => { for (const [h, q] of reposo) destino.set(h, (destino.get(h) || new THREE.Quaternion()).copy(q)); };
      const s = Math.sin, golpe = (x) => s(Math.min(1, Math.max(0, x)) * Math.PI); // 0→1→0
      if (manual) { deReposo(); aplicar(manual); }
      else if (estado === "andar") { delClip(ahora * 1.0); rapidez = 30; }
      else if (estado === "nadar") { delClip(ahora * 0.6); rapidez = 30; }
      else if (estado === "correr") { delClip(ahora * 1.85); aplicar(POSES.correr); rapidez = 30;
        // Braceo atlético: el clip de andar deja los brazos atrás, así que al correr los brazos se ponen por código:
        // pegados al costado, codos a ~90° y balanceo adelante y atrás, cada brazo al contrario que su pierna
        const f = (ahora * 1.85 / durClip) * Math.PI * 2 + faseBrazos, b = Math.sin(f) * 0.75;
        if (brazos && piernas) { // Carrera completa por código, en el espacio del modelo (propuesta 3, aprobada por el usuario con su hoja de contacto)
          deReposo(); rapidez = 40;
          aplicar({ Spine: [0.3, 0, 0], Spine01: [0.14, 0, 0], Spine02: [0.08, 0, 0], neck: [-0.22, 0, 0], Head: [-0.1, 0, 0] }); // tronco inclinado, mirada al frente
          const fc = ahora * 9 * Math.min(2, Math.sqrt(window.opcionesJuego?.correr ?? 1)); // ~0,7 s por ciclo; algo más viva si se sube la velocidad al correr
          let alcance = 0; // lo que baja el pie más bajo desde la cadera (para apoyarlo en el suelo)
          for (const L of brazos) {
            const sw = Math.sin(fc) * L.signo;                     // +1 = brazo atrás, −1 = brazo adelante
            const th = 0.22 + sw * 0.85;                           // el codo llega bien atrás
            const codo = -(1.4 + Math.max(0, -sw) * 0.45);         // más cerrado cuando el brazo va delante
            const abre = _lat.setFromAxisAngle(EJE_Z, -0.24 * L.signo); // brazos algo separados del cuerpo (vistos de frente)
            const Wa = _obj.setFromAxisAngle(EJE_X, th).multiply(abre).multiply(L.brazoAbajo).clone();
            destino.get(L.brazo).copy(L.padreInv).multiply(Wa);
            destino.get(L.ante).copy(Wa.invert()).multiply(_q.setFromAxisAngle(EJE_X, th + codo).multiply(abre).multiply(L.anteAbajo));
          }
          for (const L of piernas) {
            const pf = fc + (L.signo > 0 ? Math.PI : 0), sn = Math.sin(pf), cs = Math.cos(pf); // sn = −1: muslo adelante; cs < 0: pierna en el aire
            const th = -0.22 + sn * 0.9;                           // muslo: rodilla alta delante, pierna estirada atrás
            const rod = Math.min(2.0, 0.22 + 0.85 * Math.max(0, sn) + 1.15 * Math.max(0, -cs) + 1.5 * Math.max(0, -sn) * Math.max(0, 0.6 - cs)); // rodilla
            const cierra = _lat.setFromAxisAngle(EJE_Z, 0.13 * L.signo); // piernas más juntas: los pies pisan casi en línea
            const Wm = _obj.setFromAxisAngle(EJE_X, th).multiply(cierra).multiply(L.musloAbajo).clone();
            destino.get(L.muslo).copy(L.padreInv).multiply(Wm);
            destino.get(L.pierna).copy(Wm.invert()).multiply(_q.setFromAxisAngle(EJE_X, th + rod).multiply(cierra).multiply(L.piernaAbajo));
            alcance = Math.max(alcance, L.largoMuslo * Math.cos(th) + L.largoPierna * Math.cos(th + rod));
          }
          // el cuerpo baja lo justo para que el pie de apoyo toque el suelo; si ninguna pierna llega (fase de vuelo), como mucho 9 cm
          alza = Math.max(-0.09, alcance - (piernas[0].largoMuslo + piernas[0].largoPierna)) - 0.01;
        } else {
        for (const n of ["RightShoulder", "LeftShoulder", "RightArm", "LeftArm", "RightForeArm", "LeftForeArm", "RightHand", "LeftHand"]) { const h = glb.huesos[n]; if (h) destino.get(h).copy(reposo.get(h)); }
        aplicar({ RightArm: [-0.62, 0, 0.3 + b * 0.6], LeftArm: [-0.62, 0, -0.3 + b * 0.6], RightForeArm: [0, 0, 1.1 + Math.max(0, b) * 0.3], LeftForeArm: [0, 0, -1.1 - Math.max(0, -b) * 0.3] }); } } // los brazos quedan siempre por delante del costado
      else if (estado === "saltar") { deReposo(); aplicar(POSES.saltoSube); rapidez = 18; }
      else if (estado === "caer") { deReposo(); aplicar(POSES.saltoCae); rapidez = 10; }
      else if (estado === "rodar") { deReposo(); aplicar(POSES.reposo); aplicar(POSES.rodar); giroX = (p ?? 0) * Math.PI * 2; alza = -0.42 * golpe(p ?? 0); rapidez = 40; }
      else if (estado === "destello") { deReposo(); aplicar(POSES.reposo); aplicar(POSES.destello, 0.35 + 0.65 * golpe((p ?? 0) * 1.6)); rapidez = 40; }
      else if (estado === "interactuar") { deReposo(); aplicar(POSES.reposo); aplicar(POSES.interactuar, golpe(p ?? 0)); alza = -0.24 * golpe(p ?? 0); } // se agacha: baja la cadera para no despegar los pies
      else if (estado === "dano") { deReposo(); aplicar(POSES.reposo); aplicar(POSES.dano, golpe(p ?? 0)); rapidez = 40; }
      else if (estado === "muerte") { deReposo(); aplicar(POSES.reposo); aplicar(POSES.muerte); giroX = -Math.min(1, (p ?? 1) * 1.6) * Math.PI / 2; alza = -0.72 * Math.min(1, (p ?? 1) * 1.6); }
      else if (estado === "victoria") { deReposo(); aplicar(POSES.reposo); aplicar(POSES.victoria, Math.min(1, (p ?? 1) * 4)); }
      else { deReposo(); aplicar(POSES.reposo); // reposo: respiración y balanceo leve
        aplicar({ Spine: [s(ahora * 1.8) * 0.02, 0, 0], Spine02: [s(ahora * 1.8) * 0.015, 0, 0], Head: [0, s(ahora * 0.6) * 0.12, 0] }); }
      // 2) transición suave hacia la pose de destino
      const k = dt === 0 ? 1 : 1 - Math.exp(-dt * rapidez);
      for (const [h, q] of destino) { const a = actual.get(h); a.slerp(q, k); h.quaternion.copy(a); }
      if (glb.huesos.Hips) glb.huesos.Hips.position.y += (y - glb.huesos.Hips.position.y) * k;
      // 3) giro de todo el cuerpo (voltereta, caída)
      cuerpo.rotation.x = estado === "rodar" ? giroX : cuerpo.rotation.x + ((Math.abs(cuerpo.rotation.x) > Math.PI ? 0 : giroX) - (Math.abs(cuerpo.rotation.x) > Math.PI ? 0 : cuerpo.rotation.x)) * k;
      if (estado !== "rodar" && Math.abs(cuerpo.rotation.x) > Math.PI) cuerpo.rotation.x = 0; // fin de la voltereta
      cuerpo.position.y += (alza - cuerpo.position.y) * (estado === "rodar" ? 1 : k);
    },
  };

  function usarGLB() {
    const inst = instanciar("explorador"); if (!inst) return;
    glb = inst; grupo.remove(proc);
    // «cuerpo» gira alrededor de la cadera para la voltereta y la caída
    cuerpo = new THREE.Group(); const pivote = new THREE.Group(); pivote.position.y = 0.9; inst.obj.position.y = -0.9; cuerpo.add(inst.obj); pivote.add(cuerpo); grupo.add(pivote);
    for (const h of Object.values(inst.huesos)) { reposo.set(h, h.quaternion.clone()); actual.set(h, h.quaternion.clone()); destino.set(h, h.quaternion.clone()); }
    hipsBase = inst.huesos.Hips ? inst.huesos.Hips.position.y : 0;
    const clip = inst.clips[0];
    if (clip) { durClip = clip.duration;
      for (const tr of clip.tracks) { const i = tr.name.lastIndexOf("."), n = tr.name.slice(0, i), prop = tr.name.slice(i + 1), h = inst.huesos[n]; if (!h) continue;
        if (prop === "quaternion") pistas.push({ hueso: h, interp: tr.createInterpolant() }); else if (prop === "position" && n === "Hips") hipsY = tr.createInterpolant(); } }
    // Fase del braceo: se busca en el clip el instante en que el muslo derecho va más adelantado (giro x más negativo)
    // y se hace coincidir con el brazo derecho más atrasado, para que cada brazo vaya al contrario que su pierna
    const pm = pistas.find(x => x.hueso === inst.huesos.RightUpLeg);
    if (pm) { const inv = reposo.get(pm.hueso).clone().invert(), q = new THREE.Quaternion(), e = new THREE.Euler(); let mejor = 0, min = Infinity;
      for (let i = 0; i < 48; i++) { q.fromArray(pm.interp.evaluate(durClip * i / 48)); e.setFromQuaternion(inv.clone().multiply(q)); if (e.x < min) { min = e.x; mejor = i / 48; } }
      faseBrazos = -Math.PI / 2 - mejor * Math.PI * 2; }
    // Datos para el braceo en el espacio del modelo: con los brazos colgando rectos junto al cuerpo, orientación (respecto a la raíz
    // del modelo) del brazo, del antebrazo y del hueso padre (hombro). El eje X del modelo es el lateral: girar sobre él = adelante/atrás.
    { const H = inst.huesos, raizInv = new THREE.Quaternion(), wq = (h) => raizInv.clone().multiply(h.getWorldQuaternion(new THREE.Quaternion()));
      const baja = { RightArm: [-0.62, 0, 0.02], LeftArm: [-0.62, 0, -0.02] };
      for (const [n, g] of Object.entries(baja)) if (H[n]) H[n].quaternion.copy(reposo.get(H[n])).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...g)));
      grupo.updateMatrixWorld(true); raizInv.copy(grupo.getWorldQuaternion(new THREE.Quaternion())).invert();
      if (H.RightArm && H.LeftArm && H.RightForeArm && H.LeftForeArm) brazos = [["Right", 1], ["Left", -1]].map(([lado, signo]) => ({ signo, brazo: H[lado + "Arm"], ante: H[lado + "ForeArm"],
        padreInv: wq(H[lado + "Arm"].parent).invert(), brazoAbajo: wq(H[lado + "Arm"]), anteAbajo: wq(H[lado + "ForeArm"]) }));
      if (H.RightUpLeg && H.LeftUpLeg && H.RightLeg && H.LeftLeg) piernas = [["Right", 1], ["Left", -1]].map(([lado, signo]) => ({ signo, muslo: H[lado + "UpLeg"], pierna: H[lado + "Leg"],
        padreInv: wq(H[lado + "UpLeg"].parent).invert(), musloAbajo: wq(H[lado + "UpLeg"]), piernaAbajo: wq(H[lado + "Leg"]),
        largoMuslo: H[lado + "UpLeg"].getWorldPosition(new THREE.Vector3()).distanceTo(H[lado + "Leg"].getWorldPosition(new THREE.Vector3())),
        largoPierna: H[lado + "Leg"].getWorldPosition(new THREE.Vector3()).distanceTo(H[lado + "Foot"].getWorldPosition(new THREE.Vector3())) }));
      for (const n of Object.keys(baja)) if (H[n]) H[n].quaternion.copy(reposo.get(H[n])); }
    api.esGLB = true; api.clips = inst.clips.map(c => c.name); api.huesos = inst.huesos; grupo.userData.altura = 1.8;
    api.animar("reposo", null);
  }
  grupo.userData = { heroe: api, rig: proc.userData.rig, altura: proc.userData.altura };
  if (hayGLB("explorador")) { usarGLB(); api.listo = Promise.resolve(api); }
  else api.listo = precargarGLB().then(() => { usarGLB(); return api; });
  return grupo;
}
export { POSES };
