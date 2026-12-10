// A hidden spawner that keeps an area stocked. Every so often, while it is out of sight, it
// looks at how many of its first kind of object are in its area, and when there are fewer than
// its limit it makes one of its kinds at a random spot inside the area. Its room entry says what
// it makes. With nothing to make, it removes itself.

// How many updates it waits between looks, as a least and a random extra on top. The original
// timed this in milliseconds, one second and up to three more, which at the game's pace is these.
const OBJ_SPAWNER_WAIT_MIN = 60;
const OBJ_SPAWNER_WAIT_EXTRA = 180;

// How many of the first kind may be in its area before it stops adding, and how far past the
// edge of the view it must be to count as out of sight.
const OBJ_SPAWNER_MAX_AMOUNT = 2;
const OBJ_SPAWNER_OFFSCREEN_PADDING = 0;

class oObjSpawner extends oBaseObject {
	constructor() {
		super();
		this.visible = false;

		// what it makes, as names of kinds, and optionally the picture each kind gets, in the
		// same order; the room entry sets these
		this.spawn_objects = undefined;
		this.spawn_sprites = undefined;

		this.max_amt = OBJ_SPAWNER_MAX_AMOUNT;
		this.offscreen_padding = OBJ_SPAWNER_OFFSCREEN_PADDING;
		this.spawn_wait_min = OBJ_SPAWNER_WAIT_MIN;
		this.spawn_wait_extra = OBJ_SPAWNER_WAIT_EXTRA;

		// updates left before the next look, and the kinds as classes once resolved
		this.nextSpawn = 0;
		this.spawnClasses = [];
	}

	// With nothing to make it is no use, so it goes. Its first look is on its first update.
	init() {
		super.init();
		if (!Array.isArray(this.spawn_objects) || this.spawn_objects.length === 0) {
			this.destroy();
			return;
		}
		this.spawnClasses = this.spawn_objects.map((name) => objectType(name));
	}

	update() {
		if (this.nextSpawn > 0) this.nextSpawn--;
		if (this.nextSpawn > 0) return;
		if (game.cam.onScreen(this, this.offscreen_padding)) return;

		// only add when the area holds fewer than its limit, but the wait starts either way, so
		// it is not looking every update
		const here = [];
		this.instancePlaceList(this.x, this.y, this.spawnClasses[0], here, false);
		if (here.length < this.max_amt) this.spawn();

		this.nextSpawn = this.spawn_wait_min + Math.floor(rng.random(this.spawn_wait_extra));
	}

	// Makes one of its kinds, picked at random, at a random spot inside its area, in its own layer.
	spawn() {
		const pick = rng.irandom(this.spawnClasses.length - 1);
		const cfg = {
			x: rng.irandomRange(this.bbox_left, this.bbox_right),
			y: rng.irandomRange(this.bbox_top, this.bbox_bottom)
		};
		if (Array.isArray(this.spawn_sprites)) cfg.spi = this.spawn_sprites[pick];
		return game.createObject(this.spawnClasses[pick], cfg, this.mylayer);
	}
}
oObjSpawner.defaultSprite = "sBlankPr";
