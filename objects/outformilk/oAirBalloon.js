// A top down hot air balloon the player flies. On the ground with nobody in it, it stands in the
// way like a solid, and looking at it gets the player in, sitting in the basket. Once in, the jump
// button held fires the burner, which lifts it, more strongly the lower it is, until it overheats
// and has to be let off for a moment. Without the burner it slowly sinks. The stick pushes it along,
// more strongly the higher it is, and it drifts on with drag. Off the ground it flies over
// everything and touches nothing. Its shadow on the ground grows and fades as it rises, and the
// camera zooms out with height. The rider stays in until it is back down, where the pick up button
// jumps them out the front.

// How high it flies, how fast it sinks each update, and the most it rises or sinks per update.
const AIR_BALLOON_MAX_HEIGHT = 60;
const AIR_BALLOON_SINK = 0.01;
const AIR_BALLOON_MAX_RISE = 1;
// The share of its speed kept each update, the top speed the stick can drive it to, and the stick's
// push at full height, scaled down to nothing on the ground.
const AIR_BALLOON_DRAG = 0.97;
const AIR_BALLOON_MAX_SPEED = 1.5;
const AIR_BALLOON_PUSH_AT_TOP = 0.1;
// The share of the up and down the map speed used for the move, the usual top down squash.
const AIR_BALLOON_Y_SQUASH = 0.9;

// The burner's lift on the ground, shrinking to nothing at full height. Held longer than the
// overheat updates it overheats and gives nothing until let off for the cool down updates.
const AIR_BALLOON_BURNER_LIFT = 0.1;
const AIR_BALLOON_OVERHEAT_UPDATES = 180;
const AIR_BALLOON_COOL_DOWN_UPDATES = 10;

// The burner's puffs: left behind every so often while burning, more often the higher it is,
// measured from this many updates at full height and twice it on the ground. Each starts this far
// behind along the way it goes, lifted by its height and a little more, at this see through level,
// and fades by this much an update.
const AIR_BALLOON_POOF_SPRITE = "s_poof";
const AIR_BALLOON_POOF_INTERVAL = 8;
const AIR_BALLOON_POOF_BEHIND = 4;
const AIR_BALLOON_POOF_RAISE = 2;
const AIR_BALLOON_POOF_ALPHA = 0.6;
const AIR_BALLOON_POOF_FADE = 0.015;

// The shadow: drawn at its ground spot, grown by its share of full height and faded by it from a
// start past full, which shows as full until it has risen a little.
const AIR_BALLOON_SHADOW_SPRITE = "s_air_balloon_sh";
const AIR_BALLOON_SHADOW_START_ALPHA = 1.2;

// The camera zooms out by this share at full height, and eases back over this many updates when
// the rider gets out.
const AIR_BALLOON_ZOOM_OUT = 1 / 3;
const AIR_BALLOON_ZOOM_BACK_UPDATES = 60;

// The rider sits this far down the map from its spot, in the sitting in the basket pose with no
// up or down endings.
const AIR_BALLOON_RIDER_DOWN = 2;
const AIR_BALLOON_RIDE_SPRITE = "ride_sit_in_d";
const AIR_BALLOON_RIDE_NO_ENDING = "";

// Getting out: the rider is pushed this fast out the front, along the way it was going, starts this
// high, the basket's height, and rises by the rise added to its own, but at least the least rise.
// It loses half the rider's rise, never going below nothing.
const AIR_BALLOON_JUMP_OUT_PUSH = 2;
const AIR_BALLOON_BASKET_HEIGHT = 3;
const AIR_BALLOON_JUMP_OUT_RISE = 1;
const AIR_BALLOON_JUMP_OUT_MIN_RISE = 1.5;
const AIR_BALLOON_JUMP_OUT_KICK_SHARE = 0.5;

// The mask it has while in use or off the ground, which touches nothing.
const AIR_BALLOON_NO_MASK = "sNoMask";

class oAirBalloon extends oIaObject {
	constructor() {
		super();
		this.initMoveable();
		this.fric = AIR_BALLOON_DRAG;
		this.maxspd = AIR_BALLOON_MAX_SPEED;

		// its share of full height, the way it goes and how fast
		this.hp = 0;
		this.curdir = 0;
		this.curspdang = 0;
		// updates the burner has been held, and updates left before it can burn again
		this.boosting = 0;
		this.cooling = 0;

		// whoever is riding and the controls taken from them, both empty with nobody in
		this.rider = null;
		this.con = null;
		// the mask it stands in the way with on the ground, kept once its room settings are in
		this.groundMask = null;
	}

	init() {
		super.init();
		this.groundMask = this.mask;
	}

	// Takes the rider and their controls, sits them in the basket, and lets the camera zoom out.
	hopIn(who) {
		this.rider = who;
		this.con = who.con;
		who.riding = this;
		who.ride_sprite = AIR_BALLOON_RIDE_SPRITE;
		who.ride_spr_u = AIR_BALLOON_RIDE_NO_ENDING;
		who.ride_spr_d = AIR_BALLOON_RIDE_NO_ENDING;
		this.mask = AIR_BALLOON_NO_MASK;

		const cam = game.cam;
		cam.zoomoverride = 1;
		cam.orz = 1;
		cam.tarz = 1 - AIR_BALLOON_ZOOM_OUT;
	}

	// Only looking at it gets the player in, and only while it sits empty on the ground.
	acton(action, who) {
		if (action === "look" && this.rider === null && this.z === 0) this.hopIn(who);
	}

	// Jumps the rider out the front, lets them go, and eases the camera back.
	jumpOut() {
		const rider = this.rider;
		rider.xspd = this.xspd + lengthdirX(AIR_BALLOON_JUMP_OUT_PUSH, this.curdir);
		rider.yspd = this.yspd + lengthdirY(AIR_BALLOON_JUMP_OUT_PUSH, this.curdir);
		rider.zspd = Math.max(this.zspd + AIR_BALLOON_JUMP_OUT_RISE, AIR_BALLOON_JUMP_OUT_MIN_RISE);
		rider.z = AIR_BALLOON_BASKET_HEIGHT;
		this.zspd = Math.max(this.zspd - rider.zspd * AIR_BALLOON_JUMP_OUT_KICK_SHARE, 0);

		rider.riding = null;
		this.rider = null;
		this.con = null;

		const cam = game.cam;
		cam.zoomoverride = 0;
		cam.switchZoom(1, AIR_BALLOON_ZOOM_BACK_UPDATES);
	}

	update() {
		this.xspd *= this.fric;
		this.yspd *= this.fric;
		this.zspd -= AIR_BALLOON_SINK;

		const con = this.con;
		if (con !== null) {
			// the stick pushes harder the higher it is, limited to the top speed unless it was
			// already going faster
			const oldSpeed = pointDistance(0, 0, this.xspd, this.yspd);
			const push = this.hp * AIR_BALLOON_PUSH_AT_TOP;
			this.xspd += push * con.ljHp;
			this.yspd += push * con.ljVp;

			this.curdir = pointDirection(0, 0, this.xspd, this.yspd);
			const newSpeed = pointDistance(0, 0, this.xspd, this.yspd);
			this.curspdang = Math.min(newSpeed, Math.max(this.maxspd, oldSpeed));
			this.xspd = lengthdirX(this.curspdang, this.curdir);
			this.yspd = lengthdirY(this.curspdang, this.curdir);

			// the burner lifts harder the lower it is, reading last update's count
			if (this.boosting) {
				this.zspd += (1 - this.hp) * AIR_BALLOON_BURNER_LIFT;
			}
			this.zspd = clamp(this.zspd, -AIR_BALLOON_MAX_RISE, AIR_BALLOON_MAX_RISE);

			if (con.iBtnAd && this.cooling === 0) {
				this.boosting++;
			} else {
				this.boosting = 0;
			}
			if (this.boosting > AIR_BALLOON_OVERHEAT_UPDATES) {
				this.cooling = AIR_BALLOON_COOL_DOWN_UPDATES;
			}
			// it only cools while the burner is let off
			if (this.cooling > 0 && !con.iBtnAd) {
				this.cooling--;
			}

			// getting out only once down, which ends the update with it where it is
			if (con.iBtnB && this.z === 0) {
				this.jumpOut();
				this.updateMask();
				return;
			}
		}

		this.moveIgnoringObjects(this.xspd, this.yspd * AIR_BALLOON_Y_SQUASH, this.zspd);

		this.z = clamp(this.z, 0, AIR_BALLOON_MAX_HEIGHT);
		this.hp = this.z / AIR_BALLOON_MAX_HEIGHT;
		// down on the ground it sits still
		if (this.z === 0) {
			this.zspd = 0;
			this.xspd = 0;
			this.yspd = 0;
		}

		if (this.boosting && game.frames % Math.round(AIR_BALLOON_POOF_INTERVAL * (2 - this.hp)) === 0) {
			game.createObject(oFxOneShot, {
				x: this.x - lengthdirX(AIR_BALLOON_POOF_BEHIND, this.curdir),
				y: this.y - this.z - AIR_BALLOON_POOF_RAISE - lengthdirY(AIR_BALLOON_POOF_BEHIND, this.curdir),
				spi: AIR_BALLOON_POOF_SPRITE,
				alpha: AIR_BALLOON_POOF_ALPHA,
				aspd: AIR_BALLOON_POOF_FADE
			}, this.mylayer);
		}

		// place the rider; any sideways offset has to be in the riding picture itself, or the
		// camera jumps
		if (this.rider !== null) {
			this.inview = false;
			this.rider.facing = this.facing;
			this.rider.facingy = this.facingy;
			this.rider.x = this.x;
			this.rider.y = this.y + AIR_BALLOON_RIDER_DOWN;
			this.rider.z = this.z;
			game.cam.curzoom = 1 - AIR_BALLOON_ZOOM_OUT * this.hp;
		}

		this.updateMask();
	}

	// It stands in the way only while empty on the ground, and touches nothing otherwise.
	updateMask() {
		this.mask = this.rider === null && this.z === 0 ? this.groundMask : AIR_BALLOON_NO_MASK;
	}

	// Its shadow at its ground spot, grown and faded by height, then itself lifted by its height and
	// flipped to face its way, nudged a pixel when an odd width is flipped, outlined when in view.
	draw() {
		const shadowScale = 1 + this.hp;
		Draw.spriteExt(AIR_BALLOON_SHADOW_SPRITE, this.ifr, this.x, this.y, shadowScale, shadowScale, 0, NO_TINT,
			Math.min(AIR_BALLOON_SHADOW_START_ALPHA - this.hp, 1));

		const xscale = this.facing === 0 ? 1 : this.facing;
		const xoadj = (this.xodd && xscale < 0) ? 1 : 0;
		Draw.inViewExt(this, this.spi, this.ifr, this.x + xoadj, this.y - this.z, xscale, this.y_sc, this.ang);
		Draw.spriteExt(this.spi, this.ifr, this.x + xoadj, this.y - this.z, xscale, this.y_sc,
			this.ang, this.col, this.alpha);
	}
}
oAirBalloon.defaultSprite = "s_air_balloon";
