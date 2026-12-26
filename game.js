import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const canvas = document.querySelector("#game-canvas");
const startButton = document.querySelector("#start-button");
const restartButton = document.querySelector("#restart-button");
const introOverlay = document.querySelector("#intro-overlay");
const endOverlay = document.querySelector("#end-overlay");
const endTitle = document.querySelector("#end-title");
const endCopy = document.querySelector("#end-copy");
const playerHealthLabel = document.querySelector("#player-health");
const enemyHealthLabel = document.querySelector("#enemy-health");
const playerHealthBar = document.querySelector("#player-health-bar");
const enemyHealthBar = document.querySelector("#enemy-health-bar");
const eliminationCount = document.querySelector("#elimination-count");
const reticle = document.querySelector("#aim-reticle");
const hitMarker = document.querySelector("#hit-marker");
const damageFlash = document.querySelector("#damage-flash");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x24182b);
scene.fog = new THREE.Fog(0x24182b, 16, 43);

const camera = new THREE.PerspectiveCamera(74, 1, 0.1, 80);
camera.position.set(-7, 1.65, 6);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

scene.add(new THREE.HemisphereLight(0xf2c2e3, 0x34243c, 1.7));
const keyLight = new THREE.DirectionalLight(0xffe7f5, 2.3);
keyLight.position.set(-9, 16, 7);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.left = -18;
keyLight.shadow.camera.right = 18;
keyLight.shadow.camera.top = 18;
keyLight.shadow.camera.bottom = -18;
scene.add(keyLight);

const red = new THREE.Color(0xff5d69);
const materials = {
  floor: new THREE.MeshStandardMaterial({ color: 0x302239, roughness: 0.82, metalness: 0.26 }),
  wall: new THREE.MeshStandardMaterial({ color: 0x3a2d42, roughness: 0.78, metalness: 0.18 }),
  cover: new THREE.MeshStandardMaterial({ color: 0x51404f, roughness: 0.72, metalness: 0.25 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x211825, roughness: 0.65, metalness: 0.36 }),
  playerBullet: new THREE.MeshBasicMaterial({ color: 0xffb5e3 }),
  enemyBullet: new THREE.MeshBasicMaterial({ color: 0xff7780 }),
};

const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 32), materials.floor);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const grid = new THREE.GridHelper(32, 32, 0xd85db8, 0x76466e);
grid.position.y = 0.012;
grid.material.transparent = true;
grid.material.opacity = 0.58;
scene.add(grid);

const coverRects = [
  { x: -4.8, z: -1.5, w: 2.5, d: 2.1, h: 1.35 },
  { x: 4.1, z: 2.6, w: 2.6, d: 2, h: 1.45 },
  { x: 0.1, z: -5.2, w: 2.3, d: 1.7, h: 1.1 },
  { x: -0.8, z: 5.2, w: 2.1, d: 1.6, h: 1.05 },
];

const obstacleBounds = [];
function addBox(x, y, z, width, height, depth, material, castShadow = true) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  box.position.set(x, y, z);
  box.castShadow = castShadow;
  box.receiveShadow = true;
  scene.add(box);
  return box;
}

for (const cover of coverRects) {
  addBox(cover.x, cover.h / 2, cover.z, cover.w, cover.h, cover.d, materials.cover);
  addBox(cover.x, cover.h + 0.035, cover.z, cover.w + 0.08, 0.07, cover.d + 0.08, materials.dark, false);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(cover.w * 0.72, 0.025, 0.035), new THREE.MeshBasicMaterial({ color: 0xf27ac7 }));
  glow.position.set(cover.x, cover.h - 0.15, cover.z + cover.d / 2 + 0.025);
  scene.add(glow);
  obstacleBounds.push({ x: cover.x, z: cover.z, halfX: cover.w / 2 + 0.45, halfZ: cover.d / 2 + 0.45 });
}

const wallHeight = 3.3;
const wallThickness = 0.7;
for (const side of [-1, 1]) {
  addBox(side * 16, wallHeight / 2, 0, wallThickness, wallHeight, 32, materials.wall);
  addBox(0, wallHeight / 2, side * 16, 32, wallHeight, wallThickness, materials.wall);
  const stripZ = side * 15.6;
  const stripX = side * 15.6;
  const stripMat = new THREE.MeshBasicMaterial({ color: side < 0 ? 0xcf66b4 : 0x9b78bd });
  const horizontal = new THREE.Mesh(new THREE.BoxGeometry(29, 0.045, 0.06), stripMat);
  horizontal.position.set(0, 2.45, stripZ);
  scene.add(horizontal);
  const vertical = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 29), stripMat);
  vertical.position.set(stripX, 2.45, 0);
  scene.add(vertical);
}

for (let i = 0; i < 8; i++) {
  const x = i < 4 ? -11.5 + i * 7.7 : -11.5 + (i - 4) * 7.7;
  const z = i < 4 ? -15.45 : 15.45;
  const marker = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.08, 0.12),
    new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xcf66b4 : 0x9b78bd }),
  );
  marker.position.set(x, 2.8, z);
  scene.add(marker);
}

const enemy = new THREE.Group();
const enemyArmor = new THREE.MeshStandardMaterial({ color: 0x211720, roughness: 0.38, metalness: 0.76, emissive: 0x190711, emissiveIntensity: 0.35 });
const enemyEdge = new THREE.MeshStandardMaterial({ color: 0x552537, roughness: 0.42, metalness: 0.68 });
const enemySpike = new THREE.MeshStandardMaterial({ color: 0x17131c, roughness: 0.34, metalness: 0.78 });
const enemyCore = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.45, 0.8, 4, 8),
  enemyArmor,
);
enemyCore.position.y = 0.87;
enemyCore.castShadow = true;
enemy.add(enemyCore);
const chestPlate = new THREE.Mesh(new THREE.OctahedronGeometry(0.53, 0), enemyEdge);
chestPlate.scale.set(0.92, 1.15, 0.72);
chestPlate.position.set(0, 0.94, 0.03);
chestPlate.castShadow = true;
enemy.add(chestPlate);
const enemyHead = new THREE.Mesh(
  new THREE.SphereGeometry(0.36, 16, 12),
  enemySpike,
);
enemyHead.scale.set(1, 0.79, 1);
enemyHead.position.y = 1.65;
enemyHead.castShadow = true;
enemy.add(enemyHead);
const enemyEye = new THREE.Mesh(
  new THREE.BoxGeometry(0.39, 0.065, 0.12),
  new THREE.MeshBasicMaterial({ color: 0xff536f }),
);
enemyEye.position.set(0, 1.68, 0.31);
enemy.add(enemyEye);
const enemyEyes = new THREE.MeshBasicMaterial({ color: 0xff839b });
for (const side of [-1, 1]) {
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.035, 0.035), enemyEyes);
  eye.position.set(side * 0.13, 1.68, 0.34);
  eye.rotation.z = side * 0.24;
  enemy.add(eye);
}
const hornGeometry = new THREE.ConeGeometry(0.13, 0.48, 5);
for (const side of [-1, 1]) {
  const horn = new THREE.Mesh(hornGeometry, enemySpike);
  horn.position.set(side * 0.25, 1.99, -0.035);
  horn.rotation.z = side * -0.36;
  horn.rotation.x = 0.18;
  horn.castShadow = true;
  enemy.add(horn);
}
const enemyShoulderMaterial = new THREE.MeshStandardMaterial({ color: 0x422130, roughness: 0.5, metalness: 0.62 });
for (const side of [-1, 1]) {
  const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), enemyShoulderMaterial);
  shoulder.position.set(side * 0.49, 1.12, 0);
  shoulder.castShadow = true;
  enemy.add(shoulder);

  const shoulderSpike = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.43, 4), enemySpike);
  shoulderSpike.position.set(side * 0.7, 1.2, 0.04);
  shoulderSpike.rotation.z = side * -Math.PI / 2;
  shoulderSpike.castShadow = true;
  enemy.add(shoulderSpike);

  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 0.48, 5), enemyArmor);
  leg.position.set(side * 0.2, 0.26, -0.02);
  leg.rotation.z = side * -0.08;
  leg.castShadow = true;
  enemy.add(leg);

  const footClaw = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 4), enemySpike);
  footClaw.position.set(side * 0.2, 0.07, 0.13);
  footClaw.rotation.x = -Math.PI / 2;
  footClaw.castShadow = true;
  enemy.add(footClaw);
}
const enemyGlow = new THREE.PointLight(0xf0495b, 3.2, 5);
enemyGlow.position.set(0, 1.35, 0);
enemy.add(enemyGlow);
enemy.position.set(7, 0, -7);
scene.add(enemy);

const playerRig = new THREE.Group();
scene.add(camera);
scene.add(playerRig);
const gunMaterial = new THREE.MeshStandardMaterial({ color: 0x49313f, metalness: 0.46, roughness: 0.5 });
const gunAccent = new THREE.MeshStandardMaterial({ color: 0xff8bd0, metalness: 0.45, roughness: 0.3, emissive: 0x421d39 });
const playerArmor = new THREE.MeshStandardMaterial({ color: 0x57394f, metalness: 0.48, roughness: 0.48, emissive: 0x210b18, emissiveIntensity: 0.3 });
const playerClaw = new THREE.MeshStandardMaterial({ color: 0x78516f, metalness: 0.48, roughness: 0.4 });
const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.48, 5), playerArmor);
forearm.position.set(0.52, -0.47, -0.4);
forearm.rotation.z = -0.42;
playerRig.add(forearm);
const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.2, 0.3), playerArmor);
gauntlet.position.set(0.49, -0.34, -0.55);
gauntlet.rotation.z = -0.34;
playerRig.add(gauntlet);
const gauntletPlate = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), playerClaw);
gauntletPlate.scale.set(1.2, 0.74, 0.35);
gauntletPlate.position.set(0.49, -0.27, -0.72);
playerRig.add(gauntletPlate);
const gauntletEyeMaterial = new THREE.MeshBasicMaterial({ color: 0xff72c4 });
for (const side of [-1, 1]) {
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.02), gauntletEyeMaterial);
  eye.position.set(0.49 + side * 0.045, -0.265, -0.83);
  eye.rotation.z = side * 0.22;
  playerRig.add(eye);

  const fingerClaw = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.2, 4), playerClaw);
  fingerClaw.position.set(0.39 + (side + 1) * 0.12, -0.47, -0.68);
  fingerClaw.rotation.x = -Math.PI / 2;
  playerRig.add(fingerClaw);
}
const gauntletSpike = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.25, 4), playerClaw);
gauntletSpike.position.set(0.67, -0.25, -0.45);
gauntletSpike.rotation.z = -0.85;
playerRig.add(gauntletSpike);
const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.17, 0.48), gunMaterial);
gunBody.position.set(0.31, -0.25, -0.56);
playerRig.add(gunBody);
const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.23, 10), materials.dark);
gunBarrel.rotation.x = Math.PI / 2;
gunBarrel.position.set(0.31, -0.218, -0.85);
playerRig.add(gunBarrel);
const gunSight = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.09), gunAccent);
gunSight.position.set(0.31, -0.143, -0.57);
playerRig.add(gunSight);
const grip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.25, 0.14), gunMaterial);
grip.position.set(0.31, -0.4, -0.43);
grip.rotation.x = -0.17;
playerRig.add(grip);

const raycaster = new THREE.Raycaster();
raycaster.far = 28;
const bullets = [];
const keys = new Set();
const clock = new THREE.Clock();
const player = { health: 100, yaw: 0, speed: 6.2, shotCooldown: 0 };
const rival = { health: 100, shotCooldown: 0.8, strafeDirection: 1, thinkTimer: 0, hitFlash: 0 };
let running = false;
let eliminations = 0;
let playerBob = 0;
let damageFlashTimer;
let hitMarkerTimer;

function setHealthUI() {
  playerHealthLabel.textContent = String(Math.max(0, Math.ceil(player.health)));
  enemyHealthLabel.textContent = String(Math.max(0, Math.ceil(rival.health)));
  playerHealthBar.style.width = `${Math.max(0, player.health)}%`;
  enemyHealthBar.style.width = `${Math.max(0, rival.health)}%`;
}

function positionBlocked(x, z) {
  if (Math.abs(x) > 14.3 || Math.abs(z) > 14.3) return true;
  return obstacleBounds.some((box) => Math.abs(x - box.x) < box.halfX && Math.abs(z - box.z) < box.halfZ);
}

function moveWithCollision(object, dx, dz) {
  const nextX = object.position.x + dx;
  const nextZ = object.position.z + dz;
  if (!positionBlocked(nextX, object.position.z)) object.position.x = nextX;
  if (!positionBlocked(object.position.x, nextZ)) object.position.z = nextZ;
}

function makeBullet(origin, direction, fromEnemy) {
  const material = fromEnemy ? materials.enemyBullet : materials.playerBullet;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(fromEnemy ? 0.095 : 0.06, 8, 8), material);
  mesh.position.copy(origin);
  scene.add(mesh);
  const light = new THREE.PointLight(fromEnemy ? 0xff3e52 : 0xff7bd0, 2.5, 2.5);
  mesh.add(light);
  bullets.push({ mesh, velocity: direction.clone().multiplyScalar(fromEnemy ? 13 : 42), fromEnemy, life: fromEnemy ? 2 : 0.7 });
}

function shoot() {
  if (!running || player.shotCooldown > 0) return;
  player.shotCooldown = 0.28;
  camera.updateMatrixWorld();
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  const origin = new THREE.Vector3();
  camera.getWorldPosition(origin);
  raycaster.set(origin, direction);
  const targets = [enemyCore, enemyHead, enemyEye];
  const obstacleMeshes = scene.children.filter((child) => child.isMesh && coverRects.some((box) => child.position.x === box.x && child.position.z === box.z));
  const intersections = raycaster.intersectObjects([...targets, ...obstacleMeshes], false);
  const enemyHit = intersections.length > 0 && targets.includes(intersections[0].object);
  makeBullet(origin.clone().addScaledVector(direction, 0.55), direction, false);
  reticle.classList.add("firing");
  window.setTimeout(() => reticle.classList.remove("firing"), 80);
  if (enemyHit) {
    rival.health = Math.max(0, rival.health - 34);
    rival.hitFlash = 0.12;
    enemyCore.material.emissive.setHex(0x9e2938);
    hitMarker.classList.add("show");
    window.clearTimeout(hitMarkerTimer);
    hitMarkerTimer = window.setTimeout(() => hitMarker.classList.remove("show"), 180);
    setHealthUI();
    if (rival.health <= 0) {
      eliminations++;
      eliminationCount.textContent = String(eliminations).padStart(2, "0");
      finishMatch(true);
    }
  }
}

function enemyShoot() {
  const origin = enemy.position.clone().add(new THREE.Vector3(0, 1.15, 0));
  const aim = new THREE.Vector3(camera.position.x, 1.1, camera.position.z).sub(origin).normalize();
  makeBullet(origin, aim, true);
}

function finishMatch(won) {
  running = false;
  keys.clear();
  endTitle.textContent = won ? "YOU WIN." : "GAME OVER.";
  endTitle.classList.toggle("lost", !won);
  endCopy.textContent = won ? "The arena is yours. For now." : "The rival got the better of you. Run it back.";
  endOverlay.classList.remove("hidden");
}

function resetMatch() {
  for (const bullet of bullets) scene.remove(bullet.mesh);
  bullets.length = 0;
  player.health = 100;
  player.yaw = 0;
  player.shotCooldown = 0;
  camera.position.set(-7, 1.65, 6);
  camera.rotation.set(0, 0, 0);
  enemy.position.set(7, 0, -7);
  enemy.rotation.set(0, Math.PI, 0);
  rival.health = 100;
  rival.shotCooldown = 0.8;
  rival.strafeDirection = 1;
  rival.thinkTimer = 0;
  eliminations = 0;
  eliminationCount.textContent = "00";
  endOverlay.classList.add("hidden");
  introOverlay.classList.add("hidden");
  setHealthUI();
  running = true;
  clock.getDelta();
}

function updatePlayer(delta) {
  if (keys.has("ArrowLeft")) player.yaw += 2.35 * delta;
  if (keys.has("ArrowRight")) player.yaw -= 2.35 * delta;
  camera.rotation.y = player.yaw;
  const forward = (keys.has("ArrowUp") ? 1 : 0) - (keys.has("ArrowDown") ? 1 : 0);
  if (forward !== 0) {
    const dx = Math.sin(player.yaw) * forward * player.speed * delta;
    const dz = -Math.cos(player.yaw) * forward * player.speed * delta;
    moveWithCollision(camera, dx, dz);
    playerBob = Math.sin(performance.now() * 0.012) * 0.018;
  } else {
    playerBob = THREE.MathUtils.damp(playerBob, 0, 8, delta);
  }
  player.shotCooldown = Math.max(0, player.shotCooldown - delta);
  if (keys.has("Space")) shoot();
}

function updateEnemy(delta, elapsed) {
  if (rival.health <= 0) return;
  const toPlayer = new THREE.Vector3(camera.position.x - enemy.position.x, 0, camera.position.z - enemy.position.z);
  const distance = toPlayer.length();
  const toward = toPlayer.clone().normalize();
  enemy.rotation.y = Math.atan2(toward.x, toward.z);
  rival.thinkTimer -= delta;
  if (rival.thinkTimer <= 0) {
    rival.thinkTimer = 1.2 + Math.random() * 1.3;
    rival.strafeDirection = Math.random() > 0.5 ? 1 : -1;
  }
  const strafe = new THREE.Vector3(toward.z, 0, -toward.x).multiplyScalar(rival.strafeDirection);
  const approach = distance > 8 ? 0.74 : distance < 4 ? -0.25 : 0.13;
  const move = toward.multiplyScalar(approach).add(strafe.multiplyScalar(0.58));
  const enemySpeed = 2.15 + Math.sin(elapsed * 1.5) * 0.22;
  moveWithCollision(enemy, move.x * enemySpeed * delta, move.z * enemySpeed * delta);
  enemy.position.y = Math.sin(elapsed * 4) * 0.035;
  rival.shotCooldown -= delta;
  if (rival.shotCooldown <= 0 && distance < 17 && distance > 2.3) {
    enemyShoot();
    rival.shotCooldown = 1.55 + Math.random() * 0.65;
  }
}

function updateBullets(delta) {
  for (let index = bullets.length - 1; index >= 0; index--) {
    const bullet = bullets[index];
    bullet.mesh.position.addScaledVector(bullet.velocity, delta);
    bullet.life -= delta;
    const p = bullet.mesh.position;
    if (bullet.fromEnemy && p.distanceTo(camera.position) < 0.5) {
      player.health = Math.max(0, player.health - 12);
      setHealthUI();
      damageFlash.style.opacity = "1";
      window.clearTimeout(damageFlashTimer);
      damageFlashTimer = window.setTimeout(() => { damageFlash.style.opacity = "0"; }, 160);
      bullet.life = 0;
      if (player.health <= 0) finishMatch(false);
    } else if (Math.abs(p.x) > 15 || Math.abs(p.z) > 15 || p.y < 0 || p.y > 3.4) {
      bullet.life = 0;
    }
    if (bullet.life <= 0) {
      scene.remove(bullet.mesh);
      bullets.splice(index, 1);
    }
  }
}

function resize() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
window.addEventListener("resize", resize);
resize();

window.addEventListener("keydown", (event) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  if (event.repeat && event.code === "Space") return;
  keys.add(event.code);
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());
startButton.addEventListener("click", resetMatch);
restartButton.addEventListener("click", resetMatch);

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  if (running) {
    updatePlayer(delta);
    updateEnemy(delta, elapsed);
    updateBullets(delta);
  }
  playerRig.position.copy(camera.position);
  playerRig.position.y += playerBob;
  playerRig.quaternion.copy(camera.quaternion);
  renderer.render(scene, camera);
}

setHealthUI();
animate();
