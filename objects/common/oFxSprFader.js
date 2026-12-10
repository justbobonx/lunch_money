// A picture that stays where it was made, or drifts along a set way, while it fades out over a
// set number of updates, then is gone. Made by the world's fader helper.

// The updates it fades over until it is told otherwise.
const SPR_FADER_TIME = 30;

class oFxSprFader extends oBaseObject {
	constructor() {
		super();
		this.time_max = SPR_FADER_TIME;
		this.time_left = SPR_FADER_TIME;
		// how far it drifts each update
		this.xdir = 0;
		this.ydir = 0;
	}

	// Sets its picture and how many updates the fade takes.
	setObjTime(sprite, time) {
		Draw.setSprite(this, sprite);
		this.time_max = time;
		this.time_left = time;
	}

	update() {
		this.x += this.xdir;
		this.y += this.ydir;

		this.alpha = this.time_left / this.time_max;

		this.time_left--;

		if (this.time_left === 0) this.destroy();
	}
}
