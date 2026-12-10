// A dim shape that lurks in the sea. It swims back and forth around the spot it was placed at,
// slowly sideways and a little up and down, picking a new place to head for each time it gets
// there. It starts each swim as a tiny, nearly invisible speck and grows and darkens as it
// nears where it is going, then starts over small at its next goal. It does nothing else: it
// touches nothing, hurts nothing and makes no sound.

// How fast it swims, and how far from its home spot its goals may be, sideways and up or down.
const SEA_LURKER_SPEED = 1;
const SEA_LURKER_ROAM_X = 400;
const SEA_LURKER_ROAM_Y = 20;

// It has got there, and picks a new goal, once this close to its goal.
const SEA_LURKER_ARRIVE_DISTANCE = 10;

// How faint and how small it is at the start of a swim, and how much more of each it gains by
// the end, as a share of the way there.
const SEA_LURKER_ALPHA_START = 0.05;
const SEA_LURKER_ALPHA_GAIN = 0.6;
const SEA_LURKER_SCALE_START = 0.1;
const SEA_LURKER_SCALE_GAIN = 2;

// Its height, kept from the original: well below the water's top.
const SEA_LURKER_HEIGHT = -100;

class oSeaLurker extends oActor {
	constructor() {
		super();
		this.initMoveable();
		this.z = SEA_LURKER_HEIGHT;

		// the spot it was placed at, where it is heading, and how far that was at the start
		this.ox = 0;
		this.oy = 0;
		this.targetx = 0;
		this.targety = 0;
		this.otot = 1;
	}

	// Home is where it was placed. It starts at its own goal, so it picks a real one right away.
	init() {
		super.init();
		this.ox = this.x;
		this.oy = this.y;
		this.targetx = this.x;
		this.targety = this.y;
		this.otot = 1;
	}

	update() {
		const tot = pointDistance(this.x, this.y, this.targetx, this.targety);

		if (tot < SEA_LURKER_ARRIVE_DISTANCE) {
			this.targetx = this.ox + rng.randomRange(-1, 1) * SEA_LURKER_ROAM_X;
			this.targety = this.oy + rng.randomRange(-1, 1) * SEA_LURKER_ROAM_Y;
			this.otot = pointDistance(this.x, this.y, this.targetx, this.targety);
		}

		const ang = pointDirection(this.x, this.y, this.targetx, this.targety);
		this.xspd = lengthdirX(SEA_LURKER_SPEED, ang);
		this.yspd = lengthdirY(SEA_LURKER_SPEED, ang);

		// how far along the swim it is
		const dz = clamp(1 - tot / this.otot, 0, 1);
		this.alpha = SEA_LURKER_ALPHA_START + SEA_LURKER_ALPHA_GAIN * dz;
		this.x_sc = SEA_LURKER_SCALE_START + SEA_LURKER_SCALE_GAIN * dz;
		this.y_sc = SEA_LURKER_SCALE_START + SEA_LURKER_SCALE_GAIN * dz;

		this.moveIgnoringObjects(this.xspd, this.yspd, this.zspd);
	}

	// Drawn as placed, with the size and fade it has now, not turned by which way it faces.
	draw() {
		Draw.lpSprite(this);
	}
}
oSeaLurker.defaultSprite = "s_sea_lurker";
