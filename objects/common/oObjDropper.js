// A prop that lets something out when it is hit, like a crate that spills its contents when
// struck. Each hit that is still allowed makes the thing it drops at its own spot in its own
// layer, gives it a small pop up and away from whatever hit it, and runs its script. Once it has
// dropped as many times as it may, further hits do nothing, and it can stay as it is, switch off,
// or change to another picture.

// The hit that makes it drop.
const OBJ_DROPPER_HIT_ACTION = "hit";

// How many hits drop something when the room does not say. Zero here means there is no limit.
const OBJ_DROPPER_DEFAULT_COUNT = 1;
const OBJ_DROPPER_NO_LIMIT = 0;

// What it does after its last drop: stays as it is, switches off, or changes to another picture.
const OBJ_DROPPER_AFTER_STAY = "stay";
const OBJ_DROPPER_AFTER_HIDE = "hide";
const OBJ_DROPPER_AFTER_SPRITE = "sprite";

// The pop given to what it drops: how fast it goes up, and how fast it goes away from the hitter
// along the ground.
const OBJ_DROPPER_POP_UP = 1;
const OBJ_DROPPER_POP_AWAY = 0.5;

class oObjDropper extends oIaObject {
	constructor() {
		super();

		// the kind of thing it drops, by name; empty drops nothing
		this.dropObj = "";
		// how many hits drop something; zero means no limit
		this.dropCount = OBJ_DROPPER_DEFAULT_COUNT;
		// what it does after its last drop, and the picture it changes to when that is to change
		this.afterDrop = OBJ_DROPPER_AFTER_STAY;
		this.afterSprite = "";

		// what a drop runs, whether it can be skipped, and what skipping runs instead
		this.dropScript = [];
		this.skippable = false;
		this.skipScript = [];

		// how many times it has dropped so far
		this.drops = 0;
	}

	acton(action, who, pars) {
		if (action !== OBJ_DROPPER_HIT_ACTION) return;
		if (this.dropCount !== OBJ_DROPPER_NO_LIMIT && this.drops >= this.dropCount) return;

		this.drops++;
		if (this.dropObj !== "") {
			const dropped = game.createObject(this.dropObj, { x: this.x, y: this.y }, this.mylayer);
			this.popOut(dropped, who);
		}

		Hooks.runScript(this.dropScript, this, this.skippable, this.skipScript, undefined, this);

		if (this.dropCount !== OBJ_DROPPER_NO_LIMIT && this.drops >= this.dropCount) this.afterLastDrop();
	}

	// A small pop up and away from the hitter. Up is up the screen in the side view and up off the
	// ground in the top down view, and away is along the ground in the top down view or across in
	// the side view.
	popOut(dropped, who) {
		const away = pointDirection(who.x, who.y, this.x, this.y);
		dropped.xspd += lengthdirX(OBJ_DROPPER_POP_AWAY, away);
		if (game.guy.ch_topd) {
			dropped.yspd += lengthdirY(OBJ_DROPPER_POP_AWAY, away);
			dropped.zspd += OBJ_DROPPER_POP_UP;
		} else {
			dropped.yspd -= OBJ_DROPPER_POP_UP;
		}
	}

	afterLastDrop() {
		if (this.afterDrop === OBJ_DROPPER_AFTER_HIDE) {
			game.setObjEnabled(this, false);
		} else if (this.afterDrop === OBJ_DROPPER_AFTER_SPRITE) {
			Draw.setSprite(this, this.afterSprite);
		}
	}
}
oObjDropper.defaultSprite = "sBlankPr";
