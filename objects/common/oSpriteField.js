// A field of drifting, twinkling sprites scattered over the stretched box it is placed as: water
// sparkles, snow and the like. Each sprite plays its frames at its own speed, and in a looping
// field the whole field slides with the camera, nearer sprites faster, and wraps round.

// Sprites per square pixel of the field, until the room says otherwise.
const SPRITE_FIELD_PER_SQP = 0.005;
// The sprite each piece shows, and the colour until the field takes the colour the room gave it.
const SPRITE_FIELD_DEFAULT_SPRITE = "star1";
const SPRITE_FIELD_DEFAULT_COLOR = "#ffffff";
// Each piece's twinkle speed is picked between these.
const SPRITE_FIELD_TWINKLE_MIN = 0.005;
const SPRITE_FIELD_TWINKLE_MAX = 0.02;
// A piece's depth is the least plus up to the range, deeper ones drift and slide faster.
const SPRITE_FIELD_DEPTH_MIN = 1;
const SPRITE_FIELD_DEPTH_VAR = 0;
// A piece's brightness swings between the base and the base plus the swing.
const SPRITE_FIELD_BRIGHTNESS_BASE = 0.4;
const SPRITE_FIELD_BRIGHTNESS_SWING = 0.6;
// The sprites play their frames at their own speed divided by this, once per update.
const SPRITE_FIELD_ANIM_DIVISOR = 60;

// Brings a number round into the range from nothing up to the size, whichever side it went past.
function spriteFieldWrap(v, size) {
	return size > 0 ? ((v % size) + size) % size : 0;
}

class oSpriteField extends oBaseObject {
	constructor() {
		super();
		this.starfield = [];
		this.st_per_sqp = SPRITE_FIELD_PER_SQP;
		this.star_sprite = SPRITE_FIELD_DEFAULT_SPRITE;
		this.velox = 0;
		this.veloy = 0;

		this.st_color = SPRITE_FIELD_DEFAULT_COLOR;
		// the sprite's frame count and play speed, read once it is set up
		this.starSprFrames = 1;
		this.starSprSpeed = 0;

		this.field_loop = 0;
		this.depth_min = SPRITE_FIELD_DEPTH_MIN;
		this.depth_var = SPRITE_FIELD_DEPTH_VAR;
	}

	// Takes the field's size from its stretched picture, the colour the room gave it, and scatters
	// the pieces.
	init() {
		super.init();
		const rec = Sprites.get(this.star_sprite);
		this.starSprFrames = rec ? Math.max(1, rec.frameCount) : 1;
		this.starSprSpeed = rec ? rec.imageSpeed : 0;
		this.st_color = this.col;

		const fw = this.sprite_width;
		const fh = this.sprite_height;
		const count = this.st_per_sqp * fw * fh;
		for (let i = 0; i < count; i++) {
			this.starfield.push({
				x: rng.irandom(Math.floor(fw)),
				y: rng.irandom(Math.floor(fh)),
				fr: rng.random(this.starSprFrames),
				arot: rng.random(2 * Math.PI),
				tw_speed: rng.randomRange(SPRITE_FIELD_TWINKLE_MIN, SPRITE_FIELD_TWINKLE_MAX),
				depth: this.depth_min + rng.random(this.depth_var)
			});
		}
	}

	// Twinkles each piece, drifts it by the field's drift times its depth, wrapping round the
	// field, and moves its frames on.
	update() {
		const fw = this.sprite_width;
		const fh = this.sprite_height;
		for (const star of this.starfield) {
			star.arot = (star.arot + star.tw_speed) % (2 * Math.PI);
			star.x = spriteFieldWrap(star.x + this.velox * star.depth, fw);
			star.y = spriteFieldWrap(star.y + this.veloy * star.depth, fh);
			star.fr = spriteFieldWrap(star.fr + this.starSprSpeed / SPRITE_FIELD_ANIM_DIVISOR, this.starSprFrames);
		}
	}

	draw() {
		const fw = this.sprite_width;
		const fh = this.sprite_height;
		// the picture is drawn back from the spot by the draw offset
		const ox = this.x - this.exoffx;
		const oy = this.y - this.exoffy;
		const scrox = game.cam.scrox;
		const scroy = game.cam.scroy;

		for (const star of this.starfield) {
			let dx = star.x;
			let dy = star.y;
			if (this.field_loop) {
				dx = spriteFieldWrap(star.x - scrox * star.depth, fw);
				dy = spriteFieldWrap(star.y - scroy * star.depth, fh);
			}
			const br = SPRITE_FIELD_BRIGHTNESS_BASE
				+ SPRITE_FIELD_BRIGHTNESS_SWING * Math.abs(Math.sin(star.arot));
			Draw.spriteExt(this.star_sprite, star.fr, ox + dx, oy + dy, 1, 1, 0, this.st_color, br * this.alpha);
		}
	}
}
oSpriteField.defaultSprite = "sBlankGr";
