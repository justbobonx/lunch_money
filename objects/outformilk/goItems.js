// Things to pick up, carry and use, what they shoot, and chests that hold them.

// The watering can at rest and pouring.
const WATERING_CAN_SPRITE = "s_watering_can";
const WATERING_CAN_USE_SPRITE = "s_watering_can_use";

// Something to pick up and carry in hand, which does nothing when used.
class oPickupObj extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
	}
}
mixin(oPickupObj, Pickupable);

// A plain item that fits in the inventory, set up by its room entry, which does nothing when used.
class oGenItem extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.holdable = true;
	}
}
mixin(oGenItem, Pickupable);

// A plain thing to hold, given by someone, with tags scripts can check.
class oHoldObject extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.holdable = true;
		this.whofrom = null;
		this.tags = [];
	}
}
mixin(oHoldObject, Pickupable);
oHoldObject.defaultSprite = "sBlankPr";

// Honeycomb from the bee tree, for trading.
class oHoneycomb extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.holdable = true;
		this.gname = "HONEYCOMB";
	}
}
mixin(oHoneycomb, Pickupable);
oHoneycomb.defaultSprite = "s_honeycomb";

// A watering can. Used it pours, and keeps pouring while the use is held, the pouring picture
// only started when it is not already showing so it runs through. Letting go puts it back.
class oWateringCan extends oHoldObject {
	use(who) {
		if (this.spi === WATERING_CAN_USE_SPRITE) return;
		Draw.setSprite(this, WATERING_CAN_USE_SPRITE);
		this.ifr = 0;
	}

	use_c(who) {
		this.use(who);
	}

	use_r(who) {
		Draw.setSprite(this, WATERING_CAN_SPRITE);
		this.ifr = 0;
	}
}
oWateringCan.defaultSprite = WATERING_CAN_SPRITE;

// A flower to hold, given by someone.
class oFlower extends oHoldObject {}
oFlower.defaultSprite = "s_flower_rose_itm";

// A hidden spot marking a garden, which characters look for when deciding to tend it.
class oGarden extends oEmptyObject {}
oGarden.defaultSprite = "sBlankGn";

// Unlocks the thing it names, by name or the thing itself, or anything with a lock when it names
// nothing. Used on something with a lock it tries to open it, and a key that fits is used up.
class oKey extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.holdable = true;
		this.unlockObj = null;
	}

	use(who, user) {
		who = game.lookupInst(who);
		// The original only worked when a script named the lock. The player's own use passes the
		// player, so here it goes to the first thing in reach with a lock, opened by the player.
		if (who && who.locked === undefined && who.lookObjs) {
			user = who;
			who = who.lookObjs.find((obj) => obj.locked !== undefined && !obj.carriedBy);
		}
		if (!who || who.locked === undefined) return;

		const fits = this.unlockObj === null || who === game.lookupInst(this.unlockObj);
		if (fits) who.locked = false;
		who.acton("open", user);

		if (!fits) return;
		if (this.carriedBy) this.carriedBy.inv.drop_held();
		this.destroy();
	}
}
mixin(oKey, Pickupable);
oKey.defaultSprite = "sKey";

// Held down it lifts whoever holds it, puffing smoke out the back now and then.
// Its on or off switch does nothing, as in the original.
class oRocketpack extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.holdable = true;
		this.itemOn = 0;
		this.gname = "ROCKET PACK";
		// lift added to the holder each update, and updates between puffs
		this.lift = 0.2;
		this.cooloff = 3;
		this.cooling = 0;
		// a puff starts this far behind, plus up to the spread, and this far down, plus up to the
		// spread, and follows the holder's fall so it stays with them
		this.puffBack = 4;
		this.puffDown = 3;
		this.puffSpread = 2;
		this.puffSprite = "s_poof_sm";
	}

	use(who) {
		this.spd = 1;
		who.yspd -= this.lift;

		if (this.cooling > 0) return;

		game.createObject(oFxOneShot, {
			x: this.x - (this.puffBack + rng.irandom(this.puffSpread)) * who.facing,
			y: this.y + this.puffDown + who.yspd + rng.irandom(this.puffSpread),
			spi: this.puffSprite
		}, this.mylayer);
		this.cooling = this.cooloff;
	}

	use_c(who) {
		this.use(who);
	}

	use_r(who) {
		this.spd = 0;
		this.ifr = 0;
	}

	update() {
		if (this.cooling > 0) this.cooling--;
		super.update();
	}
}
mixin(oRocketpack, Pickupable);
oRocketpack.defaultSprite = "s_rocketpack";

// What a shot or a blade touches: an actor first, never the one it came from, then anything
// solid, leaving out ground when it passes through ground.
function shotHit(shot, notWho) {
	const actors = [];
	shot.instancePlaceList(shot.x, shot.y, oActor, actors);
	const actor = actors.find((a) => a !== notWho);
	if (actor) return actor;
	const solid = shot.instancePlace(shot.x, shot.y, oObject);
	return solid && !(shot.thruground && solid instanceof oGround) ? solid : null;
}

// A quick lunge and slash. The jump button becomes a hop back, and holding it keeps the facing
// until it is put away, as in the original.
class oSword extends oIaBgObject {
	constructor() {
		super();
		// moves so it can break things
		this.initMoveable();
		this.initPickupable();
		this.holdable = true;
		this.gname = "SWORD";
		this.spd = 0;
		this.holdoffx = -2;
		// the slash's updates, which also count down its frames
		this.cooloff = 4;
		this.cooling = 0;
		this.lunge = 0.9;
		// the hop back: jump updates faked, back push and lift
		this.hopJumping = 8;
		this.hopBack = 1.3;
		this.hopLift = 0.5;
		this.hitFx = "sExplode1_smr";
		this.thruground = 0;
		this.restSprite = "s_sword";
		this.slashSprite = "s_sword_strike";

		// the held item's takeover of the controls, which the pickup setup leaves off
		this.over_con = (con, who) => {
			if (con.iBtnX || con.iBtnA) who.lockface = 1;
			if (!con.iBtnA) return;
			// a pretend jump that skips the real one
			if (!who.crawling && !who.jumped) {
				who.jumping = this.hopJumping;
				who.jumped = 1;
				who.xspd -= who.facing * this.hopBack;
				who.yspd = -this.hopLift;
			}
			con.iLeft = false;
			con.iRight = false;
			con.iBtnA = false;
		};
	}

	use(who) {
		if (this.cooling > 0) return;
		if (!who.crawling) who.xspd = who.facing * this.lunge;
		Draw.setSprite(this, this.slashSprite);
		this.mask = this.slashSprite;
		this.nolook = true;
		this.cooling = this.cooloff;
	}

	put_away(who) {
		who.lockface = 0;
	}

	update() {
		if (this.cooling > 0) {
			const hit = shotHit(this, this.carriedBy);
			if (hit) {
				game.createObject(oFxOneShot, { x: this.x, y: this.y, spi: this.hitFx }, this.mylayer);
				hit.acton("hit", this);
			}
			// back to no mask in hand, or its own when it was let go mid slash, where the original
			// left a dropped sword with no mask, so it could not be picked up again
			if (--this.cooling === 0) {
				Draw.setSprite(this, this.restSprite);
				this.mask = this.carriedBy ? "sNoMask" : this.looseMask;
				this.nolook = false;
			}
			this.ifr = this.cooling;
		}
		super.update();
	}
}
mixin(oSword, Pickupable);
oSword.defaultSprite = "s_sword";

// Fires a bullet the way it faces, with a wait between shots.
class oGun extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.holdable = true;
		this.gname = "PISTOL";
		this.cooloff = 8;
		this.cooling = 0;
		// the muzzle in front and up, and the bullet's speed
		this.muzzleX = 2;
		this.muzzleY = -2;
		this.shotSpd = 3;
	}

	use(who, user) {
		if (this.cooling > 0) return;
		game.createObject(oBullet, {
			x: this.x + this.muzzleX * sign(this.x_sc),
			y: this.y + this.muzzleY,
			xspd: this.shotSpd * sign(this.x_sc)
		}, this.mylayer);
		this.cooling = this.cooloff;
	}

	// the fired frame shows while it waits
	update() {
		if (this.cooling > 0) this.cooling--;
		this.ifr = Math.min(this.cooling, 1);
		super.update();
	}
}
mixin(oGun, Pickupable);
oGun.defaultSprite = "s_gun";

// Held down it aims, turning with the controls, and let go it shoots an arrow that way.
class oArBow extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.holdable = true;
		// the aim starts this far up from straight ahead
		this.aimStartUp = 30;
		this.shotSpd = 3;
		// where the arrow starts, always a little right and up, as in the original
		this.nockX = 2;
		this.nockY = -1;
	}

	use(who) {
		who.aiming = true;
		who.aimdir = 90 - (90 - this.aimStartUp) * who.facing;
	}

	use_r(who) {
		who.aiming = false;
		game.createObject(oArrow, {
			x: this.x + this.nockX,
			y: this.y + this.nockY,
			xspd: lengthdirX(this.shotSpd, who.aimdir),
			yspd: lengthdirY(this.shotSpd, who.aimdir)
		}, this.mylayer);
	}

	// Put away mid aim, the original left the holder frozen aiming for good.
	put_away(who) {
		who.aiming = false;
	}
}
mixin(oArBow, Pickupable);
oArBow.defaultSprite = "s__ar_bow";

// Held down it sprays flames ahead, carried along by the holder's speed.
class oFlamer extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.holdable = true;
		this.gname = "FLAME THROWER";
		this.cooloff = 3;
		this.cooling = 0;
		// a flame starts this far ahead plus up to the spread, and this far up plus up to the spread
		this.nozzleX = 4;
		this.nozzleY = -3;
		this.nozzleSpread = 2;
		// its forward speed on top of the holder's, and the most it drifts up or down
		this.flameSpd = 1;
		this.flameDrift = 0.4;
	}

	use(who) {
		if (this.cooling > 0) return;
		this.spd = 1;
		game.createObject(oFlame, {
			x: this.x + sign(this.x_sc) * (this.nozzleX + rng.irandom(this.nozzleSpread)),
			y: this.y + this.nozzleY + rng.irandom(this.nozzleSpread),
			xspd: this.flameSpd * sign(this.x_sc) + who.xspd,
			yspd: rng.randomRange(-this.flameDrift, this.flameDrift),
			// the original set neither, so flames never turned and could burn the holder
			facing: sign(this.x_sc),
			shooter: who
		}, this.carriedBy.mylayer);
		this.cooling = this.cooloff;
	}

	use_c(who) {
		this.use(who);
	}

	use_r(who) {
		this.spd = 0;
		this.ifr = 0;
	}

	update() {
		if (this.cooling > 0) this.cooling--;
		super.update();
	}
}
mixin(oFlamer, Pickupable);
oFlamer.defaultSprite = "s_flamer";

// Held down it shows its pull area and pulls every solid thing in it, which each decide how.
class oMagnet extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.holdable = true;
		this.restSprite = "s_magnet";
		this.pullSprite = "s_magnet_pull_area";
	}

	use(who) {
		Draw.setSprite(this, this.pullSprite);
		this.mask = this.pullSprite;
		const pulled = [];
		this.instancePlaceList(this.x, this.y, oObject, pulled);
		for (const obj of pulled) obj.acton("magnate", this);
	}

	use_c(who) {
		this.use(who);
	}

	// back to no mask while held; the original gave it a small blank one
	use_r(who) {
		Draw.setSprite(this, this.restSprite);
		this.mask = "sNoMask";
	}
}
mixin(oMagnet, Pickupable);
oMagnet.defaultSprite = "s_magnet";

// Lit by any action or a use, it burns down its fuse and blows up in a ring of explosions.
// Caught in an explosion it blows almost at once.
class oTnt extends oIaBgObject {
	constructor() {
		super();
		this.initPickupable();
		this.initMoveable();
		this.lit = 0;
		this.fusetime = 90;
		this.litFrame = 1;
		// an explosion's short fuse, which still gives a little pause
		this.chainFuse = 2;
		// the ring: how many, how far out, and how far each turns off its even share
		this.ringCount = 7;
		this.ringMin = 9;
		this.ringMax = 11;
		this.ringJitter = 8;
	}

	light() {
		this.lit = 1;
		this.ifr = this.litFrame;
		this.spd = 1;
	}

	// The ring around and one in the middle. Carried, it leaves the hand or the inventory first,
	// where the original left a destroyed thing behind.
	blow() {
		const share = 360 / this.ringCount;
		for (let i = 0; i <= this.ringCount; i++) {
			let bx = this.x;
			let by = this.y;
			if (i < this.ringCount) {
				const d = rng.random(share) + share * i + rng.randomRange(-this.ringJitter, this.ringJitter);
				const l = rng.randomRange(this.ringMin, this.ringMax);
				bx += lengthdirX(l, d);
				by += lengthdirY(l, d);
			}
			game.createObject(oExplode1, { x: bx, y: by }, this.mylayer);
		}

		if (this.carriedBy) {
			if (this.carriedBy.carrying === this) this.carriedBy.inv.drop_held();
			else this.carriedBy.inv.remove(this);
		}
		this.destroy();
	}

	acton(action, who) {
		this.light();
		if (action === "explode") this.fusetime = this.chainFuse;
	}

	use(who, user) {
		this.light();
	}

	// it only moves itself loose; the original moved it while carried too
	update() {
		this.calcOnFloorAtWall();
		this.applyFrictionGravity();
		if (!this.carriedBy) this.moveThroughObjectsSimple(this.xspd, this.yspd);

		if (this.lit && --this.fusetime === 0) {
			this.blow();
			return;
		}
		super.update();
	}
}
mixin(oTnt, Pickupable);
oTnt.defaultSprite = "s_tnt";

// A ball to carry and throw; it bounces off floors until the bounce is too small, then rolls to a stop.
class oBall extends oIaBgObject {
	constructor() {
		super();
		this.initMoveable();
		this.initPickupable();
		this.spd = 0;
		// sideways speed lost hitting a wall, and kept each update on the floor
		this.wallBounceLoss = 0.1;
		this.floorSideKeep = 0.9;
		// hitting a floor: sideways speed kept, bounce kept, and the speed below which it just stops
		this.landSideKeep = 0.95;
		this.bounceKeep = 0.8;
		this.restSpeed = 0.3;
		this.fallGravity = 0.04;
		// thrown: forward speed added to the thrower's, and the lift
		this.throwForward = 1.5;
		this.throwLift = 1.2;
	}

	use(who, user) {
		if (this.carriedBy === null) return;

		const thrower = this.carriedBy;

		thrower.inv.drop_held();

		// the throw replaces the drop's speeds
		this.xspd = thrower.xspd + sign(thrower.facing) * this.throwForward;
		this.yspd = thrower.yspd - this.throwLift;
	}

	update() {
		this.calcOnFloorAtWall();

		if (this.hitWall || this.atWall) {
			this.xspd = -sign(this.xspd) * Math.max(Math.abs(this.xspd) - this.wallBounceLoss, 0);
		}
		if (this.hitFloor) {
			this.yspd = Math.abs(this.yspd) < this.restSpeed ? 0 : -sign(this.yspd) * Math.max(Math.abs(this.yspd) * this.bounceKeep, 0);
			this.xspd = sign(this.xspd) * Math.max(Math.abs(this.xspd) * this.landSideKeep, 0);
		}
		if (this.onFloor) {
			this.xspd = sign(this.xspd) * Math.max(Math.abs(this.xspd) * this.floorSideKeep, 0);
		} else {
			this.yspd += this.fallGravity;
		}

		if (!this.carriedBy) {
			this.moveThroughObjects(this.xspd, this.yspd);
		}
	}
}
mixin(oBall, Pickupable);
oBall.defaultSprite = "sBall";

// ---------------------------------------------------------------- shots

// Flies straight, hitting the first actor or solid thing it touches with its action and a pop,
// gone off screen. Can trail smoke.
class oBullet extends oBgObject {
	constructor() {
		super();
		this.initMoveable();
		this.hitFx = "sExplode1_smr";
		this.thruground = 0;
		this.hitact = "hit";
		// one in this many updates puffs smoke, none at zero, drifting back up to its speeds
		this.smoke = 0;
		this.smoke_sp = "s_poof_sm";
		this.smoke_xspd = 0;
		this.smoke_yspd = 0;
		// how far past the view it goes before it is gone
		this.offscreenPad = 20;
	}

	update() {
		const hit = shotHit(this);
		if (hit) {
			game.createObject(oFxOneShot, { x: this.x, y: this.y, spi: this.hitFx }, this.mylayer);
			hit.acton(this.hitact, this);
			this.destroy();
			return;
		}

		if (game.cam.offScreen(this, this.offscreenPad)) {
			this.destroy();
			return;
		}

		if (this.smoke > 0 && rng.irandom(this.smoke) === 0) {
			game.createObject(oFxOneShot, {
				x: this.x + rng.irandomRange(-1, 1),
				y: this.y + rng.irandomRange(-1, 1),
				spi: this.smoke_sp,
				xspd: -rng.random(this.smoke_xspd) * sign(this.xspd),
				yspd: rng.randomRange(-this.smoke_yspd, this.smoke_yspd)
			}, this.mylayer);
		}
		this.moveIgnoringObjects(this.xspd, this.yspd);
		super.update();
	}
}
oBullet.defaultSprite = "s_bullet_sm";

// Arcs under a light gravity pointing the way it flies, sticks a little way into the wall or floor
// it hits and fades out, and pops on anything else solid it ends up in. It passes actors by.
class oArrow extends oBgObject {
	constructor() {
		super();
		this.initMoveable();
		this.grav = 0.03;
		// updates left stuck, and how long a stuck arrow takes to fade
		this.stuck = 0;
		this.stuck_fade = 90;
		// how far it sinks in on sticking
		this.sinkIn = 2;
		this.popFx = "sExplode1_sm";
		this.offscreenPad = 20;
		// its frames point every eighth of a turn, and the sideways speed counts a bit more
		this.directions = 8;
		this.aimXWeight = 1.2;
	}

	update() {
		if (this.stuck > 0) {
			this.alpha = --this.stuck / this.stuck_fade;
			if (this.stuck === 0) this.destroy();
			return;
		}

		this.applyFrictionGravity();
		this.moveThroughObjectsSimple(this.xspd, this.yspd);

		if (this.hitWall || this.hitFloor) {
			this.xspd = 0;
			this.yspd = 0;
			const into = this.hitWallObj !== null ? this.hitWallObj : this.hitFloorObj;
			this.x += this.sinkIn * sign(into.sprite_cx() - this.sprite_cx());
			this.y += this.sinkIn * sign(into.sprite_cy() - this.sprite_cy());
			this.stuck = this.stuck_fade;
			this.mask = "sNoMask";
			return;
		}

		if (this.instancePlace(this.x, this.y, oObject) !== null) {
			game.createObject(oFxOneShot, { x: this.x, y: this.y, spi: this.popFx }, this.mylayer);
			this.destroy();
			return;
		}

		if (game.cam.offScreen(this, this.offscreenPad)) {
			this.destroy();
			return;
		}

		const step = 360 / this.directions;
		this.ifr = Math.floor((pointDirection(0, 0, this.xspd * this.aimXWeight, this.yspd) + step / 2) / step) % this.directions;
		super.update();
	}
}
oArrow.defaultSprite = "s_arrow";

// A short lived flame drifting on, shrinking and fading over its last updates. It burns the
// first actor or solid thing it touches, never the one who shot it.
class oFlame extends oBgObject {
	constructor() {
		super();
		this.initMoveable();
		this.facing = 1;
		this.shooter = null;
		this.hit_action = "burn";
		this.thruground = 0;
		this.hitFx = "sExplode1_smr";
		// updates it lasts, a random amount over the least, and the last stretch it fades over
		this.flameout = 20 + rng.irandom(10);
		this.flameout_fade = 10;
		this.offscreenPad = 20;
	}

	update() {
		const hit = shotHit(this, this.shooter);
		if (hit) {
			game.createObject(oFxOneShot, { x: this.x, y: this.y, spi: this.hitFx }, this.mylayer);
			hit.acton(this.hit_action, this);
			this.destroy();
			return;
		}

		if (--this.flameout === 0 || game.cam.offScreen(this, this.offscreenPad)) {
			this.destroy();
			return;
		}

		this.moveIgnoringObjects(this.xspd, this.yspd);

		const left = Math.min(this.flameout, this.flameout_fade) / this.flameout_fade;
		this.alpha = left;
		this.x_sc = left * this.facing;
		this.y_sc = left;
		super.update();
	}
}
oFlame.defaultSprite = "s_flame";

// How loud and how deep a blast sounds: its volume is the first of these plus the second times its
// scale, its pitch the first over the scale, plus the second.
const EXPLODE_SOUND_VOLUME_BASE = 0.5;
const EXPLODE_SOUND_VOLUME_SCALE = 0.5;
const EXPLODE_SOUND_PITCH_BASE = 0.8;
const EXPLODE_SOUND_PITCH_SCALE = 0.2;

// One blast: for its first frames it tells everything it touches it exploded, and destroys
// what is marked explodable, then plays out and is gone.
class oExplode1 extends oBaseObject {
	constructor() {
		super();
		// from this frame on it is harmless
		this.harmlessFrame = 2;
		this.onAnimEnd = (self) => self.destroy();
	}

	init() {
		super.init();
		// heard from where it went off, and not cut short when its picture ends
		const scale = Math.abs(this.x_sc);
		Hooks.sound("sndBoom", {
			who: { x: this.x, y: this.y },
			volume: EXPLODE_SOUND_VOLUME_BASE + EXPLODE_SOUND_VOLUME_SCALE * scale,
			pitch: EXPLODE_SOUND_PITCH_BASE + EXPLODE_SOUND_PITCH_SCALE / scale
		});
	}

	update() {
		// the original waited for exactly this frame, which a frame covering two updates can skip
		if (Math.floor(this.ifr) >= this.harmlessFrame) this.mask = "sNoMask";

		const touched = [];
		this.instancePlaceList(this.x, this.y, oObject, touched);
		this.instancePlaceList(this.x, this.y, oBgObject, touched);
		this.instancePlaceList(this.x, this.y, oActor, touched);
		for (const obj of touched) {
			if (typeof obj.acton === "function") obj.acton("explode", this);
			if (obj.explodable !== undefined) obj.destroy();
		}
		super.update();
	}
}
// the original had no sprite of its own, so the ones the dynamite made never showed or hit
oExplode1.defaultSprite = "sExplode1";

// ---------------------------------------------------------------- chests

// Opens and closes when acted on, unless set to stay open, and rattles when locked. Its contents,
// either a kind of thing made on the first opening or one thing kept out of play, rise and grow
// out of it with a shine behind, to be picked up from the chest. Closed with them showing, they go
// back inside.
class oChest extends oIaBgObject {
	constructor() {
		super();
		this.locked = 0;
		this.open = 0;
		this.no_close = 0;
		// a kind of thing, by name, made on the first opening, or else one thing, by name, kept in
		// no layer until it comes out
		this.inv_objt = null;
		this.inventory = null;
		// what is showing now
		this.open_inv = null;
		// frames, and how long the locked rattle shows
		this.closedFrame = 0;
		this.openFrame = 1;
		this.rattleFrame = 2;
		this.rattleTime = 10;
		this.rattle = 0;
		// contents rise this far above the chest, less their own origin height, while growing, over this many updates
		this.revealRise = 14;
		this.revealTime = 20;
		this.shineSprite = "s_chest_open_shine";
	}

	openup() {
		this.open = 1;

		let invo = null;
		if (this.inv_objt !== null) {
			invo = game.createObject(this.inv_objt, { x: this.x, y: this.y }, this.mylayer);
			this.inv_objt = null;
		} else if (this.inventory !== null) {
			invo = game.lookupInst(this.inventory);
			if (invo) game.layerInsert(this.mylayer, invo);
			this.inventory = null;
		}

		if (invo) {
			this.open_inv = invo;
			const rec = Sprites.get(invo.spi);
			// centred on the chest's spot, from nothing
			invo.x = this.x + rec.ox - Math.floor(invo.sprite_width / 2);
			invo.y = this.y;
			invo.x_sc = 0;
			invo.y_sc = 0;
			// the original also took off the width here, read after it was squeezed to nothing
			game.createObject(oFader, { obj: invo, obj_var: "y", final_val: this.y - this.revealRise + rec.oy, time: this.revealTime }, this.mylayer);
			game.createObject(oFader, { obj: invo, obj_var: "x_sc", final_val: 1, time: this.revealTime }, this.mylayer);
			game.createObject(oFader, { obj: invo, obj_var: "y_sc", final_val: 1, time: this.revealTime }, this.mylayer);
		}

		this.open_more();
	}

	// anything more a kind of chest does on opening
	open_more() {}

	// Shut. What was showing goes back in, out of every layer so it is off, where the original
	// switched it off in place.
	close() {
		this.open = 0;
		if (this.open_inv === null) return;
		this.inventory = this.open_inv;
		game.layerRemove(this.open_inv.mylayer, this.open_inv);
		this.open_inv.mylayer = null;
		game.updateActive(this.open_inv);
		this.open_inv = null;
	}

	acton(action, who) {
		if (this.open) {
			if (action !== "open" && !this.no_close) this.close();
		} else if (this.locked) {
			this.ifr = this.rattleFrame;
			this.rattle = this.rattleTime;
		} else {
			this.openup();
		}
	}

	// Hands over what is showing. Unlike the original, a refused pickup leaves it showing.
	pickup(who) {
		if (this.open_inv !== null && who.inv.pickup(this.open_inv) !== undefined) this.open_inv = null;
	}

	update() {
		// the rattle frame stays until its time runs out
		if (Math.floor(this.ifr) === this.rattleFrame && --this.rattle > 0) return;
		this.ifr = this.open ? this.openFrame : this.closedFrame;
		// someone took what was showing
		if (this.open_inv !== null && this.open_inv.carriedBy) this.open_inv = null;
		super.update();
	}

	draw() {
		if (this.open_inv !== null) Draw.sprite(this.shineSprite, 0, this.x, this.y);
		super.draw();
	}
}
oChest.defaultSprite = "sChest";

// ---------------------------------------------------------------- top down balls and the waste bin

// A top down ball's default shadow, its roll slowing on the ground (share of speed kept each
// update, and the speed below which it stops), and gravity while in the air.
const BALL_TOPD_SHADOW = "s_ball_sh";
const BALL_TOPD_ROLL_FRICTION = 0.9;
const BALL_TOPD_ROLL_STOP_SPEED = 0.1;
const BALL_TOPD_GRAVITY = 0.1;
// Thrown: speed along the way the thrower faces, and the lift, plus a small extra lift.
const BALL_TOPD_THROW_SPEED = 1;
const BALL_TOPD_THROW_HEIGHT = 1;
const BALL_TOPD_THROW_LIFT = 0.2;
// Moving up and down the screen covers a little less ground than moving across, a perspective touch.
const BALL_TOPD_Y_MOVE_SHARE = 0.9;
// Bouncing off a wall loses this much speed. Landing loses this much of the bounce and of the
// sideways speed, and a bounce slower than the stop speed ends.
const BALL_TOPD_WALL_BOUNCE_LOSS = 0.1;
const BALL_TOPD_LAND_BOUNCE_KEEP = 0.7;
const BALL_TOPD_LAND_SIDE_KEEP = 0.8;
const BALL_TOPD_LAND_STOP_SPEED = 0.2;
// The spin jumps a quarter turn on each landing, and on the ground turns with the rolling speed.
// The drawn angle snaps to quarter turns.
const BALL_TOPD_LAND_SPIN = 90;
const BALL_TOPD_ROLL_SPIN = 3;
const BALL_TOPD_SPIN_STEP = 90;
// A hit with no strength or direction given: this strength, away from the hitter.
const BALL_TOPD_HIT_STRENGTH = 2;
// Kicked by walking into it, when the ball is kickable: the kicker's speed times this, in a
// direction blended toward the way from the kicker to the ball by this share, and a small hop.
// Only a kicker within this height difference kicks.
const BALL_TOPD_KICK_SPEED_FACTOR = 2;
const BALL_TOPD_KICK_AWAY_SHARE = 0.7;
const BALL_TOPD_KICK_HOP = 0.6;
const BALL_TOPD_KICK_HEIGHT_RANGE = 2;

// A wad of trash rolls a little longer and is thrown more weakly.
const WADO_TRASH_ROLL_FRICTION = 0.95;
const WADO_TRASH_THROW_SPEED = 0.5;
const WADO_TRASH_THROW_HEIGHT = 0.5;

const COCONUT_SHADOW = "s_coconut_sh";

// An angle brought into the range from minus one eighty to just under one eighty.
function angleWithin180(a) {
	return ((((a + 180) % 360) + 360) % 360) - 180;
}

// A top down ball you can pick up and throw. On the ground it rolls to a stop, in the air it
// falls. It bounces off walls, off angled walls along their angle, and off the ground, spinning
// a quarter turn each landing and rolling its spin along the ground. A shadow sits on the ground
// under it. A hit sends it off. When it is kickable, walking into it kicks it.
class oBallTopd extends oIaBgObject {
	constructor() {
		super();
		this.initMoveable();
		this.initPickupable();
		this.spd = 0;
		this.rot = 0;
		this.roll_fric = BALL_TOPD_ROLL_FRICTION;
		this.kickable = 0;
		this.climbH = 0;
		this.throw_spd = BALL_TOPD_THROW_SPEED;
		this.throw_ht = BALL_TOPD_THROW_HEIGHT;
		this.shadowSprite = BALL_TOPD_SHADOW;
	}

	use(who, user) {
		if (!this.carriedBy) return;
		const thrower = this.carriedBy;
		thrower.inv.drop_held();

		// the throw replaces the drop, from the thrower's spot and a little above
		this.x = thrower.x;
		this.y = thrower.y;
		this.z = thrower.z + 2;

		const throwdir = pointDirection(0, 0, thrower.facing, thrower.facingy);
		this.xspd = thrower.xspd + lengthdirX(this.throw_spd, throwdir);
		this.yspd = thrower.yspd + lengthdirY(this.throw_spd, throwdir);
		this.zspd = thrower.zspd + BALL_TOPD_THROW_LIFT + this.throw_ht;
	}

	acton(action, who, pars) {
		if (action === "hit") {
			const str = pars !== undefined && pars !== null && pars.str !== undefined ? pars.str : BALL_TOPD_HIT_STRENGTH;
			const dir = pars !== undefined && pars !== null && pars.dir !== undefined
				? pars.dir : pointDirection(who.x, who.y, this.x, this.y);
			this.xspd = lengthdirX(str, dir);
			this.yspd = lengthdirY(str, dir);
		}
	}

	update() {
		this.calcOnFloorAtWallTopd();

		if (this.onFloor) {
			this.xspd = Math.abs(this.xspd) < BALL_TOPD_ROLL_STOP_SPEED ? 0
				: sign(this.xspd) * Math.max(Math.abs(this.xspd) * this.roll_fric, 0);
			this.yspd = Math.abs(this.yspd) < BALL_TOPD_ROLL_STOP_SPEED ? 0
				: sign(this.yspd) * Math.max(Math.abs(this.yspd) * this.roll_fric, 0);
		} else {
			this.zspd -= BALL_TOPD_GRAVITY;
		}

		if (this.kickable) {
			const kicker = this.instancePlace(this.x, this.y, oActor);
			if (kicker !== null && Math.abs(kicker.z - this.z) < BALL_TOPD_KICK_HEIGHT_RANGE) {
				const fromdir = pointDirection(kicker.x, kicker.y, this.x, this.y);
				const fromspd = pointDistance(0, 0, kicker.xspd, kicker.yspd);
				let kickdir = pointDirection(0, 0, kicker.xspd, kicker.yspd);
				kickdir = angleAvg(kickdir, fromdir, BALL_TOPD_KICK_AWAY_SHARE);
				this.xspd = lengthdirX(fromspd * BALL_TOPD_KICK_SPEED_FACTOR, kickdir);
				this.yspd = lengthdirY(fromspd * BALL_TOPD_KICK_SPEED_FACTOR, kickdir);
				this.zspd = BALL_TOPD_KICK_HOP;
			}
		}

		if (this.carriedBy) {
			this.xspd = 0;
			this.yspd = 0;
			this.zspd = 0;
		}

		this.moveThroughObjectsTopd(this.xspd, this.yspd * BALL_TOPD_Y_MOVE_SHARE, this.zspd);

		// an angled wall sends the ball off along the wall's face
		let anghit = null;
		if (this.hitWall && this.hitWallObj && this.hitWallObj.ang) {
			anghit = this.hitWallObj.ang + sign(this.xspd) * 90;
		} else if (this.hitWally && this.hitWallyObj && this.hitWallyObj.ang) {
			anghit = this.hitWallyObj.ang + sign(this.yspd) * 90;
		}

		if (anghit !== null) {
			anghit = angleWithin180(anghit);
			const mybang = pointDirection(0, 0, -this.xspd, -this.yspd);
			const newbang = angleAdd(anghit, -angleDifference(mybang, anghit));
			const myaspd = pointDistance(0, 0, this.xspd, this.yspd);
			this.xspd = lengthdirX(myaspd, newbang);
			this.yspd = lengthdirY(myaspd, newbang);
		} else {
			if (this.hitWall) {
				this.xspd = -sign(this.xspd) * Math.max(Math.abs(this.xspd) - BALL_TOPD_WALL_BOUNCE_LOSS, 0);
			}
			if (this.hitWally) {
				this.yspd = -sign(this.yspd) * Math.max(Math.abs(this.yspd) - BALL_TOPD_WALL_BOUNCE_LOSS, 0);
			}
		}

		if (this.hitFloor) {
			this.zspd = Math.abs(this.zspd) < BALL_TOPD_LAND_STOP_SPEED ? 0
				: -sign(this.zspd) * Math.max(Math.abs(this.zspd) * BALL_TOPD_LAND_BOUNCE_KEEP, 0);
			this.xspd = sign(this.xspd) * Math.max(Math.abs(this.xspd) * BALL_TOPD_LAND_SIDE_KEEP, 0);
			this.yspd = sign(this.yspd) * Math.max(Math.abs(this.yspd) * BALL_TOPD_LAND_SIDE_KEEP, 0);
			this.rot += BALL_TOPD_LAND_SPIN;
		}

		if (this.onFloor) {
			this.rot = this.rot - BALL_TOPD_ROLL_SPIN * (this.xspd + this.yspd);
		}

		const step = BALL_TOPD_SPIN_STEP;
		this.ang = this.rot - ((((this.rot % step) + step) % step));
	}

	// its shadow on the ground unless held, and itself lifted by its height
	draw() {
		if (this.shadowSprite && !this.carriedBy) {
			Draw.spriteExt(this.shadowSprite, this.ifr, this.x, this.y, 1, 1, 0, NO_TINT, 1);
		}
		this.y -= this.z;
		super.draw();
		this.y += this.z;
	}
}
mixin(oBallTopd, Pickupable);
oBallTopd.defaultSprite = "sBall";

// A coconut: a top down ball with the coconut shadow.
class oCoconut extends oBallTopd {
	constructor() {
		super();
		this.shadowSprite = COCONUT_SHADOW;
	}
}
oCoconut.defaultSprite = "s_coconut";

// A wad of trash: a top down ball that rolls a little longer and is thrown more weakly.
class oWadoTrash extends oBallTopd {
	constructor() {
		super();
		this.roll_fric = WADO_TRASH_ROLL_FRICTION;
		this.throw_spd = WADO_TRASH_THROW_SPEED;
		this.throw_ht = WADO_TRASH_THROW_HEIGHT;
	}
}
oWadoTrash.defaultSprite = "s_wad_o_trash";

// A waste bin. Giving it something takes that item out of the giver's hand and list, switches the
// item off and keeps it in the bin. Picking from the bin hands the picker a random item from it.
// When the bin is gone, so are the items it holds.
class oWasteB extends oIaObject {
	constructor() {
		super();
		this.cangive = 1;
		this.holding = [];
	}

	pickup(upper) {
		if (this.holding.length === 0) return;
		const grabi = rng.irandom(this.holding.length - 1);
		const grab = this.holding.splice(grabi, 1)[0];
		if (!grab || grab.destroyed) return;
		upper.inv.pickup(grab);
	}

	acton(action, who, pars) {
		if (action !== "give") return;
		const obj = pars && pars.item ? pars.item : who.carrying;
		if (!obj || obj.destroyed) return true;
		// out of the giver's hand and list, its own mask back, as the original's drop did
		if (who && who.inv) who.inv.release(obj);
		// switched off: out of its layer and not shown, kept in the bin
		if (obj.mylayer) game.layerRemove(obj.mylayer, obj);
		obj.mylayer = null;
		game.updateActive(obj);
		obj.visible = false;
		obj.carriedBy = null;
		this.holding.push(obj);
		return true;
	}

	destroy() {
		for (const obj of this.holding) {
			if (obj && !obj.destroyed) obj.destroy();
		}
		this.holding.length = 0;
		super.destroy();
	}
}
oWasteB.defaultSprite = "s_waste_b";
