// The carnival's mini golf: a tee to start from, greens that number the holes, holes that swallow
// a slow ball, balls that count strokes, and the putter that hits them.

// ---------------------------------------------------------------- shared

// A message with no box, said by a golf piece above the sayer, which is either the piece itself
// or the player.
function golfSay(speaker, sayer, text) {
	Hooks.runScript([["sayNB", text, sayer]], speaker, undefined, undefined, undefined, speaker);
}

// ---------------------------------------------------------------- tee, green

// Where a hole starts. Only its place matters: a ball resting on one is starting that hole.
class oGolfTee extends oBgObject {}
oGolfTee.defaultSprite = "s_golf_tee";

// A patch of the course that belongs to one numbered hole, set by the room. The patches are
// stretched and tiled over whatever size the room gives them.
class oGolfGreen extends oBaseObject {
	constructor() {
		super();
		this.hole_num = 0;
	}
}
oGolfGreen.defaultSprite = "s_golf_green";

// ---------------------------------------------------------------- hole

// A ball slower than this and on the ground drops in. A faster one is knocked off to one side by
// an angle in this range, keeping this share of its speed, with a small hop of this share of that
// speed so it clears the hole for a few updates.
const GOLF_HOLE_CATCH_SPEED = 1.5;
const GOLF_HOLE_DEFLECT_MIN = 20;
const GOLF_HOLE_DEFLECT_MAX = 40;
const GOLF_HOLE_DEFLECT_KEEP = 0.6;
const GOLF_HOLE_DEFLECT_HOP = 0.3;
// The hole's two pictures: empty, and with a ball in.
const GOLF_HOLE_EMPTY_FRAME = 0;
const GOLF_HOLE_FULL_FRAME = 1;

// A hole in the green. A slow ball touching it drops in, out of sight, and is told so. A fast one
// bounces off sideways. Taking from the hole hands the ball to whoever took it.
class oGolfHole extends oIaBgObject {
	constructor() {
		super();
		// its two pictures are states, not an animation
		this.spd = 0;
		this.ifr = GOLF_HOLE_EMPTY_FRAME;
		this.inball = null;
	}

	// Gives the ball in the hole, if there is one, to whoever takes it.
	pickup(upper) {
		if (this.inball === null) return;
		const ball = this.inball;
		this.inball = null;
		this.ifr = GOLF_HOLE_EMPTY_FRAME;
		ball.carriedBy = null;
		ball.visible = true;
		upper.inv.pickup(ball);
	}

	// Any action on it takes the ball.
	acton(action, who, pars) {
		this.pickup(who);
	}

	update() {
		if (this.inball !== null) return;
		const ball = this.instancePlace(this.x, this.y, oBallTopd);
		if (ball === null) return;

		const bspd = pointDistance(0, 0, ball.xspd, ball.yspd);
		if (bspd < GOLF_HOLE_CATCH_SPEED && ball.z === 0) {
			ball.visible = false;
			ball.carriedBy = this;
			this.inball = ball;
			this.ifr = GOLF_HOLE_FULL_FRAME;
			ball.acton("inhole", this);
		} else if (bspd >= GOLF_HOLE_CATCH_SPEED) {
			// too fast: knocked to a random side, slower, with a hop; it may be in the air, in which case it just goes on
			const away = angleAdd(pointDirection(0, 0, ball.xspd, ball.yspd),
				rng.randomRange(GOLF_HOLE_DEFLECT_MIN, GOLF_HOLE_DEFLECT_MAX) * rng.choose(-1, 1));
			const outspd = bspd * GOLF_HOLE_DEFLECT_KEEP;
			ball.xspd = lengthdirX(outspd, away);
			ball.yspd = lengthdirY(outspd, away);
			ball.zspd = outspd * GOLF_HOLE_DEFLECT_HOP;
		}
	}
}
oGolfHole.defaultSprite = "s_golf_hole";

// ---------------------------------------------------------------- ball

// A golf ball rolls a long way before it stops, and keeps this share of its speed when it knocks
// into another ball and swaps speeds with it.
const GOLF_BALL_ROLL_FRICTION = 0.97;
const GOLF_BALL_COLLIDE_KEEP = 0.9;
// What lands in water splashes with this picture.
const GOLF_BALL_SPLASH_SPRITE = "sGrGrSplash";
// Strokes under this many say the singular word.
const GOLF_BALL_SINGULAR_BELOW = 2;
const GOLF_BALL_STROKE_WORD = " stroke";
const GOLF_BALL_STROKES_WORD = " strokes";
const GOLF_BALL_WATER_TEXT = "water hazard!";

// A top down ball that keeps score. Resting still on a tee, over a green, it starts that green's
// hole and counts strokes from there. Every putter hit adds one and remembers the spot it was
// hit from, which it goes back to if it rolls into water. A ball that drops in a hole says how
// many strokes it took. It also bounces off other balls.
class oGolfBall extends oBallTopd {
	constructor() {
		super();
		this.roll_fric = GOLF_BALL_ROLL_FRICTION;
		this.hole_num = 0;
		this.strokes = 0;
		this.lastSpotX = 0;
		this.lastSpotY = 0;
	}

	// Until it is hit, water sends it back to where it was placed.
	init() {
		super.init();
		this.lastSpotX = this.x;
		this.lastSpotY = this.y;
	}

	strokeText() {
		return this.strokes + (this.strokes < GOLF_BALL_SINGULAR_BELOW ? GOLF_BALL_STROKE_WORD : GOLF_BALL_STROKES_WORD);
	}

	acton(action, who, pars) {
		super.acton(action, who, pars);
		if (action === "inhole") {
			golfSay(this, "self", "hole " + this.hole_num + " took " + this.strokeText());
		}
		if (action === "hit") {
			this.lastSpotX = this.x;
			this.lastSpotY = this.y;
			this.strokes++;
			golfSay(this, "self", this.strokeText());
		}
	}

	update() {
		super.update();
		// held or in a hole, it plays no part
		if (this.carriedBy) return;

		this.startHole();
		this.calcOnFloorAtWallTopd();
		this.checkInWater();
		if (this.inwater) this.backFromWater();
		this.knockOtherBalls();
	}

	// Resting still on a tee over a green with no hole yet starts that hole, from here.
	startHole() {
		if (this.hole_num !== 0 || this.xspd !== 0 || this.yspd !== 0) return;
		if (this.instancePlace(this.x, this.y, oGolfTee) === null) return;
		const green = this.instancePlace(this.x, this.y, oGolfGreen);
		if (green === null) return;
		this.hole_num = green.hole_num;
		this.strokes = 0;
		this.lastSpotX = this.x;
		this.lastSpotY = this.y;
		golfSay(this, "main", "Starting hole " + this.hole_num);
	}

	// Stops dead, splashes and goes back to the last spot.
	backFromWater() {
		this.xspd = 0;
		this.yspd = 0;
		game.createObject(oFxOneShot, { x: this.x, y: this.y, spi: GOLF_BALL_SPLASH_SPRITE }, this.mylayer);
		golfSay(this, "main", GOLF_BALL_WATER_TEXT);
		this.x = this.lastSpotX;
		this.y = this.lastSpotY;
	}

	// Every ball touching this one trades speeds with it, each a little slower.
	knockOtherBalls() {
		const touching = [];
		this.instancePlaceList(this.x, this.y, oBallTopd, touching, false);
		for (const other of touching) {
			const oxspd = other.xspd;
			const oyspd = other.yspd;
			other.xspd = this.xspd * GOLF_BALL_COLLIDE_KEEP;
			other.yspd = this.yspd * GOLF_BALL_COLLIDE_KEEP;
			this.xspd = oxspd * GOLF_BALL_COLLIDE_KEEP;
			this.yspd = oyspd * GOLF_BALL_COLLIDE_KEEP;
		}
	}
}
oGolfBall.defaultSprite = "s_golf_ball";

// ---------------------------------------------------------------- putter

// Held in the hand a little in front and up.
const PUTTER_HOLD_OFFX = 1;
const PUTTER_HOLD_OFFY = -3;
// Balls this close to the putter are the ones it will hit, and the aim dots run this far out.
const PUTTER_REACH = 17;
// A swing counts up this high on the way up, then back down and on past nothing to this far
// behind, which is its follow through. The club turns this many degrees for each count, a
// negative turn being clockwise. The hit's strength is the swing count times this share.
const PUTTER_SWING_TOP = 30;
const PUTTER_SWING_FOLLOW_THROUGH = -6;
const PUTTER_SWING_TURN = -6;
const PUTTER_HIT_SHARE = 0.25;
// The way the swing is going: up to its top, or back down.
const PUTTER_SWING_UP = 1;
const PUTTER_SWING_DOWN = -1;
// After a hit the club swooshes through for this many updates, turning this many degrees for
// each update still to go, and meanwhile nothing else can start.
const PUTTER_SWOOSH_TIME = 16;
const PUTTER_SWOOSH_TURN = -22.5;

// The dots that show where a hit would go: this picture, with a dot for each of its frames. The
// reach less a margin is cut into units of this size, and that many units is how far apart the
// dots sit, so the last one lands at the reach. They pulse through the dots, one lit at a time,
// changing this many milliseconds apart, each fading by a base plus a step for each place from
// the lit one.
const AIM_DOT_SPRITE = "s_aim_dot";
const AIM_DOT_COUNT = 4;
const AIM_DOT_MARGIN = 5;
const AIM_DOT_UNIT = 3;
const AIM_DOT_PULSE_MS = 100;
const AIM_DOT_FADE_BASE = 0.2;
const AIM_DOT_FADE_STEP = 0.2;

// A row of dots out from a spot in a direction, out to the reach.
function drawAimDots(cx, cy, reach, dir) {
	const lit = Math.floor(game.frames * 1000 / GAME_FPS / AIM_DOT_PULSE_MS) % AIM_DOT_COUNT;
	const gaps = Math.floor((reach - AIM_DOT_MARGIN) / AIM_DOT_UNIT);
	const first = reach - gaps * AIM_DOT_UNIT;
	for (let i = 0; i < AIM_DOT_COUNT; i++) {
		const d = first + gaps * i;
		const fade = AIM_DOT_FADE_BASE + ((lit + AIM_DOT_COUNT - i) % AIM_DOT_COUNT) * AIM_DOT_FADE_STEP;
		Draw.spriteExt(AIM_DOT_SPRITE, i, cx + lengthdirX(d, dir), cy + lengthdirY(d, dir), 1, 1, 0, NO_TINT, fade);
	}
}

// A putter for hitting golf balls. Press use to start aiming, with the balls in reach marked by
// dots out along the way the stick points, and the holder stuck in place. Let go to start the
// swing, which winds up, and press use again to hit: the longer the wind up, the harder the hit,
// on every ball in reach. Pressed too late, on the way back down, it hits softer. The swing ends
// with a follow through past rest.
class oPutter extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.holdable = true;
		this.holdoffx = PUTTER_HOLD_OFFX;
		this.holdoffy = PUTTER_HOLD_OFFY;
		// whoever is aiming, and the way
		this.aiming = null;
		this.aimdir = 0;
		// the swing count, its way, and the updates left of the swoosh after a hit
		this.swinging = 0;
		this.swingdir = 0;
		this.swoosh = 0;
		this.ballsInReach = [];
		// while aiming, swinging or swooshing, the holder cannot walk
		this.over_con = (con, who) => {
			if (this.aiming === null && this.swingdir === 0 && this.swoosh === 0) return;
			con.iUp = false;
			con.iDown = false;
			con.iLeft = false;
			con.iRight = false;
			con.ljHp = 0;
			con.ljVp = 0;
		};
	}

	// Hits every ball in reach, along the way aimed, as hard as the swing is wound.
	hitBalls() {
		for (const ball of this.ballsInReach) {
			ball.acton("hit", this, { str: this.swinging * PUTTER_HIT_SHARE, dir: this.aimdir });
		}
		this.ballsInReach.length = 0;
	}

	use(who) {
		if (this.swoosh !== 0) return;
		if (this.swingdir === 0) {
			this.aiming = who;
			return;
		}
		// in the swing: hit if it is wound at all, and end it
		this.swingdir = 0;
		if (this.swinging > 0) {
			this.hitBalls();
			this.swoosh = PUTTER_SWOOSH_TIME;
		}
		this.ang = 0;
		this.swinging = 0;
	}

	// Letting go of use ends the aim and starts the swing.
	use_r(who) {
		if (this.aiming === null) return;
		this.aiming = null;
		this.swinging = 0;
		this.swingdir = PUTTER_SWING_UP;
	}

	// Put away or dropped, it is at rest.
	put_away(who) {
		this.aiming = null;
		this.swinging = 0;
		this.swingdir = 0;
		this.swoosh = 0;
		this.ang = 0;
		this.ballsInReach.length = 0;
	}

	update() {
		if (this.aiming !== null || this.swinging !== 0) {
			this.ballsInReach.length = 0;
			const near = [];
			this.collisionCircleList(this.x, this.y, PUTTER_REACH, oBallTopd, near, false);
			// a ball in a hole is out of play
			for (const ball of near) if (!ball.carriedBy) this.ballsInReach.push(ball);
		}
		if (this.aiming !== null) this.aimdir = this.aiming.con.ljAngd;
		if (this.swingdir !== 0) {
			this.swinging += this.swingdir;
			if (this.swinging === PUTTER_SWING_TOP) this.swingdir = PUTTER_SWING_DOWN;
			if (this.swinging === PUTTER_SWING_FOLLOW_THROUGH) {
				this.swingdir = 0;
				this.swinging = 0;
			}
			this.ang = PUTTER_SWING_TURN * this.swinging;
		}
		if (this.swoosh !== 0) {
			this.swoosh--;
			this.ang = PUTTER_SWOOSH_TURN * this.swoosh;
		}
	}

	draw() {
		if (this.aiming !== null) {
			for (const ball of this.ballsInReach) drawAimDots(ball.x, ball.y, PUTTER_REACH, this.aimdir);
		}
		super.draw();
	}
}
mixin(oPutter, Pickupable);
oPutter.defaultSprite = "s_putter";
