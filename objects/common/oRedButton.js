// A red button on the floor. Looking at it and pressing the look button pushes it down: a small
// click message floats up, the button sinks, a click sounds, and its script runs. It pops back up
// by itself a moment later, and can only be pushed while up.

// How many updates it stays down for.
const RED_BUTTON_DOWN_UPDATES = 40;
// The pictures of it up and down.
const RED_BUTTON_FRAME_UP = 0;
const RED_BUTTON_FRAME_DOWN = 1;

// The click message: its words, how far it starts from the button across and up, how many updates
// it holds before fading, how many it fades for, and its float speeds across and up.
const RED_BUTTON_MESSAGE = "*CLICK*";
const RED_BUTTON_MESSAGE_OFFX = 0;
const RED_BUTTON_MESSAGE_OFFY = -8;
const RED_BUTTON_MESSAGE_HOLD = 5;
const RED_BUTTON_MESSAGE_FADE = 20;
const RED_BUTTON_MESSAGE_FLOAT_X = 0;
const RED_BUTTON_MESSAGE_FLOAT_Y = -0.35;

// The sound of the click.
const RED_BUTTON_SOUND = "sndSwitchClick";

class oRedButton extends oIaObject {
	constructor() {
		super();
		this.step = 0;

		// what a push runs, whether it can be skipped, and what skipping runs instead
		//this.pushScript = [["say", "pushy"]];
    this.pushScript = [];
		this.skippable = false;
		this.skipScript = [];
	}

	// Its picture is changed by hand only, never by its own pace. This waits for the room's values,
	// which are given after it is made.
	init() {
		super.init();
		this.spd = 0;
	}

	// The original answered a use event that nothing in it ever fired, so a push here is the look
	// button, the way every other thing in view is used.
	acton(action, who, pars) {
		if (action !== "look" || this.ifr !== RED_BUTTON_FRAME_UP) return;

		Hooks.popMessage(this, RED_BUTTON_MESSAGE, RED_BUTTON_MESSAGE_OFFX, RED_BUTTON_MESSAGE_OFFY, {
			fadestart: RED_BUTTON_MESSAGE_HOLD,
			fadetime: RED_BUTTON_MESSAGE_FADE,
			floatspdx: RED_BUTTON_MESSAGE_FLOAT_X,
			floatspdy: RED_BUTTON_MESSAGE_FLOAT_Y
		});

		this.ifr = RED_BUTTON_FRAME_DOWN;
		this.step = 0;

		Hooks.sound(RED_BUTTON_SOUND, { who: this });

		Hooks.runScript(this.pushScript, this, this.skippable, this.skipScript, undefined, this);
	}

	update() {
		if (this.ifr === RED_BUTTON_FRAME_DOWN && ++this.step === RED_BUTTON_DOWN_UPDATES) {
			this.ifr = RED_BUTTON_FRAME_UP;
		}
	}
}
oRedButton.defaultSprite = "sRedButton";
