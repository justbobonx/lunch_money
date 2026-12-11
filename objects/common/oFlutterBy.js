// A little swarm of butterflies for decoration. Each starts somewhere near its placed spot, wanders
// off at random, turning a little every update, and flaps, changing its frame after a random wait.

// How many in the swarm, and how far from the placed spot each may start, either way.
const FLUTTER_BY_COUNT = 8;
const FLUTTER_BY_START_RANGE = 5;
// The wait between flaps: the least, and the most that is added to it, in updates.
const FLUTTER_BY_FLAP_WAIT_MIN = 5;
const FLUTTER_BY_FLAP_WAIT_EXTRA = 20;
// The frame each starts on, how far its heading may turn either way each update, in radians, and
// how far it flies each update.
const FLUTTER_BY_START_FRAME = 1;
const FLUTTER_BY_TURN = 0.5;
const FLUTTER_BY_SPEED = 0.2;

class oFlutterBy extends oBaseObject {
	constructor() {
		super();
		this.swarm = [];
	}

	// The swarm waits for the placed spot, which is only given after it is made. Each one starts
	// with a heading somewhere in the first half turn.
	init() {
		super.init();
		this.swarm = [];
		for (let i = 0; i < FLUTTER_BY_COUNT; i++) {
			this.swarm.push({
				x: this.x + rng.randomRange(-FLUTTER_BY_START_RANGE, FLUTTER_BY_START_RANGE),
				y: this.y + rng.randomRange(-FLUTTER_BY_START_RANGE, FLUTTER_BY_START_RANGE),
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
		for (const b of this.swarm) {
			if (b.flapWait-- < 0) {
				b.flapWait = this.flapWait();
				b.frame = (b.frame + 1) % frames;
			}
			b.dir += rng.randomRange(-FLUTTER_BY_TURN, FLUTTER_BY_TURN);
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
