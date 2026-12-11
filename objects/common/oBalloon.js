// A balloon that bobs gently down and up. The player touching it pops it: it bursts with a pop
// sound and is gone, then its script runs, which does nothing unless the room gives it one.

// How far it moves each update while bobbing, how many updates it drifts down for, and the update
// its whole cycle ends on, when it starts again.
const BALLOON_BOB_STEP = 0.1;
const BALLOON_DOWN_UPDATES = 40;
const BALLOON_CYCLE_UPDATES = 80;

// Where in its cycle it may start, so a row of balloons does not bob together: a random number of
// slots from none up to this many, each this many updates long.
const BALLOON_START_SLOTS = 3;
const BALLOON_START_SLOT_LENGTH = 10;

// The sound of popping.
const BALLOON_POP_SOUND = "sndJumpGuyLvlWin";

class oBalloon extends oBgObject {
	constructor() {
		super();
		this.initMoveable();

		this.step = 0;

		// what a pop runs, whether it can be skipped, and what skipping runs instead
		// in the jump game a pop wins the level: the player stops dead, is marked as having won,
		// and the win sound plays, so those balloons will be given something like
		//   ["adjInstVar", "main_char", "xspd", 0],
		//   ["adjInstVar", "main_char", "win", 1]
		// along with the win sound, once scripts can play sounds
		this.popScript = [];
		this.skippable = false;
		this.skipScript = [];
	}

	// It starts part way through its cycle, and sits as far down as that much drifting would have
	// taken it. This waits for its placed spot, which is only given after it is made.
	init() {
		super.init();
		this.step = rng.irandom(BALLOON_START_SLOTS) * BALLOON_START_SLOT_LENGTH;
		this.y += this.step * BALLOON_BOB_STEP;
	}

	update() {
		this.step++;
		if (this.step <= BALLOON_DOWN_UPDATES) {
			this.y += BALLOON_BOB_STEP;
		} else if (this.step <= BALLOON_CYCLE_UPDATES) {
			this.y -= BALLOON_BOB_STEP;
		} else {
			this.step = 0;
		}

		const guy = game.guy;
		if (this.instancePlace(this.x, this.y, guy) !== null) {
			game.createObject(oAniPop, { x: this.x, y: this.y }, game.popupLayer);
			// switched off rather than removed, as the original only set it aside
			game.setObjEnabled(this, false);
			Hooks.sound(BALLOON_POP_SOUND, { who: this });
			Hooks.runScript(this.popScript, this, this.skippable, this.skipScript, undefined, this);
		}
	}
}
oBalloon.defaultSprite = "sBalloon";
