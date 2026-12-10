// A blast that destroys every box it touches, then the boxes left that have lost the floor they
// stood on are set to fall again. It stays until its picture has played through and rests on its
// fifth frame, then goes. The original gave it no picture, so it only goes once one is set.

// The frame it rests on once its picture has played through.
const EXPLODE2_REST_FRAME = 4;

class oExplode2 extends oObject {
	constructor() {
		super();
		this.onAnimEnd = (self) => {
			self.spd = 0;
			self.ifr = EXPLODE2_REST_FRAME;
		};
	}

	update() {
		const boxes = [];
		this.instancePlaceList(this.x, this.y, oBox, boxes, true);
		for (const box of boxes) box.destroy();
		if (boxes.length > 0) this.restartBoxes();

		if (this.spd === 0) this.destroy();
	}

	// Every box with no floor under it is allowed to land again.
	restartBoxes() {
		for (const obj of game.instances) {
			if (obj instanceof oBox && obj.instancePlace(obj.x, obj.y, oFloor) === null) {
				obj.landed = false;
			}
		}
	}
}
