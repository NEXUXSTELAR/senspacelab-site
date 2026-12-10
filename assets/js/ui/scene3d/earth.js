/* SenSpaceLab v7 — scene3d/earth.js : the Earth of GLScene (lot A, agent A1). Contract §8.1 setEarth.
 *
 * One shader, physically motivated (not physically exact):
 *   day      Blue Marble (NASA) lit by the Sun; the terminator is the computed day/night line (core gives sunDir from
 *            the clock), softened over a few degrees like civil twilight, reddened where the light grazes;
 *   night    Black Marble (NASA) city lights and moonlit land, only where the Sun is set;
 *   water    sun glint on the oceans (water mask read from the day colours: deep blue, low red and green);
 *   clouds   Blue Marble cloud cover on a sphere at 1.005 R (static image, not a live weather map);
 *   air      limb and terminator glow in two places: on the surface (Fresnel haze) and in an outer shell (1.04 R,
 *            density e^(-h/H)), brighter toward the Sun (forward scattering at sunrise).
 * Plus the outline of Senegal (Natural Earth 1:50m, public domain) and a point on Dakar.
 * Colours: day and night maps are sRGB, lighting is done in linear light, ACES tone mapping, sRGB output.
 */
(function (root) {
  'use strict';
  const NS = root.GLScene3D = root.GLScene3D || {};
  // Natural Earth 1:50m (world-atlas 50m, public domain), Senegal outer ring, lon,lat rounded to 0.01°.
  const SENEGAL = '-12.28,14.81 -12.19,14.65 -12.21,14.57 -12.23,14.46 -12.17,14.38 -12.11,14.32 -12.07,14.27 -12.02,14.21 -12.01,14.07 -12.02,13.98 -11.99,13.93 -11.96,13.87 -11.96,13.83 -11.98,13.79 -12.04,13.73 -12.05,13.63 -11.96,13.51 -11.9,13.44 -11.9,13.41 -11.88,13.36 -11.83,13.32 -11.8,13.33 -11.77,13.37 -11.76,13.39 -11.67,13.38 -11.63,13.37 -11.58,13.29 -11.56,13.24 -11.55,13.17 -11.49,13.09 -11.44,13.03 -11.44,12.99 -11.39,12.94 -11.42,12.83 -11.41,12.78 -11.44,12.63 -11.45,12.56 -11.45,12.53 -11.38,12.48 -11.39,12.4 -11.46,12.42 -11.57,12.43 -11.81,12.39 -11.89,12.4 -12.04,12.4 -12.15,12.38 -12.29,12.33 -12.4,12.34 -12.46,12.38 -12.53,12.38 -12.62,12.4 -12.71,12.43 -12.8,12.45 -12.89,12.52 -12.93,12.53 -12.96,12.51 -12.99,12.49 -13.01,12.48 -13.06,12.49 -13.08,12.54 -13.06,12.58 -13.06,12.61 -13.08,12.63 -13.14,12.64 -13.23,12.64 -13.37,12.65 -13.4,12.66 -13.73,12.67 -14.06,12.68 -14.35,12.68 -14.71,12.68 -14.96,12.68 -15.2,12.68 -15.38,12.59 -15.58,12.49 -15.84,12.44 -16.14,12.46 -16.24,12.44 -16.34,12.4 -16.42,12.37 -16.52,12.35 -16.66,12.36 -16.71,12.35 -16.75,12.4 -16.79,12.47 -16.76,12.53 -16.68,12.56 -16.55,12.61 -16.49,12.58 -16.45,12.58 -16.44,12.61 -16.45,12.62 -16.55,12.66 -16.6,12.72 -16.64,12.69 -16.67,12.62 -16.7,12.6 -16.75,12.58 -16.77,12.63 -16.78,12.67 -16.76,12.7 -16.77,12.88 -16.76,12.98 -16.76,13.06 -16.71,13.12 -16.65,13.15 -16.43,13.16 -16.23,13.16 -16.03,13.16 -15.83,13.16 -15.81,13.32 -15.75,13.34 -15.66,13.36 -15.48,13.38 -15.29,13.4 -15.24,13.43 -15.21,13.49 -15.19,13.53 -15.15,13.56 -15.1,13.54 -15.02,13.51 -14.95,13.47 -14.87,13.44 -14.81,13.41 -14.67,13.35 -14.44,13.27 -14.25,13.24 -14.01,13.3 -13.85,13.33 -13.83,13.41 -13.85,13.48 -13.98,13.54 -14.15,13.54 -14.2,13.52 -14.28,13.5 -14.33,13.49 -14.41,13.5 -14.51,13.56 -14.57,13.62 -14.66,13.64 -14.77,13.67 -14.93,13.78 -15.02,13.81 -15.11,13.81 -15.27,13.79 -15.43,13.73 -15.51,13.59 -15.67,13.59 -16,13.59 -16.31,13.6 -16.56,13.59 -16.59,13.69 -16.65,13.77 -16.75,13.84 -16.77,13.9 -16.73,13.96 -16.64,14.01 -16.62,14.04 -16.67,14.04 -16.74,14 -16.79,14 -16.8,14.09 -16.88,14.21 -16.97,14.4 -17.08,14.48 -17.17,14.64 -17.26,14.7 -17.35,14.73 -17.42,14.72 -17.44,14.65 -17.53,14.75 -17.41,14.79 -17.15,14.92 -16.84,15.29 -16.57,15.73 -16.54,15.84 -16.5,15.92 -16.48,16.1 -16.44,16.2 -16.4,16.23 -16.36,16.31 -16.3,16.45 -16.24,16.53 -16.17,16.55 -16.11,16.54 -16.07,16.51 -15.96,16.49 -15.77,16.49 -15.62,16.51 -15.52,16.56 -15.38,16.58 -15.21,16.58 -15.12,16.6 -15.11,16.65 -15.09,16.66 -15.05,16.64 -15.02,16.65 -14.99,16.68 -14.96,16.68 -14.93,16.65 -14.79,16.65 -14.54,16.66 -14.3,16.58 -14.09,16.42 -13.97,16.31 -13.97,16.26 -13.93,16.2 -13.87,16.15 -13.81,16.14 -13.76,16.17 -13.71,16.17 -13.69,16.13 -13.62,16.12 -13.56,16.14 -13.51,16.14 -13.5,16.11 -13.49,16.1 -13.46,16.09 -13.41,16.06 -13.35,15.97 -13.3,15.85 -13.26,15.7 -13.21,15.62 -13.14,15.6 -13.11,15.57 -13.1,15.53 -13.08,15.51 -13.05,15.5 -12.99,15.5 -12.93,15.45 -12.86,15.34 -12.85,15.29 -12.86,15.26 -12.86,15.24 -12.81,15.22 -12.77,15.19 -12.74,15.13 -12.66,15.08 -12.54,15.04 -12.46,14.98 -12.41,14.89 -12.3,14.82 -12.28,14.81';
  const DAKAR = { lat: 14.6928, lon: -17.4467 };

  const COMMON = `
    vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  `;
  const VERT = `
    varying vec3 vN; varying vec3 vW; varying vec2 vUv;
    void main() {
      vUv = uv;
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const EARTH_FRAG = COMMON + `
    uniform sampler2D dayMap; uniform sampler2D nightMap; uniform sampler2D cloudMap;
    uniform float hasDay; uniform float hasNight; uniform float hasClouds; uniform float terminator; uniform float exposure;
    uniform vec3 sunDir;
    varying vec3 vN; varying vec3 vW; varying vec2 vUv;
    void main() {
      vec3 n = normalize(vN);
      vec3 v = normalize(cameraPosition - vW);
      float ndl = terminator > 0.5 ? dot(n, sunDir) : 0.75;
      float lit = smoothstep(-0.07, 0.09, ndl);
      vec3 day = hasDay > 0.5 ? texture2D(dayMap, vUv).rgb : vec3(0.004, 0.012, 0.035);
      float water = clamp((day.b - max(day.r, day.g) * 0.9) * 45.0, 0.0, 1.0) * (1.0 - smoothstep(0.05, 0.16, day.r + day.g));
      float cl = hasClouds > 0.5 ? texture2D(cloudMap, vUv).r : 0.0;
      // sunlight, warmer and weaker where it grazes
      vec3 sunCol = mix(vec3(1.0, 0.50, 0.26), vec3(1.0, 0.97, 0.93), smoothstep(-0.02, 0.28, ndl));
      float diff = pow(max(ndl, 0.0), 0.8);
      vec3 col = day * sunCol * (diff * 1.32 + 0.012 * lit);
      col *= 1.0 - 0.22 * cl * lit;
      // ocean glint
      vec3 h = normalize(sunDir + v);
      float nh = max(dot(n, h), 0.0);
      // kept faint (P1): a soft sheen on the water, never a white spot (ACES would blow a strong peak into a halo)
      float glint = pow(nh, 600.0) * 0.008 + pow(nh, 120.0) * 0.003;
      col += vec3(0.95, 0.86, 0.72) * glint * water * lit * (1.0 - cl);
      // night side
      float night = 1.0 - smoothstep(-0.10, 0.04, ndl);
      if (hasNight > 0.5) {
        vec3 nt = texture2D(nightMap, vUv).rgb;
        float lum = dot(nt, vec3(0.3, 0.5, 0.2));
        vec3 land = nt * 0.35;                                   // moonlit ground, kept faint
        vec3 lights = nt * smoothstep(0.035, 0.25, lum) * vec3(1.2, 1.0, 0.78) * 2.4;   // city lights, warm
        col += (land + lights) * night * (1.0 - 0.75 * cl);
        col += day * vec3(0.10, 0.13, 0.24) * 0.5 * night;     // faint bluish ambient: continents stay readable at night
      } else {
        col += day * vec3(0.03, 0.04, 0.08) * night;
      }
      // atmosphere seen through the surface: Fresnel haze on the lit side, warm at the terminator
      float mu = max(dot(n, v), 0.0);
      float fres = pow(1.0 - mu, 3.2);
      float side = smoothstep(-0.22, 0.3, ndl);
      vec3 air = mix(vec3(0.95, 0.42, 0.20), vec3(0.30, 0.56, 1.0), smoothstep(-0.04, 0.32, ndl));
      col = mix(col, air * 0.9, clamp(fres * side * 0.85, 0.0, 1.0));
      col += air * 0.018 * side;
      col += vec3(0.16, 0.26, 0.55) * pow(1.0 - mu, 2.6) * 0.32 * (1.0 - side);   // night limb, so the sphere always reads
      gl_FragColor = vec4(aces(col * exposure), 1.0);
      #include <colorspace_fragment>
    }`;
  const CLOUD_FRAG = COMMON + `
    uniform sampler2D cloudMap; uniform vec3 sunDir; uniform float opacity; uniform float terminator;
    varying vec3 vN; varying vec3 vW; varying vec2 vUv;
    void main() {
      vec3 n = normalize(vN);
      vec3 v = normalize(cameraPosition - vW);
      float c = texture2D(cloudMap, vUv).r;
      float ndl = terminator > 0.5 ? dot(n, sunDir) : 0.75;
      float lit = smoothstep(-0.08, 0.12, ndl);
      vec3 sunCol = mix(vec3(1.0, 0.52, 0.3), vec3(1.0), smoothstep(0.0, 0.3, ndl));
      vec3 col = sunCol * (0.04 + 1.25 * pow(max(ndl, 0.0), 0.6));
      float a = smoothstep(0.06, 0.85, c) * opacity * mix(0.10, 0.92, lit);
      a *= smoothstep(0.0, 0.25, dot(n, v));
      gl_FragColor = vec4(aces(col), a);
      #include <colorspace_fragment>
    }`;
  const ATM_FRAG = COMMON + `
    uniform vec3 sunDir; uniform float opacity; uniform float shell; uniform float terminator;
    varying vec3 vN; varying vec3 vW; varying vec2 vUv;
    void main() {
      vec3 ro = cameraPosition;
      vec3 rd = normalize(vW - ro);
      float tca = -dot(ro, rd);
      vec3 pc = ro + rd * tca;
      float b = length(pc);
      float hgt = max(b - 1.0, 0.0);
      float dens = exp(-hgt / 0.0105) * (1.0 - smoothstep(shell - 0.012, shell, b));
      vec3 pn = pc / max(b, 1e-4);
      float sl = terminator > 0.5 ? dot(pn, sunDir) : 0.6;
      float light = smoothstep(-0.30, 0.22, sl);
      vec3 c = mix(vec3(1.0, 0.42, 0.18), vec3(0.32, 0.58, 1.0), smoothstep(-0.06, 0.32, sl));
      float fw = pow(max(dot(rd, sunDir), 0.0), 10.0) * smoothstep(-0.45, 0.05, sl);
      vec3 col = c * dens * (light * 1.05 + fw * 1.6) + vec3(0.10, 0.17, 0.38) * dens * 0.22 * (1.0 - light);
      gl_FragColor = vec4(aces(col) * opacity, 1.0);
      #include <colorspace_fragment>
    }`;

  function build(ctx, opts) {
    const THREE = ctx.THREE;
    const group = new THREE.Group(); group.name = 'earth';
    ctx.world.add(group);
    const blank = ctx.blankTexture();
    const seg = ctx.settings().segments;
    const u = {
      dayMap: { value: blank }, nightMap: { value: blank }, cloudMap: { value: blank },
      hasDay: { value: 0 }, hasNight: { value: 0 }, hasClouds: { value: 0 }, terminator: { value: 1 }, exposure: { value: 1.0 },
      sunDir: ctx.u.sunDir,
    };
    const earthMat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: EARTH_FRAG });
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1, seg, seg * 3 / 4 | 0), earthMat);
    earth.name = 'earth-surface'; earth.renderOrder = 0;
    group.add(earth);

    const cu = { cloudMap: { value: blank }, sunDir: ctx.u.sunDir, opacity: { value: 0 }, terminator: u.terminator };
    const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.005, seg, seg * 3 / 4 | 0), new THREE.ShaderMaterial({ uniforms: cu, vertexShader: VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: false }));
    clouds.renderOrder = 1; clouds.visible = false;
    group.add(clouds);

    const SHELL = 1.04;
    const au = { sunDir: ctx.u.sunDir, opacity: { value: 1 }, shell: { value: SHELL }, terminator: u.terminator };
    const atm = new THREE.Mesh(new THREE.SphereGeometry(SHELL, 96, 64), new THREE.ShaderMaterial({ uniforms: au, vertexShader: VERT, fragmentShader: ATM_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    atm.renderOrder = 2;
    group.add(atm);

    // Senegal outline and Dakar
    const ring = [];
    SENEGAL.split(' ').forEach(p => { const [lon, lat] = p.split(',').map(Number); ring.push(...NS.orbit.llToThree(lat, lon, 1.0022)); });
    ring.push(ring[0], ring[1], ring[2]);
    const outline = ctx.line({ color: ctx.colors.text, width: 1.3, opacity: 0.9, capacity: ring.length / 3 });
    outline.setPoints(new Float32Array(ring));
    group.add(outline.mesh);
    const dakar = ctx.markers({ count: 1, color: ctx.colors.text, size: 6, ring: false });
    dakar.set(0, NS.orbit.llToThree(DAKAR.lat, DAKAR.lon, 1.002), 1);
    group.add(dakar.points);

    const o = {};
    let token = 0;
    function set(next) {
      Object.assign(o, next);
      const my = ++token;
      group.visible = o.visible !== false;
      u.terminator.value = o.terminator === false ? 0 : 1;
      outline.mesh.visible = o.senegal !== false;
      dakar.points.visible = o.senegal !== false && o.dakar !== false;
      atm.visible = o.atmosphere !== false;
      const dayKey = o.textures === 'day1k' ? 'day1k' : o.textures === 'day2k' ? 'earthDay' : ctx.autoDayKey();
      ctx.texture(dayKey).then(t => { if (my !== token && u.dayMap.value === t) return; if (t) { u.dayMap.value = t; u.hasDay.value = 1; ctx.invalidate(); } });
      if (o.night !== false) ctx.texture('night').then(t => { if (t && o.night !== false) { u.nightMap.value = t; u.hasNight.value = 1; ctx.invalidate(); } });
      else u.hasNight.value = 0;
      const wantClouds = o.clouds !== false && ctx.settings().clouds;
      if (wantClouds) ctx.texture('clouds').then(t => { if (t && o.clouds !== false && ctx.settings().clouds) { cu.cloudMap.value = t; u.cloudMap.value = t; u.hasClouds.value = 1; clouds.visible = true; cu.opacity.value = 1; ctx.invalidate(); } });
      else { clouds.visible = false; u.hasClouds.value = 0; }
      ctx.invalidate();
    }
    set(opts || {});
    return {
      group, earth, clouds, atmosphere: atm, outline, set, DAKAR,
      applyQuality() { if (!ctx.settings().clouds) { clouds.visible = false; u.hasClouds.value = 0; } },
      dispose() { ctx.world.remove(group); ctx.disposeTree(group); },
    };
  }
  NS.earth = { build, DAKAR, SENEGAL_RING: () => SENEGAL.split(' ').map(p => p.split(',').map(Number)) };
})(window);
