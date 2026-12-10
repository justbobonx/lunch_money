// A checkpoint: an invisible area that remembers where the player was last safe. Walking into it
// makes it the spot a revive at the last checkpoint brings the player back to.

// The picture that flashes where it is, only while the debug overlay is on.
const CHECKPOINT_SPARK_SPRITE = "sAniSpark";

class oCheckPoint extends oTrigger {
	constructor() {
		super();
		this.trigOnce = false;
	}

	on_trigger() {
		if (game.drawStats) game.addOneFx(CHECKPOINT_SPARK_SPRITE, this.x, this.y, this.mylayer);
		game.last_cp = this;
	}
}
oCheckPoint.defaultSprite = "sBlankGrCtr";
