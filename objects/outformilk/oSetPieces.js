// Set pieces of the town and the sea: a bench to sit on, a clock that tells the real time, and an
// egg that shows up in a different state each time.

// ---------------------------------------------------------------- bench

// Sitting on a bench: the picture set the sitter uses, with the endings for facing up and down.
const BENCH_SIT_SPRITE = "sit";
const BENCH_SIT_UP_ENDING = "_u";
const BENCH_SIT_DOWN_ENDING = "_d";
// A sitter on a bench that can be sat on anywhere along it stays this far in from its ends, or
// from its back and front.
const BENCH_EDGE_MARGIN = 5;
// A bench with no side faced lets the sitter pick the spot up or down it. The sitter is then put
// this far below the bench's own spot, and how far above that spot they chose is kept as height,
// so they sit where they picked.
const BENCH_SIDE_SIT_LOWER = 1;
// Getting up puts the sitter this far in front of the bench, facing down, a little off the
// ground so they drop in.
const BENCH_STAND_LOWER = 2;
const BENCH_STAND_HEIGHT = 2;

// A bench, couch or chair to sit on. Looking at it sits you down; the pick up or look button gets
// you up again. Where it faces comes from the room: a way across and a way up or down, none
// meaning the sitter picks the spot along it. A bench that is exact puts the sitter right at its
// spot.
class oBench extends oIaObject {
	constructor() {
		super();
		this.sitter = null;
		// the sitter's controls, kept so they can be read while the sitter is stuck sitting
		this.con = null;
		// faces down unless the room says otherwise
		this.facing = 0;
		this.facingy = 1;
		this.exact = 0;
	}

	sit(who) {
		this.sitter = who;
		this.con = who.con;
		who.riding = this;

		if (this.exact || this.facing !== 0) {
			who.x = this.x;
		} else {
			// sitting across it, with some room to pick the spot
			who.x = clamp(who.x, this.bbox_left + BENCH_EDGE_MARGIN, this.bbox_right - BENCH_EDGE_MARGIN);
		}
		if (this.exact || this.facingy !== 0) {
			who.y = this.y + this.facingy;
		} else {
			// sitting sideways, with some room to pick the spot, and the spot picked is kept as height
			who.y = clamp(who.y, this.bbox_top + BENCH_EDGE_MARGIN, this.bbox_bottom - BENCH_EDGE_MARGIN);
			who.z = this.y - who.y + BENCH_SIDE_SIT_LOWER;
			who.y = this.y + BENCH_SIDE_SIT_LOWER;
		}

		who.ride_sprite = BENCH_SIT_SPRITE;
		who.ride_spr_u = BENCH_SIT_UP_ENDING;
		who.ride_spr_d = BENCH_SIT_DOWN_ENDING;
		who.facing = this.facing;
		who.facingy = this.facingy;
	}

	standUp() {
		const who = this.sitter;
		who.facing = 0;
		who.facingy = 1;
		who.y = this.y + BENCH_STAND_LOWER;
		who.z = BENCH_STAND_HEIGHT;
		who.riding = null;
		this.sitter = null;
		this.con = null;
	}

	acton(action, who, pars) {
		if (action !== "look") return;
		this.sit(who);
		// the look press that sat them down must not also stand them up
		if (this.con) this.con.iBtnX = false;
	}

	update() {
		if (this.sitter !== null && (this.con.iBtnB || this.con.iBtnX)) this.standUp();
	}
}
oBench.defaultSprite = "s_bench";

// ---------------------------------------------------------------- clock

// The hands' pictures. The minute hand has a picture for each of these many minutes' worth of
// turn, and the hour hand likewise; the hands are picked by the real time, scaled by these.
const CLOCK_MINUTE_SPRITE = "s_clock_min";
const CLOCK_HOUR_SPRITE = "s_clock_hour";
const CLOCK_MINUTE_SCALE = 6;
const CLOCK_HOUR_SCALE = 30;
const CLOCK_HAND_DIVISOR = 45;

// A wall clock showing the real time of day. Its hands run through their pictures and wrap
// round, so the afternoon hours read as the same hour of the morning.
class oClock extends oIaBgObject {
	constructor() {
		super();
		this.mn = 0;
		this.hr = 12;
	}

	// Draws a hand's picture, wrapping a number past either end of its pictures round.
	drawHand(sprite, frame) {
		const rec = Sprites.get(sprite);
		if (!rec) return;
		const wrapped = ((frame % rec.frameCount) + rec.frameCount) % rec.frameCount;
		Draw.spriteExt(sprite, wrapped, this.x - this.exoffx, this.y - this.exoffy, 1, 1, 0, NO_TINT, 1);
	}

	draw() {
		super.draw();
		const now = new Date();
		this.mn = now.getMinutes();
		this.hr = now.getHours();
		this.drawHand(CLOCK_MINUTE_SPRITE, Math.round(this.mn * CLOCK_MINUTE_SCALE / CLOCK_HAND_DIVISOR));
		this.drawHand(CLOCK_HOUR_SPRITE, Math.round((this.hr - 1) * CLOCK_HOUR_SCALE / CLOCK_HAND_DIVISOR));
	}
}
oClock.defaultSprite = "s_clock_face";

// ---------------------------------------------------------------- egg

// An egg's frame is picked as the frame count less the cube root of a random number up to the
// count cubed, which leans toward the earlier frames.
const EEGG_SKEW_POWER = 3;

// An egg to hold, in one of its pictures picked at random when it is set up, mostly the early ones.
class oEegg extends oHoldObject {
	constructor() {
		super();
		// its pictures are states, not an animation
		this.spd = 0;
	}

	init() {
		super.init();
		const rec = Sprites.get(this.spi);
		if (!rec) return;
		const n = rec.frameCount;
		const picked = Math.floor(n - Math.pow(rng.random(Math.pow(n, EEGG_SKEW_POWER)), 1 / EEGG_SKEW_POWER));
		this.ifr = Math.min(picked, n - 1);
	}
}
oEegg.defaultSprite = "s_eegg";
