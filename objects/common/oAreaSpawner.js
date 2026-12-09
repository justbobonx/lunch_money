// The area spawner and what it sends flying by. The spawner is a hidden timer that, every so
// often, sends one thing in from a side of the view to drift across it, and what it sends flies
// on by itself until it has crossed the view and left it again. The spawner has no settings of
// its own: its room entry sets what it sends and how, and with nothing set it does nothing.

// A hidden timer for an area: every so often it sends one object in from just past the left or
// right edge of the view, in the middle band of the view's height, heading across the view and
// drifting a little away from the height it started at. It only counts while its area is on,
// and it picks its first wait when the room sets everything up.
class oAreaSpawner extends oBaseObject {
	constructor() {
		super();
		this.visible = false;
		// what to send, and the picture it gets
		this.spawn_object = undefined;
		this.spawn_sprite = undefined;
		// how fast what is sent crosses the view, and how fast it drifts up or down, both away
		// from the side and the height it came in from
		this.spawn_xspd = undefined;
		this.spawn_yspd = undefined;
		// the wait between one and the next, in updates, picked between these two
		this.spawn_wait_min = undefined;
		this.spawn_wait_max = undefined;
		// how far above or below the view's middle the sent thing can start, as a share of the
		// view's height
		this.spawn_height_frac = undefined;
		// how far past the side edge of the view the sent thing starts
		this.spawn_edge_margin = undefined;
		this.nextSpawn = 0;
	}

	init() {
		super.init();
		if (this.spawn_object === undefined) return;
		this.nextSpawn = rng.irandomRange(this.spawn_wait_min, this.spawn_wait_max);
	}

	update() {
		if (this.spawn_object === undefined) return;
		if (--this.nextSpawn > 0) return;

		const cam = game.cam;
		const xside = rng.choose(-1, 1);
		const yside = rng.choose(-1, 1);
		const sx = cam.x + (cam.curw / 2 + this.spawn_edge_margin) * xside;
		const sy = cam.y + rng.irandom(Math.floor(cam.curh * this.spawn_height_frac)) * yside;

		game.createObject(this.spawn_object, {
			spi: this.spawn_sprite,
			x: sx,
			y: sy,
			xspd: -xside * this.spawn_xspd,
			yspd: -yside * this.spawn_yspd
		}, game.popupLayer);

		this.nextSpawn = rng.irandomRange(this.spawn_wait_min, this.spawn_wait_max);
	}
}
oAreaSpawner.defaultSprite = "sBlankGr";

// Something that drifts across the view, facing the way it goes, and is gone once it has come
// into view and then left it again. Its picture and speeds come from whoever sends it.
class oFlyBy extends oBgObject {
	constructor() {
		super();
		this.initMoveable();
		this.enteredscreen = 0;
	}

	update() {
		if (!this.enteredscreen && game.cam.onScreen(this)) this.enteredscreen = 1;

		this.x_sc = sign(this.xspd);

		this.moveIgnoringObjects(this.xspd, this.yspd, this.zspd);

		if (this.enteredscreen && !game.cam.onScreen(this)) this.destroy();
	}
}
