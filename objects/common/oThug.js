// A side view thug, still a work in progress as in the original. It stands until the player comes
// near, then chases him, running faster when far behind, giving up when too far, hopping now and
// then and jumping at walls. Close up it grabs him, and he breaks free by punching five times. When
// another thug already holds him, it punches him instead, though the punch never lands, as the
// original's punch was left unfinished. Hit, it is knocked back and lets go, and stays stunned until
// it has slid to a stop and waited, longer with each hit. Thugs never die on their own.

// The pictures: the skin, with an ending for each pose, and the ground ending of the knocked pose.
const THUG_SKIN = "thug";
const THUG_STAND = "_stand";
const THUG_RUN = "_run";
const THUG_GRAB = "_grab";
const THUG_HIT = "_hit";
const THUG_HIT_GROUND = "_d";
const THUG_PUNCH = "_punch_d";
// What the held player shows.
const THUG_HELD_SPRITE = "held";

// Close enough to grab, close enough to start chasing, farther than this it runs faster by the
// sprint boost, and farther than the give up distance it stops chasing.
const THUG_GRAB_DISTANCE = 4;
const THUG_NOTICE_DISTANCE = 50;
const THUG_SPRINT_DISTANCE = 100;
const THUG_SPRINT_BOOST = 2.1;
const THUG_GIVE_UP_DISTANCE = 100;
// Its top speed is picked between these, and it speeds up by the acceleration each update.
const THUG_SPEED_MIN = 0.5;
const THUG_SPEED_MAX = 0.8;
const THUG_ACCELERATION = 0.2;
// How far past the player before it turns round, picked between these, so thugs do not stack.
const THUG_TURNAROUND_MIN = 8;
const THUG_TURNAROUND_MAX = 14;

// A one in this many chance each update on the floor to hop, by an upward speed between these.
const THUG_HOP_ODDS = 60;
const THUG_HOP_MIN = -0.9;
const THUG_HOP_MAX = -1.5;
// Jumping at a wall: this upward speed plus the bonus times its sideways speed, up to one.
const THUG_WALL_JUMP_SPEED = 1.6;
const THUG_WALL_JUMP_BONUS = 0.2;

// Punches the held player needs to break free.
const THUG_GRAB_HOLD = 5;

// Hit: stunned for the first updates plus the more for each hit after the first, knocked up, a
// pixel up off the floor, and sideways the way the hitter was going.
const THUG_STUN_FIRST = 20;
const THUG_STUN_MORE = 10;
const THUG_KNOCK_UP = -1;
const THUG_KNOCK_LIFT = 1;
const THUG_KNOCK_AWAY = 1.1;

// The pop left where one dies, should anything kill it.
const THUG_DEATH_POP = "sAniPop";

class oThug extends oActor {
	constructor() {
		super();
		this.initLocObj();

		this.target = null;
		// hits taken, and the player held, with the punches still needed to break free
		this.dam = 0;
		this.grabbed = null;
		this.grab_hold = 0;
		this.punching = 0;
		this.con = null;

		this.following = false;
		this.followd = 0;

		this.turnaroundd = rng.irandomRange(THUG_TURNAROUND_MIN, THUG_TURNAROUND_MAX);
		this.umxsdp = rng.randomRange(THUG_SPEED_MIN, THUG_SPEED_MAX);

		// the picture now showing, by name
		this.curSkin = THUG_SKIN + THUG_STAND;
	}

	// Holds the player, takes his controls to watch for punches, and shows him held. When another
	// thug already holds him it punches him instead, with a hit of no force.
	grab(t) {
		if (t.riding instanceof oThug && t.riding !== this) {
			t.takeHit(this.x, this.y, 0, 0);
			this.punching = 1;
		} else if (this.grabbed === null) {
			this.grabbed = t;
			this.grab_hold = THUG_GRAB_HOLD;
			this.con = t.con;
			t.riding = this;
			t.ride_sprite = THUG_HELD_SPRITE;
			this.xspd = 0;
		}
	}

	ungrab() {
		this.grabbed.riding = null;
		this.grabbed = null;
	}

	acton(action, who) {
		if (action === "hit") this.takeThugHit(who);
	}

	// Knocked back the way the hitter was going and stunned, longer with each hit, letting go.
	takeThugHit(who) {
		this.dam++;
		this.hit = THUG_STUN_FIRST + THUG_STUN_MORE * (this.dam - 1);
		if (this.grabbed !== null) this.ungrab();
		this.yspd = THUG_KNOCK_UP;
		this.y -= THUG_KNOCK_LIFT;
		this.xspd = sign(who.xspd) * THUG_KNOCK_AWAY;
	}

	update() {
		this.target = game.guy;
		this.locObj(this.target);

		this.calcOnFloorAtWall();
		this.applyFrictionGravity();

		// the stun only counts down once it has slid to a stop
		if (this.hit && this.xspd === 0) this.hit--;

		if (this.dead) {
			game.createObject(oFxOneShot, { x: this.sprite_cx(), y: this.sprite_cy(), spi: THUG_DEATH_POP }, this.mylayer);
			this.destroy();
			return;
		}

		this.checkStartSwimming();

		// stunned, it only slides
		if (this.hit) {
			this.moveThroughObjects(this.xspd, this.yspd);
			return;
		}

		if (this.locod < THUG_GRAB_DISTANCE && !this.target.punching) {
			this.grab(this.target);
		}

		if (this.onFloor && this.grabbed === null && !this.punching && rng.irandom(THUG_HOP_ODDS) === 0) {
			this.yspd += rng.randomRange(THUG_HOP_MIN, THUG_HOP_MAX);
		}

		// faster when far behind
		const maxsp = this.umxsdp * (this.locod > THUG_SPRINT_DISTANCE ? THUG_SPRINT_BOOST : 1);

		// not following means standing still until the player comes near
		if (!this.following) {
			this.xspd = 0;
			if (this.locod < THUG_NOTICE_DISTANCE) {
				this.following = true;
			}
		}

		if (this.grabbed !== null) {
			// each punch loosens the hold and jolts the held player's picture on
			if (this.con.iBtnX) {
				this.grab_hold--;
				this.grabbed.ifr += 1;
			}
			if (this.grab_hold <= 0) {
				this.takeThugHit(this.grabbed);
				return;
			}
			this.grabbed.x = this.x;
			this.grabbed.y = this.y;
		} else if (this.punching) {
			if (!this.target.riding) {
				this.punching = 0;
			}
		} else if (this.following) {
			// give up when too far, and skip the rest of the update
			if (this.locod > THUG_GIVE_UP_DISTANCE) {
				this.following = false;
				this.xspd = 0;
				return;
			}

			// jump when stuck at a wall and the distance is not closing
			if (this.atWall && this.onFloor && this.locod >= this.loco_lastd && this.followd === sign(this.locodx)) {
				this.yspd = -(THUG_WALL_JUMP_SPEED + Math.min(Math.abs(this.xspd), 1) * THUG_WALL_JUMP_BONUS);
			}

			// turn round when going the wrong way, but only after getting past the player
			if (Math.abs(this.locodx) > this.turnaroundd || this.xspd === 0) {
				this.followd = sign(this.locodx);
			}
			this.xspd = clamp(this.xspd + this.followd * THUG_ACCELERATION, -maxsp, maxsp);
		}

		this.moveThroughObjects(this.xspd, this.yspd);

		if (this.hitFloor) {
			this.yspd = 0;
		}
	}

	// Faces the way it moves, or the player while chasing and standing, then wears the picture for
	// what it is doing.
	afterUpdate() {
		if (this.xspd !== 0) {
			this.facing = sign(this.xspd);
		} else if (this.locodx !== 0 && this.following && !this.hit) {
			this.facing = sign(this.locodx);
		}

		let si = THUG_SKIN;
		if (this.hit) {
			si += THUG_HIT;
			if (this.onFloor) si += THUG_HIT_GROUND;
		} else if (this.punching) {
			si += THUG_PUNCH;
		} else if (this.grabbed !== null) {
			si += THUG_GRAB;
		} else if (Math.abs(this.xspd) > 0) {
			si += THUG_RUN;
		} else {
			si += THUG_STAND;
		}

		if (si !== this.curSkin) {
			this.curSkin = si;
			Draw.setSprite(this, si);
		}
	}
}
oThug.defaultSprite = THUG_SKIN + THUG_STAND;
