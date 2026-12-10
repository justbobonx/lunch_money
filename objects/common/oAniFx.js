// Small one time animations made by other things, each gone when its picture has played through,
// and the static patch that flickers now and then.

// A static patch: the frame it rests on between flickers, the wait before its first flicker, which
// starts somewhere along it so patches placed together flicker apart, and the least wait and the
// most extra on top between later flickers, all in updates.
const ANI_STATIC_REST_FRAME = 6;
const ANI_STATIC_FIRST_WAIT = 60;
const ANI_STATIC_WAIT_MIN = 1;
const ANI_STATIC_WAIT_EXTRA = 160;
// A flicker starts on a frame near the start, found from two rolls so low frames come up most.
const ANI_STATIC_START_ROLL = 4;
// The strength of the knock a small blast gives the player.
const ANI_BOOM_SM_HIT_FORCE = 2;

// A small blast that knocks the player if they are in it, then plays out and is gone.
class oAniBoomSm extends oBaseObject {
	constructor() {
		super();
		this.onAnimEnd = (self) => self.destroy();
	}

	update() {
		if (this.instancePlace(this.x, this.y, game.guy) !== null) {
			game.guy.takeHit(this.x, this.y, ANI_BOOM_SM_HIT_FORCE);
		}
	}
}
oAniBoomSm.defaultSprite = "sAniBoomSm";

// A small pop that plays out once and is gone.
class oAniPop extends oBaseObject {
	constructor() {
		super();
		this.onAnimEnd = (self) => self.destroy();
	}
}
oAniPop.defaultSprite = "sAniPop";

// A splash that plays out once and is gone.
class oAniSplash extends oBaseObject {
	constructor() {
		super();
		this.onAnimEnd = (self) => self.destroy();
	}
}
oAniSplash.defaultSprite = "sGrGrSplash";

// A patch of static that rests on its last frame and every so often flickers through its picture
// once, then rests again for a random while. A room's placement sets its frame and speed over
// these, as the original's loading did.
class oAniStatic extends oBaseObject {
	constructor() {
		super();
		this.spd = 0;
		this.ifr = ANI_STATIC_REST_FRAME;
		this.nextSpark = ANI_STATIC_FIRST_WAIT;
		this.step = rng.irandom(ANI_STATIC_FIRST_WAIT);
		this.onAnimEnd = (self) => {
			self.spd = 0;
			self.ifr = ANI_STATIC_REST_FRAME;
			self.step = 0;
			self.nextSpark = ANI_STATIC_WAIT_MIN + rng.irandom(ANI_STATIC_WAIT_EXTRA);
		};
	}

	update() {
		if (++this.step === this.nextSpark) {
			this.spd = 1;
			this.ifr = Math.sqrt(rng.random(ANI_STATIC_START_ROLL) * rng.random(ANI_STATIC_START_ROLL));
		}
	}
}
oAniStatic.defaultSprite = "static";
