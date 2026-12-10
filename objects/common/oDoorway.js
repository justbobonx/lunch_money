// A doorway into another room. Standing at it, in view, and pressing up takes the player through,
// keeping their spot as an offset from the doorway they left by.
// The original's default room is not in this room list, so it goes nowhere until its room entry
// gives one, the same as the door. Its old saved camera offsets and entry offsets were never read
// by anything, so they are left out.

class oDoorway extends oIaBgObject {
	constructor() {
		super();
		// the room it leads to, and the name of the doorway the player comes out at
		this.conRoom = undefined;
		this.roomEntInst = undefined;
	}

	// Its picture is never played, only the first of it shown. This waits for the room's values,
	// which are given after it is made.
	init() {
		super.init();
		this.spd = 0;
	}

	update() {
		if (this.inview && game.guy.con.iUpP && this.conRoom !== undefined) {
			game.gotoRoom(this.conRoom, this, this.roomEntInst, 1, 1);
		}
	}
}
oDoorway.defaultSprite = "sDoorway";
