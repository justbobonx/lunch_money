// The pirate ship: it sails slowly around the sea near where it was placed, picking a new place to
// head for each time it gets there. Its pieces, the rails, planks, ladder and the hidden grounds
// you stand and climb on, sail with it as one group, and so do two invisible solid ledges it makes
// for its masts. Anyone standing on or hanging from those pieces is carried along with them. A
// waving flag flies above it, facing the way it last sailed sideways.

// How fast it sails, how close to its goal counts as getting there, and how far from its home spot
// its goals may be, sideways and up or down.
const PIRATE_SHIP_SPEED = 0.15;
const PIRATE_SHIP_ARRIVE_DISTANCE = 10;
const PIRATE_SHIP_ROAM = 400;

// The mast ledges: each one's sideways and upright stretch, how faint it is, and where it sits
// from the ship.
const PIRATE_SHIP_MAST_SPRITE = "sSolidWhRotate";
const PIRATE_SHIP_MID_MAST_X_SCALE = 15;
const PIRATE_SHIP_TOP_MAST_X_SCALE = 7;
const PIRATE_SHIP_MAST_Y_SCALE = 2;
const PIRATE_SHIP_MAST_ALPHA = 0.4;
const PIRATE_SHIP_MID_MAST_OFF_X = -15;
const PIRATE_SHIP_MID_MAST_OFF_Y = -21;
const PIRATE_SHIP_TOP_MAST_OFF_X = -7;
const PIRATE_SHIP_TOP_MAST_OFF_Y = -34;

// The flag: its picture, and how far above the ship it flies.
const PIRATE_SHIP_FLAG_SPRITE = "s_pirate_flag";
const PIRATE_SHIP_FLAG_RISE = 48;

class oPirateShip extends oObject {
	constructor() {
		super();
		this.initMoveable();
		this.ht = 0;
		// solid and stood on like the ground, without being something you look at or use
		this.landed = true;
		this.hitFloor = false;
		this.hitWall = false;
		this.canClimb = true;

		// the spot it was placed at, and where it is heading
		this.ox = 0;
		this.oy = 0;
		this.targetx = 0;
		this.targety = 0;

		this.midmast = null;
		this.topmast = null;
	}

	// Home is where it was placed. It starts at its own goal, so it picks a real one right away.
	// The masts are made in the ship's layer and join the ship's group, so the group carries them
	// along with the other pieces, and carries anyone standing on them.
	init() {
		super.init();
		this.ox = this.x;
		this.oy = this.y;
		this.targetx = this.x;
		this.targety = this.y;

		this.midmast = this.makeMast(PIRATE_SHIP_MID_MAST_X_SCALE,
			PIRATE_SHIP_MID_MAST_OFF_X, PIRATE_SHIP_MID_MAST_OFF_Y);
		this.topmast = this.makeMast(PIRATE_SHIP_TOP_MAST_X_SCALE,
			PIRATE_SHIP_TOP_MAST_OFF_X, PIRATE_SHIP_TOP_MAST_OFF_Y);

		const grp = this.groups[0];
		grp.spr_list.push(this.midmast, this.topmast);
	}

	makeMast(xScale, offX, offY) {
		return game.createObject(oSolidGr, {
			x: this.x + offX, y: this.y + offY, spi: PIRATE_SHIP_MAST_SPRITE,
			x_sc: xScale, y_sc: PIRATE_SHIP_MAST_Y_SCALE, alpha: PIRATE_SHIP_MAST_ALPHA, ht: 0
		}, this.mylayer);
	}

	update() {
		const tot = pointDistance(this.x, this.y, this.targetx, this.targety);

		if (tot < PIRATE_SHIP_ARRIVE_DISTANCE) {
			this.targetx = this.ox + rng.randomRange(-1, 1) * PIRATE_SHIP_ROAM;
			this.targety = this.oy + rng.randomRange(-1, 1) * PIRATE_SHIP_ROAM;
		}

		const saila = pointDirection(this.x, this.y, this.targetx, this.targety);
		this.xspd = lengthdirX(PIRATE_SHIP_SPEED, saila);
		this.yspd = lengthdirY(PIRATE_SHIP_SPEED, saila);

		// the flag only turns when there is sideways movement, so sailing straight up or down
		// keeps the last facing
		if (this.xspd !== 0) this.facing = sign(this.xspd);

		this.moveIgnoringObjects(this.xspd, this.yspd, this.zspd);

		game.groupMove(this.groups[0], this.x - this.lastx, this.y - this.lasty, this);
	}

	// The ship itself, then the flag above it, waving at its picture's own pace from the frame count.
	draw() {
		super.draw();
		const rec = Sprites.get(PIRATE_SHIP_FLAG_SPRITE);
		const flagFrame = (game.frames * rec.imageSpeed) % rec.frameCount;
		Draw.spriteExt(PIRATE_SHIP_FLAG_SPRITE, flagFrame, this.x, this.y - PIRATE_SHIP_FLAG_RISE,
			-this.facing, 1, 0, NO_TINT, 1);
	}

	destroy() {
		super.destroy();
		if (this.midmast) this.midmast.destroy();
		if (this.topmast) this.topmast.destroy();
	}
}
oPirateShip.defaultSprite = "s_pirate_ship";
