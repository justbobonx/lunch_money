// The controller of the climbing game in the "why not" room: a hidden object that waits for the
// start button on the title, starts the climb by switching on its layers and putting the player at
// its foot, keeps the score the gobbies take points from, and once the room says the climb is won
// pops every gobby and the two walls that held the player in.

// Where the player starts a climb.
const CLIMB_START_X = 140;
const CLIMB_START_Y = 160;

// The first level, and the names the layers of the game go by: the title, its cover, the game's own
// layer, and the start of each level's name, which the level number is added to.
const CLIMB_FIRST_LEVEL = 1;
const CLIMB_LAYER_LOGO = "cnj_logo";
const CLIMB_LAYER_OVERLAY = "cnj_overlay";
const CLIMB_LAYER_IN_GAME = "cnj_in_game";
const CLIMB_LAYER_LEVEL = "cnj_lvl_";
// The world's script that frames the camera on the game while it loads.
const CLIMB_LOAD_SCRIPT = "cnj_load";

// What the player can do while climbing: nothing but walk and jump, and a lower jump than usual.
const CLIMB_MAX_JUMP_HEIGHT = 1.5;
const CLIMB_JUMP_RUN_BOOST = 0;

// The score sign's name and its words, and the most the shown score moves toward the real one in
// each update, so a change counts up.
const CLIMB_SCORE_SIGN = "st_rm_text_2";
const CLIMB_SCORE_WORDS = "SCORE:";
const CLIMB_SCORE_STEP = 10;

// What happens when the climb is won: the picture that pops where each gobby stood, a little
// above its spot, the walls that held the player in and the offset of the pop on each of them.
const CLIMB_POP_SPRITE = "sAniPop";
const CLIMB_GOBBY_POP_RAISE = 4;
const CLIMB_WALL_WEST = "cnj_escape_wall_w";
const CLIMB_WALL_EAST = "cnj_escape_wall_e";
const CLIMB_WALL_WEST_POP = [2, 4];
const CLIMB_WALL_EAST_POP = [2, 2];

// The states it goes through: loading, waiting on the title, playing, and won.
const CLIMB_STATE_LOAD = "load";
const CLIMB_STATE_TITLE = "title";
const CLIMB_STATE_IN_GAME = "ingame";
const CLIMB_STATE_WON = "won";

class oArClimb extends oBaseObject {
	constructor() {
		super();
		this.visible = false;

		this.cur_lvl = CLIMB_FIRST_LEVEL;

		// set by the room's scripts when the climb is won
		this.win = 0;

		this.state = CLIMB_STATE_LOAD;

		// the score, and the one shown, which follows it
		this.skore = 0;
		this.shskore = 0;
	}

	update() {
		const guy = game.guy;
		const scoreSign = game.lookupInst(CLIMB_SCORE_SIGN, this);

		if (this.state === CLIMB_STATE_LOAD) {
			guy.dead = true;
			guy.visible = false;
			Hooks.runScript([["exec_script", CLIMB_LOAD_SCRIPT]], undefined, undefined, undefined, undefined, this);
			this.state = CLIMB_STATE_TITLE;
		}

		if (game.uiController.iBtnSt && this.state === CLIMB_STATE_TITLE) {
			this.cur_lvl = CLIMB_FIRST_LEVEL;

			// Kept from the original: these four name a room first, which the layer switch reads as
			// the layer's name, so it looks for a layer called "cur", finds none and switches nothing.
			Hooks.runScript([
				["layerViz", CLIMB_LAYER_LOGO, 0],
				["layerViz", CLIMB_LAYER_OVERLAY, 0],
				["layerViz", CLIMB_LAYER_IN_GAME, 1],
				["layerViz", CLIMB_LAYER_LEVEL + this.cur_lvl, 1],
				["reviveGuy", CLIMB_START_X, CLIMB_START_Y]
			], this, undefined, undefined, undefined, this);

			// after the layers are on, as the player is not placed until their layer is active
			guy.canHang = false;
			guy.canDive = false;
			guy.canRoll = false;
			guy.canCrawl = false;
			guy.canSlide = false;
			guy.maxjumph = CLIMB_MAX_JUMP_HEIGHT;
			guy.jumpRunBoost = CLIMB_JUMP_RUN_BOOST;

			this.state = CLIMB_STATE_IN_GAME;

			this.skore = 0;
			this.shskore = 0;
			scoreSign.text = CLIMB_SCORE_WORDS + this.shskore;
		} else if (this.state === CLIMB_STATE_IN_GAME) {
			if (Number(this.win) === 1) {
				this.popGobbies();
				this.popWalls();

				this.win = false;
				this.state = CLIMB_STATE_WON;
			}
		}

		// the shown score closes on the real one a few points at a time
		if (this.skore !== this.shskore) {
			const d = this.skore - this.shskore;
			this.shskore += sign(d) * Math.min(Math.abs(d), CLIMB_SCORE_STEP);
		}
		scoreSign.text = CLIMB_SCORE_WORDS + this.shskore;
	}

	// Every gobby still in play pops and is gone, the last made first.
	popGobbies() {
		const gobbies = game.instances.filter((o) => o instanceof oArGobby && o.active && !o.destroyed);
		for (let i = gobbies.length - 1; i >= 0; i--) {
			const gobby = gobbies[i];
			game.addOneFx(CLIMB_POP_SPRITE, gobby.x, gobby.y - CLIMB_GOBBY_POP_RAISE, gobby.mylayer);
			gobby.destroy();
		}
	}

	// The walls that held the player in switch off, each with a pop.
	popWalls() {
		const ww = game.lookupInst(CLIMB_WALL_WEST, this);
		const we = game.lookupInst(CLIMB_WALL_EAST, this);

		Hooks.runScript([
			["setActive", ww, 0],
			["exec", "lp_add_onefx", CLIMB_POP_SPRITE, ww.x + CLIMB_WALL_WEST_POP[0], ww.y + CLIMB_WALL_WEST_POP[1], ww.mylayer],
			["setActive", we, 0],
			["exec", "lp_add_onefx", CLIMB_POP_SPRITE, we.x + CLIMB_WALL_EAST_POP[0], we.y + CLIMB_WALL_EAST_POP[1], we.mylayer]
		], this, undefined, undefined, undefined, this);
	}
}
oArClimb.defaultSprite = "sBlankPr";
