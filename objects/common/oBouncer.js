// A spring pad that launches any falling or standing actor straight up, higher when jump is held.

// Upward launch speed when jump is held versus released, and its animation pace once triggered.
const BOUNCER_HIGH_SPEED = -4;
const BOUNCER_LOW_SPEED = -2;
const BOUNCER_ANIM_SPEED = 1;

class oBouncer extends oObject {
	constructor() {
		super();
		this.onAnimEnd = (self) => {
			self.spd = 0;
		};
	}

	init() {
		super.init();
		this.spd = 0;
	}

	update() {
		const actor = this.instancePlace(this.x, this.y - 1, oActor);
		if (actor !== null && actor.yspd >= 0) {
			const con = game.controller;
			actor.yspd = (con.iBtnA || con.iBtnAd) ? BOUNCER_HIGH_SPEED : BOUNCER_LOW_SPEED;
			this.spd = BOUNCER_ANIM_SPEED;
		}
	}
}
oBouncer.defaultSprite = "sBouncer";
