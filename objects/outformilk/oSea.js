// The sea stage: the schools of small fish that drift about their spot, and the shark that
// patrols, hunts what it sees and eats the player.

// A school: how many fish, how far from home it may drift in widths of its picture, and its own
// drift speed. The school never shows itself, only its fish.
const FISH_SCHOOL_SIZE = 12;
const FISH_SCHOOL_RANGE_WIDTHS = 4;
const FISH_SCHOOL_DRIFT_SPEED = 0.06;
// how far the school turns off the way home, each way, when it has drifted out of range
const FISH_SCHOOL_HOME_TURN = 20;
// a fish starts this close to the school's spot, in a random direction, and swims at a speed in
// this range, turning off the way home by up to this much each way when out of range
const FISH_START_NEAR = 2;
const FISH_START_FAR = 20;
const FISH_SPEED_MIN = 0.1;
const FISH_SPEED_MAX = 0.15;
const FISH_HOME_TURN = 40;
// a school left plain gets a greenish blue tint: the ranges of its red, green and blue before they
// are shuffled among the three, and how much lighter or darker each fish is than its school
const FISH_TINT_RED = [0x99, 0xdd];
const FISH_TINT_GREEN = [0xbb, 0xff];
const FISH_TINT_BLUE = [0x00, 0x33];
const FISH_SHADE_DARKEST = -48;
const FISH_SHADE_LIGHTEST = 32;

// The shark: how far from home it patrols, how fast it swims, how fast it speeds up, and how fast
// it swims after something it has seen.
const SHARK_PATROL_RANGE = 80;
const SHARK_SWIM_SPEED = 0.6;
const SHARK_CHASE_SPEED = 1.4;
const SHARK_ACCEL = 0.1;
// the updates a turn back home takes to show, and the updates a bite takes to show
const SHARK_TURN_UPDATES = 12;
const SHARK_BITE_UPDATES = 90;
// a bite's spray over the one it eats: the amount of drops, the updates it comes out over, and
// the sound
const SHARK_BITE_SPRAY = 180;
const SHARK_BITE_SPRAY_UPDATES = 90;
const SHARK_BITE_SOUND = "sndSplat";
// its pictures: swimming, turning back, chasing, and biting; and the wide one it sees by and the
// small one that has to touch what it bites
const SHARK_SWIM_SPRITE = "s_sharky";
const SHARK_TURN_SPRITE = "s_sharky_turn";
const SHARK_CHASE_SPRITE = "s_sharky_attack";
const SHARK_BITE_SPRITE = "s_sharky_chomp";
const SHARK_SIGHT_MASK = "s_sharky_look";
const SHARK_BITE_MASK = "s_sharky_attack";
// the bubbles let out turning back: how many in each of the updates it lasts, their speed range,
// air drag, lift, opacity range and fade, the lifetime range, and their colours
const SHARK_BUBBLE_AMOUNT = 1;
const SHARK_BUBBLE_SPEED = [0.3, 0.4];
const SHARK_BUBBLE_DRAG = 0.004;
const SHARK_BUBBLE_LIFT = -0.006;
const SHARK_BUBBLE_ALPHA = [0.6, 0.8];
const SHARK_BUBBLE_FADE = -0.01;
const SHARK_BUBBLE_LIFETIME = [120, 180];
const SHARK_BUBBLE_COLORS = ["#99ddff", "#eeeeff", "#00bbff"];

// Splits a colour written as #rrggbb into its red, green and blue.
function seaColorChannels(color) {
	return [parseInt(color.substr(1, 2), 16), parseInt(color.substr(3, 2), 16), parseInt(color.substr(5, 2), 16)];
}

// Writes red, green and blue, each held between none and full, as #rrggbb.
function seaColorFromChannels(channels) {
	return "#" + channels.map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, "0")).join("");
}

// A school of small fish. Each fish swims about on its own and turns back toward the school when
// it strays too far, while the school itself drifts about its spot the same way. Each fish is a
// shade lighter or darker than the school's tint, which is picked at random when the room gave none.
class oFishSchool extends oBgObject {
	constructor() {
		super();
		this.initMoveable();
		this.fishes = [];
		this.range = 0;
		this.homeX = 0;
		this.homeY = 0;
		this.dir = 0;
		this.face = 1;
	}

	init() {
		super.init();
		this.range = this.sprite_width * FISH_SCHOOL_RANGE_WIDTHS;
		this.homeX = this.x;
		this.homeY = this.y;
		this.dir = rng.random(360);

		if (this.col.toLowerCase() === NO_TINT) this.col = this.randomTint();
		const tint = seaColorChannels(this.col);

		this.fishes.length = 0;
		for (let fi = 0; fi < FISH_SCHOOL_SIZE; fi++) {
			const shade = rng.irandomRange(FISH_SHADE_DARKEST, FISH_SHADE_LIGHTEST);
			const away = rng.randomRange(FISH_START_NEAR, FISH_START_FAR);
			const angle = rng.random(360);
			this.fishes.push({
				x: this.x + lengthdirX(away, angle),
				y: this.y + lengthdirY(away, angle),
				rx: 0,
				ry: 0,
				col: seaColorFromChannels(tint.map((c) => c + shade)),
				dir: rng.random(360),
				speed: rng.randomRange(FISH_SPEED_MIN, FISH_SPEED_MAX),
				face: 1
			});
		}
	}

	// A tint of the three ranges, its red, green and blue shuffled among the three places.
	randomTint() {
		const channels = [
			rng.irandomRange(FISH_TINT_RED[0], FISH_TINT_RED[1]),
			rng.irandomRange(FISH_TINT_GREEN[0], FISH_TINT_GREEN[1]),
			rng.irandomRange(FISH_TINT_BLUE[0], FISH_TINT_BLUE[1])
		];
		for (let ci = 0; ci < channels.length; ci++) {
			const other = rng.irandom(channels.length - 1);
			const kept = channels[ci];
			channels[ci] = channels[other];
			channels[other] = kept;
		}
		return seaColorFromChannels(channels);
	}

	// Swims the school or one fish on: turned back toward home when out of range, then moved by
	// its own speed in its own direction. Both are the same kind of thing, a spot, a way and a pace.
	swim(who, speed, homeX, homeY, turn) {
		if (pointDistance(who.x, who.y, homeX, homeY) > this.range) {
			who.dir = angleAdd(pointDirection(who.x, who.y, homeX, homeY), rng.randomRange(-turn, turn));
		}
		const xspd = lengthdirX(speed, who.dir);
		const yspd = lengthdirY(speed, who.dir);
		if (xspd !== 0) who.face = sign(xspd);
		Movers.moveIgnoringObjects.call(who, xspd, yspd);
	}

	update() {
		this.swim(this, FISH_SCHOOL_DRIFT_SPEED, this.homeX, this.homeY, FISH_SCHOOL_HOME_TURN);
		for (const fish of this.fishes) {
			this.swim(fish, fish.speed, this.x, this.y, FISH_HOME_TURN);
		}
	}

	draw() {
		for (const fish of this.fishes) {
			Draw.spriteExt(this.spi, this.ifr, fish.x, fish.y, fish.face, 1, 0, fish.col, this.alpha);
		}
	}
}
oFishSchool.defaultSprite = "s_fish_small_1";

// A shark that swims back and forth about its home. It sees a wide stretch around it, and the
// first character in sight it chases, going only half as far up or down as the way to it. It
// bites when it touches, the one bitten dying in a float and the shark chomping for a while after.
// With nothing in sight and out of range it turns back for home, letting out a few bubbles.
class oShark extends oIaBgObject {
	constructor() {
		super();
		this.initMoveable();
		this.homeX = 0;
		this.homeY = 0;
		// the character chased, or none
		this.chase = null;
		this.goDir = 0;
		// updates left of the bite and of the turn back
		this.attacking = 0;
		this.turning = 0;
		this.inSight = [];
	}

	init() {
		super.init();
		this.homeX = this.x;
		this.homeY = this.y;
	}

	// The first thing seen that is still shown, or anything at all during a bite, and which way
	// to swim for it: the mean of the way to it and the way to the same spot across, so it
	// gains height at half the pace.
	look() {
		this.inSight.length = 0;
		this.instancePlaceList(this.x + this.xspd, this.y + this.yspd, oChar, this.inSight, true, SHARK_SIGHT_MASK);
		this.chase = null;
		for (const seen of this.inSight) {
			if (seen.visible || this.attacking > 0) {
				this.chase = seen;
				this.goDir = angleAvg(
					pointDirection(this.x, this.y, seen.x, seen.y),
					pointDirection(this.x, this.y, seen.x, this.y)
				);
				return;
			}
		}
	}

	// Bites what it is chasing once it touches it: that one is told it is eaten and dies floating.
	bite() {
		if (this.chase === null || this.attacking > 0) return;
		if (!this.placeMeeting(this.x, this.y, this.chase, SHARK_BITE_MASK)) return;
		this.attacking = SHARK_BITE_UPDATES;
		this.chase.acton("eat", this);
		this.chase.killFloat(SHARK_BITE_SPRAY, SHARK_BITE_SPRAY_UPDATES, false, SHARK_BITE_SOUND);
	}

	// Out of range of home with nothing to chase: heads back, with a trail of bubbles.
	turnHome() {
		if (this.attacking > 0 || this.chase !== null || this.turning > 0) return;
		if (pointDistance(this.x, this.y, this.homeX, this.homeY) <= SHARK_PATROL_RANGE) return;
		this.goDir = pointDirection(this.x, this.y, this.homeX, this.homeY);
		this.turning = SHARK_TURN_UPDATES;
		game.createObject(oFxParticlerOneShot, {
			x: this.x, y: this.y,
			amount: SHARK_BUBBLE_AMOUNT,
			time: SHARK_TURN_UPDATES,
			origObj: this,
			dirspdminmax: SHARK_BUBBLE_SPEED,
			stoponobjs: 0,
			airspd_slow: SHARK_BUBBLE_DRAG,
			yspd_adj: SHARK_BUBBLE_LIFT,
			alphaminmax: SHARK_BUBBLE_ALPHA,
			alphaspd: SHARK_BUBBLE_FADE,
			deadontime: SHARK_BUBBLE_LIFETIME,
			colors: SHARK_BUBBLE_COLORS
		}, this.mylayer);
	}

	update() {
		this.look();
		this.bite();
		this.turnHome();

		const top = this.chase !== null ? SHARK_CHASE_SPEED : SHARK_SWIM_SPEED;
		this.xspd = clamp(this.xspd + lengthdirX(SHARK_ACCEL, this.goDir), -top, top);
		this.yspd = clamp(this.yspd + lengthdirY(SHARK_ACCEL, this.goDir), -top, top);
		this.moveThroughObjects(this.xspd, this.yspd);

		this.facing = sign(this.xspd);
		if (this.attacking > 0) {
			this.attacking--;
			this.spi = SHARK_BITE_SPRITE;
		} else if (this.chase !== null) {
			this.spi = SHARK_CHASE_SPRITE;
		} else if (this.turning > 0) {
			this.turning--;
			this.spi = SHARK_TURN_SPRITE;
		} else {
			this.spi = SHARK_SWIM_SPRITE;
		}
		this.x_sc = this.facing;
		super.update();
	}
}
oShark.defaultSprite = "s_sharky";
