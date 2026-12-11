// A little swarm of butterflies for decoration. Each starts somewhere near its placed spot, wanders
// off at random, turning a little every update, and flaps, changing its frame after a random wait.
// Once one drifts past the home distance, it steers gently back toward its start spot.

// How many in the swarm.
const FLUTTER_BY_COUNT = 12;
// The wait between flaps: the least, and the most that is added to it, in updates.
const FLUTTER_BY_FLAP_WAIT_MIN = 5;
const FLUTTER_BY_FLAP_WAIT_EXTRA = 20;
// The frame each starts on, how far its heading may turn either way each update, in radians, and
// how far it flies each update.
const FLUTTER_BY_START_FRAME = 1;
const FLUTTER_BY_TURN = 0.5;
const FLUTTER_BY_SPEED = 0.2;
// Default leash distance from the placed spot, and how much to steer back each update, in radians.
const FLUTTER_BY_MAX_DIST = 30;
const FLUTTER_BY_HOME_TURN = 0.15;

class oFlutterBy extends oBaseObject {
	constructor() {
		super();
		this.swarm = [];
    this.count = FLUTTER_BY_COUNT;
		this.maxDist = FLUTTER_BY_MAX_DIST;
	}

	// The swarm waits for the placed spot, which is only given after it is made. Each one starts
	// with a heading somewhere in the first half turn.
	init() {
		super.init();
		this.swarm = [];
		for (let i = 0; i < this.count; i++) {
			this.swarm.push({
				x: this.x + rng.randomRange(-FLUTTER_BY_MAX_DIST, FLUTTER_BY_MAX_DIST),
				y: this.y + rng.randomRange(-FLUTTER_BY_MAX_DIST, FLUTTER_BY_MAX_DIST),
				flapWait: this.flapWait(),
				dir: rng.random(Math.PI),
				frame: FLUTTER_BY_START_FRAME
			});
		}
	}

	flapWait() {
		return FLUTTER_BY_FLAP_WAIT_MIN + rng.irandom(FLUTTER_BY_FLAP_WAIT_EXTRA);
	}

	update() {
		const frames = Sprites.frameCount(this.spi);
		const maxSq = this.maxDist * this.maxDist;
		for (const b of this.swarm) {
			if (b.flapWait-- < 0) {
				b.flapWait = this.flapWait();
				b.frame = (b.frame + 1) % frames;
			}
			b.dir += rng.randomRange(-FLUTTER_BY_TURN, FLUTTER_BY_TURN);
			const dx = this.x - b.x;
			const dy = this.y - b.y;
			if (dx * dx + dy * dy > maxSq) {
				let diff = Math.atan2(dy, dx) - b.dir;
				while (diff > Math.PI) diff -= Math.PI * 2;
				while (diff < -Math.PI) diff += Math.PI * 2;
				b.dir += Math.max(-FLUTTER_BY_HOME_TURN, Math.min(FLUTTER_BY_HOME_TURN, diff));
			}
			b.x += Math.cos(b.dir) * FLUTTER_BY_SPEED;
			b.y += Math.sin(b.dir) * FLUTTER_BY_SPEED;
		}
	}

	// each one on its own frame at its own spot, plain
	draw() {
		for (const b of this.swarm) {
			Draw.spriteExt(this.spi, b.frame, b.x, b.y, 1, 1, 0, NO_TINT, 1);
		}
	}
}
oFlutterBy.defaultSprite = "sFlutterby";
