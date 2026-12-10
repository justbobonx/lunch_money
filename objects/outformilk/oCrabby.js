// A beach crab that guards a spot. It sits there pinching and blinking, wanders a little now and
// then, and gives chase to anyone who comes near the spot, or to a coconut near itself, while
// staying between the spot and its target. A bump knocks the player back; a downed actor is
// shoved along. Catching a coconut makes it stop and eat it.

// Where it looks for something to chase: the radius around itself for coconuts, and the radius
// around its guarded spot for actors, which is wider while it already has someone in its sights.
const CRABBY_NUT_RADIUS = 60;
const CRABBY_SIGHT_RADIUS = 70;
const CRABBY_SIGHT_RADIUS_CHASING = 80;

// How long it eats a caught coconut for.
const CRABBY_EAT_TIME = 90;

// Chasing: how far off the line from its spot to the target the crab can be, in degrees, before
// it counts as drifting away from its spot; the distance past which that makes it aim between
// its spot and the target instead of at the target; the distances for closing in fast and for
// still keeping up with a target that is not moving; and the speeds for each.
const CRABBY_STRAY_ANGLE = 10;
const CRABBY_STRAY_AIM_DISTANCE = 30;
const CRABBY_CLOSE_DISTANCE = 30;
const CRABBY_KEEP_UP_DISTANCE = 50;
const CRABBY_CLOSE_SPEED = 1.2;
const CRABBY_KEEP_UP_SPEED = 1;
const CRABBY_STAND_OFF_SPEED = 0;

// Going home: farther than this from its spot it heads back, at this speed.
const CRABBY_HOME_DISTANCE = 14;
const CRABBY_HOME_SPEED = 0.6;

// Wandering when bored: the updates of sitting still before it gets bored, a random extra on
// top, how far from its spot it may pick to walk to, and the range of speeds it walks at.
const CRABBY_BORED_MIN = 60;
const CRABBY_BORED_EXTRA = 200;
const CRABBY_WANDER_RANGE = 10;
const CRABBY_WANDER_SPEED_MIN = 0.4;
const CRABBY_WANDER_SPEED_MAX = 0.8;

// Moving: it is there once this close to where it is heading, its speed drops this much each
// update, and sideways travel is scaled by this much, so it walks the screen's depth slower.
const CRABBY_ARRIVE_DISTANCE = 2;
const CRABBY_SLOWDOWN = 0.1;
const CRABBY_Y_SHARE = 0.9;

// Bumping something: the force it knocks the player back with, and the share of its own sideways
// speed it shoves a downed actor along with.
const CRABBY_HIT_FORCE = 2;
const CRABBY_SHOVE_Y_SHARE = 0.9;

// Pinching while it sits still. Each claw counts down in its own timer: a negative number is a
// rest still to run, a positive one a pinch still to run. A pinch lasts this many updates plus a
// random extra, a rest this many plus a random extra, and the two claws start at different points
// so they do not pinch together.
const CRABBY_PINCH_MIN = 11;
const CRABBY_PINCH_EXTRA = 10;
const CRABBY_REST_MIN = 90;
const CRABBY_REST_EXTRA = 210;
const CRABBY_LEFT_PINCH_START = -100;
const CRABBY_RIGHT_PINCH_START = -200;

// Blinking: the timer it starts at, the lowest it counts down to while the eyes are shut, and the
// range of updates it waits with the eyes open before the next blink. Setting off to walk makes it
// blink soon after.
const CRABBY_BLINK_START = 100;
const CRABBY_BLINK_END = -4;
const CRABBY_BLINK_WAIT_MIN = 20;
const CRABBY_BLINK_WAIT_MAX = 300;
const CRABBY_BLINK_ON_WALK = 20;

// How many updates each flap of the mouth takes while it eats.
const CRABBY_MOUTH_FLAP_UPDATES = 12;

// Legs and claws swing round as it walks. The swing turns by this share of its speed each update
// against the way it goes sideways, the claws at half of it. These are the angles, in radians, the
// four legs start swinging from when it sets off, and the angle the claws rest at.
const CRABBY_LEG_SWING = 0.2;
const CRABBY_CLAW_SWING_SHARE = 0.5;
const CRABBY_REAR_RIGHT_START = 0;
const CRABBY_REAR_LEFT_START = Math.PI;
const CRABBY_FRONT_LEFT_START = Math.PI * 0.5;
const CRABBY_FRONT_RIGHT_START = Math.PI * 1.5;
const CRABBY_CLAW_REST_ANGLE = Math.PI / 2;
const CRABBY_FULL_TURN = Math.PI * 2;

// Its pieces, drawn one on another.
const CRABBY_SHADOW = "crabby_sh";
const CRABBY_CLAW = "crabby_pincer";
const CRABBY_BODY = "crabby_bod";
const CRABBY_EYES = "crabby_eyes";
const CRABBY_MOUTH = "crabby_mouth";
const CRABBY_LEG_REAR = "crabby_leg_r";
const CRABBY_LEG_FRONT = "crabby_leg_f";

// Where each piece sits from its spot. The shadow is below. Claws are out to each side and up, and
// swing a little sideways and up with their angle. Rear legs and front legs likewise.
const CRABBY_SHADOW_DROP = 6;
const CRABBY_CLAW_SIDE = 5;
const CRABBY_CLAW_UP = 7;
const CRABBY_CLAW_SWAY_X = 1;
const CRABBY_CLAW_SWAY_Y = 0.5;
const CRABBY_REAR_SIDE = 7;
const CRABBY_REAR_SWAY_X = 1;
const CRABBY_REAR_SWAY_Y = 1.5;
const CRABBY_FRONT_SIDE = 4;
const CRABBY_FRONT_DROP = 2;
const CRABBY_FRONT_SWAY_X = 1;
const CRABBY_FRONT_SWAY_Y = 1.5;

// Rounds to the nearest whole number, a half going to the even one beside it, as the original did.
// It matters here: a claw at rest sways half a pixel up, and that half must not round up.
function crabbyRound(v) {
	const f = Math.floor(v);
	const diff = v - f;
	if (diff < 0.5) return f;
	if (diff > 0.5) return f + 1;
	return f % 2 === 0 ? f : f + 1;
}

// A crab guarding the spot it was placed at.
class oCrabby extends oIaObject {
	constructor() {
		super();
		this.initMoveable();

		this.moving = false;

		this.con = null;

		// leg and claw angles, and which picture each claw shows (open or pinching)
		this.br_rot = 0;
		this.bl_rot = 0;
		this.fl_rot = 0;
		this.fr_rot = 0;
		this.pr_rot = CRABBY_CLAW_REST_ANGLE;
		this.pl_rot = CRABBY_CLAW_REST_ANGLE;
		this.pr_ii = 0;
		this.pl_ii = 0;
		this.left_pinching = CRABBY_LEFT_PINCH_START;
		this.right_pinching = CRABBY_RIGHT_PINCH_START;
		this.blink = CRABBY_BLINK_START;
		this.mouth = 0;

		// who or what it is after, and the spot it guards
		this.chase = null;
		this.guard_x = 0;
		this.guard_y = 0;

		this.eating = 0;
		this.bored_time = CRABBY_BORED_MIN + rng.random(CRABBY_BORED_EXTRA);
		this.bored = 0;

		// where it is heading and how fast
		this.go_x = 0;
		this.go_y = 0;
		this.go_spd = 1;
	}

	// legs flat and claws at rest
	setStanding() {
		this.left_pinching = CRABBY_LEFT_PINCH_START;
		this.right_pinching = CRABBY_RIGHT_PINCH_START;

		this.br_rot = 0;
		this.bl_rot = 0;
		this.fl_rot = 0;
		this.fr_rot = 0;

		this.pr_rot = CRABBY_CLAW_REST_ANGLE;
		this.pl_rot = CRABBY_CLAW_REST_ANGLE;
	}

	// The spot it was placed at is the spot it guards.
	init() {
		super.init();
		this.con = game.controller;
		this.guard_x = this.x;
		this.guard_y = this.y;
		this.go_x = this.guard_x;
		this.go_y = this.guard_y;
		this.setStanding();
	}

	// Counts one claw's pinch timer on a step and tells the new value.
	nextPinch(timer) {
		if (timer < 0) timer++;
		if (timer === 0) timer = CRABBY_PINCH_MIN + rng.irandom(CRABBY_PINCH_EXTRA);
		if (timer > 0) timer--;
		if (timer === 0) timer = -CRABBY_REST_MIN - rng.irandom(CRABBY_REST_EXTRA);
		return timer;
	}

	// Anything it runs into: a coconut it was after is eaten, a standing actor is knocked back,
	// a downed one is shoved along.
	bumpInto() {
		const nx = this.x + this.xspd;
		const ny = this.y + this.yspd;

		if (this.placeMeeting(nx, ny, this.chase) && this.chase.constructor === oCoconut) {
			this.chase.destroy();
			this.eating = CRABBY_EAT_TIME;
			this.chase = null;
		}

		const atguy = this.instancePlace(nx, ny, oActor);
		if (atguy === null) return;

		if (atguy.hit === 0) {
			// the knock is always on the player, and it leaves the player moving as the crab was
			game.guy.takeHit(this.x - this.xspd, this.y - this.yspd, CRABBY_HIT_FORCE);
			game.guy.xspd = this.xspd;
			game.guy.yspd = this.yspd;
		} else {
			atguy.moveThroughObjectsTopd(this.xspd, this.yspd * CRABBY_SHOVE_Y_SHARE, 0);
		}
	}

	// Picks who to chase: a coconut near itself first, else an actor near its guarded spot.
	pickChase() {
		const nut = this.collisionCircle(this.x, this.y, CRABBY_NUT_RADIUS, oCoconut);
		if (nut !== null) {
			this.chase = nut;
		} else {
			const sight = this.chase !== null ? CRABBY_SIGHT_RADIUS_CHASING : CRABBY_SIGHT_RADIUS;
			this.chase = this.collisionCircle(this.guard_x, this.guard_y, sight, oActor);
		}
	}

	// Sets where to go and how fast, from what it is chasing, or home, or a bored wander.
	pickGoal() {
		const homedist = pointDistance(this.x, this.y, this.guard_x, this.guard_y);

		if (this.eating) {
			this.eating--;
		} else if (this.chase !== null) {
			const chase = this.chase;
			const chasedist = pointDistance(this.x, this.y, chase.x, chase.y);
			const chasemoving = pointDirection(0, 0, chase.xspd, chase.yspd) !== 0 || chase.zspd !== 0;

			const chasedir = pointDirection(this.x, this.y, chase.x, chase.y);
			const guarddir = pointDirection(this.guard_x, this.guard_y, chase.x, chase.y);
			const straying = Math.abs(angleDifference(chasedir, guarddir)) > CRABBY_STRAY_ANGLE;

			// its guarded spot matters more: it stays between the spot and the target
			if (chasedist > CRABBY_STRAY_AIM_DISTANCE && straying) {
				this.go_x = (this.guard_x + chase.x) / 2;
				this.go_y = (this.guard_y + chase.y) / 2;
			} else {
				this.go_x = chase.x;
				this.go_y = chase.y;
			}

			if (chasedist < CRABBY_CLOSE_DISTANCE) {
				this.go_spd = CRABBY_CLOSE_SPEED;
			} else if (chasedist < CRABBY_KEEP_UP_DISTANCE || chasemoving) {
				this.go_spd = CRABBY_KEEP_UP_SPEED;
			} else {
				this.go_spd = CRABBY_STAND_OFF_SPEED;
			}
		} else if (homedist > CRABBY_HOME_DISTANCE) {
			// it had been chasing, so it heads back
			this.go_x = this.guard_x;
			this.go_y = this.guard_y;
			this.go_spd = CRABBY_HOME_SPEED;
		} else if (this.bored > this.bored_time) {
			this.bored_time = CRABBY_BORED_MIN + rng.random(CRABBY_BORED_EXTRA);
			this.bored = 0;
			this.go_x = this.guard_x + rng.irandomRange(-CRABBY_WANDER_RANGE, CRABBY_WANDER_RANGE);
			this.go_y = this.guard_y + rng.irandomRange(-CRABBY_WANDER_RANGE, CRABBY_WANDER_RANGE);
			this.go_spd = rng.randomRange(CRABBY_WANDER_SPEED_MIN, CRABBY_WANDER_SPEED_MAX);
		}
	}

	// Sitting still: it gets bored, pinches its claws at random and blinks, and its legs go flat
	// if it has only just stopped.
	idle(wasmoving) {
		this.bored++;

		this.left_pinching = this.nextPinch(this.left_pinching);
		this.right_pinching = this.nextPinch(this.right_pinching);
		this.pl_ii = this.left_pinching !== 0 ? 1 : 0;
		this.pr_ii = this.right_pinching !== 0 ? 1 : 0;

		this.blink = this.blink > CRABBY_BLINK_END
			? this.blink - 1
			: rng.irandomRange(CRABBY_BLINK_WAIT_MIN, CRABBY_BLINK_WAIT_MAX);

		if (wasmoving) this.setStanding();
	}

	// Walking: legs set swinging when it sets off, claws open, and all of them turn with its speed.
	walk(wasmoving, movespd) {
		if (!wasmoving) {
			this.br_rot = CRABBY_REAR_RIGHT_START;
			this.bl_rot = CRABBY_REAR_LEFT_START;
			this.fl_rot = CRABBY_FRONT_LEFT_START;
			this.fr_rot = CRABBY_FRONT_RIGHT_START;
			this.bored = 0;
			this.blink = CRABBY_BLINK_ON_WALK;
		}

		this.pl_ii = 0;
		this.pr_ii = 0;

		const swing = -sign(this.xspd) * movespd * CRABBY_LEG_SWING;
		const turn = (rot, by) => (rot + by + CRABBY_FULL_TURN) % CRABBY_FULL_TURN;

		this.pl_rot = turn(this.pl_rot, swing * CRABBY_CLAW_SWING_SHARE);
		this.pr_rot = turn(this.pr_rot, swing * CRABBY_CLAW_SWING_SHARE);

		this.br_rot = turn(this.br_rot, swing);
		this.bl_rot = turn(this.bl_rot, swing);
		this.fl_rot = turn(this.fl_rot, swing);
		this.fr_rot = turn(this.fr_rot, swing);
	}

	update() {
		this.bumpInto();
		this.pickChase();

		// it slows by a little each update, unless something below speeds it up again
		this.xspd = sign(this.xspd) * Math.max(Math.abs(this.xspd) - CRABBY_SLOWDOWN, 0);
		this.yspd = sign(this.yspd) * Math.max(Math.abs(this.yspd) - CRABBY_SLOWDOWN, 0);

		this.pickGoal();

		if (pointDistance(this.x, this.y, this.go_x, this.go_y) > CRABBY_ARRIVE_DISTANCE && !this.eating) {
			const godir = pointDirection(this.x, this.y, this.go_x, this.go_y);
			this.xspd = lengthdirX(this.go_spd, godir);
			this.yspd = lengthdirY(this.go_spd, godir);
		}

		this.moveThroughObjectsTopd(this.xspd, this.yspd * CRABBY_Y_SHARE, this.zspd);

		const wasmoving = this.moving;
		const movespd = pointDistance(0, 0, this.xspd, this.yspd);
		this.moving = movespd !== 0;

		if (this.eating) {
			this.mouth = Math.floor(game.frames / CRABBY_MOUTH_FLAP_UPDATES) % 2;
		} else {
			this.mouth = this.chase !== null && this.moving ? 1 : 0;
		}

		if (!this.moving) {
			this.idle(wasmoving);
		} else {
			this.walk(wasmoving, movespd);
		}
	}

	// Drawn in layers, back to front: shadow, claws, body, eyes, mouth, rear legs, front legs. The
	// left side of each pair is the right side turned round. Claws turn upside down while eating.
	draw() {
		const x = this.x;
		const y = this.y;
		const white = NO_TINT;

		Draw.spriteExt(CRABBY_SHADOW, 0, x, y + CRABBY_SHADOW_DROP, 1, 1, 0, white, 1);

		const clawFlip = this.eating ? -1 : 1;
		Draw.spriteExt(CRABBY_CLAW, this.pl_ii,
			x - CRABBY_CLAW_SIDE + crabbyRound(Math.cos(this.pl_rot) * CRABBY_CLAW_SWAY_X),
			y - CRABBY_CLAW_UP - crabbyRound(Math.sin(this.pl_rot) * CRABBY_CLAW_SWAY_Y),
			-1, clawFlip, 0, white, 1);
		Draw.spriteExt(CRABBY_CLAW, this.pr_ii,
			x + CRABBY_CLAW_SIDE + crabbyRound(Math.cos(this.pr_rot) * CRABBY_CLAW_SWAY_X),
			y - CRABBY_CLAW_UP - crabbyRound(Math.sin(this.pr_rot) * CRABBY_CLAW_SWAY_Y),
			1, clawFlip, 0, white, 1);

		Draw.spriteExt(CRABBY_BODY, 0, x, y, 1, 1, 0, white, 1);
		Draw.spriteExt(CRABBY_EYES, this.blink <= 0 ? 1 : 0, x, y, 1, 1, 0, white, 1);
		Draw.spriteExt(CRABBY_MOUTH, this.mouth, x, y, 1, 1, 0, white, 1);

		Draw.spriteExt(CRABBY_LEG_REAR, 0,
			x - CRABBY_REAR_SIDE + crabbyRound(Math.cos(this.bl_rot) * CRABBY_REAR_SWAY_X),
			y - crabbyRound(Math.sin(this.bl_rot) * CRABBY_REAR_SWAY_Y),
			-1, 1, 0, white, 1);
		Draw.spriteExt(CRABBY_LEG_REAR, 0,
			x + CRABBY_REAR_SIDE + crabbyRound(Math.cos(this.br_rot) * CRABBY_REAR_SWAY_X),
			y - crabbyRound(Math.sin(this.br_rot) * CRABBY_REAR_SWAY_Y),
			1, 1, 0, white, 1);

		Draw.spriteExt(CRABBY_LEG_FRONT, 0,
			x - CRABBY_FRONT_SIDE + crabbyRound(Math.cos(this.fl_rot) * CRABBY_FRONT_SWAY_X),
			y + CRABBY_FRONT_DROP - crabbyRound(Math.sin(this.fl_rot) * CRABBY_FRONT_SWAY_Y),
			-1, 1, 0, white, 1);
		Draw.spriteExt(CRABBY_LEG_FRONT, 0,
			x + CRABBY_FRONT_SIDE + crabbyRound(Math.cos(this.fr_rot) * CRABBY_FRONT_SWAY_X),
			y + CRABBY_FRONT_DROP - crabbyRound(Math.sin(this.fr_rot) * CRABBY_FRONT_SWAY_Y),
			1, 1, 0, white, 1);
	}
}
oCrabby.defaultSprite = "crabby";
