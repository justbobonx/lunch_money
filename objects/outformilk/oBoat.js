// A top down raft the player rides on the sea. She gets on by looking at it or landing on it, then
// the raft takes her controls: pushing a direction in the water or in the air drives it along the
// heading, which eases toward the stick, the jump button held boosts, the pick up button jumps her
// off out the back. It drifts on with drag, less with nobody aboard and less again out of the water,
// and bounces off walls at half speed. It leans into diagonal headings, rocks on the water, and
// leaves ripples behind when moving.

// How tall the raft is, so a rider jumping off starts above it.
const BOAT_HEIGHT = 2;
// The player walking into it pushes it along at this share of his speed.
const BOAT_PUSH_SHARE = 0.4;

// Driving: the gas builds by a tenth of the full push each update up to the full push, the heading
// eases this share of the way toward the stick, and the top speed rises by the boost while the jump
// button is held, with no limit.
const BOAT_GAS_ACCEL = 0.1;
const BOAT_GAS_BUILDUP_SHARE = 0.1;
const BOAT_STEER_EASE = 0.3;
const BOAT_MAX_SPEED = 1.4;
const BOAT_BOOST_SPEED = 1.6;

// Drag, as a share of the speed kept each update while not driving. An empty raft keeps a little
// less, and one out of the water less again. Below the stop speed it stops dead.
const BOAT_DRAG = 0.985;
const BOAT_NO_RIDER_DRAG_LOSS = 0.01;
const BOAT_OUT_OF_WATER_DRAG_LOSS = 0.025;
const BOAT_STOP_SPEED = 0.1;
// Pull of gravity in the air, and the share of the up or down speed used for the move, the usual
// top down perspective squash.
const BOAT_GRAVITY = 0.2;
const BOAT_Y_SQUASH = 0.9;
// The floor zone check gets an acceleration share of one, like the player's. The speed cap it gets
// is the raft's top speed, raised by the boost while boosting.
const BOAT_FLOOR_FX_ACCEL = 1;
// Hitting a wall slower than this stops it, faster sends it back at half speed.
const BOAT_WALL_STOP_SPEED = 1;
const BOAT_WALL_BOUNCE = 0.5;

// Jumping off: the rider is pushed this fast out the back, along the heading, and rises by the
// rise added to the raft's own rise, but at least the least rise. The raft loses half the rider's
// rise, never going below zero.
const BOAT_JUMP_OFF_PUSH = 2;
const BOAT_JUMP_OFF_RISE = 1;
const BOAT_JUMP_OFF_MIN_RISE = 1.5;
const BOAT_JUMP_OFF_KICK_SHARE = 0.5;

// The rider sits this far below the raft's spot and rides at its height plus its bob.
const BOAT_RIDER_DOWN = 1;
const BOAT_RIDE_SPRITE = "ride_sit";
const BOAT_RIDE_SPRITE_UP = "_u";
const BOAT_RIDE_SPRITE_DOWN = "_d";

// While moving the animation starts at the second frame and creeps forward by a thirtieth of a
// frame each update, wrapping after four frames. Still, it rests on the first frame.
const BOAT_ANIM_FIRST_MOVING_FRAME = 1;
const BOAT_ANIM_ADVANCE = 1 / 30;
const BOAT_ANIM_MOVING_FRAMES = 4;

// Ripples: left behind in the water while moving faster than this, every so often, more often the
// faster it goes, measured from the top speed times this. Each starts this far behind along the
// way it goes and a pixel down, starts at this see through level and fades by this much an update.
const BOAT_RIPPLE_SPRITE = "s_ripple";
const BOAT_RIPPLE_MIN_SPEED = 0.3;
const BOAT_RIPPLE_INTERVAL_AT_TOP = 8;
const BOAT_RIPPLE_BEHIND = 4;
const BOAT_RIPPLE_DOWN = 1;
const BOAT_RIPPLE_ALPHA = 0.6;
const BOAT_RIPPLE_FADE = 0.015;

// Bobbing on the water: moving faster than the ripple speed it rides up by half its speed, slower
// it rocks up and back with the clock divided by this.
const BOAT_BOB_SPEED_SHARE = 0.5;
const BOAT_BOB_CLOCK_DIVISOR = 120;
// When not driving, the heading eases this share of the way toward the nearest straight direction.
const BOAT_SETTLE_EASE = 0.05;
// Lean into diagonal headings: within each quarter turn the picture turns with the heading.
const BOAT_LEAN_QUARTER = 90;
const BOAT_LEAN_HALF_QUARTER = 45;

// The pictures: the skin for left and right, with up and down endings.
const BOAT_SKIN = "s_raft";
const BOAT_SKIN_UP = "_u";
const BOAT_SKIN_DOWN = "_d";

class oBoat extends oIaObject {
	constructor() {
		super();
		this.initMoveable();
		this.ht = BOAT_HEIGHT;
		this.pushable = true;
		this.pushAdj = BOAT_PUSH_SHARE;

		this.inwater = false;
		// the heading it drives along, the gas built up, and how fast it goes
		this.curdir = 0;
		this.curgas = 0;
		this.curspdang = 0;
		this.maxspd = BOAT_MAX_SPEED;
		this.grav = BOAT_GRAVITY;
		this.fric = BOAT_DRAG;
		this.boosting = 0;
		// the animation is picked by hand, never played on its own
		this.spd = 0;
		this.bob = 0;

		// whoever is riding and the controls taken from them, both empty with nobody aboard
		this.rider = null;
		this.con = null;
		this.skin = BOAT_SKIN;
	}

	// Takes the rider and their controls, and sits them with the sitting ride pictures.
	hopIn(who) {
		this.rider = who;
		this.con = who.con;
		who.riding = this;
		who.ride_sprite = BOAT_RIDE_SPRITE;
		who.ride_spr_u = BOAT_RIDE_SPRITE_UP;
		who.ride_spr_d = BOAT_RIDE_SPRITE_DOWN;
	}

	// Only looking at it gets the player aboard. The original got on for any action.
	acton(action, who) {
		if (action === "look") this.hopIn(who);
	}

	// lets the rider go, leaving their speeds as they are
	dropRider() {
		this.rider.riding = null;
		this.rider = null;
		this.con = null;
	}

	// Runs as the original's step, with the rider placed at the end so the camera and her drawing
	// see her on the raft this same update.
	update() {
		this.pushedByObjects();
		this.calcOnFloorAtWallTopd();
		this.checkInWater();

		const con = this.con;
		// it can only be driven in the water or in the air, while a direction is pushed
		const gassing = (this.inwater || !this.onFloor) && con !== null && con.iBtnAnyDir;

		let slow = this.rider === null ? this.fric - BOAT_NO_RIDER_DRAG_LOSS : this.fric;
		if (!this.inwater) slow -= BOAT_OUT_OF_WATER_DRAG_LOSS;

		if (!this.onFloor) {
			this.zspd -= this.grav;
		}
		if (!gassing) {
			if (this.curspdang < BOAT_STOP_SPEED) {
				this.xspd = 0;
				this.yspd = 0;
			} else {
				this.xspd *= slow;
				this.yspd *= slow;
			}
			this.curgas = 0;
		}

		if (con !== null) {
			if (gassing) {
				this.curgas = Math.min(this.curgas + BOAT_GAS_ACCEL * BOAT_GAS_BUILDUP_SHARE, BOAT_GAS_ACCEL);
				this.curdir = angleAvg(this.curdir, con.ljAngd, BOAT_STEER_EASE);

				this.xspd += lengthdirX(this.curgas, this.curdir);
				this.yspd += lengthdirY(this.curgas, this.curdir);

				const topSpeed = this.maxspd + (this.boosting ? BOAT_BOOST_SPEED : 0);
				const newSpeed = pointDistance(0, 0, this.xspd, this.yspd);
				const goAngle = pointDirection(0, 0, this.xspd, this.yspd);
				// limit by the top speed, unless it was already going faster
				this.curspdang = Math.min(newSpeed, Math.max(topSpeed, this.curspdang));
				this.xspd = lengthdirX(this.curspdang, goAngle);
				this.yspd = lengthdirY(this.curspdang, goAngle);
			}

			// boosting counts up while the jump button is held and starts over when let go; the
			// speed above reads last update's count, as in the original
			if (con.iBtnAd) {
				this.boosting++;
			} else {
				this.boosting = 0;
			}

			// jumping off out the back ends the update, the raft stays where it is until the next one
			if (con.iBtnB) {
				const rider = this.rider;
				const backDir = this.curdir + 180;
				rider.xspd = this.xspd + lengthdirX(BOAT_JUMP_OFF_PUSH, backDir);
				rider.yspd = this.yspd + lengthdirY(BOAT_JUMP_OFF_PUSH, backDir);
				rider.zspd = Math.max(this.zspd + BOAT_JUMP_OFF_RISE, BOAT_JUMP_OFF_MIN_RISE);
				rider.z = this.ht;
				this.zspd = Math.max(this.zspd - rider.zspd * BOAT_JUMP_OFF_KICK_SHARE, 0);
				this.dropRider();
				return;
			}
		}

		const floorFxTop = this.maxspd + (this.boosting ? BOAT_BOOST_SPEED : 0);
		this.checkFloorFx(BOAT_FLOOR_FX_ACCEL, floorFxTop);

		this.moveThroughObjectsTopd(this.xspd, this.yspd * BOAT_Y_SQUASH, this.zspd);

		// hit wall bounces
		if (this.hitWall) {
			this.xspd = Math.abs(this.xspd) < BOAT_WALL_STOP_SPEED ? 0 : -this.xspd * BOAT_WALL_BOUNCE;
		}
		if (this.hitWally) {
			this.yspd = Math.abs(this.yspd) < BOAT_WALL_STOP_SPEED ? 0 : -this.yspd * BOAT_WALL_BOUNCE;
		}

		// work out the speed and the way it goes again for what follows
		this.curspdang = pointDistance(0, 0, this.xspd, this.yspd);
		const goAngle = pointDirection(0, 0, this.xspd, this.yspd);

		if (this.curspdang > 0) {
			const cycle = this.ifr - BOAT_ANIM_FIRST_MOVING_FRAME + BOAT_ANIM_ADVANCE;
			this.ifr = BOAT_ANIM_FIRST_MOVING_FRAME
				+ (cycle - BOAT_ANIM_MOVING_FRAMES * Math.trunc(cycle / BOAT_ANIM_MOVING_FRAMES));

			// ripples
			if (this.inwater && this.curspdang > BOAT_RIPPLE_MIN_SPEED) {
				const every = Math.round(BOAT_RIPPLE_INTERVAL_AT_TOP * this.maxspd / this.curspdang);
				if (game.frames % every === 0) {
					game.createObject(oFxOneShot, {
						x: this.x - lengthdirX(BOAT_RIPPLE_BEHIND, goAngle),
						y: this.y + BOAT_RIPPLE_DOWN - lengthdirY(BOAT_RIPPLE_BEHIND, goAngle),
						spi: BOAT_RIPPLE_SPRITE,
						alpha: BOAT_RIPPLE_ALPHA,
						ang: goAngle,
						aspd: BOAT_RIPPLE_FADE
					}, this.mylayer);
				}
			}
		} else {
			this.ifr = 0;
		}

		if (!this.inwater) {
			this.bob = 0;
		} else if (this.curspdang > BOAT_RIPPLE_MIN_SPEED) {
			this.bob = this.curspdang * BOAT_BOB_SPEED_SHARE;
		} else {
			this.bob = Math.round(0.5 + Math.sin(currentTime() / BOAT_BOB_CLOCK_DIVISOR));
		}

		// settle the heading back toward the nearest straight direction
		if (!gassing) {
			const straight = Math.floor((this.curdir + BOAT_LEAN_HALF_QUARTER) / BOAT_LEAN_QUARTER) * BOAT_LEAN_QUARTER;
			this.curdir = angleAvg(this.curdir, straight, BOAT_SETTLE_EASE);
		}

		// the player gets on by coming down on top of it, on the update they are standing on it there
		const guy = game.guy;
		if (this.rider === null && guy !== null && this.instancePlace(this.x, this.y, guy) !== null
			&& guy.onFloor && guy.onFloorObj === this) {
			this.hopIn(guy);
		}

		// a rider who dies or is hit falls off with whatever speed the death or the knock gave her,
		// before she is placed. The original kept her aboard.
		if (this.rider !== null && (this.rider.dead || this.rider.hit)) this.dropRider();

		if (this.curdir >= 315 || this.curdir <= 45) {
			this.facing = 1;
			this.facingy = 0;
		} else if (this.curdir >= 135 && this.curdir <= 225) {
			this.facing = -1;
			this.facingy = 0;
		} else if (this.curdir > 45 && this.curdir < 135) {
			this.facing = 0;
			this.facingy = -1;
		} else if (this.curdir > 225 && this.curdir < 315) {
			this.facing = 0;
			this.facingy = 1;
		}

		// place the rider; any sideways offset has to be in the riding picture itself, or the
		// camera jumps
		if (this.rider !== null) {
			this.inview = false;
			this.rider.facing = this.facing;
			this.rider.facingy = this.facingy;
			this.rider.x = this.x;
			this.rider.y = this.y + BOAT_RIDER_DOWN;
			this.rider.z = this.z + this.bob;
		}
	}

	// The picture for the way it faces, flipped when facing left, leaning into diagonal headings,
	// lifted by its height and bob, outlined when in view.
	draw() {
		let si = this.skin;
		if (this.facingy === -1) si += BOAT_SKIN_UP;
		else if (this.facingy === 1) si += BOAT_SKIN_DOWN;

		const xscale = this.facing !== 0 ? this.facing : 1;
		// nudged a pixel when an odd width is flipped
		const xoadj = (this.xodd && xscale < 0) ? 1 : 0;
		const lean = ((this.curdir + BOAT_LEAN_HALF_QUARTER) % BOAT_LEAN_QUARTER) - BOAT_LEAN_HALF_QUARTER;
		Draw.inViewExt(this, si, this.ifr, this.x + xoadj, this.y - this.z - this.bob, xscale, this.y_sc, lean);
		Draw.spriteExt(si, this.ifr, this.x + xoadj, this.y - this.z - this.bob, xscale, this.y_sc,
			lean, this.col, this.alpha);
	}
}
oBoat.defaultSprite = "s_raft";
