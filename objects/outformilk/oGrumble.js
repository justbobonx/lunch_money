// A bear that growls as you come near, and takes honeycomb.

// How far from the player, then how close that has to be to start a growl.
const GRUMBLE_DIST_TRIM = 5;
const GRUMBLE_NEAR = 35;
// The growl sits this far from the usual pop spot, in this red-pink. The original colour was
// written in blue-green-red order, so the matching red-green-blue is this, not a straight swap
// of the digits.
const GRUMBLE_POP_OFFX = 0;
const GRUMBLE_POP_OFFY = -1;
const GRUMBLE_POP_COLOR = "#ffcccc";
// A fade time below zero leaves the message up until a real fade is set.
const GRUMBLE_HOLD_FADE = -1;
// After more than this many extra letters, the next one becomes a roar.
const GRUMBLE_EXTRA_LETTERS = 8;
const GRUMBLE_START_TEXT = "Gr";
const GRUMBLE_LETTER = "r";
const GRUMBLE_QUESTION = "?";
const GRUMBLE_ROAR_TEXT = "ROOOOAR!";
const GRUMBLE_ROAR_FADE_START = 60;
const GRUMBLE_ROAR_FADE_TIME = 20;
const GRUMBLE_SHAKE_TIME = 60;
const GRUMBLE_SHAKE_X = 2;
const GRUMBLE_SHAKE_Y = 2;
const GRUMBLE_HIT = 3;
const GRUMBLE_ROAR_WAIT = 60;
// Walking away fades the growl over this many updates.
const GRUMBLE_WALK_AWAY_FADE = 20;
// After taking something, the wait, how long the thanks or refusal stays, and how quickly a
// leftover growl is cleared.
const GRUMBLE_GIVE_WAIT = 90;
const GRUMBLE_GIVE_FADE_START = 90;
const GRUMBLE_GIVE_CLEAR_FADE = 1;
const GRUMBLE_YUM_TEXT = "YUUUUMMMMMMMM!";
const GRUMBLE_BLERG_TEXT = "blerg";
const GRUMBLE_HONEY_LOOK = ["Rar! HONEY frend!", "Yu hav mor HONEY?"];
const GRUMBLE_HONEY_STATE = "grumbly_has_honey";

class oGrumble extends oIaObject {
	constructor() {
		super();
		this.cangive = 1;

		// the growl currently up, or none
		this.grrMsg = null;
		// updates until the next letter, how many extra letters so far, and a wait before acting again
		this.nextGrowl = 0;
		this.growlCount = 0;
		this.wait = 0;

		this.gotHoney = 0;
	}

	init() {
		super.init();
		const v = game.gameState[GRUMBLE_HONEY_STATE];
		this.gotHoney = v !== undefined ? v : 0;
	}

	acton(action, who, pars) {
		if (action === "give") {
			if (who.carrying && who.carrying.constructor === oHoneycomb) {
				game.gameState[GRUMBLE_HONEY_STATE] = 1;
				Hooks.popMessage(this, GRUMBLE_YUM_TEXT, undefined, undefined, { fadestart: GRUMBLE_GIVE_FADE_START });
			} else {
				Hooks.popMessage(this, GRUMBLE_BLERG_TEXT, undefined, undefined, { fadestart: GRUMBLE_GIVE_FADE_START });
			}
			if (this.grrMsg !== null) {
				this.grrMsg.fadestart = 0;
				this.grrMsg.fadetime = GRUMBLE_GIVE_CLEAR_FADE;
				this.grrMsg = null;
				this.gotHoney = 1;
			}
			// The item is dropped out of the giver's hand and list here, and then destroyed.
			// The giver's successful give also takes it out of the list, which finds it already gone.
			const obj = who.inv.drop_held();
			if (obj) obj.destroy();
			this.wait = GRUMBLE_GIVE_WAIT;
			return true;
		}
		if (action === "look" && this.gotHoney) {
			Hooks.runScript([["sayWfB", GRUMBLE_HONEY_LOOK]], this, undefined, undefined, undefined, this);
		}
	}

	update() {
		if (this.wait) {
			this.wait--;
			return;
		}

		if (!game.guy) return;
		const dtoa = Math.floor(pointDistance(this.x, this.y, game.guy.x, game.guy.y)) - GRUMBLE_DIST_TRIM;

		if (this.gotHoney) {
			return;
		}
		if (dtoa < GRUMBLE_NEAR) {
			if (game.guy.carrying && game.guy.carrying.constructor === oHoneycomb) {
				if (this.grrMsg === null) {
					this.grrMsg = Hooks.popMessage(this, GRUMBLE_QUESTION, GRUMBLE_POP_OFFX, GRUMBLE_POP_OFFY, {
						fadestart: 0, fadetime: GRUMBLE_HOLD_FADE,
						floatspdx: 0, floatspdy: 0, drawbg: false,
						textcolor: GRUMBLE_POP_COLOR, quick_print: true
					});
				}
			} else if (this.grrMsg === null) {
				this.grrMsg = Hooks.popMessage(this, GRUMBLE_START_TEXT, GRUMBLE_POP_OFFX, GRUMBLE_POP_OFFY, {
					fadestart: 0, fadetime: GRUMBLE_HOLD_FADE,
					floatspdx: 0, floatspdy: 0, drawbg: false,
					textcolor: GRUMBLE_POP_COLOR, quick_print: true
				});
				this.growlCount = 0;
				this.nextGrowl = dtoa;
			} else {
				this.nextGrowl = Math.min(this.nextGrowl, dtoa);
				if (--this.nextGrowl <= 0) {
					this.nextGrowl = dtoa;
					this.grrMsg.text += GRUMBLE_LETTER;
					this.growlCount++;
					if (this.growlCount > GRUMBLE_EXTRA_LETTERS) {
						this.grrMsg.newText(GRUMBLE_ROAR_TEXT);
						this.grrMsg.fadestart = GRUMBLE_ROAR_FADE_START;
						this.grrMsg.fadetime = GRUMBLE_ROAR_FADE_TIME;
						this.grrMsg = null;
						game.cam.shakeit(GRUMBLE_SHAKE_TIME, GRUMBLE_SHAKE_X, GRUMBLE_SHAKE_Y);
						game.guy.takeHit(this.x, this.y, GRUMBLE_HIT);
						this.wait = GRUMBLE_ROAR_WAIT;
					}
				}
			}
		} else if (this.grrMsg !== null) {
			this.grrMsg.fadetime = GRUMBLE_WALK_AWAY_FADE;
			this.grrMsg = null;
		}
	}
}
oGrumble.defaultSprite = "s_bear";
