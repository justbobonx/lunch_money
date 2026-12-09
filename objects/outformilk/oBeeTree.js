// The bee tree: its one way floors that cannot be dropped through, the hidden shooter that fires
// bees in from the sides of the screen, and the bees themselves.

// The shooter's timing: the updates between shots at the start, the longer wait before the first
// shot, how much sooner each shot comes than the one before, and the shortest gap it shrinks to.
const BEE_TREE_SHOT_GAP = 30;
const BEE_TREE_FIRST_SHOT_WAIT = 60;
const BEE_TREE_SHOT_GAP_SHRINK = 0.1;
const BEE_TREE_SHOT_GAP_MIN = 5;
// the screen's two side edges, where the bees come in
const BEE_TREE_LEFT_EDGE = 0;
const BEE_TREE_RIGHT_EDGE = 320;
// two shots in every three go wide, this far above or below the player's middle, at any speed in
// this range
const BEE_TREE_WIDE_EVERY = 3;
const BEE_TREE_WIDE_OFF_MIN = 20;
const BEE_TREE_WIDE_OFF_MAX = 80;
const BEE_TREE_WIDE_SPD_MIN = 1;
const BEE_TREE_WIDE_SPD_MAX = 4;
// the aimed shots fly at a speed in this range, close to the player's middle when the player is
// still or the roll says so, else a little below it
const BEE_TREE_AIM_SPD_MIN = 2;
const BEE_TREE_AIM_SPD_MAX = 3;
const BEE_TREE_AIM_NEAR_TOP = -4;
const BEE_TREE_AIM_NEAR_BOTTOM = 6;
const BEE_TREE_AIM_BELOW_TOP = 0;
const BEE_TREE_AIM_BELOW_BOTTOM = 20;
// Kept from the original: the roll is a whole 0 or 1 and is tested against a tenth, so a moving
// player is aimed close to half the time, not one time in ten as the original's note says.
const BEE_TREE_AIM_NEAR_ROLL = 0.1;

// The bees: their pop when done, and the trail, one puff every so many updates on average, drifting
// back against their flight and up or down.
const BEE_TREE_BEE_POP = "sAniPop";
const BEE_TREE_BEE_TRAIL = "s_particle";
const BEE_TREE_BEE_TRAIL_EVERY = 4;
const BEE_TREE_BEE_TRAIL_DRIFT = 0.3;

// A one way floor of the bee tree: passed from below and the sides like any other, but the player
// cannot drop down through it.
class oFloorThruBeeTree extends oFloorThru {
	constructor() {
		super();
		this.dropDown = false;
	}
}
oFloorThruBeeTree.defaultSprite = "s_tree_leaf_bunch";

// The hidden bee shooter. It fires from alternating sides of the screen, sooner and sooner, mostly
// wide of the player and now and then straight at them. The room's scripts reset it on entering
// and switch it off when the hive is reached, and the bees it fired pop when it is off.
class oBeeTreeShooter extends oBaseObject {
	constructor() {
		super();
		this.visible = false;
		this.reset();
	}

	// Back to firing, the first bee coming in from the right, where the player starts.
	reset() {
		this.on = 1;
		this.firerate = BEE_TREE_SHOT_GAP;
		this.nextfire = BEE_TREE_FIRST_SHOT_WAIT;
		this.rateup = BEE_TREE_SHOT_GAP_SHRINK;
		this.firedir = -1;
		this.offfire = 0;
	}

	update() {
		if (!this.on) return;

		if (--this.nextfire === 0) {
			const guy = game.guy;
			const stx = this.firedir === 1 ? BEE_TREE_LEFT_EDGE : BEE_TREE_RIGHT_EDGE;

			this.offfire = (this.offfire + 1) % BEE_TREE_WIDE_EVERY;
			let sty;
			let spd;
			if (this.offfire > 0) {
				// wide, for looks and fun
				sty = guy.sprite_cy() + rng.irandomRange(BEE_TREE_WIDE_OFF_MIN, BEE_TREE_WIDE_OFF_MAX) * rng.choose(-1, 1);
				spd = rng.randomRange(BEE_TREE_WIDE_SPD_MIN, BEE_TREE_WIDE_SPD_MAX);
			} else if (guy.yspd === 0 || rng.irandom(1) < BEE_TREE_AIM_NEAR_ROLL) {
				// aimed, close to the player
				sty = guy.sprite_cy() + rng.irandomRange(BEE_TREE_AIM_NEAR_TOP, BEE_TREE_AIM_NEAR_BOTTOM);
				spd = rng.randomRange(BEE_TREE_AIM_SPD_MIN, BEE_TREE_AIM_SPD_MAX);
			} else {
				// aimed a little below the player
				sty = guy.sprite_cy() + rng.irandomRange(BEE_TREE_AIM_BELOW_TOP, BEE_TREE_AIM_BELOW_BOTTOM);
				spd = rng.randomRange(BEE_TREE_AIM_SPD_MIN, BEE_TREE_AIM_SPD_MAX);
			}

			const bee = game.createObject(oBeeTree_Bee, {
				x: stx,
				y: sty,
				xspd: spd * this.firedir,
				x_sc: this.firedir
			}, this.mylayer);
			bee.master = this;

			this.firedir *= -1;
			this.nextfire = Math.floor(this.firerate);
			this.firerate = Math.max(this.firerate - this.rateup, BEE_TREE_SHOT_GAP_MIN);
		}
	}
}
oBeeTreeShooter.defaultSprite = "sBlankPr";

// A bee: a shot that flies through the ground, trails specks, pops on what it hits and sends it a
// hit, and pops by itself once its shooter is switched off.
class oBeeTree_Bee extends oBullet {
	constructor() {
		super();
		this.thruground = 1;
		this.hitFx = BEE_TREE_BEE_POP;
		this.smoke = BEE_TREE_BEE_TRAIL_EVERY;
		this.smoke_sp = BEE_TREE_BEE_TRAIL;
		this.smoke_xspd = BEE_TREE_BEE_TRAIL_DRIFT;
		this.smoke_yspd = BEE_TREE_BEE_TRAIL_DRIFT;
		// the shooter that fired it, set by the shooter
		this.master = null;
	}

	update() {
		super.update();

		if (this.master !== null && !this.master.on) {
			game.createObject(oFxOneShot, { x: this.x, y: this.y, spi: this.hitFx }, this.mylayer);
			this.destroy();
		}
	}
}
oBeeTree_Bee.defaultSprite = "s_bee_big";
