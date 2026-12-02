// Elixir cinematic intro — Three.js labradorite flight.
// Blues only. Reduced-motion and WebGL failure skip straight to content.
import * as THREE from './three.module.js';

(function () {
  var root = document.getElementById('intro');
  if (!root) return;
  function finishNow() {
    document.documentElement.classList.add('intro-done');
    document.body.classList.remove('intro-lock');
    if (root.parentNode) root.parentNode.removeChild(root);
  }
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var glOk = false;
  try {
    var probe = document.createElement('canvas');
    glOk = !!(window.WebGLRenderingContext && (probe.getContext('webgl2') || probe.getContext('webgl')));
  } catch (e) { glOk = false; }
  if (reduced || !glOk) { finishNow(); return; }

  var phone = Math.min(window.innerWidth, window.innerHeight) < 640;
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !phone, alpha: false, powerPreference: 'high-performance' });
  } catch (e) { finishNow(); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x02060d, 1);
  root.insertBefore(renderer.domElement, root.firstChild);
  root.dataset.started = '1';
  document.body.classList.add('intro-lock');

  var scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x04101f, 0.028);
  var camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 120);
  camera.position.set(0, 0.4, 20);

  var BLUES = [0x14347d, 0x2e75cf, 0x53b7f3, 0x82e0fa, 0x005070, 0xbfeaff];

  // Particle field — labradorite dust streaming past the camera.
  var pCount = phone ? 340 : 950;
  var pGeo = new THREE.BufferGeometry();
  var pos = new Float32Array(pCount * 3);
  var col = new Float32Array(pCount * 3);
  var tmpC = new THREE.Color();
  for (var i = 0; i < pCount; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 46;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 28;
    pos[i * 3 + 2] = -Math.random() * 42 + 8;
    tmpC.setHex(BLUES[i % BLUES.length]);
    col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  var points = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.19, vertexColors: true, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  scene.add(points);

  // Concentric ornament rings — the medallion grammar in 3D.
  var rings = [];
  var ringDefs = [
    { r: 3.1, tube: 0.07, z: 0, c: 0xbfeaff, spin: 0.35 },
    { r: 4.4, tube: 0.055, z: -2.5, c: 0x82e0fa, spin: -0.22 },
    { r: 5.9, tube: 0.07, z: -5, c: 0x53b7f3, spin: 0.14 },
    { r: 7.6, tube: 0.05, z: -8, c: 0x2e75cf, spin: -0.09 },
    { r: 9.6, tube: 0.06, z: -11, c: 0x205080, spin: 0.06 }
  ];
  ringDefs.forEach(function (d) {
    var m = new THREE.Mesh(
      new THREE.TorusGeometry(d.r, d.tube, 10, 128),
      new THREE.MeshBasicMaterial({ color: d.c, transparent: true, opacity: 1, blending: THREE.AdditiveBlending })
    );
    m.position.z = d.z;
    m.userData.spin = d.spin;
    scene.add(m); rings.push(m);
    // Segment ticks on each ring — patterned wedges, abstracted.
    var ticks = new THREE.Group();
    var tickMat = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending });
    var n = phone ? 18 : 30;
    for (var t = 0; t < n; t++) {
      var a = (t / n) * Math.PI * 2;
      var tick = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), tickMat);
      tick.position.set(Math.cos(a) * d.r, Math.sin(a) * d.r, 0);
      tick.rotation.z = a + Math.PI / 2;
      ticks.add(tick);
    }
    ticks.position.z = d.z;
    ticks.userData.spin = d.spin * 1.6;
    scene.add(ticks); rings.push(ticks);
  });

  // Core — glowing Eli heart of the medallion.
  var core = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0xeafbff, transparent: true, opacity: 1 })
  );
  scene.add(core);
  var glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  var gctx = glowCanvas.getContext('2d');
  var grad = gctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(191,234,255,0.95)');
  grad.addColorStop(0.35, 'rgba(83,183,243,0.45)');
  grad.addColorStop(1, 'rgba(20,52,125,0)');
  gctx.fillStyle = grad; gctx.fillRect(0, 0, 128, 128);
  var glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(glowCanvas), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  glow.scale.set(13, 13, 1);
  scene.add(glow);

  // Labradorite shards drifting in the field.
  var shards = [];
  var shardCount = phone ? 16 : 38;
  for (var s = 0; s < shardCount; s++) {
    var sh = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.16 + Math.random() * 0.3),
      new THREE.MeshBasicMaterial({ color: BLUES[s % BLUES.length], transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending })
    );
    sh.position.set((Math.random() - 0.5) * 22, (Math.random() - 0.5) * 13, -Math.random() * 20 + 4);
    sh.userData = { rx: Math.random() * 1.4, ry: Math.random() * 1.4 };
    scene.add(sh); shards.push(sh);
  }

  var DURATION = /intro-hold/.test(location.search) ? 30 : 2.9; // QA hold for frame capture
  var clock = new THREE.Clock();
  var elapsed = 0, done = false, raf = 0;
  function ease(x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }

  function finish() {
    if (done) return; done = true;
    root.classList.add('done');
    document.documentElement.classList.add('intro-done');
    document.body.classList.remove('intro-lock');
    setTimeout(function () {
      cancelAnimationFrame(raf);
      scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      });
      renderer.dispose();
      finishNow();
    }, 650);
  }
  var skip = root.querySelector('.intro-skip');
  if (skip) skip.addEventListener('click', finish);
  root.addEventListener('click', function (e) { if (e.target === renderer.domElement) finish(); });

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  function frame() {
    raf = requestAnimationFrame(frame);
    var dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    var t = Math.min(elapsed / DURATION, 1);
    var e = ease(t);
    camera.position.z = 20 - e * 12.5;
    camera.position.x = Math.sin(elapsed * 0.7) * 0.5 * (1 - e);
    camera.position.y = 0.4 + Math.cos(elapsed * 0.5) * 0.3 * (1 - e);
    camera.lookAt(0, 0, 0);
    rings.forEach(function (r) { r.rotation.z += r.userData.spin * dt; });
    shards.forEach(function (sh) { sh.rotation.x += sh.userData.rx * dt; sh.rotation.y += sh.userData.ry * dt; });
    var p = pGeo.attributes.position.array;
    for (var i = 0; i < pCount; i++) {
      p[i * 3 + 2] += dt * (2.2 + e * 3.5);
      if (p[i * 3 + 2] > 10) p[i * 3 + 2] = -34;
    }
    pGeo.attributes.position.needsUpdate = true;
    var pulse = 1 + Math.sin(elapsed * 2.4) * 0.05;
    core.scale.set(pulse, pulse, pulse);
    if (elapsed > 0.55) root.classList.add('show-title');
    renderer.render(scene, camera);
    if (t >= 1) finish();
  }
  frame();
})();
