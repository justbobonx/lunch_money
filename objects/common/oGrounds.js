// Simple grounds: terrain that only sets a few flags on top of the plain ground, such as whether
// it can be hung from, passed through or seen.

// The sound of falling into a pond, and how far above the player's spot its splash starts.
const POND_SPLASH_SOUND = "sndSplash";
const POND_SPLASH_RAISE = 2;

// Invisible drop through floor: jump up through it, drop down through it, can't hang from it.
class oBlankFlrThru extends oGround {
	constructor() {
		super();
		this.hangable = false;
		this.thruable = true;
		this.thruUp = true;
		this.dropDown = true;
		this.visible = false;
	}
}
oBlankFlrThru.defaultSprite = "sBlankFlrThru";

// Invisible ground that can't be hung from.
class oBlankGrNoHang extends oGround {
	constructor() {
		super();
		this.hangable = false;
		this.landed = true;
		this.visible = false;
	}
}
oBlankGrNoHang.defaultSprite = "sBlankGr";

// Invisible top down ground.
class oBlankGrTd extends oGround {
	constructor() {
		super();
		this.visible = false;
	}
}
oBlankGrTd.defaultSprite = "sBlankGrBm";

// Cave floor that can be hung from.
class oCaveFloor extends oGround {
	constructor() {
		super();
		this.hangable = true;
		this.landed = true;
	}
}
oCaveFloor.defaultSprite = "sCaveFloor";

// Desert ground that can't be hung from.
class oGrDesert extends oGround {
	constructor() {
		super();
		this.hangable = false;
		this.landed = true;
	}
}
oGrDesert.defaultSprite = "sGrDesert";

// Wall ground that can't be hung from.
class oGrWall3 extends oGround {
	constructor() {
		super();
		this.hangable = false;
		this.landed = true;
	}
}
oGrWall3.defaultSprite = "sGrWall3";

// Slime ground that stays still and can't be hung from.
class oSlime extends oGround {
	constructor() {
		super();
		this.xspd = 0;
		this.yspd = 0;
		this.rspd = 0;
		this.hangable = false;
	}
}
oSlime.defaultSprite = "slime";

// Pond water: touching it from above drowns the player with a splash, and the player is hidden
// while the splash plays over where they went in. It can't be hung from.
class oGrGrPond extends oGround {
	constructor() {
		super();
		this.hangable = false;
		this.landed = true;
	}

	update() {
		const guy = game.guy;
		if (this.instancePlace(this.x, this.y - 1, guy) !== null && !guy.dead) {
			guy.kill(0, 0, 0, 0, 0, POND_SPLASH_SOUND);
			guy.visible = false;
			game.createObject(oAniSplash, { x: guy.x, y: guy.y - POND_SPLASH_RAISE }, game.popupLayer);
		}
	}
}
oGrGrPond.defaultSprite = "sGrGrPond";

// Plain block of ground, with no picture and no behaviour of its own.
class oBlock extends oGround {}
