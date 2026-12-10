// The pacer: a hazard that walks back and forth along the ground, turning round at ledges and
// walls, hopping now and then, and killing the player on touch. The gobby is a pacer that takes
// points off the climbing game's score and sends the player back to the start of it. Both are
// kept in one file because a class cannot be built on a class from another object file.

// How close to the player counts as touching, in pixels.
const PACER_TOUCH_DISTANCE = 4;
// Gravity while off the ground, and how far ahead and below its spot it looks for ground before
// turning round at a ledge.
const PACER_GRAVITY = 0.1;
const PACER_LEDGE_AHEAD = 4;
const PACER_LEDGE_BELOW = 2;
// Its walking speed.
const PACER_WALK_SPEED = 0.3;
// The wait between hops: the least, and the most that is added to it, in updates.
const PACER_HOP_WAIT_MIN = 60;
const PACER_HOP_WAIT_EXTRA = 120;
// A hop's upward speed: the least, and the most that is added to it.
const PACER_HOP_SPEED_MIN = 0.7;
const PACER_HOP_SPEED_EXTRA = 0.2;
// How a touch kills: the spray's amount and length, the sideways and up and down ranges it flies
// in, and that the player stays shown.
const PACER_KILL_AMOUNT = 100;
const PACER_KILL_TIME = 10;
const PACER_KILL_XRANGE = [-0.6, 0.6];
const PACER_KILL_YRANGE = [-1, 1, 0.4];
const PACER_KILL_LEAVE_VISIBLE = 1;
// The picture it wears until something sets one, and the ending added to it while off the ground.
const PACER_PLACEHOLDER_SKIN = "sNoSprite";
const PACER_AIR_ENDING = "_jump";

class oNpc_Pacer extends oActor {
	constructor() {
		super();
		this.initLocObj();

		// its picture's name, which the one for the air is made from
		this.skin = PACER_PLACEHOLDER_SKIN;

		this.following = false;
		this.followd = 0;

		this.canClimb = true;

		// updates until the next hop, and the range a wait is picked from, none to never hop
		this.nextjump = 0;
		this.jumpy = [PACER_HOP_WAIT_MIN, PACER_HOP_WAIT_EXTRA];

		this.nspd = PACER_WALK_SPEED;
		this.xspd = this.nspd * rng.choose(-1, 1);

		this.target = null;

		// the first wait is picked now, and again once its settings are in
		this.setNextJump();
	}

	setNextJump() {
		this.nextjump = this.jumpy[0] + rng.irandom(this.jumpy[1]);
	}

	// What happens on touching its target.
	at_target(t) {
		game.guy.kill(PACER_KILL_AMOUNT, PACER_KILL_TIME, PACER_KILL_XRANGE, PACER_KILL_YRANGE,
			PACER_KILL_LEAVE_VISIBLE, undefined, this);
	}

	init() {
		super.init();
		if (this.jumpy !== null) this.setNextJump();
	}

	update() {
		this.target = game.guy;

		this.locObj(this.target);

		if (this.locod < PACER_TOUCH_DISTANCE) {
			this.at_target(this.target);
		}

		this.calcOnFloorAtWall();

		if (!this.onFloor) {
			this.yspd += PACER_GRAVITY;
		}

		this.moveThroughObjects(this.xspd, this.yspd);

		// turn at a ledge: it uses its own box, so it walks over gaps smaller than its width
		if (!this.placeMeeting(this.x + sign(this.xspd) * PACER_LEDGE_AHEAD, this.y + PACER_LEDGE_BELOW, oGround)) {
			this.xspd *= -1;
		}

		// turn at a wall
		if (this.hitWall) {
			this.xspd *= -1;
		}

		// landing sets it walking the way it faces again
		if (this.hitFloor) {
			this.xspd = this.nspd * this.facing;
			this.yspd = 0;
		}

		// hop
		if (this.jumpy !== null && this.onFloor && !this.hitFloor && !this.hitWall) {
			if (--this.nextjump <= 0) {
				this.xspd = 0;
				this.yspd = -(PACER_HOP_SPEED_MIN + rng.random(PACER_HOP_SPEED_EXTRA));
				this.setNextJump();
			}
		}

		if (this.xspd !== 0) {
			this.facing = sign(this.xspd);
		}
	}

	// Its picture is its skin, or the skin's own air picture while off the ground. A skin with no
	// air picture keeps the plain one.
	afterUpdate() {
		let si = this.skin;

		if (!this.onFloor) {
			si += PACER_AIR_ENDING;
		}

		const oldsp = this.drawSprite;
		this.drawSprite = Sprites.exists(si) ? si : null;

		if (this.drawSprite !== oldsp) {
			if (this.drawSprite === null) {
				this.drawSprite = this.skin;
			}

			this.spi = this.drawSprite;
		}
	}
}
oNpc_Pacer.defaultSprite = "sRat";

// What the gobby costs the climbing game's score each time it catches the player, and where the
// player starts again after the wait.
const GOBBY_CATCH_SCORE_LOSS = 100;
const GOBBY_REVIVE_WAIT = 60;
const GOBBY_REVIVE_X = 140;
const GOBBY_REVIVE_Y = 158;
// The picture that pops where the player was, a little above their spot.
const GOBBY_POP_SPRITE = "sAniPop";
const GOBBY_POP_RAISE = 5;
// The name of the climbing game's controller, whose score it takes from.
const GOBBY_SCORE_KEEPER = "arClimb";

// A gobby of the climbing game. Catching the player costs points, pops the player, and starts them
// again at the foot of the climb after a short wait, while the gobby is gone.
class oArGobby extends oNpc_Pacer {
	constructor() {
		super();
		this.skin = "s_gobby";
	}

	at_target(t) {
		game.lookupInst(GOBBY_SCORE_KEEPER, this).skore -= GOBBY_CATCH_SCORE_LOSS;
		game.addOneFx(GOBBY_POP_SPRITE, t.x, t.y - GOBBY_POP_RAISE, t.mylayer);

		Hooks.runScript([
			["setActive", game.guy, 0],
			["wait", GOBBY_REVIVE_WAIT],
			["reviveGuy", GOBBY_REVIVE_X, GOBBY_REVIVE_Y]
		], this, undefined, undefined, undefined, this);

		this.destroy();
	}
}
oArGobby.defaultSprite = "s_gobby";
