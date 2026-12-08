// The guy, the side view player of the test rooms and the original's own games. Explosions and
// hits burst him in a spray of blood and knock his body on with half the hitter's speed.

const GUY_SIDE_SKIN = "guy";
// The blood: how many drops over how many updates, and how hard the hit throws them, along the
// way from the hitter mixed with our own fall, on top of their own spread.
const GUY_SIDE_SPLAT_AMOUNT = 200;
const GUY_SIDE_SPLAT_TIME = 10;
const GUY_SIDE_SPLAT_FORCE = 2;
const GUY_SIDE_SPLAT_SOUND = "sndSplat";
// How much of the hitter's speed the body takes on.
const GUY_SIDE_KNOCK_SHARE = 0.5;

class oGuySide extends oCharSide {
	constructor() {
		super();
		this.skin = GUY_SIDE_SKIN;
	}

	// The spray leans along the way from the hitter to where we are headed, using the hitter's
	// sideways speed and our own vertical speed, as in the original. The body stays shown.
	acton(action, who) {
		if (action === "explode" || action === "hit") {
			const dir = pointDirection(who.x, who.y, this.x + who.xspd, this.y + this.yspd);
			const forcex = lengthdirX(GUY_SIDE_SPLAT_FORCE, dir);
			const forcey = lengthdirY(GUY_SIDE_SPLAT_FORCE, dir);
			this.kill(GUY_SIDE_SPLAT_AMOUNT, GUY_SIDE_SPLAT_TIME, [-2 + forcex, 2 + forcex], [-2 + forcey, 1 + forcey],
				1, GUY_SIDE_SPLAT_SOUND);
			this.xspd += who.xspd * GUY_SIDE_KNOCK_SHARE;
			this.yspd += who.yspd * GUY_SIDE_KNOCK_SHARE;
		}
	}
}
oGuySide.defaultSprite = "guy_stand";
