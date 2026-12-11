// A top down bike the player rides around the top down world. He gets on by looking at it or by
// landing on it while falling, then the bike takes his controls: left and right pedal and brake and
// set the way it faces, up and down steer it across the map, but only as much as it is moving
// sideways, the jump button hops it off the ground, higher the faster it goes, and the pick up
// button gets off. It only goes with the bike keys in his inventory; without them pushing a
// direction just says so. Without a rider it rolls on and slows to a stop.

// The top speed, the hop's upward speed at top speed, the pull of gravity, and slowing on the
// ground while not pedaling, times this with nobody on it, and times this again across the map
// while not steering.
const BIKE_TOPD_MAX_SPEED = 3;
const BIKE_TOPD_JUMP_SPEED = 2.5;
const BIKE_TOPD_GRAVITY = 0.2;
const BIKE_TOPD_FRICTION = 0.05;
const BIKE_TOPD_NO_RIDER_FRICTION_FACTOR = 4;
const BIKE_TOPD_STEER_FRICTION_FACTOR = 4;
// Pedaling speeds up this much each update, and twice as much when pushing against the way it
// rolls, so pedaling backwards brakes.
const BIKE_TOPD_ACCEL = 0.1;
const BIKE_TOPD_BRAKE_ACCEL = 0.2;
// Steering across the map goes at most this fast, at the share of top speed it rolls sideways.
const BIKE_TOPD_MAX_STEER = 1;

// Landing on it counts only when falling faster than this.
const BIKE_TOPD_HOP_ON_FALL_SPEED = 0.8;
// The rider sits this far up the map from the bike's spot, riding with no up or down endings. Any
// sideways offset has to be in the riding picture itself, or the camera jumps.
const BIKE_TOPD_RIDER_UP = 5;
const BIKE_TOPD_RIDE_SPRITE = "ride";
const BIKE_TOPD_RIDE_NO_ENDING = "";

// Hitting a wall slower than the wall stop speed stops it, faster sends it back at the wall
// share. Landing slower than the floor stop speed stops it, faster bounces it back up by the floor
// share.
const BIKE_TOPD_WALL_STOP_SPEED = 1;
const BIKE_TOPD_WALL_BOUNCE = 0.5;
const BIKE_TOPD_FLOOR_STOP_SPEED = 0.5;
const BIKE_TOPD_FLOOR_BOUNCE = 0.3;

// Getting off while stopped lets the rider down with this small fall. Getting off while moving
// throws him with the bike's speed, up at least the leap speed and faster than the bike is rising
// by that much, and the bike is lifted by this share of his leap.
const BIKE_TOPD_STEP_OFF_FALL = 0.1;
const BIKE_TOPD_LEAP_SPEED = 1;
const BIKE_TOPD_LEAP_KICK = 0.5;

// The wheels turn at its speeds added together over this.
const BIKE_TOPD_ANIM_SPEED_DIVISOR = 2;

// The inventory item that lets it go, by name, and what it says without it: lifted this far above
// the player, starting to fade after the fade start updates over the fade updates, floating up at
// the float speed, shown all at once.
const BIKE_TOPD_KEYS_NAME = "bike_keys";
const BIKE_TOPD_NO_KEYS_TEXT = "no keys";
const BIKE_TOPD_NO_KEYS_RAISE = -15;
const BIKE_TOPD_NO_KEYS_FADE_START = 10;
const BIKE_TOPD_NO_KEYS_FADE_TIME = 30;
const BIKE_TOPD_NO_KEYS_FLOAT_UP = -0.25;

class oBikeTopd extends oIaBgObject {
	constructor() {
		super();
		this.initMoveable();
		this.maxspd = BIKE_TOPD_MAX_SPEED;
		this.grav = BIKE_TOPD_GRAVITY;
		this.fric = BIKE_TOPD_FRICTION;
		this.facing = 1;
		// whoever is riding and the controls taken from them, both empty with nobody on, and
		// whether the rider had the keys when getting on
		this.rider = null;
		this.con = null;
		this.hasKeys = false;
	}

	// Only looking at it gets the player on. The original got on for any action.
	acton(action, who) {
		if (action === "look") this.hopOn(who);
	}

	// Takes the rider and their controls and checks for the keys.
	hopOn(who) {
		this.rider = who;
		this.con = who.con;
		who.riding = this;
		who.ride_sprite = BIKE_TOPD_RIDE_SPRITE;
		who.ride_spr_u = BIKE_TOPD_RIDE_NO_ENDING;
		who.ride_spr_d = BIKE_TOPD_RIDE_NO_ENDING;
		this.hasKeys = who.inv.check_for_obj(BIKE_TOPD_KEYS_NAME) !== undefined;
	}

	// lets the rider go, leaving their speeds as they are
	dropRider() {
		this.rider.riding = null;
		this.rider = null;
		this.con = null;
	}

	// Runs as the original's step, with the rider placed at the end so the camera and his drawing
	// see him on the bike this same update.
	update() {
		this.spd = Math.abs(this.xspd + this.yspd) / BIKE_TOPD_ANIM_SPEED_DIVISOR;

		this.calcOnFloorAtWallTopd();

		const con = this.con;
		let gassing = con !== null && (con.iLeft || con.iRight);
		let steering = con !== null && (con.iUp || con.iDown);

		if (con !== null && !this.hasKeys) {
			gassing = false;
			steering = false;
			if (con.iBtnAnyDirP) {
				Hooks.popMessage(game.guy, BIKE_TOPD_NO_KEYS_TEXT, 0, BIKE_TOPD_NO_KEYS_RAISE, {
					fadestart: BIKE_TOPD_NO_KEYS_FADE_START,
					fadetime: BIKE_TOPD_NO_KEYS_FADE_TIME,
					floatspdx: 0,
					floatspdy: BIKE_TOPD_NO_KEYS_FLOAT_UP,
					quick_print: 1
				});
			}
		}

		if (!this.onFloor) {
			this.zspd -= this.grav;
		} else {
			const slow = this.rider === null ? this.fric * BIKE_TOPD_NO_RIDER_FRICTION_FACTOR : this.fric;
			if (!gassing) {
				this.xspd = sign(this.xspd) * Math.max(Math.abs(this.xspd) - slow, 0);
			}
			if (!steering) {
				this.yspd = sign(this.yspd) * Math.max(Math.abs(this.yspd) - slow * BIKE_TOPD_STEER_FRICTION_FACTOR, 0);
			}
		}

		if (con !== null) {
			if (con.iLeft) this.facing = -1;
			else if (con.iRight) this.facing = 1;

			// steering across, only as much as it rolls sideways
			const sideShare = Math.min(Math.abs(this.xspd / this.maxspd), BIKE_TOPD_MAX_STEER);
			if (con.iUp) this.yspd = -sideShare;
			if (con.iDown) this.yspd = sideShare;

			// the hop, only from the ground
			if (con.iBtnA && this.onFloor) {
				this.zspd = Math.min(BIKE_TOPD_JUMP_SPEED * Math.abs(this.xspd / this.maxspd), BIKE_TOPD_JUMP_SPEED);
			}

			if (gassing) {
				this.xspd += this.facing * (sign(this.xspd) !== this.facing ? BIKE_TOPD_BRAKE_ACCEL : BIKE_TOPD_ACCEL);
			}

			// getting off ends the update, the bike stays where it is until the next one
			if (con.iBtnB) {
				const rider = this.rider;
				if (Math.abs(this.xspd) + Math.abs(this.yspd) === 0) {
					rider.xspd = 0;
					rider.yspd = 0;
					rider.zspd = -BIKE_TOPD_STEP_OFF_FALL;
				} else {
					rider.xspd = this.xspd;
					rider.yspd = this.yspd;
					rider.zspd = Math.max(this.zspd + BIKE_TOPD_LEAP_SPEED, BIKE_TOPD_LEAP_SPEED);
					this.zspd += rider.zspd * BIKE_TOPD_LEAP_KICK;
				}
				this.dropRider();
				return;
			}
		}

		this.xspd = sign(this.xspd) * Math.min(Math.abs(this.xspd), this.maxspd);
		this.yspd = sign(this.yspd) * Math.min(Math.abs(this.yspd), this.maxspd);
		this.moveThroughObjectsTopd(this.xspd, this.yspd, this.zspd);

		if (this.hitWall) {
			this.xspd = Math.abs(this.xspd) < BIKE_TOPD_WALL_STOP_SPEED ? 0 : -this.xspd * BIKE_TOPD_WALL_BOUNCE;
		}
		if (this.hitWally) {
			this.yspd = Math.abs(this.yspd) < BIKE_TOPD_WALL_STOP_SPEED ? 0 : -this.yspd * BIKE_TOPD_WALL_BOUNCE;
		}
		if (this.hitFloor) {
			this.zspd = Math.abs(this.zspd) < BIKE_TOPD_FLOOR_STOP_SPEED ? 0 : -this.zspd * BIKE_TOPD_FLOOR_BOUNCE;
		}

		// The player gets on by falling onto it fast enough, unless already riding something.
		const guy = game.guy;
		if (guy !== null && guy.riding === null && this.instancePlace(this.x, this.y, guy) !== null
			&& guy.zspd < -BIKE_TOPD_HOP_ON_FALL_SPEED) {
			this.hopOn(guy);
		}

		// A rider who dies or is hit falls off with whatever speed the death or the knock gave him,
		// before he is placed. The original kept him on.
		if (this.rider !== null && (this.rider.dead || this.rider.hit)) this.dropRider();

		if (this.rider !== null) {
			this.inview = false;
			this.rider.facing = this.facing;
			this.rider.x = this.x;
			this.rider.y = this.y - BIKE_TOPD_RIDER_UP;
			this.rider.z = this.z;
		}
	}

	// lifted by its height, flipped to face the way it rolls, nudged a pixel when an odd width is
	// flipped, outlined when in view
	draw() {
		const xoadj = (this.xodd && this.facing < 0) ? 1 : 0;
		Draw.inViewExt(this, this.spi, this.ifr, this.x + xoadj, this.y - this.z, this.facing, this.y_sc, this.ang);
		Draw.spriteExt(this.spi, this.ifr, this.x + xoadj, this.y - this.z, this.facing, this.y_sc,
			this.ang, this.col, this.alpha);
	}
}
oBikeTopd.defaultSprite = "bike";
