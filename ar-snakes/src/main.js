import * as THREE from '../vendor/three.module.js';
import { arrive, newGame, roll, rollDie } from './rules.js';
import { Board, placeOf } from './board.js';
import { Person } from './figures.js';
import { Die } from './dice.js';
import { Preview } from './preview.js';
import { FloorAR, arSupported } from './ar.js';
import { play, setMuted, unlock } from './sound.js';

const $ = (id) => document.getElementById(id);
const PLAYERS = [['Red', 0xd9332b], ['Blue', 0x2a6fdb], ['Yellow', 0xf0b323], ['Purple', 0x8a3fc4]];
const css = (n) => `#${n.toString(16).padStart(6, '0')}`;

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.05, 60);

// Soft light from a painted sky, plus one sun for shadows.
{
  const sky = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  sky.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 p; void main(){ vec3 c = mix(vec3(.2,.22,.11), vec3(.75,.88,1.), smoothstep(-.15,.45,p.y)); c += vec3(5.,4.2,3.) * smoothstep(.93,.99,dot(p, normalize(vec3(.5,.7,.5)))); gl_FragColor = vec4(c, 1.); }' })));
  scene.environment = pm.fromScene(sky, 0.02).texture; scene.environmentIntensity = 0.75;
}
const world = new THREE.Group(); scene.add(world);
const sun = new THREE.DirectionalLight(0xffedcc, 2.7);
sun.position.set(2.6, 6, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012;
Object.assign(sun.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 14 });

const board = new Board(), die = new Die(), people = PLAYERS.map(([, c]) => new Person(c));
board.group.add(die.mesh, sun, sun.target); world.add(board.group);
people.forEach((p) => board.group.add(p.mesh));

let count = 2, game = null, stage = null, mode = 'preview', busy = 0;

// ---- One path for every change: rules first, then the board, the device and the screen.
function commit(next, before = game) {
  game = next;
  board.show(game); stage.show(game, before);
  if (game.phase === 'jump') play(game.jump.kind);
  if (game.phase === 'over') play('win');
  screen();
  saved();
}
const report = (square) => { const next = arrive(game, square); if (next !== game) commit(next); };

function throwDie() {
  if (game?.phase !== 'roll' || busy > 0) return;
  unlock(); play('dice');
  const n = rollDie();
  die.throwAt(placeOf(game.players[game.turn].square), n);
  busy = 1.1; commit(roll(game, n));
}

function begin() {
  const fresh = newGame(PLAYERS.slice(0, count).map(([name]) => name));
  people.forEach((p, i) => { p.mesh.visible = mode === 'preview' && i < count; p.home = null; p.mesh.rotation.y = Math.PI / 2; });
  commit(fresh, null);
  if (mode === 'preview') people.forEach((p, i) => { if (i < count) p.mesh.position.copy(p.home); });
}

// ---- Screen text
let placing = false, note = '';
function screen() {
  const on = !!game && !placing; $('play').hidden = !on; $('menu').hidden = !!game || placing; $('place').hidden = !placing;
  $('arTools').hidden = mode !== 'ar' || placing;
  if (!game) return;
  const me = game.players[game.turn], color = css(PLAYERS[game.turn][1]), ar = mode === 'ar';
  $('play').style.setProperty('--me', color);
  $('who').replaceChildren(...game.players.map((p, i) => { const li = document.createElement('li'); li.style.setProperty('--c', css(PLAYERS[i][1])); li.textContent = `${p.name} ${p.square}`; if (i === game.turn) li.className = 'on'; return li; }));
  const kind = game.jump?.kind;
  const [title, line] = game.phase === 'over' ? [`${game.players[game.winner].name} wins!`, 'First to reach square 25.']
    : game.phase === 'roll' ? [`${me.name}, your turn`, ar ? `Take the phone, stand on square ${me.square} and roll.` : `On square ${me.square}.`]
    : game.phase === 'walk' ? [`You rolled ${game.die}`, ar ? `Walk to the glowing square ${game.target}.` : `Walking to square ${game.target}.`]
    : kind === 'ladder' ? ['A ladder rises!', `Climb up to square ${game.target}.`]
    : kind === 'snake' ? ['The snake has you!', `Slide down to square ${game.target}.`]
    : ['The dinosaur roars!', `Run back to square ${game.target}.`];
  $('title').textContent = title; $('line').textContent = line;
  $('roll').hidden = game.phase !== 'roll'; $('again').hidden = game.phase !== 'over';
  $('far').textContent = note;
}

function tell(s) {
  if (s.lost) { note = 'Tracking lost. Point the phone at the floor.'; $('far').textContent = note; $('found').textContent = note; return; }
  if (s.placing !== placing) { placing = s.placing; screen(); }
  if (placing) { $('found').textContent = s.found ? 'Tap the floor to put the board here.' : 'Move the phone slowly to find the floor.'; return; }
  const text = s.distance == null ? '' : s.square === game?.target ? 'Hold still…' : `${s.distance.toFixed(1)} m to go`;
  if (text !== note) { note = text; $('far').textContent = text; }
  if (s.fps) $('fps').textContent = `${s.fps} fps`;
}

// ---- Devices
function usePreview() {
  mode = 'preview'; note = ''; placing = false;
  stage = new Preview({ scene, camera, renderer, board, people, report });
  resize(); stage.home(true);
  people.forEach((p, i) => { p.mesh.visible = i < 3; placeOf([3, 9, 20][i] ?? 1, p.mesh.position); p.mesh.position.y = 0; p.mesh.rotation.y = [-1.7, -2.3, -1.3][i] ?? 0; });
}

async function useFloor() {
  unlock(); $('error').textContent = '';
  const old = stage;
  const floor = new FloorAR({ scene, renderer, board, scale: +$('size').value / 0.6, overlay: $('ui'), report: (s) => busy <= 0 && report(s), tell, ended: () => { game = null; board.show({ target: null, jump: null }); usePreview(); screen(); } });
  try {
    old.dispose(); scene.background = null; scene.fog = null;
    mode = 'ar'; stage = floor;
    await floor.start(); begin();
  } catch (e) {
    if (floor.session) floor.session.end(); else { usePreview(); }
    $('error').textContent = e.name === 'NotAllowedError' ? 'Camera access was refused. Allow it for this site, then try again.' : `AR could not start (${e.message}).`;
    screen();
  }
}

$('solo').onclick = () => { unlock(); begin(); };
$('floor').onclick = useFloor;
$('roll').onclick = throwDie;
$('again').onclick = begin;
$('move').onclick = () => stage.move?.();
$('exit').onclick = () => { if (mode === 'ar') stage.session.end(); else { game = null; board.show({ target: null, jump: null }); stage.dispose(); usePreview(); screen(); saved(); } };
$('mute').onclick = (e) => { const m = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', m); e.currentTarget.textContent = m ? 'Sound off' : 'Sound on'; setMuted(m); };
document.querySelectorAll('[name=count]').forEach((r) => { r.onchange = () => { count = +r.value; }; });
addEventListener('keydown', (e) => { if (e.code === 'Space' && game && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); throwDie(); } });

function resize() {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', () => { resize(); if (!game) stage.home?.(true); });

// Keeps a game on screen when a new version of this page loads.
const hot = window.claude?.hot;
function saved() { hot?.snapshot?.(() => ({ game: mode === 'preview' ? game : null, count })); }
function restore(d) {
  if (!d?.game) return;
  count = d.count; begin();
  commit(d.game.phase === 'walk' || d.game.phase === 'jump' ? arrive(d.game, d.game.target) : d.game, null);
  people.forEach((p, i) => { if (i < count && p.home) p.mesh.position.copy(p.home); });
}

let last = 0;
function tick(now, frame) {
  const t = now / 1000, dt = Math.min(0.05, t - last); last = t; busy -= dt;
  board.update(t, dt); die.update(dt); stage.update(t, dt, frame);
  renderer.render(scene, camera);
}

usePreview(); screen();
renderer.setAnimationLoop(tick);
$('loading').remove();
arSupported().then((ok) => { $('floor').hidden = !ok; $('floorSize').hidden = !ok; $('noAr').hidden = ok; });
if (hot?.ready) hot.ready(restore);
window.ready = true;
// For automated tests only.
window.arSnakes = { get game() { return game; }, get stage() { return stage; }, board, renderer, tick, commit };
