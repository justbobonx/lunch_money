// The camera, a port of the original's: a box the size of the view whose middle follows the
// player inside a small slack window, pans with an easing curve to a person or a fixed spot,
// zooms, shakes, and is kept out of camera blocking boxes. It differs from the original in how
// the boxes hold it: the camera moves like any top down object against them, on whole pixels with a
// carried fraction, slipping and edging along a face, even a slanted one, instead of stopping. It is
// tied to its follow spot by a line it always moves along, so a camera a box has held away from
// that spot catches up smoothly rather than snapping. Only following a real character that way;
// pans, jumps, zooms and a fixed spot set the camera exactly where they say and ignore the boxes.
// Everything that asks where the view is reads it from here: the scroll of the view's top left
// corner, its middle, its size, and whether something is on screen. Nothing is checked for objects
// by itself: one that cares whether it is out of view asks here.
// Also the two room objects that steer it: blocking boxes and trigger areas that frame themselves.

// Slack around the follow spot before the camera moves, so turning and small jumps do not scroll.
// The original set a taller window first and then replaced it with this one.
const CAM_FOLLOW_WINDOW_X = 8;
const CAM_FOLLOW_WINDOW_Y = 6;

// The follow spot sits a little above the feet. The original first used eight, then four.
const CAM_FOLLOW_OFFSET_X = 0;
const CAM_FOLLOW_OFFSET_Y = -4;

// The fastest the camera moves while it follows and catches up together, in pixels per frame.
const CAM_MAX_SPEED = 12;

// How much faster the catching up may grow each frame, and how much it may shrink, in pixels per
// frame. Braking at the same rate it slows down by is what lets it settle on the follow spot
// without overshooting.
const CAM_ACCEL = 0.4;
const CAM_BRAKE = 0.4;

// how long trigger areas that frame themselves take to pan and zoom in, and back out
const CAM_ON_ME_PAN_TIME = 50;
const CAM_ON_ME_BACK_TIME = 20;

// how many overlapping camera boxes one push out resolves before stopping
const CAM_PUSH_OUT_PASSES = 8;

// the debug line drawn when the camera is pushed out of a camera box
const CAM_PUSH_OUT_COLOR = "#ff22ff";

class oCamera extends oBaseObject {
	constructor() {
		super();
		this.initMoveable();
		this.spi = "sBlankGrCtr";

		// the follow slack is set for the default room width and grows with a wider room's view
		this.zoom1w = DEFAULT_ROOM_W;
		this.zoom1h = DEFAULT_ROOM_W * 9 / 16;
		this.curzoom = 1;

		this.follow = null;
		// a fixed spot has a box of its own, a single point
		this.staticCam = {
			x: 0, y: 0, z: 0,
			get bbox_left() { return this.x; },
			get bbox_right() { return this.x; },
			get bbox_top() { return this.y; },
			get bbox_bottom() { return this.y; }
		};
		this.folwinx = CAM_FOLLOW_WINDOW_X;
		this.folwiny = CAM_FOLLOW_WINDOW_Y;
		this.foloffx = CAM_FOLLOW_OFFSET_X;
		this.foloffy = CAM_FOLLOW_OFFSET_Y;
		this.padx = 0;
		this.pady = 0;

		// half the view size, the view's middle from its corner
		this.cx = 0;
		this.cy = 0;
		this.orz = 1;
		this.tarz = 1;
		this.orw = 0;
		this.orh = 0;
		// the default room's view, the player start replaces it with the room's
		this.curw = DEFAULT_ROOM_W;
		this.curh = DEFAULT_ROOM_W * 9 / 16;
		this.lastw = DEFAULT_ROOM_W;
		this.lasth = DEFAULT_ROOM_W * 9 / 16;
		this.zoomtime = -1;
		this.zoomcurt = 0;
		this.zoomoverride = 0;

		this.lastfolofx = 0;
		this.lastfolofy = 0;

		// where the camera would be with no box in the way: the follow window's spot, kept even while
		// a box holds the camera away from it
		this.idealx = 0;
		this.idealy = 0;

		// how fast the camera is catching up on that spot, on top of following it
		this.catchup = 0;

		this.orx = 0;
		this.ory = 0;
		this.pantime = 0;
		this.pancurt = 0;

		// the view's top left corner in room pixels
		this.scrox = 0;
		this.scroy = 0;
		this.lastscrox = 0;
		this.lastscroy = 0;

		this.roomlimit = true;
		this.panlock = false;
		this.fastjump = false;

		this.shake = 0;
		this.xmag = 1;
		this.ymag = 1;
	}

	reset() {
		this.cx = 0;
		this.cy = 0;
		this.tarz = 1;
		this.curzoom = 1;
		this.lastzoom = 1;
		this.zoomtime = -1;
		this.zoomcurt = 0;
		this.scrox = 0;
		this.scroy = 0;
		this.lastscrox = 0;
		this.lastscroy = 0;
		this.roomlimit = true;
		this.panlock = false;
		this.pantime = 0;
		this.panrat = 0;
		this.fastjump = false;
		this.catchup = 0;
	}

	// Eases to a new zoom over a number of frames, or at once with none.
	switchZoom(newz, zoomtime) {
		if (newz === this.tarz) return;
		this.orz = this.curzoom;
		this.tarz = newz;
		this.orw = this.curw;
		this.orh = this.curh;
		this.zoomtime = zoomtime !== undefined ? zoomtime : 0;
		this.zoomcurt = 0;
	}

	// Pans to follow someone over a number of frames. No time jumps straight there.
	// Guess: with no time the original stores nothing at all, it is taken as zero here.
	pan(follow, pantime) {
		follow = game.lookupInst(follow, this);
		if (pantime === undefined) pantime = 0;
		if (pantime === 0) this.fastjump = 1;
		this.orx = this.x;
		this.ory = this.y;
		this.follow = follow;
		this.pantime = pantime;
		this.pancurt = 0;
	}

	// pans to a fixed spot and stays there
	lockToStatic(x, y, pantime) {
		this.staticCam.x = x;
		this.staticCam.y = y;
		this.pan(this.staticCam, pantime);
	}

	// stays where it is now
	lockToCurrent(pantime) {
		this.lockToStatic(this.x - this.foloffx - this.padx, this.y - this.foloffy - this.pady, pantime);
	}

	// The script action: someone and a time, a spot and a time, or only a time to stay put.
	lockCamTo(a, b, c) {
		if (typeof a === "string") this.pan(game.lookupInst(a, this), b);
		else if (b !== undefined) this.lockToStatic(a, b, c);
		else this.lockToCurrent(a);
	}

	// Puts the camera at a spot next frame with no easing, keeping it there rather than jumping on
	// to the follow spot, so a caller can keep the camera's offset from whoever it follows. The follow
	// spot the camera heads for goes there too, so following carries on from where it was put. The
	// jump is not marked, so a jump left from entering the room does not move it on.
	setTo(x, y) {
		this.x = x;
		this.y = y;
		this.fastjump = 0;
		this.idealx = x;
		this.idealy = y;
	}

	// while zooming the smaller of the start and end zoom, else the current one
	get_cur_minzoom() {
		if (this.zoomtime > 0 || this.zoomoverride) return Math.min(this.orz, this.tarz);
		return this.curzoom;
	}

	// A shake for a number of updates. Shaking again keeps the stronger of the two.
	// The camera's update counts it down; the drawing picks the random offset.
	shakeit(len, xmag, ymag) {
		if (this.shake > 0) {
			xmag = Math.max(this.xmag, xmag);
			ymag = Math.max(this.ymag, ymag);
		}
		this.xmag = xmag;
		this.ymag = ymag;
		this.shake = Math.max(this.shake, len);
	}

	// any part of the object inside the view, widened by the padding
	onScreen(obj, padding) {
		if (padding === undefined) padding = 0;
		return obj.bbox_right >= this.scrox - padding && obj.bbox_left <= this.scrox + this.curw + padding
			&& obj.bbox_bottom >= this.scroy - padding && obj.bbox_top <= this.scroy + this.curh + padding;
	}

	// the same test for a top down thing drawn at its height
	onScreenAtHeight(obj, padding) {
		obj.y -= obj.z;
		const on = this.onScreen(obj, padding);
		obj.y += obj.z;
		return on;
	}

	// wholly past one edge of the view by more than the padding
	offScreen(obj, padding) {
		if (padding === undefined) padding = 0;
		if (obj.bbox_right + padding < this.scrox) return true;
		if (obj.bbox_bottom + padding < this.scroy) return true;
		if (obj.bbox_left - padding > this.scrox + this.curw) return true;
		if (obj.bbox_top - padding > this.scroy + this.curh) return true;
		return false;
	}

	// The camera's turn each frame, run by the world after every object has updated and settled:
	// the shake counted down, zoom on, then toward the follow spot. Only while following a real
	// character, with no pan, jump or zoom, does it move like a mover: it copies the spot's own
	// movement at once, a camera held short of it by a box catches up smoothly, and a view left
	// inside a box is pushed out. Every other frame is directed, pans, jumps, zooms and a fixed spot,
	// and puts the camera exactly where it says on whole pixels, ignoring the boxes. Then the new
	// view corner. It holds still while play is paused.
	update() {
		if (this.shake > 0) this.shake--;

		this.lastscrox = this.scrox;
		this.lastscroy = this.scroy;
		this.lastw = this.curw;
		this.lasth = this.curh;

		// whether a zoom is running this frame, even its last one, which ends it below
		const zooming = this.zoomtime >= 0;
		if (this.zoomtime >= 0) {
			this.zoomcurt++;
			if (this.zoomcurt >= this.zoomtime) {
				this.curzoom = this.tarz;
				this.zoomtime = -1;
			} else {
				this.curzoom = this.easeOutCubic(this.zoomcurt, this.orz, this.tarz, this.zoomtime);
			}
		}

		this.cx = this.curw / 2;
		this.cy = this.curh / 2;

		// the mask is the view's size
		this.x_sc = this.curw / 2;
		this.y_sc = this.curh / 2;

		let movex = 0;
		let movey = 0;
		// only following a real character, with no pan, jump or zoom, moves like a mover
		let following = false;
		// a jump onto a real character still gets pushed out of camera boxes on the same frame
		let jumped = false;
		// where a directed frame puts the camera, with no box checks
		let placex = null;
		let placey = null;
		const foledgew = Math.floor((this.curw / this.zoom1w) * this.folwinx / this.curzoom);
		const foledgeh = Math.floor((this.curh / this.zoom1h) * this.folwiny / this.curzoom);

		this.padx = 0;
		this.pady = 0;

		// the original crashes with nobody to follow, here the camera just stays
		if (this.follow) {
			const folx = Math.round(this.follow.x + this.foloffx + this.padx);
			// top down height lifts the spot
			const foly = Math.round(this.follow.y - this.follow.z + this.foloffy + this.pady);

			if (this.pantime >= 0) {
				this.pancurt++;
				if (this.pancurt >= this.pantime) {
					placex = folx;
					placey = foly;
					this.pantime = -1;
				} else {
					placex = Math.round(this.easeOutCubic(this.pancurt, this.orx, folx, this.pantime));
					placey = Math.round(this.easeOutCubic(this.pancurt, this.ory, foly, this.pantime));
				}
				this.idealx = placex;
				this.idealy = placey;
			} else {
				this.lastfolofx = this.x - this.follow.x;
				this.lastfolofy = this.y - this.follow.y;
				if (this.fastjump) {
					placex = folx;
					placey = foly;
					this.idealx = folx;
					this.idealy = foly;
					jumped = !zooming && this.follow !== this.staticCam;
				} else {
					const lastx = this.idealx;
					const lasty = this.idealy;
					this.idealx = clamp(lastx, folx - foledgew, folx + foledgew);
					this.idealy = clamp(lasty, foly - foledgeh, foly + foledgeh);
					if (zooming || this.follow === this.staticCam) {
						placex = this.idealx;
						placey = this.idealy;
					} else {
						following = true;
						const move = this.followMove(this.idealx - lastx, this.idealy - lasty);
						movex = move.x;
						movey = move.y;
					}
				}
			}
		}

		if (following) {
			this.xspd = movex;
			this.yspd = movey;
		}

		this.fastjump = 0;

		if (following) {
			this.moveThroughObjectsTopd(this.xspd, this.yspd, 0, oCamBox);
			this.pushedOutOfCamBoxes();
		} else {
			// directed: exactly where it says, on whole pixels, from a start with nothing carried
			this.rx = 0;
			this.ry = 0;
			this.catchup = 0;
			if (placex !== null) {
				this.x = Math.round(placex);
				this.y = Math.round(placey);
			}
			if (jumped) this.pushedOutOfCamBoxes();
		}

		this.scrox = Math.floor(this.x - this.cx);
		this.scroy = Math.floor(this.y - this.cy);
	}

	// How far the camera moves this frame, along the tether, the line from where it is to the follow
	// spot. Its speed is what the follow spot itself moved, copied at once so following never lags
	// and stops the moment the person does, plus the catching up on any tether left beyond that, as
	// at the end of a box's hold. The catching up grows a little each frame while there is tether
	// left to cover, and shrinks by the same little when it must slow, heading for no more than the
	// speed from which braking by a fixed amount each frame still stops it on the spot, and never
	// more than the tether left or the room under the fastest allowed. The move is never longer than
	// the tether, so the camera cannot pass the spot. The box the move meets is the move's concern.
	followMove(followx, followy) {
		const tetherx = this.idealx - (this.x + this.rx);
		const tethery = this.idealy - (this.y + this.ry);
		const tether = Math.hypot(tetherx, tethery);
		const follow = Math.hypot(followx, followy);

		const left = Math.max(0, tether - follow);
		const room = Math.max(0, CAM_MAX_SPEED - follow);
		const stoppable = Math.sqrt(2 * CAM_BRAKE * left + CAM_BRAKE * CAM_BRAKE / 4) - CAM_BRAKE / 2;
		const want = Math.min(room, left, stoppable);
		this.catchup = want > this.catchup
			? Math.min(want, this.catchup + CAM_ACCEL)
			: Math.max(want, this.catchup - CAM_BRAKE);

		const reach = Math.min(follow + this.catchup, tether);
		const scale = tether > 0 ? reach / tether : 0;
		return { x: tetherx * scale, y: tethery * scale };
	}

	// Pushes the camera out of any camera boxes it landed inside, resolving one overlapping box
	// at a time along its shortest single axis so tight corridors and corners never kick it off
	// screen or bounce it into an opposite wall.
	pushedOutOfCamBoxes() {
		const ox = this.x;
		const oy = this.y;
		for (let pass = 0; pass < CAM_PUSH_OUT_PASSES; pass++) {
			const box = this.instancePlace(this.x, this.y, oCamBox);
			if (box === null) break;

			// inclusive pixel bounds need one pixel past the box edge to clear it
			const pushLeft = (box.bbox_left - 1) - this.bbox_right;
			const pushRight = (box.bbox_right + 1) - this.bbox_left;
			const pushUp = (box.bbox_top - 1) - this.bbox_bottom;
			const pushDown = (box.bbox_bottom + 1) - this.bbox_top;

			const dx = Math.abs(pushLeft) < Math.abs(pushRight) ? pushLeft : pushRight;
			const dy = Math.abs(pushUp) < Math.abs(pushDown) ? pushUp : pushDown;

			if (Math.abs(dx) <= Math.abs(dy)) this.x += dx;
			else this.y += dy;
		}
		if (this.x !== ox || this.y !== oy) {
			Debug.line(ox, oy, this.x, this.y, CAM_PUSH_OUT_COLOR);
			this.rx = 0;
			this.ry = 0;
			this.catchup = 0;
		}
	}

	// starts fast and settles into the end value
	easeOutCubic(elapsed, startv, endv, total) {
		let t = elapsed / total - 1;
		t = t * t * t + 1;
		return startv + (endv - startv) * t;
	}
}

// Keeps the camera out. Never drawn. Endlessly tall top down, like solid objects, so a camera at
// ground height never passes over it.
class oCamBox extends oBaseObject {
	constructor() {
		super();
		this.visible = false;
		this.ht = BIGGEST_INT;
	}
}

// A trigger area that pans the camera onto itself, zooming to fit, and back to the player on leaving.
class oCamOnMe extends oTrigScript {
	constructor() {
		super();
		this.group = null;
		this.only_inside = 1;
		this.andzoom = 1;
		this.padding = 0;
	}

	on_trigger() {
		game.cam.lockToStatic(this.x, this.y, CAM_ON_ME_PAN_TIME);
		if (this.andzoom) {
			let w = this.bbox_right - this.bbox_left + this.padding;
			let h = this.bbox_bottom - this.bbox_top + this.padding;
			// rounds the size to the view's shape
			w = w - ((w + 16) % 16);
			h = h - ((h + 9) % 9);
			const maxr = Math.min(game.cam.curw / w, game.cam.curh / h);
			game.cam.switchZoom(maxr, CAM_ON_ME_PAN_TIME);
		}
	}

	off_trigger() {
		game.cam.pan("main", CAM_ON_ME_BACK_TIME);
		game.cam.switchZoom(1, CAM_ON_ME_BACK_TIME);
	}
}
