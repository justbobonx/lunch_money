// A crocodile lying in the shallows. It bobs a pixel as its picture cycles. Anyone standing on it
// for a while sets it off: it swings round and bites across its whole body, so everyone on it
// is caught, the player included. Anyone near its snout is bitten at once. A bite pops whoever was
// caught and sends the player back to the last checkpoint after a short wait.

// Where it looks to bite, from its spot: how far in front of it the look starts, how far
// above its spot, and how wide and tall. In front means the way it faces.
const CROC_LOOK_X_OFFSET = 4;
const CROC_LOOK_Y_OFFSET = -5;
const CROC_LOOK_WIDTH = 8;
const CROC_LOOK_HEIGHT = 4;

// How many updates each picture of the swaying cycle shows for, and how many pictures it has. The
// last of them sits a pixel lower.
const CROC_SWAY_FRAME_TIME = 20;
const CROC_SWAY_FRAMES = 3;
const CROC_SWAY_LOW_FRAME = 1;

// Updates of someone standing on it before it starts a bite, and the update left of a bite when it
// swings round to bite across its whole body.
const CROC_STAND_TIME = 60;
const CROC_SWING_AT = 50;

// A bite's length in updates, the last picture of it, and how many pictures it runs through.
const CROC_CHOMP_TIME = 60;
const CROC_CHOMP_LAST_FRAME = 9;
const CROC_CHOMP_FRAMES = 5;

// While someone stands on it, the first picture that shows and how many updates each lasts.
const CROC_STAND_FIRST_FRAME = 3;
const CROC_STAND_FRAME_TIME = 30;

// How far it sinks while biting or being stood on.
const CROC_SINK = 1;

// What follows a bite: the picture that pops where whoever was caught stood, a little above their
// spot, and the updates before the player comes back.
const CROC_POP_SPRITE = "sAniPop";
const CROC_POP_RAISE = 5;
const CROC_REVIVE_WAIT = 60;

class oCroc extends oGround {
	constructor() {
		super();
		this.initMoveable();

		this.chomp_look = {
			xo: CROC_LOOK_X_OFFSET, yo: CROC_LOOK_Y_OFFSET,
			w: CROC_LOOK_WIDTH, h: CROC_LOOK_HEIGHT
		};
		// the box it is looking to bite in this update
		this.chx1 = 0;
		this.chx2 = 0;
		this.chy1 = 0;
		this.chy2 = 0;

		this.chomping = 0;
		this.standing = 0;
		this.step = 0;
	}

	// Where it was placed is where it rests, and its picture is set by hand, never by its own pace.
	init() {
		super.init();
		this.oy = this.y;
		this.spd = 0;
	}

	update() {
		const standon = this.instancePlace(this.x, this.y - 1, oActor);

		const look = this.chomp_look;
		const chxa = this.x + look.xo * this.x_sc;
		const chxb = this.x + (look.xo + look.w) * this.x_sc;
		this.chx1 = Math.min(chxa, chxb);
		this.chx2 = Math.max(chxa, chxb);
		this.chy1 = this.y + look.yo;
		this.chy2 = this.y + look.yo + look.h - 1;

		let chomped = this.collisionRectangle(this.chx1, this.chy1, this.chx2, this.chy2, oActor, false, true);

		this.step++;

		this.ifr = Math.floor(this.step / CROC_SWAY_FRAME_TIME) % CROC_SWAY_FRAMES;
		const offy = this.ifr > CROC_SWAY_LOW_FRAME ? CROC_SINK : 0;

		if ((this.chomping === 0 && standon !== null) || this.standing > 0) {
			this.standing++;
		} else {
			this.standing = 0;
		}

		// standing long enough starts a bite
		if (this.standing > CROC_STAND_TIME && this.chomping === 0) {
			this.chomping = CROC_CHOMP_TIME;
		}

		// swing round and bite across the whole body when bitten while standing on
		if (this.chomping === CROC_SWING_AT && this.standing > 0) {
			this.x_sc = -this.x_sc;
			chomped = this.collisionRectangle(this.x - (look.xo + look.w), this.y + look.yo,
				this.x + look.xo + look.w, this.y + look.yo + look.h, oActor, false, true);
		}

		if (chomped !== null) {
			this.chomping = CROC_CHOMP_TIME;
			this.standing = 0;

			game.addOneFx(CROC_POP_SPRITE, chomped.x, chomped.y - CROC_POP_RAISE, chomped.mylayer);

			Hooks.runScript([
				["setActive", game.guy, 0],
				["wait", CROC_REVIVE_WAIT],
				["reviveGuy", "last_cp"]
			], this, undefined, undefined, undefined, this);
		}

		if (this.chomping > 0) {
			this.ifr = CROC_CHOMP_LAST_FRAME - Math.floor(this.chomping / CROC_CHOMP_TIME * CROC_CHOMP_FRAMES);

			this.chomping--;

			if (this.chomping === 0) {
				// it turns back at the end only if it did not already turn round for standing on
				if (this.standing === 0) this.x_sc = -this.x_sc;
				this.standing = 0;
			}

			this.y = this.oy + CROC_SINK;
		}

		// Kept from the original: this settles the height last, so a bite's sink above is always
		// overridden and it only sinks while standing on with no bite running.
		if (this.standing > 0 && this.chomping === 0) {
			this.ifr = CROC_STAND_FIRST_FRAME + Math.floor(this.standing / CROC_STAND_FRAME_TIME);
			this.y = this.oy + CROC_SINK;
		} else {
			this.y = this.oy + offy;
		}
	}
}
oCroc.defaultSprite = "mdw_croc";
