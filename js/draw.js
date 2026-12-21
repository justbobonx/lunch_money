// Everything that puts pixels on the screen: sprites with scale, turn, tint and fade,
// placed sprites, which room pictures and objects share, with their one draw and animation step,
// tiled sprites, rectangles, text in the game's own pixel fonts, and the whole frame,
// which draws every room layer in order with its scroll, parallax,
// looping, depth sorting, area backdrops and masks, then the overlay on top.
// The original drew every layer to its own surface and stretched it onto the screen.
// Here a layer only gets its own offscreen canvas when it has an effect that needs one,
// which in the original is a layer mask. Every other layer draws straight to the screen
// with the same stretch, which gives the same picture.

// The game view is the current room's own size, so a wider room shows more of itself at smaller
// pixels. Before the first room is up, the default room width stands in for it.

// Pixel perfect shows the canvas at the largest whole multiple of the room view that fits the
// window, with real pixels matching the screen's, and draws straight onto it. Otherwise it fills
// the window at the view's shape, and the canvas holds the largest whole multiple of the room view
// that fits the shown size, screen pixels included, stretched smoothly up onto the page, which is
// fastest and keeps every game pixel the same size. The room and its layers are laid out in room
// view pixels and scaled up by the multiple, and the overlay and screens on the overlay grid.
// a scale this close to a whole number counts as that number, so rounding noise in the window
// size does not move the smooth fit a whole multiple
const SCALE_SNAP = 0.001;

// Scanlines darken the bottom part of every game pixel row, like an old screen, over the room and
// the dialog popups but under the GUI layer and the overlay. Their color, how dark, and how much of each row they take.
const SCANLINE_COLOR = "#000000";
const SCANLINE_ALPHA = 0.4;
const SCANLINE_SHARE = 0.5;

// the overlay is laid out on this grid
const GUI_W = 640;
const GUI_H = 360;

// how far each step of shake strength moves the room, as a share of the screen width out of the
// overlay grid's width, so a shake looks the same size whatever the room view is
const SHAKE_PIXELS = 1;

// what the screen clears to with no room, or a room without a backdrop color; the original
// cleared to black under every room, never using the saved colors
const SCREEN_CLEAR_COLOR = "#000000";

// the blend color that leaves a picture as it is
const NO_TINT = "#ffffff";

// the dark the spotlight lays around its circle
const SPOTLIGHT_DARK_COLOR = "#000000";

// fonts read at start, each a json glyph table and a png beside it
const FONT_DIR = "sprites/fonts/";
const FONT_NAMES = ["ftSmall", "ftTiny", "ftTinyer", "ftArcade2", "ftConsole"];

// rooms ask for fonts that were never converted, those draw with this one instead
const FONT_FALLBACK = "ftSmall";

// the debug overlay of the original was on from the start, here it starts off, tab switches it
const DRAW_STATS_AT_START = false;

// Objects whose behavior is not ported yet get an outline and their name over their picture.
const SHOW_UNPORTED_MARKERS = true;
const UNPORTED_COLOR = "#ff00ff";
const UNPORTED_LABEL_COLOR = "#ffffff";
const UNPORTED_LABEL_FONT = "5px monospace";

// The one thing the player would act on gets an outline, yellow when it can be picked up and orange
// when it can only be acted on, its fade slowly pulsing.
const INVIEW_PICKUP_COLOR = "#ffee33";
const INVIEW_ACTON_COLOR = "#ff9933";
const INVIEW_ALPHA = 0.8;
const INVIEW_PULSE = 0.2;
// how quickly the pulse goes, in turns of the wave per second
const INVIEW_PULSE_SPEED = 2;

// How many layer pixels past the edge of what a layer shows a sprite's box may reach and still be
// drawn, so an outline, a position rounded to whole pixels or the part pixel of a stretch is never cut
const CULL_MARGIN = 4;

// sprites missing from the converted set are a faint box of their guessed size in their blend color
const MISSING_PICTURE_ALPHA = 0.35;

// colors of the debug overlay
const STATS_COLOR = "#ffffff";
const STATS_ALPHA = 0.8;
const STATS_ALPHA_OFF = 0.3;

// how far the debug text sits from the corner and how far apart its lines are, in overlay pixels
const STATS_X = 6;
const STATS_Y = -2;
const STATS_LINE = 10;

// With the debug overlay on, everything under the mouse is outlined and listed by the cursor.
// The label's font, its gap from the cursor and its backing, in overlay pixels,
// the fields shown when an object has them, and how long a shown value may run.
const INSPECT_FONT = "ftTiny";
const INSPECT_OFFSET_X = 8;
const INSPECT_OFFSET_Y = 8;
const INSPECT_PAD = 2;
const INSPECT_TEXT_COLOR = "#ffffff";
const INSPECT_BACK_COLOR = "#000000";
const INSPECT_BACK_ALPHA = 0.6;
const INSPECT_FIELDS = ["triggerScript", "trigOffScript", "lookScript", "enter_script", "winScript", "conRoom", "message"];
const INSPECT_VALUE_MAX = 40;

// The debug key help, in the middle of the overlay: its font, line spacing, padding and the gap
// between its columns in overlay pixels, its colors, and its backing's fade.
const HELP_FONT = "ftSmall";
const HELP_LINE = 10;
const HELP_PAD = 6;
const HELP_GAP = 12;
const HELP_TITLE_COLOR = "#ffee33";
const HELP_KEY_COLOR = "#aaccff";
const HELP_TEXT_COLOR = "#ffffff";
const HELP_ON_COLOR = "#66ff66";
const HELP_OFF_COLOR = "#ff6666";
const HELP_BACK_COLOR = "#000000";
const HELP_BACK_ALPHA = 0.75;

// ---------------------------------------------------------------- placed sprites

// A placed sprite: everything drawing needs to show one sprite asset somewhere, and nothing else.
// Layer pictures are bare ones of these. Every object starts as a copy of the defaults below, so
// objects and pictures share one set of drawing fields, and the one sprite draw and the one
// animation step in the drawing code serve both. It has no methods on purpose, so that copying its
// fields onto an object brings everything along. A field added here reaches every object.
// The names are the ones room files save, so a room's entry for a picture or object can be
// handed over as it is. Defaults stay plain numbers and text, never shared lists.
class lpSprite {
	constructor(cfg) {
		// the sprite asset, the frame showing, and the animation speed, one being the asset's own pace
		this.spi = null;
		this.ifr = 0;
		this.spd = 1;
		// called with the sprite whenever its animation reaches the end its play type watches for
		this.onAnimEnd = null;
		// which way a ping pong sprite is going, one forward and minus one back
		this.animdir = 1;
		// the play type this placed sprite plays by when it is not its sprite's; none means its
		// sprite's, whichever sprite it is set to, so changing the sprite changes how it plays,
		// while one that was set stays through every change of sprite
		this.play_type = null;

		// where it is, and how far back from there the picture is drawn, so a footprint can sit
		// apart from its picture
		this.x = 0;
		this.y = 0;
		this.exoffx = 0;
		this.exoffy = 0;

		// stretch, turn counterclockwise in degrees, blend color and opacity
		this.x_sc = 1;
		this.y_sc = 1;
		this.ang = 0;
		this.col = NO_TINT;
		this.alpha = 1;

		// repeated instead of stretched, one way or both, and sliding with the camera to look endless
		this.tiledx = 0;
		this.tiledy = 0;
		this.tile_loop = 0;

		// worked out from the asset each time it is set: odd sizes, and the tiling layout
		this.xodd = 0;
		this.yodd = 0;
		this.tiled = 0;
		this.t_w = 0;
		this.t_h = 0;
		this.t_stx = 0;
		this.t_sty = 0;
		this.t_spw = 0;
		this.t_sph = 0;
		this.t_flipx = 1;
		this.t_flipy = 1;

		// shown in play, and switched off by itself or with its group
		this.visible = true;
		this.disabled = 0;

		// its name in the room, the layer it sits in, and whether it is gone
		this.name = undefined;
		this.mylayer = null;
		this.destroyed = false;

		if (cfg) {
			Object.assign(this, cfg);
			Draw.setSprite(this, this.spi);
		}
	}
}

// The defaults every object copies onto itself first thing.
const LP_SPRITE_DEFAULTS = new lpSprite();

// What a room file saves for everything it places. A missing one takes the default.
const LP_SAVED_FIELDS = ["spi", "ifr", "spd", "play_type", "x", "y", "exoffx", "exoffy", "x_sc", "y_sc", "ang", "col", "alpha",
	"tiledx", "tiledy", "tile_loop"];

// decimal places shown for the camera zoom and view size in the debug overlay
const OVERLAY_DECIMALS = 2;

const Draw = {
	// where drawing goes now: the page canvas, or a layer's own canvas while one draws
	ctx: null,
	// the debug switches, the debug keys set them from what was kept at start
	pixelPerfect: false,
	// how many times larger the canvas zoom shows the game frame, set by its debug keys
	debugZoom: 1,
	// the copy of the finished frame the canvas zoom magnifies from, kept between frames
	debugZoomSurf: null,
	// how far the middle of the part the canvas zoom magnifies is moved from the frame's middle, in
	// room view pixels
	debugPanX: 0,
	debugPanY: 0,
	scanlines: false,
	// one game pixel row of scanline, made for the current scale
	scanPattern: null,
	// the stretch from layer pixels to canvas pixels, set per layer
	base: { sx: 1, sy: 1, ox: 0, oy: 0 },
	// screen pixels per display pixel on the page canvas, and the one in use for the current target,
	// which is one while drawing into a layer's own canvas
	screenScale: 1,
	// final shown size on the page in real screen pixels
	pageW: 0,
	pageH: 0,
	targetScale: 1,
	// the room view width the canvas was last fitted for, so a room of another width refits it
	fittedViewW: 0,
	// set while drawing a parallax layer, whose scroll and positions are not snapped to whole
	// layer pixels, so it slides by screen pixels instead of hopping by game pixels
	subpixel: false,
	// how many updates the frame being drawn covers, so decor animation keeps update pace
	frameSteps: 1,
	// the scroll of the layer being drawn, taken off every room position
	curdrawoffx: 0,
	curdrawoffy: 0,
	// draw state, as the original kept it between calls
	color: "#ffffff",
	alpha: 1,
	font: FONT_FALLBACK,
	halign: "left",
	valign: "top",

	fonts: {},
	tintCache: {},
	// repeating fills for tiled sprites, by sprite name, each kept with the picture and frame list it
	// was made from, so new art for that sprite throws all of them away
	patternCache: {},
	toldMissingFont: {},

	// zoom of the last frame, a change rebuilds the layer canvases
	curroomzoom: 0,
	// the spotlight's offscreen canvas, kept between frames
	spotlightSurf: null,
	totSpriteCnt: 0,
	totSpriteDrwn: 0,
	// how many of this frame's sprites were not hidden, drawn or left out for being wholly out of view
	totSpriteShown: 0,
	// smoothed frames per second for the overlay
	fpsHist: 0,
	lastFrameTime: 0,
	// what the mouse was over in the last frame, top first, for the debug overlay
	inspectHits: [],
	inspectAreas: [],

	// The current room's view in room pixels, the default room width before the first room is up.
	viewW() {
		return game.curroom ? game.curroom.wd : DEFAULT_ROOM_W;
	},

	viewH() {
		return game.curroom ? game.curroom.ht : DEFAULT_ROOM_W * 9 / 16;
	},

	// Sizes the page canvas to the window and points drawing at it. The canvas always holds a whole
	// multiple of the room view, so game pixels stay square inside it. Pixel perfect shows it at the
	// largest whole multiple that fits, with real pixels matching the screen's. Otherwise the browser
	// stretches it smoothly to fill the window at the view's shape, which costs nothing here, and the
	// multiple drawn is the largest that fits the shown size.
	// Resizing a canvas forgets its settings, so smoothing is set again, and the scanline row is
	// made again for the new scale.
	fitCanvas(canvas, winW, winH, pixelRatio) {
		const viewW = this.viewW();
		const viewH = this.viewH();
		const room = Math.min(winW / viewW, winH / viewH);
		const fit = this.pixelPerfect ? Math.max(1, Math.floor(room)) : room;
		let scale = this.pixelPerfect ? Math.round(fit * pixelRatio) : Math.floor(fit * pixelRatio + SCALE_SNAP);
		scale = Math.max(1, scale);
		canvas.style.width = (viewW * fit) + "px";
		canvas.style.height = (viewH * fit) + "px";
		canvas.style.position = "absolute";
		canvas.style.left = "50%";
		canvas.style.top = "50%";
		canvas.style.transform = "translate(-50%, -50%)";
		canvas.style.imageRendering = this.pixelPerfect ? "pixelated" : "auto";
		canvas.width = viewW * scale;
		canvas.height = viewH * scale;
		this.ctx = canvas.getContext("2d");
		this.ctx.imageSmoothingEnabled = false;
		this.screenScale = scale;
		this.targetScale = scale;
		this.pageW = this.pixelPerfect ? viewW * scale : Math.max(1, Math.round(viewW * fit * pixelRatio));
		this.pageH = this.pixelPerfect ? viewH * scale : Math.max(1, Math.round(viewH * fit * pixelRatio));
		this.fittedViewW = viewW;
		this.scanPattern = null;
	},

	// Everything here is drawn straight onto the page, so there is nothing left to put on it once
	// the frame's last panel is drawn.
	finishFrame() {
	},

	// The loading screen, laid out on the overlay grid, which the canvas may not match a whole
	// number of times, with the bar filled to the share of files that have arrived. Kept apart from
	// the game's own draw state.
	loading(share) {
		const ctx = this.ctx;
		ctx.save();
		const guiScale = this.screenScale * this.viewW() / GUI_W;
		ctx.setTransform(guiScale, 0, 0, guiScale, 0, 0);
		ctx.globalAlpha = 1;
		ctx.fillStyle = LOADING_BG_COLOR;
		ctx.fillRect(0, 0, GUI_W, GUI_H);

		const barx = Math.floor((GUI_W - LOADING_BAR_W) / 2);
		const bary = Math.floor((GUI_H - LOADING_BAR_H) / 2);
		ctx.fillStyle = LOADING_TEXT_COLOR;
		ctx.font = LOADING_FONT;
		ctx.textAlign = "center";
		ctx.textBaseline = "bottom";
		ctx.fillText(LOADING_TEXT, GUI_W / 2, bary - LOADING_TEXT_GAP);

		ctx.fillStyle = LOADING_BAR_BACK_COLOR;
		ctx.fillRect(barx, bary, LOADING_BAR_W, LOADING_BAR_H);
		ctx.fillStyle = LOADING_BAR_COLOR;
		ctx.fillRect(barx, bary, Math.round(LOADING_BAR_W * share), LOADING_BAR_H);
		ctx.restore();
	},

	// Reads the font tables and pictures. A font that will not load is left out and falls back.
	async loadFonts(readJson, loadImage) {
		this.fonts = {};
		await Promise.all(FONT_NAMES.map(async (name) => {
			try {
				const f = await readJson(FONT_DIR + name + ".json");
				const image = await loadImage(FONT_DIR + f.image_file);
				this.fonts[name] = { name: name, image: image, lineHeight: f.line_height, glyphs: f.glyphs };
			} catch (e) {
				console.warn("font would not load: " + name, e);
			}
		}));
	},

	// A canvas of a size, in the page or in a worker, or none where neither exists.
	makeCanvas(w, h) {
		if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
		if (typeof document !== "undefined") {
			const c = document.createElement("canvas");
			c.width = w;
			c.height = h;
			return c;
		}
		return null;
	},

	// A part of a picture multiplied by a blend color, made once and kept.
	// White needs no copy, so it gives null, and so does a place with no canvas to make one on.
	tinted(key, image, sx, sy, w, h, color) {
		if (!color || color.toLowerCase() === NO_TINT || !image) return null;
		const ck = key + "|" + color;
		const c = this.tintCache[ck];
		if (c && c.source === image) return c.canvas;
		const canvas = this.makeCanvas(w, h);
		if (!canvas) return null;
		const g = canvas.getContext("2d");
		g.drawImage(image, sx, sy, w, h, 0, 0, w, h);
		g.globalCompositeOperation = "multiply";
		g.fillStyle = color;
		g.fillRect(0, 0, w, h);
		// multiplying paints the see through pixels too, so put the original shape back
		g.globalCompositeOperation = "destination-in";
		g.drawImage(image, sx, sy, w, h, 0, 0, w, h);
		this.tintCache[ck] = { source: image, canvas: canvas };
		return canvas;
	},

	// starts every drawing call from the current layer's stretch
	resetTransform() {
		const b = this.base;
		const k = this.targetScale;
		this.ctx.setTransform(b.sx * k, 0, 0, b.sy * k, b.ox * k, b.oy * k);
	},

	// ------------------------------------------------------------ sprites

	// The engine's sprite draw: a frame placed by its origin at a spot in the current target,
	// stretched, turned counterclockwise in degrees, multiplied by a color and faded.
	// Frame numbers wrap around the frame count both ways.
	// Given an outline color it draws only the frame's shape in that solid color, one pixel out on
	// every side, for drawing under the frame itself.
	spriteRaw(name, subimg, x, y, xscale, yscale, rot, col, alpha, outline) {
		const rec = Sprites.peek(name);
		if (!rec) return;
		const n = rec.frames ? rec.frames.length : 1;
		let fi = Math.floor(subimg) % n;
		if (fi < 0) fi += n;
		const ctx = this.ctx;
		this.resetTransform();
		ctx.globalAlpha = alpha;
		ctx.translate(x, y);
		if (rot !== 0) ctx.rotate(-degToRad(rot));
		ctx.scale(xscale, yscale);
		if (rec.image && rec.frames) {
			const f = rec.frames[fi];
			if (outline) {
				const ok = rec.name + "|" + fi + "|outline|" + outline;
				let oc = this.tintCache[ok];
				if (!oc || oc.source !== rec.image) {
					const canvas = this.makeCanvas(f[2], f[3]);
					if (canvas) {
						const g = canvas.getContext("2d");
						g.drawImage(rec.image, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
						g.globalCompositeOperation = "source-in";
						g.fillStyle = outline;
						g.fillRect(0, 0, f[2], f[3]);
						oc = this.tintCache[ok] = { source: rec.image, canvas: canvas };
					}
				}
				if (oc) {
					// one screen pixel out whatever the stretch
					const px = 1 / Math.abs(xscale || 1);
					const py = 1 / Math.abs(yscale || 1);
					ctx.drawImage(oc.canvas, -rec.ox - px, -rec.oy);
					ctx.drawImage(oc.canvas, -rec.ox + px, -rec.oy);
					ctx.drawImage(oc.canvas, -rec.ox, -rec.oy - py);
					ctx.drawImage(oc.canvas, -rec.ox, -rec.oy + py);
				}
				ctx.globalAlpha = 1;
				return;
			}
			const tint = this.tinted(rec.name + "|" + fi, rec.image, f[0], f[1], f[2], f[3], col);
			if (tint) ctx.drawImage(tint, -rec.ox, -rec.oy);
			else ctx.drawImage(rec.image, f[0], f[1], f[2], f[3], -rec.ox, -rec.oy, f[2], f[3]);
		} else if (rec.guessed) {
			ctx.globalAlpha = alpha * MISSING_PICTURE_ALPHA;
			ctx.fillStyle = col;
			ctx.fillRect(-rec.ox, -rec.oy, rec.w, rec.h);
		}
		ctx.globalAlpha = 1;
	},

	// The pulsing outline on the one thing the player would act on, drawn under its picture, at a
	// screen position. Nothing is drawn for anything else, or while it is carried.
	inViewRaw(s, name, subimg, x, y, xscale, yscale, rot) {
		if (!s.inview || s.carriedBy) return;
		const pulse = INVIEW_ALPHA + Math.sin(game.frames / GAME_FPS * INVIEW_PULSE_SPEED * Math.PI * 2) * INVIEW_PULSE;
		this.spriteRaw(name, subimg, x, y, xscale, yscale, rot, NO_TINT, s.alpha * pulse,
			s.pickupable ? INVIEW_PICKUP_COLOR : INVIEW_ACTON_COLOR);
	},

	// The same outline at a room position, for things that draw their own picture, placed the way
	// the picture is so the two line up.
	inViewExt(s, name, subimg, x, y, xscale, yscale, rot) {
		this.inViewRaw(s, name, subimg, Math.floor(x) - Math.floor(this.curdrawoffx), Math.floor(y) - Math.floor(this.curdrawoffy),
			xscale, yscale, rot);
	},

	// The room position versions take the layer scroll off, both rounded down, as the original did.
	spriteExt(name, subimg, x, y, xscale, yscale, rot, col, alpha) {
		this.spriteRaw(name, subimg, Math.floor(x) - Math.floor(this.curdrawoffx), Math.floor(y) - Math.floor(this.curdrawoffy),
			xscale, yscale, rot, col, alpha);
	},

	// Guess: the plain sprite draw takes the current draw color and fade, the aim dots rely on that.
	sprite(name, subimg, x, y) {
		this.spriteRaw(name, subimg, Math.floor(x) - Math.floor(this.curdrawoffx), Math.floor(y) - Math.floor(this.curdrawoffy),
			1, 1, 0, this.color, this.alpha);
	},

	// part of one frame, measured from its top left corner, without an origin or a turn
	spritePartExt(name, subimg, left, top, width, height, x, y, xscale, yscale, col, alpha) {
		const rec = Sprites.peek(name);
		if (!rec || !rec.image || !rec.frames) return;
		const n = rec.frames.length;
		let fi = Math.floor(subimg) % n;
		if (fi < 0) fi += n;
		const f = rec.frames[fi];
		const w = Math.min(width, f[2] - left);
		const h = Math.min(height, f[3] - top);
		if (w <= 0 || h <= 0) return;
		const ctx = this.ctx;
		this.resetTransform();
		ctx.globalAlpha = alpha;
		ctx.translate(Math.floor(x) - Math.floor(this.curdrawoffx), Math.floor(y) - Math.floor(this.curdrawoffy));
		ctx.scale(xscale, yscale);
		const tint = this.tinted(rec.name + "|" + fi, rec.image, f[0], f[1], f[2], f[3], col);
		if (tint) ctx.drawImage(tint, left, top, w, h, 0, 0, w, h);
		else ctx.drawImage(rec.image, f[0] + left, f[1] + top, w, h, 0, 0, w, h);
		ctx.globalAlpha = 1;
	},

	// one frame stretched to a size, ignoring its origin, in the current draw color and fade
	spriteStretched(name, subimg, x, y, width, height) {
		const rec = Sprites.peek(name);
		if (!rec) return;
		const sx = width / rec.w;
		const sy = height / rec.h;
		this.spriteRaw(name, subimg, Math.floor(x) - Math.floor(this.curdrawoffx) + rec.ox * sx,
			Math.floor(y) - Math.floor(this.curdrawoffy) + rec.oy * sy, sx, sy, 0, this.color, this.alpha);
	},

	// The one draw for placed sprites, layer pictures and objects alike: the sprite at its spot less
	// its draw offset, taking off the layer scroll. Tiled ones repeat the frame one way or both
	// instead of stretching it, keeping the stretch the other way. Looping tiles slide with the
	// camera scroll so they look endless. Nothing is drawn without a sprite.
	// On a parallax layer nothing is snapped, the canvas puts it on the nearest screen pixel.
	lpSprite(s) {
		if (!s.spi) return;
		const snap = this.subpixel ? (v) => v : Math.floor;
		const bx = snap(s.x) - snap(s.exoffx);
		const by = snap(s.y) - snap(s.exoffy);
		let xo = -this.curdrawoffx;
		let yo = -this.curdrawoffy;
		if (!s.tiled) {
			this.inViewRaw(s, s.spi, s.ifr, bx + snap(xo), by + snap(yo), s.x_sc, s.y_sc, s.ang);
			this.spriteRaw(s.spi, s.ifr, bx + snap(xo), by + snap(yo), s.x_sc, s.y_sc, s.ang, s.col, s.alpha);
			return;
		}
		const tx = s.tiledx;
		const ty = s.tiledy;
		if (s.tile_loop) {
			xo -= tx ? (game.cam.scrox % s.t_w) : 0;
			yo -= ty ? (game.cam.scroy % s.t_h) : 0;
		}
		const stx = tx ? s.t_stx : 0;
		const sty = ty ? s.t_sty : 0;
		const jinc = tx ? s.t_w : s.t_spw;
		const kinc = ty ? s.t_h : s.t_sph;
		// a zero step would never finish
		if (!(jinc > 0) || !(kinc > 0)) return;
		const flipx = tx ? s.t_flipx : s.x_sc;
		const flipy = ty ? s.t_flipy : s.y_sc;
		// Every copy sits a whole step from the first, so snapping the first places them all.
		this.spriteGrid(s.spi, s.ifr, bx + snap(xo - stx), by + snap(yo - sty), Math.ceil(s.t_spw / jinc), Math.ceil(s.t_sph / kinc),
			jinc, kinc, flipx, flipy, s.ang, s.col, s.alpha);
	},

	// Whether a placed sprite, drawn by the one sprite draw, lies wholly outside a view given in
	// layer pixels, so drawing it can be skipped. Its box is worked out as the draw places it: the
	// rounded spot less its draw offset, the frame stretched with flips about its origin, and for a
	// tiled one every copy from the first to the last. A turned one is held in the circle around its
	// origin that any turn stays inside. A height lifts the box both ways. Looping tiles slide with
	// the camera and are never skipped, nor is anything whose sprite is not known yet.
	offView(s, view) {
		if (!s.spi || s.tile_loop) return false;
		const rec = Sprites.peek(s.spi);
		if (!rec) return false;
		let stepx = 0;
		let stepy = 0;
		let across = 1;
		let down = 1;
		let stx = 0;
		let sty = 0;
		let xs = s.x_sc;
		let ys = s.y_sc;
		if (s.tiled) {
			stx = s.tiledx ? s.t_stx : 0;
			sty = s.tiledy ? s.t_sty : 0;
			stepx = s.tiledx ? s.t_w : s.t_spw;
			stepy = s.tiledy ? s.t_h : s.t_sph;
			// a zero step is never drawn
			if (!(stepx > 0) || !(stepy > 0)) return false;
			across = Math.ceil(s.t_spw / stepx);
			down = Math.ceil(s.t_sph / stepy);
			if (s.tiledx) xs = s.t_flipx;
			if (s.tiledy) ys = s.t_flipy;
		}
		const startx = Math.floor(s.x) - Math.floor(s.exoffx) + Math.floor(-this.curdrawoffx - stx);
		const starty = Math.floor(s.y) - Math.floor(s.exoffy) + Math.floor(-this.curdrawoffy - sty);
		const lift = Math.abs(s.z || 0);
		let left;
		let right;
		let top;
		let bottom;
		if (s.ang !== 0) {
			const reach = Math.hypot(rec.w * Math.abs(xs), rec.h * Math.abs(ys));
			left = -reach;
			right = reach;
			top = -reach;
			bottom = reach;
		} else {
			left = Math.min(-rec.ox * xs, (rec.w - rec.ox) * xs);
			right = Math.max(-rec.ox * xs, (rec.w - rec.ox) * xs);
			top = Math.min(-rec.oy * ys, (rec.h - rec.oy) * ys);
			bottom = Math.max(-rec.oy * ys, (rec.h - rec.oy) * ys);
		}
		return startx + (across - 1) * stepx + right < view.l - CULL_MARGIN || startx + left > view.r + CULL_MARGIN
			|| starty + (down - 1) * stepy + bottom + lift < view.t - CULL_MARGIN || starty + top - lift > view.b + CULL_MARGIN;
	},

	// A grid of copies of one frame, across and down by the steps, each placed, stretched, turned,
	// tinted and faded exactly as the one sprite draw would place it, the first at the spot given.
	// Copies across are drawn before copies down, as one by one drawing did. When there is more
	// than one copy and nothing is turned, the whole grid is one fill with a repeating pattern of
	// the frame, made once and kept, which gives the same pixels for a fraction of the work.
	// Anything the pattern cannot match, such as a turn or copies that overlap, is drawn one by one.
	spriteGrid(name, subimg, x, y, across, down, stepx, stepy, xscale, yscale, rot, col, alpha) {
		if (!(across > 0) || !(down > 0)) return;
		const rec = Sprites.peek(name);
		const fill = across * down > 1 && rot % 360 === 0 && rec && rec.image && rec.frames
			? this.gridPattern(rec, subimg, across, down, stepx, stepy, xscale, yscale, col) : null;
		if (fill === null) {
			for (let j = 0; j < across; j++) {
				for (let k = 0; k < down; k++) this.spriteRaw(name, subimg, x + j * stepx, y + k * stepy, xscale, yscale, rot, col, alpha);
			}
			return;
		}
		// The pattern's cells line up with the copies once the frame's origin is taken off, as the
		// one sprite draw takes it off. Flipped, the copies run back from the first one.
		const ctx = this.ctx;
		this.resetTransform();
		ctx.translate(x, y);
		ctx.scale(xscale, yscale);
		ctx.translate(-rec.ox, -rec.oy);
		const place = ctx.getTransform();
		const left = xscale < 0 ? -(across - 1) * fill.w : 0;
		const top = yscale < 0 ? -(down - 1) * fill.h : 0;
		const right = left + (across - 1) * fill.w + fill.fw;
		const bottom = top + (down - 1) * fill.h + fill.fh;
		// A picture's edges fall on whole canvas pixels however it is stretched, while a fill's
		// edges blend where they fall part way into a pixel. So the fill is laid in canvas pixels,
		// its edges rounded as a picture's are, with the pattern carrying the placing instead.
		const ax = place.a * left + place.e;
		const bx = place.a * right + place.e;
		const ay = place.d * top + place.f;
		const by = place.d * bottom + place.f;
		const x0 = this.pixelEdge(Math.min(ax, bx));
		const y0 = this.pixelEdge(Math.min(ay, by));
		fill.pattern.setTransform(place);
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalAlpha = alpha;
		ctx.fillStyle = fill.pattern;
		ctx.fillRect(x0, y0, this.pixelEdge(Math.max(ax, bx)) - x0, this.pixelEdge(Math.max(ay, by)) - y0);
		ctx.globalAlpha = 1;
	},

	// The canvas pixel line a picture's edge settles on: a pixel is covered when its middle is
	// inside the picture, so an edge moves to the next line once it is past half a pixel.
	pixelEdge(at) {
		return Math.ceil(at - 0.5);
	},

	// The repeating pattern for a grid of one frame, or null when a pattern would not give the
	// same pixels: a way with more than one copy has to step by whole pixels at its own size, and
	// by no less than the frame, so copies never overlap, and a way with one copy has to be
	// stretched by a whole number, as a part stretch samples its pixels a little differently in a
	// pattern than in a single picture. The cell is one step each way with the
	// frame, tinted, in its corner and the rest of the step left clear; a way with one copy takes
	// the frame's own size. Kept by frame, tint and cell size, and made again for new art.
	gridPattern(rec, subimg, across, down, stepx, stepy, xscale, yscale, col) {
		const n = rec.frames.length;
		let fi = Math.floor(subimg) % n;
		if (fi < 0) fi += n;
		const f = rec.frames[fi];
		const fits = (count, step, scale, size) => (count === 1 ? Number.isInteger(scale)
			: Math.abs(scale) === 1 && Number.isInteger(step) && step >= size);
		if (!fits(across, stepx, xscale, f[2]) || !fits(down, stepy, yscale, f[3])) return null;
		const w = across > 1 ? stepx : f[2];
		const h = down > 1 ? stepy : f[3];

		let kept = this.patternCache[rec.name];
		if (!kept || kept.source !== rec.image || kept.frames !== rec.frames) {
			kept = this.patternCache[rec.name] = { source: rec.image, frames: rec.frames, fills: {} };
		}
		const key = fi + "|" + (col || NO_TINT).toLowerCase() + "|" + w + "|" + h;
		const had = kept.fills[key];
		if (had) return had;
		const cell = this.makeCanvas(w, h);
		if (!cell) return null;
		const g = cell.getContext("2d");
		const tint = this.tinted(rec.name + "|" + fi, rec.image, f[0], f[1], f[2], f[3], col);
		if (tint) g.drawImage(tint, 0, 0);
		else g.drawImage(rec.image, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
		const pattern = this.ctx.createPattern(cell, "repeat");
		if (!pattern) return null;
		const made = { pattern: pattern, w: w, h: h, fw: f[2], fh: f[3] };
		kept.fills[key] = made;
		return made;
	},

	// Moves a placed sprite's animation on by a number of updates, at the asset's own pace times its
	// speed and by its asset's play type, and calls its end of animation function when that reports
	// the type's end. The world moves objects on by one each update; the frame drawing moves decor
	// pictures on by the updates the frame covers, right after drawing each.
	animate(s, steps) {
		if (!s.spi) return;
		if (advanceAnimation(s, Sprites.get(s.spi), steps) && s.onAnimEnd !== null) s.onAnimEnd(s);
	},

	// Sets a placed sprite's asset and works out what drawing needs from it: odd sizes for flipped
	// drawing, and for tiled ones the tile size, flips and where tiling starts so the stretched area
	// is covered from the origin out. These are worked out here once, not as it draws, so a later
	// change of stretch only shows once the asset is set again. A placed sprite that plays as the
	// state type also starts stopped: whatever speed it had, even one a room saved, is put to
	// nothing, and code that gives it a speed afterwards plays it. One set to play some other way
	// keeps its speed, whatever its sprite's own type is.
	setSprite(s, name) {
		s.spi = name;
		const rec = Sprites.get(name);
		if (rec && effectivePlayType(s, rec) === PLAY_STATE) s.spd = 0;
		const tw = rec ? rec.w : 0;
		const th = rec ? rec.h : 0;
		s.xodd = (tw * Math.abs(s.x_sc)) % 2 !== 0;
		s.yodd = (th * Math.abs(s.y_sc)) % 2 !== 0;
		s.tiled = s.tiledx || s.tiledy;
		if (s.tiled) {
			s.t_flipx = sign(s.x_sc);
			s.t_flipy = sign(s.y_sc);
			const ofx = rec ? rec.ox : 0;
			const ofy = rec ? rec.oy : 0;
			s.t_stx = ofx * (Math.abs(s.x_sc) - 1) * s.t_flipx + (s.t_flipx < 0 ? (Math.abs(s.x_sc) - 1) * tw : 0);
			s.t_sty = ofy * (Math.abs(s.y_sc) - 1) * s.t_flipy + (s.t_flipy < 0 ? (Math.abs(s.y_sc) - 1) * th : 0);
			s.t_spw = Math.abs(tw * s.x_sc);
			s.t_sph = Math.abs(th * s.y_sc);
		}
		s.t_w = tw;
		s.t_h = th;
	},

	// ------------------------------------------------------------ shapes

	// A box of any size built from a small sprite: its corners stay as they are, the single pixel
	// row and column through its middle stretch to fill the edges and the inside. In the draw
	// color and fade, at a room position. A box smaller than the sprite draws nothing.
	// Its edges first move to whole layer pixels, so a height that is not whole cannot leave a
	// gap between the middle and the bottom. The far corner takes whatever of the picture is left
	// after the near corner and the middle row or column, so an even-sized picture is used in full.
	bgSquare(fx, fy, fw, fh, sprite) {
		if (sprite === undefined) sprite = "sBgBlox";
		const rec = Sprites.peek(sprite);
		if (!rec) return;
		const sprw = rec.w;
		const sprh = rec.h;
		const x0 = Math.floor(fx);
		const y0 = Math.floor(fy);
		const x1 = Math.floor(fx + fw);
		const y1 = Math.floor(fy + fh);
		if (x1 - x0 < sprw || y1 - y0 < sprh) return;

		const cornw = Math.floor(sprw / 2);
		const cornh = Math.floor(sprh / 2);
		const farw = sprw - cornw - 1;
		const farh = sprh - cornh - 1;
		const midw = (x1 - x0) - cornw - farw;
		const midh = (y1 - y0) - cornh - farh;
		const cc = this.color;
		const ca = this.alpha;

		// corners: top left, top right, bottom left, bottom right
		this.spritePartExt(sprite, 0, 0, 0, cornw, cornh, x0, y0, 1, 1, cc, ca);
		this.spritePartExt(sprite, 0, cornw + 1, 0, farw, cornh, x1 - farw, y0, 1, 1, cc, ca);
		this.spritePartExt(sprite, 0, 0, cornh + 1, cornw, farh, x0, y1 - farh, 1, 1, cc, ca);
		this.spritePartExt(sprite, 0, cornw + 1, cornh + 1, farw, farh, x1 - farw, y1 - farh, 1, 1, cc, ca);

		// edges: top, bottom, left, right
		this.spritePartExt(sprite, 0, cornw, 0, 1, cornh, x0 + cornw, y0, midw, 1, cc, ca);
		this.spritePartExt(sprite, 0, cornw, cornh + 1, 1, farh, x0 + cornw, y1 - farh, midw, 1, cc, ca);
		this.spritePartExt(sprite, 0, 0, cornh, cornw, 1, x0, y0 + cornh, 1, midh, cc, ca);
		this.spritePartExt(sprite, 0, cornw + 1, cornh, farw, 1, x1 - farw, y0 + cornh, 1, midh, cc, ca);

		// inside
		this.spritePartExt(sprite, 0, cornw, cornh, 1, 1, x0 + cornw, y0 + cornh, midw, midh, cc, ca);
	},

	// A box between two corners, both included, in the draw color and fade.
	rectangle(x1, y1, x2, y2, outline) {
		const l = Math.floor(x1) - Math.floor(this.curdrawoffx);
		const t = Math.floor(y1) - Math.floor(this.curdrawoffy);
		const r = Math.floor(x2) - Math.floor(this.curdrawoffx);
		const b = Math.floor(y2) - Math.floor(this.curdrawoffy);
		const ctx = this.ctx;
		this.resetTransform();
		ctx.globalAlpha = this.alpha;
		if (outline) {
			ctx.strokeStyle = this.color;
			ctx.lineWidth = 1;
			ctx.strokeRect(Math.min(l, r) + 0.5, Math.min(t, b) + 0.5, Math.abs(r - l), Math.abs(b - t));
		} else {
			ctx.fillStyle = this.color;
			ctx.fillRect(Math.min(l, r), Math.min(t, b), Math.abs(r - l) + 1, Math.abs(b - t) + 1);
		}
		ctx.globalAlpha = 1;
	},

	// ------------------------------------------------------------ text

	setFont(name) {
		if (!this.fonts[name] && !this.toldMissingFont[name]) {
			this.toldMissingFont[name] = true;
			console.log("font " + name + " is not converted, " + FONT_FALLBACK + " stands in");
		}
		this.font = name;
	},

	currentFont() {
		return this.fonts[this.font] || this.fonts[FONT_FALLBACK] || null;
	},

	// Splits text into the lines it draws as: at line breaks, and where a width is given,
	// between words before a line grows past it. A single word wider than that stays whole.
	textLines(font, text, width) {
		const lines = [];
		for (const para of String(text).split("\n")) {
			if (!(width > 0)) {
				lines.push(para);
				continue;
			}
			let line = "";
			for (const word of para.split(" ")) {
				const tryLine = line === "" ? word : line + " " + word;
				if (line !== "" && this.lineWidth(font, tryLine) > width) {
					lines.push(line);
					line = word;
				} else {
					line = tryLine;
				}
			}
			lines.push(line);
		}
		return lines;
	},

	// Guess: a letter missing from the font moves on by a space.
	lineWidth(font, line) {
		let w = 0;
		for (const ch of line) {
			const g = font.glyphs[ch.codePointAt(0)] || font.glyphs[32];
			if (g) w += g[4];
		}
		return w;
	},

	stringWidth(text) {
		const font = this.currentFont();
		if (!font) return 0;
		let w = 0;
		for (const line of String(text).split("\n")) w = Math.max(w, this.lineWidth(font, line));
		return w;
	},

	stringHeight(text) {
		const font = this.currentFont();
		return font ? String(text).split("\n").length * font.lineHeight : 0;
	},

	// The size of text as the full text draw lays it out: lines a given distance apart, or the
	// font's own line height when that is minus one, wrapped at a width unless it is minus one.
	// Guess: the height is the line count times the distance, the same as the text draw uses.
	stringWidthExt(text, sep, width) {
		const font = this.currentFont();
		if (!font) return 0;
		let w = 0;
		for (const line of this.textLines(font, text, width)) w = Math.max(w, this.lineWidth(font, line));
		return w;
	},

	stringHeightExt(text, sep, width) {
		const font = this.currentFont();
		if (!font) return 0;
		const lh = sep === undefined || sep < 0 ? font.lineHeight : sep;
		return this.textLines(font, text, width).length * lh;
	},

	// The engine's full text draw in target pixels: lines a given distance apart, or the font's
	// own line height when that is minus one, wrapped at a width unless it is minus one,
	// stretched and turned about the spot, lined up by the current alignment,
	// in the draw color and fade.
	// Guess: centred lines start half their width to the left, rounded down, and the same up and down.
	textRaw(x, y, text, sep, width, xscale, yscale, angle) {
		const font = this.currentFont();
		if (!font) return;
		const lh = sep === undefined || sep < 0 ? font.lineHeight : sep;
		const lines = this.textLines(font, text, width);
		const total = lines.length * lh;
		let yo = 0;
		if (this.valign === "middle") yo = -Math.floor(total / 2);
		else if (this.valign === "bottom") yo = -total;

		const image = this.tinted(font.name, font.image, 0, 0, font.image.width, font.image.height, this.color) || font.image;
		const ctx = this.ctx;
		this.resetTransform();
		ctx.globalAlpha = this.alpha;
		ctx.translate(x, y);
		if (angle) ctx.rotate(-degToRad(angle));
		ctx.scale(xscale === undefined ? 1 : xscale, yscale === undefined ? 1 : yscale);
		for (let i = 0; i < lines.length; i++) {
			const lw = this.lineWidth(font, lines[i]);
			let cx = 0;
			if (this.halign === "center") cx = -Math.floor(lw / 2);
			else if (this.halign === "right") cx = -lw;
			for (const ch of lines[i]) {
				const g = font.glyphs[ch.codePointAt(0)] || font.glyphs[32];
				if (!g) continue;
				if (g[2] > 0 && g[3] > 0) ctx.drawImage(image, g[0], g[1], g[2], g[3], cx + g[5], yo + i * lh, g[2], g[3]);
				cx += g[4];
			}
		}
		ctx.globalAlpha = 1;
	},

	// text at a room position, less the layer scroll
	text(x, y, text) {
		this.textRaw(Math.floor(x) - Math.floor(this.curdrawoffx), Math.floor(y) - Math.floor(this.curdrawoffy), text, -1, -1, 1, 1, 0);
	},

	textTransformed(x, y, text, sep, width, xscale, yscale, angle) {
		this.textRaw(Math.floor(x) - Math.floor(this.curdrawoffx), Math.floor(y) - Math.floor(this.curdrawoffy),
			text, sep, width, xscale, yscale, angle);
	},

	// Text with a drop shadow, by default one pixel down and right, black and mostly opaque.
	textShadow(x, y, text, shxo, shyo, shcolor, shalpha) {
		if (shxo === undefined) shxo = 1;
		if (shyo === undefined) shyo = 1;
		if (shcolor === undefined) shcolor = "#000000";
		if (shalpha === undefined) shalpha = 0.7;
		const c = this.color;
		const a = this.alpha;
		this.color = shcolor;
		this.alpha = shalpha;
		this.text(x + shxo, y + shyo, text);
		this.color = c;
		this.alpha = a;
		this.text(x, y, text);
	},

	// Overlay text in overlay pixels, shadowed, then the draw state back to white and opaque.
	guiText(tx, ty, text, tcolor, talpha, font) {
		if (tcolor === undefined) tcolor = "#ffffff";
		if (talpha === undefined) talpha = 1;
		this.setFont(font === undefined ? "ftSmall" : font);
		this.color = "#000000";
		this.alpha = talpha * 0.8;
		this.textRaw(tx + 1, ty + 1, text, -1, -1, 1, 1, 0);
		this.color = tcolor;
		this.alpha = talpha;
		this.textRaw(tx, ty, text, -1, -1, 1, 1, 0);
		this.color = "#ffffff";
		this.alpha = 1;
	},

	// ------------------------------------------------------------ the frame

	// The whole frame: every room layer, then the shake and the overlay. Decor pictures animate right
	// after they draw, unless play is paused; objects animate in the world's update instead.
	// Screen shake moves the room layers only, the overlay stays still, as in the original.
	// Shake uses the page's own random numbers so drawing never moves the game's seeded ones.
	frame(g) {
		// a room of another width changes the view, so the canvas is fitted again for it
		if (this.viewW() !== this.fittedViewW) Shell.fit();
		const ctx = this.ctx;
		const cam = g.cam;
		const rm = g.curroom;
		const viewW = this.viewW();
		const viewH = this.viewH();

		let shx = 0;
		let shy = 0;
		if (cam.shake > 0) {
			shx = Math.round((Math.random() * 2 - 1) * cam.xmag) * SHAKE_PIXELS * viewW / GUI_W;
			shy = Math.round((Math.random() * 2 - 1) * cam.ymag) * SHAKE_PIXELS * viewW / GUI_W;
		}

		ctx.setTransform(this.screenScale, 0, 0, this.screenScale, 0, 0);
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = "source-over";
		// the room's backdrop color behind everything, black with no room
		ctx.fillStyle = rm && rm.bd_color ? rm.bd_color : SCREEN_CLEAR_COLOR;
		ctx.fillRect(0, 0, viewW, viewH);
		if (!rm || rm.layers === null) return;

		// zoom: while zooming the layers are drawn at the smaller of the two zooms and stretched
		const curzoom = cam.get_cur_minzoom();
		const zoomchange = this.curroomzoom !== curzoom;
		this.curroomzoom = curzoom;
		const zoomdif = cam.curzoom - curzoom;
		let zoffw = 0;
		let zoffh = 0;
		if (zoomdif !== 0) {
			zoffw = viewW * (zoomdif / curzoom);
			zoffh = viewH * (zoomdif / curzoom);
		}

		this.totSpriteCnt = 0;
		this.totSpriteDrwn = 0;
		this.totSpriteShown = 0;

		// The mouse is found on every layer by the same stretch and scroll the layer draws with,
		// so parallax layers line up. Its spot on each layer is kept for the area test after.
		const inspecting = g.drawStats && Input.mouseIn && !roomPicker.open && !resetPanel.open;
		const hits = [];
		const mouseOnLayer = new Map();
		// where the mouse is in the frame before the canvas zoom magnified it
		const mouseAt = this.debugZoomBack(Input.mouseX, Input.mouseY);

		for (const lyr of rm.layers) {
			// The spotlight goes over the room's own layers, before the first of the shared popup layers
			// and under the scanlines, as the original drew it onto its screen before its screen filters.
			if (lyr === g.popupLayer && g.spotOn) this.spotlight(g, shx, shy, viewW, viewH);

			// Scanlines go over the room and the popups, before the shared GUI layer, so the GUI layer
			// and the overlay stay crisp. The row repeats from the canvas corner with no
			// stretch, so its bands sit on the game pixel rows.
			if (lyr === g.guiLayer && this.scanlines) {
				if (this.scanPattern === null) {
					const rowh = this.screenScale;
					const band = Math.max(1, Math.round(rowh * SCANLINE_SHARE));
					const row = this.makeCanvas(1, rowh);
					const rg = row.getContext("2d");
					rg.fillStyle = SCANLINE_COLOR;
					rg.fillRect(0, rowh - band, 1, band);
					this.scanPattern = ctx.createPattern(row, "repeat");
				}
				ctx.setTransform(1, 0, 0, 1, 0, 0);
				ctx.globalAlpha = SCANLINE_ALPHA;
				ctx.globalCompositeOperation = "source-over";
				ctx.fillStyle = this.scanPattern;
				ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
				ctx.globalAlpha = 1;
			}
			if (lyr.disabled) continue;

			let lyrw = lyr.wd;
			let lyrh = lyr.ht;
			if (!lyr.gui) {
				lyrw = Math.floor(lyr.wd / curzoom);
				lyrh = Math.floor(lyr.ht / curzoom);
			}

			const plxXMod = 1 - lyr.plx_x;
			const plxYMod = 1 - lyr.plx_y;
			const paraxing = plxXMod !== 0 || plxYMod !== 0;
			// a layer on its own canvas is drawn at game pixels, so it stays snapped
			const buffered = lyr.mask_list.length > 0;
			this.subpixel = paraxing && !lyr.gui && !buffered;

			// A parallax layer follows the camera's own unsnapped spot, so the part of the scroll it
			// keeps is a fraction of a pixel when the camera moves one. Other layers stay on whole pixels.
			const scrollx = this.subpixel ? cam.x - cam.cx : cam.scrox;
			const scrolly = this.subpixel ? cam.y - cam.cy : cam.scroy;
			this.curdrawoffx = this.subpixel ? scrollx + (lyr.wd - lyrw) / 2 : Math.floor(scrollx + (lyr.wd - lyrw) / 2);
			this.curdrawoffy = this.subpixel ? scrolly + (lyr.ht - lyrh) / 2 : Math.floor(scrolly + (lyr.ht - lyrh) / 2);

			// how far the camera moved since this layer last drew, so a layer that was off catches up
			const oxdiff = lyr.lastscrox - scrollx;
			const oydiff = lyr.lastscroy - scrolly;
			lyr.lastscrox = scrollx;
			lyr.lastscroy = scrolly;

			if (lyr.zsort) g.zsortLayer(lyr);

			const lzoffw = lyr.gui ? 0 : zoffw;
			const lzoffh = lyr.gui ? 0 : zoffh;
			const destx = -Math.floor(lzoffw / 2) + shx;
			const desty = -Math.floor(lzoffh / 2) + shy;
			const destw = viewW + lzoffw;
			const desth = viewH + lzoffh;

			// a mask needs the layer on its own canvas
			let screenCtx = null;
			if (buffered) {
				if (!lyr.layerSurf || zoomchange || lyr.layerSurf.width !== lyrw || lyr.layerSurf.height !== lyrh) {
					lyr.layerSurf = this.makeCanvas(lyrw, lyrh);
				}
				screenCtx = ctx;
				this.ctx = lyr.layerSurf.getContext("2d");
				this.ctx.imageSmoothingEnabled = false;
				this.ctx.setTransform(1, 0, 0, 1, 0, 0);
				this.ctx.clearRect(0, 0, lyrw, lyrh);
				this.base = { sx: 1, sy: 1, ox: 0, oy: 0 };
				this.targetScale = 1;
			} else {
				this.base = { sx: destw / lyrw, sy: desth / lyrh, ox: destx, oy: desty };
			}

			this.color = "#ffffff";
			this.alpha = 1;

			// area backdrops go under the first layer that draws
			if (this.totSpriteCnt === 0) {
				this.totSpriteCnt++;
				this.totSpriteShown++;
				this.totSpriteDrwn++;
				for (const grp of g.cur_areas_inview) {
					if (grp.bd_sprite === null) continue;
					const bnd = grp.bounds;
					const spw = grp.sp_w;
					const sph = grp.sp_h;
					const sprii = (g.frames * grp.sp_spd) % grp.sp_fnum;
					const dx = Math.max(this.curdrawoffx, bnd.bbox_left);
					const dy = Math.max(this.curdrawoffy, bnd.bbox_top);
					const ox = ((dx % spw) + spw) % spw;
					const oy = ((dy % sph) + sph) % sph;
					const tw = Math.min(lyrw, bnd.bbox_right - dx);
					const th = Math.min(lyrh, bnd.bbox_bottom - dy);
					for (let j = -ox; j < tw; j += spw) {
						for (let k = -oy; k < th; k += sph) {
							this.spriteExt(grp.bd_sprite, sprii, dx + j, dy + k, 1, 1, 0, NO_TINT, 1);
						}
					}
				}
			}

			const mlx = (mouseAt.x - destx) * lyrw / destw + this.curdrawoffx;
			const mly = (mouseAt.y - desty) * lyrh / desth + this.curdrawoffy;
			mouseOnLayer.set(lyr, { x: mlx, y: mly });
			const lyrHitsFrom = hits.length;

			const loopX = lyr.loop_x;
			const loopY = lyr.loop_y;
			// What the canvas shows of this layer, in layer pixels. Shake and zoom move and shrink it.
			// Only plain layers skip what is out of view: parallax and looping ones move their things
			// as they go, a masked one is drawn on a canvas of its own, and a gui one is never scrolled.
			const view = {
				l: -destx * lyrw / destw, t: -desty * lyrh / desth,
				r: (viewW - destx) * lyrw / destw, b: (viewH - desty) * lyrh / desth
			};
			const cullable = !(buffered || paraxing || loopX || loopY || lyr.gui);
			const lpStx = cam.x - loopX / 2;
			const lpSty = cam.y - loopY / 2;

			// a copy, in case drawing an object takes something out of the layer
			for (const obj of lyr.lsprites.slice()) {
				this.totSpriteCnt++;
				// parallax and looping move the things themselves, as in the original
				if (paraxing) {
					obj.x -= oxdiff * plxXMod;
					obj.y -= oydiff * plxYMod;
				}
				if (loopX) obj.x = lpStx + ((obj.x - lpStx + loopX) % loopX);
				if (loopY) obj.y = lpSty + ((obj.y - lpSty + loopY) % loopY);

				// hidden objects count too, so triggers and markers can be found
				if (inspecting && obj instanceof oBaseObject && obj.active && !obj.destroyed) {
					let shape = maskShape(obj, obj.x, obj.y - obj.z);
					const rec = shape ? null : Sprites.peek(obj.spi);
					if (rec) {
						// no mask, so the sprite's box, turning ignored
						const x0 = -rec.ox * obj.x_sc;
						const x1 = (rec.w - rec.ox) * obj.x_sc;
						const y0 = -rec.oy * obj.y_sc;
						const y1 = (rec.h - rec.oy) * obj.y_sc;
						shape = {
							l: Math.floor(obj.x + Math.min(x0, x1)), t: Math.floor(obj.y - obj.z + Math.min(y0, y1)),
							r: Math.ceil(obj.x + Math.max(x0, x1)) - 1, b: Math.ceil(obj.y - obj.z + Math.max(y0, y1)) - 1,
							poly: null, circle: null
						};
					}
					if (shape && pointInShape(shape, mlx, mly)) hits.push({ obj: obj, layer: lyr, shape: shape });
				}

				if (!obj.visible || obj.disabled) continue;
				this.totSpriteShown++;
				const picture = !(obj instanceof oBaseObject);
				if (cullable && (picture || obj.draw === oBaseObject.prototype.draw) && this.offView(obj, view)) {
					// not drawn, but a picture still moves on so it stays in step with the ones showing
					if (picture && !g.simPaused) this.animate(obj, this.frameSteps);
				} else {
					this.totSpriteDrwn++;
					// objects draw themselves, by default through the same sprite draw as pictures
					if (picture) {
						this.lpSprite(obj);
						if (!g.simPaused) this.animate(obj, this.frameSteps);
					} else {
						obj.draw();
					}
				}
				if (SHOW_UNPORTED_MARKERS && obj.constructor.ported === false) this.unportedMarker(obj);
			}

			if (buffered) {
				// the mask keeps only the layer pixels it covers, scaled by its own opacity
				if (!lyr.maskSurf || zoomchange || lyr.maskSurf.width !== lyrw || lyr.maskSurf.height !== lyrh) {
					lyr.maskSurf = this.makeCanvas(lyrw, lyrh);
				}
				const layerCtx = this.ctx;
				this.ctx = lyr.maskSurf.getContext("2d");
				this.ctx.imageSmoothingEnabled = false;
				this.ctx.setTransform(1, 0, 0, 1, 0, 0);
				this.ctx.clearRect(0, 0, lyrw, lyrh);
				for (const mobj of lyr.mask_list) this.lpSprite(mobj);
				layerCtx.setTransform(1, 0, 0, 1, 0, 0);
				layerCtx.globalCompositeOperation = "destination-in";
				layerCtx.drawImage(lyr.maskSurf, 0, 0);
				layerCtx.globalCompositeOperation = "source-over";

				this.ctx = screenCtx;
				this.targetScale = this.screenScale;
				ctx.setTransform(this.screenScale, 0, 0, this.screenScale, 0, 0);
				ctx.globalAlpha = 1;
				ctx.drawImage(lyr.layerSurf, destx, desty, destw, desth);
			}

			// The layer's share of the weather goes over it, after the mask as in the original, so the
			// mask never cuts it. It is drawn at the layer's stretch even when the layer was buffered.
			if (g.weather.on) {
				this.base = { sx: destw / lyrw, sy: desth / lyrh, ox: destx, oy: desty };
				g.weather.draw(lyr);
			}

			// outlines over everything the layer drew, at the layer's stretch even when it was buffered
			if (hits.length > lyrHitsFrom) {
				this.base = { sx: destw / lyrw, sy: desth / lyrh, ox: destx, oy: desty };
				this.resetTransform();
				ctx.globalAlpha = 1;
				ctx.strokeStyle = UNPORTED_COLOR;
				ctx.lineWidth = 1;
				for (let i = lyrHitsFrom; i < hits.length; i++) {
					const s = hits[i].shape;
					ctx.strokeRect(s.l - Math.floor(this.curdrawoffx) + 0.5, s.t - Math.floor(this.curdrawoffy) + 0.5, s.r - s.l, s.b - s.t);
				}
			}
		}

		// Areas whose bounds hold the mouse, tested on the layer their bounds sit in,
		// or the player's when that layer did not draw.
		const areas = [];
		if (inspecting && rm.layer_groups) {
			const guyLayer = g.guy ? g.guy.mylayer : null;
			for (const key of Object.keys(rm.layer_groups)) {
				const grp = rm.layer_groups[key];
				const b = grp.bounds;
				if (!b) continue;
				const m = mouseOnLayer.get(b.mylayer) || mouseOnLayer.get(guyLayer);
				if (m && m.x >= b.bbox_left && m.x <= b.bbox_right && m.y >= b.bbox_top && m.y <= b.bbox_bottom) areas.push(grp);
			}
		}
		this.inspectHits = hits.reverse();
		this.inspectAreas = areas;

		this.base = { sx: 1, sy: 1, ox: 0, oy: 0 };
		this.subpixel = false;
		this.curdrawoffx = 0;
		this.curdrawoffy = 0;
		// a screen over play, such as the inventory, under the debug overlay
		Screens.draw();
		this.debugZoomFrame();
		this.overlay(g);

		// The debug key help over everything, in the overlay's pixels: the keys, what they do, and
		// for the switches whether they are on.
		if (!Debug.helpOpen) return;
		this.base = { sx: viewW / GUI_W, sy: viewH / GUI_H, ox: 0, oy: 0 };
		this.halign = "left";
		this.valign = "top";
		this.setFont(HELP_FONT);
		const keysw = Math.max(...DEBUG_KEYS.map((d) => this.stringWidth(d.keys)));
		const labelw = Math.max(...DEBUG_KEYS.map((d) => this.stringWidth(d.label)));
		const w = HELP_PAD * 2 + keysw + HELP_GAP + labelw + HELP_GAP + this.stringWidth("off");
		const h = HELP_PAD * 2 + (DEBUG_KEYS.length + 1) * HELP_LINE;
		const hx = Math.floor((GUI_W - w) / 2);
		const hy = Math.floor((GUI_H - h) / 2);
		this.color = HELP_BACK_COLOR;
		this.alpha = HELP_BACK_ALPHA;
		this.rectangle(hx, hy, hx + w - 1, hy + h - 1, false);
		this.guiText(hx + HELP_PAD, hy + HELP_PAD, "debug keys", HELP_TITLE_COLOR, 1, HELP_FONT);
		DEBUG_KEYS.forEach((d, i) => {
			const ly = hy + HELP_PAD + (i + 1) * HELP_LINE;
			this.guiText(hx + HELP_PAD, ly, d.keys, HELP_KEY_COLOR, 1, HELP_FONT);
			this.guiText(hx + HELP_PAD + keysw + HELP_GAP, ly, d.label, HELP_TEXT_COLOR, 1, HELP_FONT);
			if (d.get) {
				this.guiText(hx + HELP_PAD + keysw + HELP_GAP + labelw + HELP_GAP, ly, d.get() ? "on" : "off",
					d.get() ? HELP_ON_COLOR : HELP_OFF_COLOR, 1, HELP_FONT);
			}
		});
	},

	// Outline and name over an object that only stands in for now.
	unportedMarker(o) {
		const s = maskShape(o, o.x, o.y - o.z);
		if (!s) return;
		const ctx = this.ctx;
		this.resetTransform();
		const l = s.l - Math.floor(this.curdrawoffx);
		const t = s.t - Math.floor(this.curdrawoffy);
		ctx.globalAlpha = 1;
		ctx.strokeStyle = UNPORTED_COLOR;
		ctx.lineWidth = 1;
		ctx.strokeRect(l + 0.5, t + 0.5, s.r - s.l, s.b - s.t);
		ctx.fillStyle = UNPORTED_LABEL_COLOR;
		ctx.font = UNPORTED_LABEL_FONT;
		ctx.fillText(o.constructor.name, l + 1, t + 6);
	},

	// The spotlight: an offscreen canvas the size of the view, in game pixels, filled with the dark
	// at the opacity the see through amount leaves, with a circle cut out around whoever the camera
	// follows, placed as the main layers place them, then laid over the view where those layers
	// land, shake and zoom stretch included. The canvas is kept and made again only when the view
	// size changes.
	spotlight(g, shx, shy, viewW, viewH) {
		const cam = g.cam;
		const rm = g.curroom;
		const curzoom = cam.get_cur_minzoom();
		const vieww = Math.floor(rm.wd / curzoom);
		const viewh = Math.floor(rm.ht / curzoom);
		if (this.spotlightSurf === null || this.spotlightSurf.width !== vieww || this.spotlightSurf.height !== viewh) {
			this.spotlightSurf = this.makeCanvas(vieww, viewh);
		}
		const sg = this.spotlightSurf.getContext("2d");
		sg.setTransform(1, 0, 0, 1, 0, 0);
		sg.globalCompositeOperation = "source-over";
		sg.clearRect(0, 0, vieww, viewh);
		sg.globalAlpha = 1 - g.spotnota;
		sg.fillStyle = SPOTLIGHT_DARK_COLOR;
		sg.fillRect(0, 0, vieww, viewh);

		const offx = Math.floor(cam.scrox + (rm.wd - vieww) / 2);
		const offy = Math.floor(cam.scroy + (rm.ht - viewh) / 2);
		const slx = cam.follow.x - offx;
		const sly = cam.follow.y - offy;
		if (g.spotlightRad > 0) {
			sg.globalCompositeOperation = "destination-out";
			sg.globalAlpha = 1;
			sg.fillStyle = SPOTLIGHT_DARK_COLOR;
			sg.beginPath();
			sg.arc(slx, sly, g.spotlightRad, 0, Math.PI * 2);
			sg.fill();
			sg.globalCompositeOperation = "source-over";
		}

		const zoomdif = cam.curzoom - curzoom;
		let zoffw = 0;
		let zoffh = 0;
		if (zoomdif !== 0) {
			zoffw = viewW * (zoomdif / curzoom);
			zoffh = viewH * (zoomdif / curzoom);
		}
		const ctx = this.ctx;
		ctx.setTransform(this.screenScale, 0, 0, this.screenScale, 0, 0);
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = "source-over";
		ctx.drawImage(this.spotlightSurf, -Math.floor(zoffw / 2) + shx, -Math.floor(zoffh / 2) + shy,
			viewW + zoffw, viewH + zoffh);
	},

	// The canvas zoom: the middle of the finished frame, scanlines, the GUI layer and screens
	// included, is magnified back over the whole canvas with hard pixels, before the debug overlay
	// and key help, so those and what draws after the frame stay at normal size.
	debugZoomFrame() {
		const z = this.debugZoom;
		if (z === 1) return;
		const ctx = this.ctx;
		const w = ctx.canvas.width;
		const h = ctx.canvas.height;
		if (this.debugZoomSurf === null) this.debugZoomSurf = this.makeCanvas(w, h);
		if (this.debugZoomSurf.width !== w || this.debugZoomSurf.height !== h) {
			this.debugZoomSurf.width = w;
			this.debugZoomSurf.height = h;
		}
		const sg = this.debugZoomSurf.getContext("2d");
		sg.setTransform(1, 0, 0, 1, 0, 0);
		sg.globalAlpha = 1;
		sg.globalCompositeOperation = "source-over";
		sg.drawImage(ctx.canvas, 0, 0);
		const sw = w / z;
		const sh = h / z;
		this.debugPanClamp();
		const sx = (this.viewW() / 2 + this.debugPanX) / this.viewW() * w - sw / 2;
		const sy = (this.viewH() / 2 + this.debugPanY) / this.viewH() * h - sh / 2;
		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.imageSmoothingEnabled = false;
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = "source-over";
		ctx.drawImage(this.debugZoomSurf, sx, sy, sw, sh, 0, 0, w, h);
		ctx.restore();
	},

	// The spot in the finished frame that shows under a spot on the canvas, in room view pixels,
	// for the debug mouse inspect while the canvas zoom magnifies the middle of the frame.
	debugZoomBack(x, y) {
		const z = this.debugZoom;
		const viewW = this.viewW();
		const viewH = this.viewH();
		return { x: viewW / 2 + this.debugPanX + (x - viewW / 2) / z, y: viewH / 2 + this.debugPanY + (y - viewH / 2) / z };
	},

	// Keeps the magnified part inside the frame, so it never reaches past the frame's edges. At no
	// zoom the part is the whole frame, so it sits on the frame's middle again.
	debugPanClamp() {
		const z = this.debugZoom;
		const reachX = this.viewW() / 2 * (1 - 1 / z);
		const reachY = this.viewH() / 2 * (1 - 1 / z);
		this.debugPanX = Math.min(Math.max(this.debugPanX, -reachX), reachX);
		this.debugPanY = Math.min(Math.max(this.debugPanY, -reachY), reachY);
	},

	// Moves the middle of the magnified part to a move from the frame's middle, kept inside the frame.
	debugPan(px, py) {
		this.debugPanX = px;
		this.debugPanY = py;
		this.debugPanClamp();
	},

	// Changes the canvas zoom. With a spot on the canvas, in room view pixels, the frame point under
	// it stays under it; without one, the middle of what shows stays. Back at no zoom the part sits
	// on the frame's middle again.
	debugZoomTo(z, mx, my) {
		this.debugPanClamp();
		if (mx !== undefined) {
			const viewW = this.viewW();
			const viewH = this.viewH();
			this.debugPanX += (mx - viewW / 2) * (1 / this.debugZoom - 1 / z);
			this.debugPanY += (my - viewH / 2) * (1 / this.debugZoom - 1 / z);
		}
		this.debugZoom = z;
		this.debugPanClamp();
	},

	// The original's overlay: with stats on, frame rate and counts, the player's position, speeds and
	// state, the camera, and the paths the movers report. With stats off, just the frame rate, faint.
	overlay(g) {
		const now = (typeof performance !== "undefined") ? performance.now() : Date.now();
		if (this.lastFrameTime > 0) {
			const fps = 1000 / Math.max(1, now - this.lastFrameTime);
			this.fpsHist = this.fpsHist * 0.975 + Math.min(fps, GAME_FPS) * 0.025;
		}
		this.lastFrameTime = now;

		// a click is used up here whether or not anything is under it
		const clicked = Input.mouseClicked;
		Input.mouseClicked = false;

		const ctx = this.ctx;
		this.base = { sx: this.viewW() / GUI_W, sy: this.viewH() / GUI_H, ox: 0, oy: 0 };
		this.halign = "left";
		this.valign = "top";
		this.setFont("ftSmall");
		this.color = STATS_COLOR;

		if (!g.drawStats) {
			this.alpha = STATS_ALPHA_OFF;
			this.textRaw(STATS_X - 1, STATS_Y, String(Math.round(this.fpsHist)), -1, -1, 1, 1, 0);
			this.alpha = 1;
			return;
		}

		// debug paths, in room pixels stretched to the overlay
		const toGui = GUI_W / this.viewW();
		this.resetTransform();
		ctx.globalAlpha = 1;
		ctx.lineWidth = 1;
		for (const l of Debug.lines) {
			ctx.strokeStyle = l.color;
			ctx.beginPath();
			ctx.moveTo((l.x1 - g.cam.scrox) * toGui + 0.5, (l.y1 - g.cam.scroy) * toGui + 0.5);
			ctx.lineTo((l.x2 - g.cam.scrox) * toGui + 0.5, (l.y2 - g.cam.scroy) * toGui + 0.5);
			ctx.stroke();
		}

		this.alpha = STATS_ALPHA;
		const guy = g.guy;
		const f1 = (v) => Number(v).toFixed(1);
		const f2 = (v) => Number(v).toFixed(2);
		const on = (v) => (v ? 1 : 0);
		// switched off objects stay in the list, so the active ones are counted apart from the total
		let activeCnt = 0;
		for (const o of g.instances) if (o.active) activeCnt++;
		const lines = [
			Math.round(this.fpsHist) + "  T:" + f1(g.frames / GAME_FPS) + "  s:" + this.totSpriteCnt + "/" + this.totSpriteShown + "/" + this.totSpriteDrwn
				+ " (i:" + g.instances.length + "/" + activeCnt + ")"
		];
		if (guy) {
			lines.push(f1(guy.x) + "," + f1(guy.y) + " Xs:" + f2(guy.xspd) + " Ys:" + f2(guy.yspd)
				+ (guy.ch_topd ? " Zs:" + f2(guy.zspd) + " Z:" + f2(guy.z) : ""));
			lines.push("F:" + on(guy.onFloor) + " Hf:" + on(guy.hitFloor) + "  W:" + (on(guy.atWall) + on(guy.atWally))
				+ " Hw:" + on(guy.hitWall) + " F:" + guy.facing + (guy.ch_topd ? " Fy:" + guy.facingy : "")
				+ (guy.onFloorObj ? " Fo: " + guy.onFloorObj.constructor.name : "")
				+ (guy.carrying ? " carry:" + guy.carrying.gname : "")
				+ (guy.jumped ? " jump" : "") + (guy.crawling ? " crawl" : "")
				+ (guy.rolling > 0 ? " roll" : "") + (guy.sliding > 0 ? " slide" : "") + (guy.diving ? " dive" : "")
				+ (guy.climbing ? " climb" : "") + (guy.dead ? " DEAD" : "") + (guy.hanging ? " hang" : "")
				+ (guy.pushing ? " push" : ""));
		}
		const cam = g.cam;
		// zooms in thirds would run to long decimals, so the zoom and the view size are rounded
		const short = (v) => Number(v.toFixed(OVERLAY_DECIMALS));
		lines.push(cam.x + "," + cam.y + "  " + cam.curw + "," + cam.curh
			+ "  z:" + short(cam.curzoom) + "  " + short(cam.curw / cam.curzoom) + "," + short(cam.curh / cam.curzoom));
		// upscaled size, final screen size, renderer and canvas debug zoom
		lines.push(this.ctx.canvas.width + "," + this.ctx.canvas.height + "  " + this.pageW + "," + this.pageH
			+ "  G:C  D:" + this.debugZoom);
		for (let i = 0; i < lines.length; i++) {
			this.textRaw(STATS_X, STATS_Y + i * STATS_LINE, lines[i], -1, -1, 1, 1, 0);
		}
		this.alpha = 1;

		// The mouse inspector: a line for each object under the mouse, then each area it is in,
		// by the cursor and kept on screen. A click logs them in full.
		const hits = this.inspectHits;
		const areas = this.inspectAreas;
		if (hits.length === 0 && areas.length === 0) return;
		if (clicked) console.log("under the mouse", hits.map((h) => h.obj), areas);

		// a list of lists is a script, anything else is shortened json
		const show = (v) => {
			if (Array.isArray(v) && v.length > 0 && v.every(Array.isArray)) return "script[" + v.length + "]";
			let t = v;
			if (typeof v === "object" && v !== null) {
				try { t = JSON.stringify(v); } catch (e) { t = Array.isArray(v) ? "[...]" : "{...}"; }
			}
			t = String(t);
			return t.length > INSPECT_VALUE_MAX ? t.substring(0, INSPECT_VALUE_MAX) + "..." : t;
		};
		const rows = [];
		for (const h of hits) {
			const o = h.obj;
			let row = o.constructor.name + (o.name !== undefined && o.name !== null ? " " + o.name : "")
				+ "  L:" + h.layer.name + "  S:" + o.spi;
			for (const f of INSPECT_FIELDS) {
				if (o[f] !== undefined && o[f] !== null && o[f] !== "") row += "  " + f + ":" + show(o[f]);
			}
			rows.push(row);
		}
		for (const grp of areas) {
			rows.push("area " + grp.name + (grp.enter_script !== undefined ? "  enter_script:" + show(grp.enter_script) : ""));
		}
		const text = rows.join("\n");

		this.setFont(INSPECT_FONT);
		const w = this.stringWidth(text) + INSPECT_PAD * 2;
		const h = this.stringHeight(text) + INSPECT_PAD * 2;
		const mx = Input.mouseX * GUI_W / this.viewW();
		const my = Input.mouseY * GUI_H / this.viewH();
		// flipped to the cursor's other side when it would run off, then pinned inside
		let lx = mx + INSPECT_OFFSET_X;
		let ly = my + INSPECT_OFFSET_Y;
		if (lx + w > GUI_W) lx = mx - INSPECT_OFFSET_X - w;
		if (ly + h > GUI_H) ly = my - INSPECT_OFFSET_Y - h;
		lx = Math.floor(Math.max(0, Math.min(lx, GUI_W - w)));
		ly = Math.floor(Math.max(0, Math.min(ly, GUI_H - h)));
		this.resetTransform();
		ctx.globalAlpha = INSPECT_BACK_ALPHA;
		ctx.fillStyle = INSPECT_BACK_COLOR;
		ctx.fillRect(lx, ly, w, h);
		this.guiText(lx + INSPECT_PAD, ly + INSPECT_PAD, text, INSPECT_TEXT_COLOR, 1, INSPECT_FONT);
	}
};
