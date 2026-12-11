// A wall that topples. It stands until the player touches it from the side, then tips away from
// them, tipping faster and faster until it hits something above its base, where it bounces back
// a little and lies still. The pole and the two arcade walls are walls of this kind with their own
// pictures, and nothing else of their own. Kept in one file because a class cannot be built on a
// class from another object file.

// How near the player must be at either side to tip it, and how hard that first tip is.
const WALL_FALLER_PUSH_REACH = 1;
const WALL_FALLER_PUSH_SPEED = 0.01;

// How much its turn speeds up each update, in the direction it is already turning.
const WALL_FALLER_SPEED_UP = 0.09;

// How far above its spot it looks for something it has hit, how much of its last turn it takes
// back on hitting, and the sound of it.
const WALL_FALLER_HIT_REACH = 1;
const WALL_FALLER_BOUNCE_SHARE = 0.5;
const WALL_FALLER_HIT_SOUND = "snd8bThud";

class oWallFaller extends oGround {
	constructor() {
		super();
		this.fallen = false;
	}

	update() {
		const guy = game.guy;

		// the player on its left tips it one way, on its right the other, and once only
		if (!this.fallen && this.instancePlace(this.x - WALL_FALLER_PUSH_REACH, this.y, guy) !== null) {
			this.rspd -= WALL_FALLER_PUSH_SPEED;
			this.fallen = true;
		}
		if (!this.fallen && this.instancePlace(this.x + WALL_FALLER_PUSH_REACH, this.y, guy) !== null) {
			this.rspd += WALL_FALLER_PUSH_SPEED;
			this.fallen = true;
		}

		this.rspd += sign(this.rspd) * WALL_FALLER_SPEED_UP;
		this.ang += this.rspd;

		// it lies still on hitting something solid, after bouncing back a little
		if (Math.abs(this.rspd) > 0 && this.instancePlace(this.x, this.y - WALL_FALLER_HIT_REACH, oObject) !== null) {
			this.ang -= this.rspd * WALL_FALLER_BOUNCE_SHARE;
			Hooks.sound(WALL_FALLER_HIT_SOUND, { who: this });
			this.rspd = 0;
		}
	}
}

// A tall pole.
class oPole extends oWallFaller {}
oPole.defaultSprite = "sPole";

// The tall wall at the side of the jump arcade's screen.
class oJgArcadeWall extends oWallFaller {}
oJgArcadeWall.defaultSprite = "sJgArcSideWall";

// The short one.
class oJgArcadeWallSm extends oWallFaller {}
oJgArcadeWallSm.defaultSprite = "sJgArcSideWallSm";
