// The WebGL 2 renderer, a stand in for the 2D one with the same drawing calls, so the rest of the
// game never knows which one runs. The page loads one or the other by the kept renderer switch.
// Everything that puts pixels on the screen: sprites with scale, turn, tint and fade,
// placed sprites, which room pictures and objects share, with their one draw and animation step,
// tiled sprites, rectangles, text in the game's own pixel fonts, and the whole frame,
// which draws every room layer in order with its scroll, parallax,
// looping, depth sorting, area backdrops and masks, then the overlay on top.
// Pictures are not drawn one at a time: each is four corners added to a list, and the list goes to
// the graphics card in one draw whenever the texture or the blend changes, or the list fills.
// Tints and outlines are worked out by the card for every pixel, so nothing is copied or kept.
// A layer only gets its own offscreen target when it has a mask. The room draws into an offscreen
// picture at a whole multiple of the room view. Still at that multiple, the tint and coloring
// and then the old screen look run on it, each when switched on, and one last pass shrinks it onto
// the page, at the page's real screen pixels. The GUI layer, the screens and the overlay draw into
// another offscreen picture at the same multiple, shrunk onto the page over the room without
// scanlines, so the browser never stretches anything itself.


// The game view is the current room's own size, so a wider room shows more of itself at smaller
// pixels. Before the first room is up, the default room width stands in for it.

// Pixel perfect shows the canvas at the largest whole multiple of the room view that fits the
// window, with real pixels matching the screen's. Otherwise it fills the window at the view's
// shape, and the canvas holds the real screen pixels of the shown size, so every screen pixel is
// its own. The room and what goes over it are drawn offscreen at the smallest whole multiple of
// the room view that covers the shown size, screen pixels included, which keeps every game pixel
// the same size, and shrunk smoothly down onto the page by the last pass. The room and its
// layers are laid out in room view pixels and scaled up by the multiple, and the overlay and
// screens on the overlay grid.
// a scale this close to a whole number counts as that number, so rounding noise in the window
// size does not move the smooth fit a whole multiple
const SCALE_SNAP = 0.001;

// The outline drawn round a sprite's shape: how wide, in room pixels, and how solid a pixel of the
// picture has to be, nothing to full, to count as part of the shape it goes round.
const OUTLINE_WIDTH = 1;
const OUTLINE_SOLID = 0.8;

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
// the name is in the game's own smallest font, as the card has no browser text
const UNPORTED_LABEL_FONT = "ftTinyer";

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

// ---------------------------------------------------------------- the graphics card

// how the drawing context is asked for: an opaque page, no smoothing of edges, no depth
const GL_CONTEXT = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false };

// how many pictures one draw can hold; corners are counted in sixteen bits, four to a picture
const QUAD_CAPACITY = 16384;
// each corner: its spot and its picture spot as four floats, its color as four bytes, its kind as
// one byte with three spare, and for an outline the frame's box in the picture as four whole
// numbers and the outline's width in picture pixels as two, all in sixteen bits, so every corner
// lines up on four bytes
const VERTEX_BYTES = 36;
const VERTEX_WORDS = VERTEX_BYTES / 4;
// the outline width is kept in steps of this part of a picture pixel
const OUTLINE_STEP_UNITS = 256;

// how a picture lands on what is there: over it, keeping only what it covers, or cutting it away
const BLEND_OVER = 0;
const BLEND_KEEP_COVERED = 1;
const BLEND_CUT = 2;

// the kind byte: a picture multiplied by its color, or only an outline round its shape in the color
const MODE_PICTURE = 0;
const MODE_OUTLINE = 255;

// white and fully opaque, as a corner color
const OPAQUE_WHITE = 0xffffffff;

// Where the graphics card stands: not asked for yet, drawing, lost by the browser until it gives
// the card back, or never there. Only a drawing card takes any drawing; the game runs on meanwhile.
const CARD_UNSTARTED = 0;
const CARD_LIVE = 1;
const CARD_LOST = 2;
const CARD_FAILED = 3;

// what the page says in place of the canvas when WebGL 2 will not start, and how it looks
const CARD_FAILED_TEXT = "WebGL 2 failed to start. Press Ctrl+G to return to 2D";
const CARD_FAILED_COLOR = "#ffffff";
const CARD_FAILED_FONT = "16px monospace";

// how many straight sides the spotlight's circle is cut with
const CIRCLE_SEGMENTS = 96;

// Pictures and shapes. Colors come already multiplied by their fade, as the textures are, so
// everything blends the same way.
// An outline is drawn on a box grown by its width all round. A pixel gets the outline color when
// it is not part of the shape and the shape is one outline width away to its left, right, top or
// bottom. Anything outside the frame's own box in the picture counts as empty, as the picture may
// hold other frames beside it.
const BATCH_VERTEX_SHADER = [
	"#version 300 es",
	"in vec2 aPos;",
	"in vec2 aUv;",
	"in vec4 aCol;",
	"in float aMode;",
	"in vec4 aRect;",
	"in vec2 aStep;",
	"uniform vec2 uSize;",
	"out vec2 vUv;",
	"out vec4 vCol;",
	"out float vMode;",
	"flat out vec4 vRect;",
	"flat out vec2 vStep;",
	"void main() {",
	"	vUv = aUv;",
	"	vCol = aCol;",
	"	vMode = aMode;",
	"	vRect = aRect;",
	"	vStep = aStep / " + OUTLINE_STEP_UNITS + ".0;",
	"	gl_Position = vec4(aPos.x / uSize.x * 2.0 - 1.0, 1.0 - aPos.y / uSize.y * 2.0, 0.0, 1.0);",
	"}"
].join("\n");
const BATCH_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uTex;",
	"uniform float uSolid;",
	"in vec2 vUv;",
	"in vec4 vCol;",
	"in float vMode;",
	"flat in vec4 vRect;",
	"flat in vec2 vStep;",
	"out vec4 outColor;",
	"float solidAt(vec2 p, vec2 size) {",
	"	bool inside = all(greaterThanEqual(p, vRect.xy)) && all(lessThan(p, vRect.zw));",
	"	return inside && texture(uTex, p / size).a >= uSolid ? 1.0 : 0.0;",
	"}",
	"void main() {",
	"	if (vMode < 0.5) {",
	"		outColor = texture(uTex, vUv) * vCol;",
	"		return;",
	"	}",
	"	vec2 size = vec2(textureSize(uTex, 0));",
	"	vec2 p = vUv * size;",
	"	float edge = max(max(solidAt(p - vec2(vStep.x, 0.0), size), solidAt(p + vec2(vStep.x, 0.0), size)),",
	"		max(solidAt(p - vec2(0.0, vStep.y), size), solidAt(p + vec2(0.0, vStep.y), size)));",
	"	outColor = vCol * edge * (1.0 - solidAt(p, size));",
	"}"
].join("\n");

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
	// the debug switches, the debug keys set them from what was kept at start
	pixelPerfect: false,
	// how many times larger the canvas zoom shows the game frame, set by its debug keys
	debugZoom: 1,
	// the copy of the finished frame the canvas zoom magnifies from, kept between frames
	debugZoomTex: null,
	// how far the middle of the part the canvas zoom magnifies is moved from the frame's middle, in
	// room view pixels
	debugPanX: 0,
	debugPanY: 0,
	scanlines: false,
	// the shader settings in use: the lab's set while the override is on, otherwise the room's
	shader: null,
	// the stretch from layer pixels to target pixels, set per layer
	base: { sx: 1, sy: 1, ox: 0, oy: 0 },
	// offscreen pixels per room view pixel, a whole number, for the room and for what goes over it,
	// and the one in use for the current target, which is one while drawing into a layer's own target
	screenScale: 1,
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
	toldMissingFont: {},

	// the spotlight's offscreen target, kept between frames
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

	// the graphics card's drawing context, made at the first fit, and where the card stands
	gl: null,
	card: CARD_UNSTARTED,
	// the page canvas's own pixels, the offscreen picture the room draws into, the offscreen picture
	// the GUI layer, screens and overlay draw into, the one of those the frame is drawing to between
	// layers, and where drawing goes now
	screen: null,
	scene: null,
	over: null,
	// two pictures at the same whole multiple, which the passes between the room and the page take
	// turns writing into and reading from, so any pass can be put in or left out of the chain
	postA: null,
	postB: null,
	// a picture at the same whole multiple a layer with its own shaders draws into alone, kept
	// apart from the room's frame and the in between pictures the passes take turns with
	layerPost: null,
	// the layer being drawn alone into that picture, or nothing while layers draw onto the room
	layerAlone: null,
	main: null,
	target: null,
	// the programs, with where their settings go
	batchProgram: null,
	batchSize: null,
	batchSolid: null,
	shaderPrograms: {},
	blitProgram: null,
	blitAt: null,
	// the corner layout for pictures, an empty one for the last pass, and the corner store
	corners: null,
	noCorners: null,
	cornerBuffer: null,
	// the card's blend settings for each way a picture lands
	blends: null,
	// pictures waiting to go to the card in one draw, all from one texture with one blend; the draw
	// is also sent once the code drawing now is done, so nothing is left unsent at the end of a frame
	verts: new ArrayBuffer(QUAD_CAPACITY * 4 * VERTEX_BYTES),
	vertFloats: null,
	vertWords: null,
	quadCount: 0,
	batchTex: null,
	batchBlend: BLEND_OVER,
	flushQueued: false,
	// a texture for each picture drawn, a plain white one for shapes, and colors read so far
	textures: new WeakMap(),
	// every texture and offscreen target made, held loosely, so a card given back after it was lost
	// can make each again in place for whatever still holds it
	held: [],
	white: null,
	colors: new Map(),
	// the loading word, drawn by the browser at the shown size before the fonts arrive
	loadingWord: null,
	// the current placing from drawing pixels to target pixels
	ma: 1,
	mb: 0,
	mc: 0,
	md: 1,
	me: 0,
	mf: 0,

	// The current room's view in room pixels, the default room width before the first room is up.
	viewW() {
		return game.curroom ? game.curroom.wd : DEFAULT_ROOM_W;
	},

	viewH() {
		return game.curroom ? game.curroom.ht : DEFAULT_ROOM_W * 9 / 16;
	},

	// Sizes the page canvas to the window. Pixel perfect shows it at the largest whole multiple that
	// fits, with real pixels matching the screen's, and the canvas holds that multiple. Otherwise it
	// fills the window at the view's shape, and the canvas holds the real screen pixels of that shown
	// size, so the browser has nothing to stretch. The offscreen frames hold the smallest whole
	// multiple of the room view that covers the shown size, so game pixels stay square inside them and
	// the last pass shrinks them a little onto the page rather than enlarging them.
	fitCanvas(canvas, winW, winH, pixelRatio) {
		const viewW = this.viewW();
		const viewH = this.viewH();
		const room = Math.min(winW / viewW, winH / viewH);
		const fit = this.pixelPerfect ? Math.max(1, Math.floor(room)) : room;
		let scale = this.pixelPerfect ? Math.round(fit * pixelRatio) : Math.ceil(fit * pixelRatio - SCALE_SNAP);
		scale = Math.max(1, scale);
		canvas.style.width = (viewW * fit) + "px";
		canvas.style.height = (viewH * fit) + "px";
		const pageW = this.pixelPerfect ? viewW * scale : Math.max(1, Math.round(viewW * fit * pixelRatio));
		const pageH = this.pixelPerfect ? viewH * scale : Math.max(1, Math.round(viewH * fit * pixelRatio));
		canvas.style.position = "absolute";
		canvas.style.left = "50%";
		canvas.style.top = "50%";
		canvas.style.transform = "translate(-50%, -50%)";
		canvas.style.imageRendering = this.pixelPerfect ? "pixelated" : "auto";
		if (this.card === CARD_UNSTARTED) this.startCard(canvas);
		this.flush();
		canvas.width = pageW;
		canvas.height = pageH;
		this.screenScale = scale;
		this.targetScale = scale;
		this.fittedViewW = viewW;
		if (this.card === CARD_LIVE) this.fitTargets(canvas);
	},

	// The page's own target and the offscreen frames at the whole multiple, with drawing pointed
	// at the page, and the two in between pictures at the same whole multiple. The offscreen frames
	// are read smoothly, so the last pass can shrink them between their pixels; the passes before it
	// read single pixels of them, which ignores the smoothing.
	fitTargets(canvas) {
		const gl = this.gl;
		this.screen = { fb: null, tex: null, width: canvas.width, height: canvas.height, flip: false };
		this.scene = this.surface(this.scene, this.viewW() * this.screenScale, this.viewH() * this.screenScale);
		this.over = this.surface(this.over, this.viewW() * this.screenScale, this.viewH() * this.screenScale);
		this.postA = this.surface(this.postA, this.viewW() * this.screenScale, this.viewH() * this.screenScale);
		this.postB = this.surface(this.postB, this.viewW() * this.screenScale, this.viewH() * this.screenScale);
		this.layerPost = this.surface(this.layerPost, this.viewW() * this.screenScale, this.viewH() * this.screenScale);
		for (const t of [this.scene, this.over, this.postA, this.postB, this.layerPost]) {
			gl.bindTexture(gl.TEXTURE_2D, t.tex);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		}
		this.main = this.screen;
		this.target = null;
		this.setTarget(this.screen);
	},

	// Gets the drawing context and builds what drawing needs. Without WebGL 2 the canvas gives way
	// to a line of page text saying so, nothing is ever drawn, and the game runs on, so the renderer
	// key can still switch back. A card the browser takes away stops drawing until it is given back,
	// then everything on it is built again.
	startCard(canvas) {
		const gl = canvas.getContext("webgl2", GL_CONTEXT);
		if (gl === null) {
			this.card = CARD_FAILED;
			const note = document.createElement("div");
			note.textContent = CARD_FAILED_TEXT;
			note.style.color = CARD_FAILED_COLOR;
			note.style.font = CARD_FAILED_FONT;
			canvas.style.display = "none";
			canvas.parentNode.insertBefore(note, canvas);
			return;
		}
		this.gl = gl;
		canvas.addEventListener("webglcontextlost", (e) => {
			// asking for the card back
			e.preventDefault();
			this.card = CARD_LOST;
			this.quadCount = 0;
		});
		canvas.addEventListener("webglcontextrestored", () => {
			this.buildCard();
			for (const ref of this.held) {
				const t = ref.deref();
				if (t !== undefined) this.remake(t);
			}
			this.held = this.held.filter((ref) => ref.deref() !== undefined);
			// the canvas zoom's copy is made again at its next use, since it has no picture or target to remake
			this.debugZoomTex = null;
			this.card = CARD_LIVE;
			this.fitTargets(canvas);
		});
		this.buildCard();
		this.card = CARD_LIVE;
	},

	// The programs, the corner store, the blends and the white texture, made fresh on the card.
	buildCard() {
		const gl = this.gl;
		this.batchProgram = this.program(BATCH_VERTEX_SHADER, BATCH_FRAGMENT_SHADER, ["aPos", "aUv", "aCol", "aMode", "aRect", "aStep"]);
		this.batchSize = gl.getUniformLocation(this.batchProgram, "uSize");
		gl.useProgram(this.batchProgram);
		this.batchSolid = gl.getUniformLocation(this.batchProgram, "uSolid");
		gl.uniform1f(this.batchSolid, this.shader.outline_solid);
		this.shaderPrograms = {};
		if (typeof SHADER_TYPES !== "undefined") {
			for (const type of Object.keys(SHADER_TYPES)) this.shaderProgramFor(type);
		}
		this.blitProgram = this.program(PRESENT_VERTEX_SHADER, BLIT_FRAGMENT_SHADER, []);
		this.blitAt = {};
		for (const name of ["uWidth", "uHeight"]) {
			this.blitAt[name] = gl.getUniformLocation(this.blitProgram, name);
		}

		this.vertFloats = new Float32Array(this.verts);
		this.vertWords = new Uint32Array(this.verts);
		this.corners = gl.createVertexArray();
		gl.bindVertexArray(this.corners);
		this.cornerBuffer = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
		gl.bufferData(gl.ARRAY_BUFFER, this.verts.byteLength, gl.DYNAMIC_DRAW);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, VERTEX_BYTES, 0);
		gl.enableVertexAttribArray(1);
		gl.vertexAttribPointer(1, 2, gl.FLOAT, false, VERTEX_BYTES, 8);
		gl.enableVertexAttribArray(2);
		gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, VERTEX_BYTES, 16);
		gl.enableVertexAttribArray(3);
		gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, true, VERTEX_BYTES, 20);
		gl.enableVertexAttribArray(4);
		gl.vertexAttribPointer(4, 4, gl.UNSIGNED_SHORT, false, VERTEX_BYTES, 24);
		gl.enableVertexAttribArray(5);
		gl.vertexAttribPointer(5, 2, gl.UNSIGNED_SHORT, false, VERTEX_BYTES, 32);
		// every picture is two triangles over its four corners
		const order = new Uint16Array(QUAD_CAPACITY * 6);
		for (let q = 0; q < QUAD_CAPACITY; q++) {
			order.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
		}
		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
		this.noCorners = gl.createVertexArray();
		gl.bindVertexArray(null);

		this.blends = [];
		this.blends[BLEND_OVER] = [gl.ONE, gl.ONE_MINUS_SRC_ALPHA];
		this.blends[BLEND_KEEP_COVERED] = [gl.ZERO, gl.SRC_ALPHA];
		this.blends[BLEND_CUT] = [gl.ZERO, gl.ONE_MINUS_SRC_ALPHA];
		gl.enable(gl.BLEND);
		// pictures arrive multiplied by their own see through amount, as colors are
		gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
		const tex = this.newTexture();
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
		this.white = { tex: tex, width: 1, height: 1, flip: false };
	},

	// A program from its two shaders, with the corner inputs at fixed places.
	program(vertexSource, fragmentSource, inputs) {
		const gl = this.gl;
		const p = gl.createProgram();
		for (const [kind, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
			const s = gl.createShader(kind);
			gl.shaderSource(s, source);
			gl.compileShader(s);
			if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("shader would not build: " + gl.getShaderInfoLog(s));
			gl.attachShader(p, s);
		}
		inputs.forEach((name, i) => gl.bindAttribLocation(p, i, name));
		gl.linkProgram(p);
		if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("program would not link: " + gl.getProgramInfoLog(p));
		return p;
	},

	// A texture read by nearest pixel and never repeated, matching the 2D drawing with smoothing off.
	newTexture() {
		const gl = this.gl;
		const tex = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, tex);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		return tex;
	},

	// A picture's texture, sent to the card the first time it is drawn and kept with the picture, so
	// new art is a new picture and gets its own.
	// Nothing comes back while the card is not drawing.
	texture(image) {
		if (this.card !== CARD_LIVE) return null;
		let t = this.textures.get(image);
		if (t === undefined) {
			t = { tex: null, fb: null, image: image, width: image.naturalWidth || image.width,
				height: image.naturalHeight || image.height, flip: false };
			this.remake(t);
			this.textures.set(image, t);
			this.held.push(new WeakRef(t));
		}
		return t;
	},

	// Makes a texture or an offscreen target on the card, at its size, from its picture when it has one.
	remake(t) {
		const gl = this.gl;
		t.tex = this.newTexture();
		if (t.image !== null) {
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.image);
			return;
		}
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, t.width, t.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
		t.fb = gl.createFramebuffer();
		gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
		gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
		// the target bound for drawing has just changed, so the next one asked for is bound again
		this.target = null;
	},

	// An offscreen target of a size, the one given when it already is that size. Drawn into upside
	// down by the card's own count, so it is read back flipped.
	surface(old, w, h) {
		if (old && old.width === w && old.height === h) return old;
		const gl = this.gl;
		this.flush();
		if (old) {
			gl.deleteFramebuffer(old.fb);
			gl.deleteTexture(old.tex);
			this.held = this.held.filter((ref) => ref.deref() !== old);
		}
		const t = { tex: null, fb: null, image: null, width: w, height: h, flip: true };
		this.remake(t);
		this.held.push(new WeakRef(t));
		return t;
	},

	// Points drawing at a target, sending what was waiting for the last one first.
	setTarget(t) {
		if (t === this.target) return;
		this.flush();
		this.target = t;
		this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, t.fb);
		this.gl.viewport(0, 0, t.width, t.height);
	},

	// clears the current target to see through
	clearTarget() {
		const gl = this.gl;
		this.flush();
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
	},

	// Sends the waiting pictures to the card in one draw.
	flush() {
		if (this.quadCount === 0) return;
		const gl = this.gl;
		gl.useProgram(this.batchProgram);
		gl.uniform2f(this.batchSize, this.target.width, this.target.height);
		gl.bindVertexArray(this.corners);
		gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
		// a fresh store each time, so the card never waits on the last draw still reading it, and only
		// as big as this batch, since a texture change can send a batch of a single picture
		gl.bufferData(gl.ARRAY_BUFFER, this.vertFloats.subarray(0, this.quadCount * 4 * VERTEX_WORDS), gl.STREAM_DRAW);
		gl.bindTexture(gl.TEXTURE_2D, this.batchTex.tex);
		const b = this.blends[this.batchBlend];
		gl.blendFunc(b[0], b[1]);
		gl.drawElements(gl.TRIANGLES, this.quadCount * 6, gl.UNSIGNED_SHORT, 0);
		this.quadCount = 0;
	},

	// Readies the list for one more picture from a texture with a blend, sending it first when it
	// holds another texture or blend or is full. Whether the card takes it; only a drawing card does.
	use(t, blend) {
		if (this.card !== CARD_LIVE) return false;
		if (this.quadCount > 0 && (t !== this.batchTex || blend !== this.batchBlend || this.quadCount === QUAD_CAPACITY)) this.flush();
		this.batchTex = t;
		this.batchBlend = blend;
		if (!this.flushQueued) {
			this.flushQueued = true;
			queueMicrotask(() => {
				this.flushQueued = false;
				this.flush();
			});
		}
		return true;
	},

	// One corner of the picture being added, placed by the current placing.
	corner(i, x, y, u, v, color, mode) {
		const at = (this.quadCount * 4 + i) * VERTEX_WORDS;
		const f = this.vertFloats;
		f[at] = this.ma * x + this.mc * y + this.me;
		f[at + 1] = this.mb * x + this.md * y + this.mf;
		f[at + 2] = u;
		f[at + 3] = v;
		this.vertWords[at + 4] = color;
		this.vertWords[at + 5] = mode;
	},

	// A part of a texture onto a box, both given from their top left corner, in a color and kind.
	quad(t, sx, sy, sw, sh, dx, dy, dw, dh, color, mode, blend) {
		if (!this.use(t, blend)) return;
		this.quadCorners(t, sx, sy, sw, sh, dx, dy, dw, dh, color, mode);
		this.quadCount++;
	},

	// An outline round a frame's shape, its box grown by the width each way, in picture pixels,
	// which the frame's box from a spot covers one to one. Only outlines read the frame's box and the
	// width, so other pictures leave those parts of their corners as they were.
	outlineQuad(t, f, dx, dy, wx, wy, color) {
		if (!this.use(t, BLEND_OVER)) return;
		this.quadCorners(t, f[0] - wx, f[1] - wy, f[2] + wx * 2, f[3] + wy * 2, dx - wx, dy - wy, f[2] + wx * 2, f[3] + wy * 2,
			color, MODE_OUTLINE);
		const near = (f[0] | (f[1] << 16)) >>> 0;
		const far = ((f[0] + f[2]) | ((f[1] + f[3]) << 16)) >>> 0;
		const step = (Math.min(0xffff, Math.round(wx * OUTLINE_STEP_UNITS))
			| (Math.min(0xffff, Math.round(wy * OUTLINE_STEP_UNITS)) << 16)) >>> 0;
		for (let i = 0; i < 4; i++) {
			const at = (this.quadCount * 4 + i) * VERTEX_WORDS;
			this.vertWords[at + 6] = near;
			this.vertWords[at + 7] = far;
			this.vertWords[at + 8] = step;
		}
		this.quadCount++;
	},

	// the four corners of a picture part onto a box, for the picture being added
	quadCorners(t, sx, sy, sw, sh, dx, dy, dw, dh, color, mode) {
		const u0 = sx / t.width;
		const u1 = (sx + sw) / t.width;
		const v0 = t.flip ? 1 - sy / t.height : sy / t.height;
		const v1 = t.flip ? 1 - (sy + sh) / t.height : (sy + sh) / t.height;
		this.corner(0, dx, dy, u0, v0, color, mode);
		this.corner(1, dx + dw, dy, u1, v0, color, mode);
		this.corner(2, dx + dw, dy + dh, u1, v1, color, mode);
		this.corner(3, dx, dy + dh, u0, v1, color, mode);
	},

	// Any four sided shape in one color, corners in order around it.
	shape(x0, y0, x1, y1, x2, y2, x3, y3, color, blend) {
		if (!this.use(this.white, blend)) return;
		this.corner(0, x0, y0, 0, 0, color, MODE_PICTURE);
		this.corner(1, x1, y1, 0, 0, color, MODE_PICTURE);
		this.corner(2, x2, y2, 0, 0, color, MODE_PICTURE);
		this.corner(3, x3, y3, 0, 0, color, MODE_PICTURE);
		this.quadCount++;
	},

	// a filled box in the current placing
	fill(x, y, w, h, color) {
		this.quad(this.white, 0, 0, 1, 1, x, y, w, h, color, MODE_PICTURE, BLEND_OVER);
	},

	// A one pixel wide stroke around a path through these corners, drawn as four bars that never
	// overlap, so a faded outline has the same fade all round.
	strokeBox(x, y, w, h, color) {
		if (w === 0 && h === 0) return;
		const l = x - 0.5;
		const t = y - 0.5;
		if (h === 0) {
			this.fill(x, t, w, 1, color);
			return;
		}
		if (w === 0) {
			this.fill(l, y, 1, h, color);
			return;
		}
		this.fill(l, t, w + 1, 1, color);
		this.fill(l, t + h, w + 1, 1, color);
		if (h > 1) {
			this.fill(l, t + 1, 1, h - 1, color);
			this.fill(l + w, t + 1, 1, h - 1, color);
		}
	},

	// a one pixel wide line with square cut ends, which a line of no length does not show
	strokeLine(x1, y1, x2, y2, color) {
		const len = Math.hypot(x2 - x1, y2 - y1);
		if (len === 0) return;
		const nx = -(y2 - y1) / len * 0.5;
		const ny = (x2 - x1) / len * 0.5;
		this.shape(x1 + nx, y1 + ny, x2 + nx, y2 + ny, x2 - nx, y2 - ny, x1 - nx, y1 - ny, color, BLEND_OVER);
	},

	// a circle in the current placing, as a fan of thin slices
	circle(cx, cy, r, color, blend) {
		const step = Math.PI * 2 / CIRCLE_SEGMENTS;
		for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
			const x0 = cx + Math.cos(i * step) * r;
			const y0 = cy + Math.sin(i * step) * r;
			const x1 = cx + Math.cos((i + 1) * step) * r;
			const y1 = cy + Math.sin((i + 1) * step) * r;
			this.shape(cx, cy, x0, y0, x1, y1, x1, y1, color, blend);
		}
	},

	// a whole offscreen target onto a box in the current placing
	drawSurface(t, dx, dy, dw, dh, blend) {
		this.quad(t, 0, 0, t.width, t.height, dx, dy, dw, dh, OPAQUE_WHITE, MODE_PICTURE, blend);
	},

	// Builds and caches the card program and uniform places for one registered shader kind.
	shaderProgramFor(type) {
		if (this.shaderPrograms[type] !== undefined) return this.shaderPrograms[type];
		if (typeof SHADER_TYPES === "undefined" || SHADER_TYPES[type] === undefined) return null;
		const def = SHADER_TYPES[type];
		const gl = this.gl;
		const program = this.program(PRESENT_VERTEX_SHADER, def.fragment, []);
		const at = {};
		for (const name of ["uSceneScale", "uWidth", "uHeight", "uMix", "uLayerPass", "uLayer"]) {
			at[name] = gl.getUniformLocation(program, name);
		}
		if (Array.isArray(def.uniforms)) {
			for (const name of def.uniforms) {
				at[name] = gl.getUniformLocation(program, name);
			}
		}
		const rec = { program: program, at: at };
		this.shaderPrograms[type] = rec;
		return rec;
	},

	// Runs one registered shader pass from one full-multiple picture into another of the same size,
	// telling the shader whether it runs on one layer alone.
	runShaderPass(from, to, entry, def, layerPass) {
		const rec = this.shaderProgramFor(entry.type);
		if (rec === null) return false;
		const gl = this.gl;
		this.setTarget(to);
		this.flush();
		const at = rec.at;
		gl.useProgram(rec.program);
		if (at.uSceneScale !== null) gl.uniform1f(at.uSceneScale, this.screenScale);
		if (at.uWidth !== null) gl.uniform1f(at.uWidth, to.width);
		if (at.uHeight !== null) gl.uniform1f(at.uHeight, to.height);
		if (at.uMix !== null) gl.uniform1f(at.uMix, entry.mix / 100);
		if (at.uLayerPass !== null) gl.uniform1f(at.uLayerPass, layerPass ? 1 : 0);
		if (typeof def.bind === "function") def.bind(gl, at, entry, this);
		// a shader that reads its own layer as well gets that layer's picture on the second texture slot,
		// and the first slot is made active again so the picture being passed along lands there
		if (def.usesLayer === true && at.uLayer !== null) {
			gl.activeTexture(gl.TEXTURE1);
			gl.bindTexture(gl.TEXTURE_2D, this.layerPost.tex);
			gl.uniform1i(at.uLayer, 1);
		}
		gl.activeTexture(gl.TEXTURE0);
		gl.bindVertexArray(this.noCorners);
		gl.bindTexture(gl.TEXTURE_2D, from.tex);
		gl.disable(gl.BLEND);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		gl.enable(gl.BLEND);
		return true;
	},

	// Runs the active shaders of one setup in order on a picture at the whole multiple, taking
	// turns between the two in between pictures, and gives back the picture holding the result.
	// When a stack choice is given, only the shaders on that side of it run.
	runShaderChain(start, sh, stack) {
		let from = start;
		let next = this.postA;
		if (sh && sh.screen_on && Array.isArray(sh.shaders) && typeof SHADER_TYPES !== "undefined") {
			for (const entry of sh.shaders) {
				if (!entry || !entry.on || entry.mix <= 0) continue;
				const def = SHADER_TYPES[entry.type];
				if (def === undefined) continue;
				const uses = def.usesLayer === true;
				// a shader that reads its own layer always works on what is drawn up to that layer, so it
				// runs with the stack shaders and never on the layer alone or on the final picture
				if (uses && stack !== true) continue;
				if (stack !== null && !uses && (entry.stack === true) !== stack) continue;
				if (this.runShaderPass(from, next, entry, def, stack === false)) {
					from = next;
					next = next === this.postA ? this.postB : this.postA;
				}
			}
		}
		return from;
	},

	// Whether a layer's shader setup has any active shader, on the layer alone or on the stack.
	layerShadersActive(cfg, stack) {
		if (!cfg || !cfg.screen_on || !Array.isArray(cfg.shaders) || typeof SHADER_TYPES === "undefined") return false;
		return cfg.shaders.some((entry) => {
			if (!entry || !entry.on || entry.mix <= 0) return false;
			const def = SHADER_TYPES[entry.type];
			return def !== undefined && def.usesLayer !== true && (entry.stack === true) === stack;
		});
	},

	// Whether a layer's shader setup has an active shader that reads the layer itself.
	layerUsesLayer(cfg) {
		if (!cfg || !cfg.screen_on || !Array.isArray(cfg.shaders) || typeof SHADER_TYPES === "undefined") return false;
		return cfg.shaders.some((entry) => {
			if (!entry || !entry.on || entry.mix <= 0) return false;
			const def = SHADER_TYPES[entry.type];
			return def !== undefined && def.usesLayer === true;
		});
	},

	// The shader setup a layer draws with: the lab's while it overrides the room, otherwise the
	// layer's own from its setup block.
	layerShaderCfg(lyr) {
		if (Draw.shaderLayerLive !== undefined) return Draw.shaderLayerLive(lyr);
		return lyr.shaderCfg;
	},

	// Before a layer draws: when it has active shaders of its own, it draws alone into its own
	// see through picture, so those shaders only touch that layer.
	beginLayerShaders(lyr) {
		this.layerAlone = null;
		if (this.main !== this.scene) return;
		const cfg = this.layerShaderCfg(lyr);
		// a shader that reads the layer itself needs the layer drawn alone too
		if (!this.layerShadersActive(cfg, false) && !this.layerUsesLayer(cfg)) return;
		this.layerAlone = lyr;
		this.main = this.layerPost;
		this.setTarget(this.layerPost);
		this.clearTarget();
	},

	// After a layer drew: its own shaders run on its picture alone, keeping its see through parts,
	// and the result is laid over the room. Then its stack shaders run on the room, before the
	// next layer draws on top, leaving the result in the room's frame.
	endLayerShaders(lyr) {
		const cfg = this.layerShaderCfg(lyr);
		if (this.layerAlone === lyr) {
			this.flush();
			if (this.layerUsesLayer(cfg)) {
				// the layer alone is read by its shaders, so it is never laid over the room; its own shaders
				// still run on it first, and the result is kept in its picture so the in between
				// pictures are free for the passes on the room
				const gl = this.gl;
				const alone = this.runShaderChain(this.layerPost, cfg, false);
				if (alone !== this.layerPost) {
					this.setTarget(this.layerPost);
					this.flush();
					gl.disable(gl.BLEND);
					this.matrix(1, 0, 0, 1, 0, 0);
					this.drawSurface(alone, 0, 0, alone.width, alone.height, BLEND_OVER);
					gl.enable(gl.BLEND);
				}
				this.main = this.scene;
				this.setTarget(this.scene);
				this.layerAlone = null;
				// the shaders that read the layer and the stack shaders run on the room in their list order
				const done = this.runShaderChain(this.scene, cfg, true);
				if (done !== this.scene) {
					this.setTarget(this.scene);
					this.flush();
					gl.disable(gl.BLEND);
					this.matrix(1, 0, 0, 1, 0, 0);
					this.drawSurface(done, 0, 0, done.width, done.height, BLEND_OVER);
					gl.enable(gl.BLEND);
				}
				this.setTarget(this.scene);
				this.targetScale = this.screenScale;
				this.matrix(this.screenScale, 0, 0, this.screenScale, 0, 0);
				return;
			}
			const done = this.runShaderChain(this.layerPost, cfg, false);
			this.main = this.scene;
			this.setTarget(this.scene);
			this.targetScale = this.screenScale;
			this.matrix(this.screenScale, 0, 0, this.screenScale, 0, 0);
			this.drawSurface(done, 0, 0, this.viewW(), this.viewH(), BLEND_OVER);
			this.layerAlone = null;
		}
		if (this.main !== this.scene || !this.layerShadersActive(cfg, true)) return;
		this.flush();
		const done = this.runShaderChain(this.scene, cfg, true);
		if (done !== this.scene) {
			this.setTarget(this.scene);
			this.flush();
			const gl = this.gl;
			gl.disable(gl.BLEND);
			this.matrix(1, 0, 0, 1, 0, 0);
			this.drawSurface(done, 0, 0, done.width, done.height, BLEND_OVER);
			gl.enable(gl.BLEND);
		}
		this.setTarget(this.scene);
		this.targetScale = this.screenScale;
		this.matrix(this.screenScale, 0, 0, this.screenScale, 0, 0);
	},

	// The room's offscreen frame onto the page. When screen effects are asked for and on, every
	// active shader in the list runs in order at the whole multiple, taking turns between the two
	// in between pictures. What comes out last is shrunk onto the page. What is drawn over the
	// room goes into the other offscreen frame after this.
	present(runShaders) {
		const from = runShaders ? this.runShaderChain(this.scene, this.shader, null) : this.scene;
		this.blit(from, false);
		this.main = this.screen;
	},

	// The offscreen frame of what goes over the room onto the page, shrunk smoothly with no
	// screen effects and laid over what is there, so its see through parts leave the room showing.
	presentOver() {
		this.blit(this.over, true);
	},

	// One picture at the whole multiple shrunk onto the page by the last pass, smoothly between its
	// pixels, either replacing what is on the page or laid over it.
	blit(from, over) {
		const gl = this.gl;
		this.setTarget(this.screen);
		this.flush();
		const at = this.blitAt;
		gl.useProgram(this.blitProgram);
		gl.uniform1f(at.uWidth, this.screen.width);
		gl.uniform1f(at.uHeight, this.screen.height);
		gl.bindVertexArray(this.noCorners);
		gl.bindTexture(gl.TEXTURE_2D, from.tex);
		if (over) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		else gl.disable(gl.BLEND);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		if (!over) gl.enable(gl.BLEND);
	},

	// Starts the offscreen frame for what goes over the room, cleared to see through, drawn at the
	// same whole multiple as the room.
	startOver() {
		this.main = this.over;
		this.setTarget(this.over);
		this.clearTarget();
		this.targetScale = this.screenScale;
		this.matrix(this.screenScale, 0, 0, this.screenScale, 0, 0);
	},

	// A color written as a hash and three or six hex digits, as red, green and blue from 0 to 255.
	colorOf(c) {
		let rgb = this.colors.get(c);
		if (rgb === undefined) {
			const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
			if (m === null) throw new Error("color not understood: " + c);
			let hex = m[1];
			if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
			const n = parseInt(hex, 16);
			rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
			this.colors.set(c, rgb);
		}
		return rgb;
	},

	// A color and fade as one corner color, multiplied by the fade. A fade outside nothing to
	// full is held to it.
	rgba(c, alpha) {
		const rgb = this.colorOf(c);
		const a = Math.min(1, Math.max(0, alpha));
		return (Math.round(rgb[0] * a) | (Math.round(rgb[1] * a) << 8) | (Math.round(rgb[2] * a) << 16) | (Math.round(a * 255) << 24)) >>> 0;
	},

	// A blend color and fade; no color leaves the picture as it is, as the 2D drawing does.
	tint(c, alpha) {
		return this.rgba(c ? c : NO_TINT, alpha);
	},

	// The loading screen, laid out on the overlay grid, which the canvas may not match a whole
	// number of times, with the bar filled to the share of files that have arrived.
	loading(share) {
		if (this.card !== CARD_LIVE) return;
		const guiScale = this.screenScale * this.viewW() / GUI_W;
		this.startOver();
		this.matrix(guiScale, 0, 0, guiScale, 0, 0);
		this.fill(0, 0, GUI_W, GUI_H, this.rgba(LOADING_BG_COLOR, 1));
		const barx = Math.floor((GUI_W - LOADING_BAR_W) / 2);
		const bary = Math.floor((GUI_H - LOADING_BAR_H) / 2);
		this.fill(barx, bary, LOADING_BAR_W, LOADING_BAR_H, this.rgba(LOADING_BAR_BACK_COLOR, 1));
		this.fill(barx, bary, Math.round(LOADING_BAR_W * share), LOADING_BAR_H, this.rgba(LOADING_BAR_COLOR, 1));

		// the word's middle bottom sits over the bar, placed on whole page pixels
		const word = this.loadingLabel(guiScale);
		const t = word.picture;
		this.matrix(1, 0, 0, 1, 0, 0);
		this.quad(t, 0, 0, t.width, t.height, Math.round(GUI_W / 2 * guiScale - t.width / 2),
			Math.round((bary - LOADING_TEXT_GAP) * guiScale - word.up), t.width, t.height, OPAQUE_WHITE, MODE_PICTURE, BLEND_OVER);
		// nothing is behind the loading screen, so the page is cleared before it goes on
		this.setTarget(this.screen);
		this.clearTarget();
		this.presentOver();
		this.main = this.screen;
	},

	// The loading word comes before the game's own fonts, so the browser draws it once in its
	// font at the size it shows, kept as a picture until the size changes.
	loadingLabel(scale) {
		if (this.loadingWord !== null && this.loadingWord.scale === scale) return this.loadingWord;
		const canvas = this.makeCanvas(1, 1);
		const g = canvas.getContext("2d");
		g.font = LOADING_FONT;
		g.textBaseline = "bottom";
		const m = g.measureText(LOADING_TEXT);
		const up = Math.ceil(m.actualBoundingBoxAscent * scale) + 1;
		const down = Math.ceil(Math.max(0, m.actualBoundingBoxDescent) * scale) + 1;
		const w = Math.ceil(m.width * scale) + 2;
		// a new size forgets the drawing settings
		canvas.width = w;
		canvas.height = up + down;
		g.setTransform(scale, 0, 0, scale, 0, 0);
		g.font = LOADING_FONT;
		g.textAlign = "center";
		g.textBaseline = "bottom";
		g.fillStyle = LOADING_TEXT_COLOR;
		g.fillText(LOADING_TEXT, w / 2 / scale, up / scale);
		this.loadingWord = { scale: scale, picture: this.texture(canvas), up: up };
		return this.loadingWord;
	},

	// ------------------------------------------------------------ placing

	matrix(a, b, c, d, e, f) {
		this.ma = a;
		this.mb = b;
		this.mc = c;
		this.md = d;
		this.me = e;
		this.mf = f;
	},

	translate(x, y) {
		this.me += this.ma * x + this.mc * y;
		this.mf += this.mb * x + this.md * y;
	},

	scale(sx, sy) {
		this.ma *= sx;
		this.mb *= sx;
		this.mc *= sy;
		this.md *= sy;
	},

	// turns by an angle in radians, clockwise on the screen as the 2D drawing turns
	rotate(r) {
		const cos = Math.cos(r);
		const sin = Math.sin(r);
		const a = this.ma;
		const b = this.mb;
		this.ma = a * cos + this.mc * sin;
		this.mb = b * cos + this.md * sin;
		this.mc = this.mc * cos - a * sin;
		this.md = this.md * cos - b * sin;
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

	// starts every drawing call from the current layer's stretch
	resetTransform() {
		const b = this.base;
		const k = this.targetScale;
		this.matrix(b.sx * k, 0, 0, b.sy * k, b.ox * k, b.oy * k);
	},

	// ------------------------------------------------------------ sprites

	// The engine's sprite draw: a frame placed by its origin at a spot in the current target,
	// stretched, turned counterclockwise in degrees, multiplied by a color and faded.
	// Frame numbers wrap around the frame count both ways.
	// Given an outline color it draws only a rim round the frame's shape in that color, one room
	// pixel wide whatever the stretch, for drawing under the frame itself.
	spriteRaw(name, subimg, x, y, xscale, yscale, rot, col, alpha, outline) {
		const rec = Sprites.peek(name);
		if (!rec) return;
		const n = rec.frames ? rec.frames.length : 1;
		let fi = Math.floor(subimg) % n;
		if (fi < 0) fi += n;
		this.resetTransform();
		this.translate(x, y);
		if (rot !== 0) this.rotate(-degToRad(rot));
		this.scale(xscale, yscale);
		if (rec.image && rec.frames) {
			const f = rec.frames[fi];
			const t = this.texture(rec.image);
			if (outline) {
				this.outlineQuad(t, f, -rec.ox, -rec.oy, this.shader.outline_width / Math.abs(xscale || 1), this.shader.outline_width / Math.abs(yscale || 1),
					this.rgba(outline, alpha));
				return;
			}
			this.quad(t, f[0], f[1], f[2], f[3], -rec.ox, -rec.oy, f[2], f[3], this.tint(col, alpha), MODE_PICTURE, BLEND_OVER);
		} else if (rec.guessed) {
			this.fill(-rec.ox, -rec.oy, rec.w, rec.h, this.tint(col, alpha * MISSING_PICTURE_ALPHA));
		}
	},


	// The pulsing outline on the one thing the player would act on, drawn under its picture, at a
	// screen position. Nothing is drawn for anything else, or while it is carried.
	inViewRaw(s, name, subimg, x, y, xscale, yscale, rot) {
		if (!s.inview || s.carriedBy) return;
		const sh = this.shader;
		const pulse = sh.inview_alpha + Math.sin(game.frames / GAME_FPS * sh.inview_speed * Math.PI * 2) * sh.inview_pulse;
		this.spriteRaw(name, subimg, x, y, xscale, yscale, rot, NO_TINT, s.alpha * pulse,
			s.pickupable ? sh.inview_pickup_color : sh.inview_acton_color);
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
		this.resetTransform();
		this.translate(Math.floor(x) - Math.floor(this.curdrawoffx), Math.floor(y) - Math.floor(this.curdrawoffy));
		this.scale(xscale, yscale);
		this.quad(this.texture(rec.image), f[0] + left, f[1] + top, w, h, 0, 0, w, h, this.tint(col, alpha), MODE_PICTURE, BLEND_OVER);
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
	// Copies across are drawn before copies down, as one by one drawing did. Each copy is one more
	// picture in the same draw to the card, so there is nothing to gain from a repeating fill.
	spriteGrid(name, subimg, x, y, across, down, stepx, stepy, xscale, yscale, rot, col, alpha) {
		if (!(across > 0) || !(down > 0)) return;
		for (let j = 0; j < across; j++) {
			for (let k = 0; k < down; k++) this.spriteRaw(name, subimg, x + j * stepx, y + k * stepy, xscale, yscale, rot, col, alpha);
		}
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
		this.resetTransform();
		const color = this.rgba(this.color, this.alpha);
		if (outline) this.strokeBox(Math.min(l, r) + 0.5, Math.min(t, b) + 0.5, Math.abs(r - l), Math.abs(b - t), color);
		else this.fill(Math.min(l, r), Math.min(t, b), Math.abs(r - l) + 1, Math.abs(b - t) + 1, color);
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

		const color = this.tint(this.color, this.alpha);
		this.resetTransform();
		this.translate(x, y);
		if (angle) this.rotate(-degToRad(angle));
		this.scale(xscale === undefined ? 1 : xscale, yscale === undefined ? 1 : yscale);
		for (let i = 0; i < lines.length; i++) {
			const lw = this.lineWidth(font, lines[i]);
			let cx = 0;
			if (this.halign === "center") cx = -Math.floor(lw / 2);
			else if (this.halign === "right") cx = -lw;
			this.glyphRun(font, lines[i], cx, yo + i * lh, color);
		}
	},

	// One line of a font's letters from a spot in the current placing, in a corner color.
	glyphRun(font, line, x, y, color) {
		const t = this.texture(font.image);
		let cx = x;
		for (const ch of line) {
			const g = font.glyphs[ch.codePointAt(0)] || font.glyphs[32];
			if (!g) continue;
			if (g[2] > 0 && g[3] > 0) this.quad(t, g[0], g[1], g[2], g[3], cx + g[5], y, g[2], g[3], color, MODE_PICTURE, BLEND_OVER);
			cx += g[4];
		}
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
		// Without a drawing card the whole frame waits, decor animation included; parallax layers
		// catch up on the camera when drawing comes back.
		if (this.card !== CARD_LIVE) return;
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

		// the room and the popups draw into the offscreen frame until the GUI layer
		this.main = this.scene;
		this.setTarget(this.scene);
		this.targetScale = this.screenScale;
		this.matrix(this.screenScale, 0, 0, this.screenScale, 0, 0);
		// the room's backdrop color behind everything, black with no room
		this.fill(0, 0, viewW, viewH, this.rgba(rm && rm.bd_color ? rm.bd_color : SCREEN_CLEAR_COLOR, 1));
		if (!rm || rm.layers === null) {
			this.present(false);
			// the room picker and reset panel may still draw over it after the frame
			this.startOver();
			return;
		}

		// zoom: while zooming the layers are drawn at the smaller of the two zooms and stretched
		const curzoom = cam.get_cur_minzoom();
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

			// Then the room and the popups go onto the page with their scanlines, and the GUI layer
			// and what follows start their own offscreen frame, so they stay crisp and without scanlines.
			if (lyr === g.guiLayer) {
				this.present(true);
				this.startOver();
			}
			if (lyr.disabled) continue;
			this.beginLayerShaders(lyr);

			let lyrw = lyr.wd;
			let lyrh = lyr.ht;
			if (!lyr.gui) {
				lyrw = Math.floor(lyr.wd / curzoom);
				lyrh = Math.floor(lyr.ht / curzoom);
			}

			const plxXMod = 1 - lyr.plx_x;
			const plxYMod = 1 - lyr.plx_y;
			const paraxing = plxXMod !== 0 || plxYMod !== 0;
			// a layer on its own target is drawn at game pixels, so it stays snapped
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

			// a mask needs the layer on its own target
			if (buffered) {
				lyr.layerSurf = this.surface(lyr.layerSurf, lyrw, lyrh);
				this.setTarget(lyr.layerSurf);
				this.clearTarget();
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
			// as they go, a masked one is drawn on a target of its own, and a gui one is never scrolled.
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
				lyr.maskSurf = this.surface(lyr.maskSurf, lyrw, lyrh);
				this.setTarget(lyr.maskSurf);
				this.clearTarget();
				for (const mobj of lyr.mask_list) this.lpSprite(mobj);
				this.setTarget(lyr.layerSurf);
				this.matrix(1, 0, 0, 1, 0, 0);
				this.drawSurface(lyr.maskSurf, 0, 0, lyrw, lyrh, BLEND_KEEP_COVERED);

				this.setTarget(this.main);
				this.targetScale = this.screenScale;
				this.matrix(this.screenScale, 0, 0, this.screenScale, 0, 0);
				this.drawSurface(lyr.layerSurf, destx, desty, destw, desth, BLEND_OVER);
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
				const color = this.rgba(UNPORTED_COLOR, 1);
				for (let i = lyrHitsFrom; i < hits.length; i++) {
					const s = hits[i].shape;
					this.strokeBox(s.l - Math.floor(this.curdrawoffx) + 0.5, s.t - Math.floor(this.curdrawoffy) + 0.5, s.r - s.l, s.b - s.t, color);
				}
			}
			this.endLayerShaders(lyr);
		}
		// a room whose layers never reached the GUI layer still goes onto the page, without scanlines as
		// the 2D one shows it
		if (this.main === this.scene) {
			this.present(false);
			this.startOver();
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
		// the GUI layer and screens go onto the page before the canvas zoom, so the zoom takes them too
		this.presentOver();
		this.debugZoomFrame();
		// the debug overlay, key help and what draws after the frame go into their own frame afresh,
		// and are put on the page once the frame is done
		this.startOver();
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

	// Puts what drew over the room after the canvas zoom, the debug overlay, key help, room picker and
	// reset panel, onto the page. Called once the frame and those panels have drawn.
	finishFrame() {
		if (this.card !== CARD_LIVE) return;
		this.presentOver();
		this.main = this.screen;
	},

	// Outline and name over an object that only stands in for now, the name in the game's own
	// smallest font.
	unportedMarker(o) {
		const s = maskShape(o, o.x, o.y - o.z);
		if (!s) return;
		this.resetTransform();
		const l = s.l - Math.floor(this.curdrawoffx);
		const t = s.t - Math.floor(this.curdrawoffy);
		this.strokeBox(l + 0.5, t + 0.5, s.r - s.l, s.b - s.t, this.rgba(UNPORTED_COLOR, 1));
		const font = this.fonts[UNPORTED_LABEL_FONT] || this.fonts[FONT_FALLBACK];
		if (font) this.glyphRun(font, o.constructor.name, l + 1, t + 1, this.rgba(UNPORTED_LABEL_COLOR, 1));
	},

	// The spotlight: an offscreen target the size of the view, in game pixels, filled with the dark
	// at the opacity the see through amount leaves, with a circle cut out around whoever the camera
	// follows, placed as the main layers place them, then laid over the view where those layers
	// land, shake and zoom stretch included. The target is kept and made again only when the view
	// size changes.
	spotlight(g, shx, shy, viewW, viewH) {
		const cam = g.cam;
		const rm = g.curroom;
		const curzoom = cam.get_cur_minzoom();
		const vieww = Math.floor(rm.wd / curzoom);
		const viewh = Math.floor(rm.ht / curzoom);
		this.spotlightSurf = this.surface(this.spotlightSurf, vieww, viewh);
		this.setTarget(this.spotlightSurf);
		this.clearTarget();
		this.matrix(1, 0, 0, 1, 0, 0);
		this.fill(0, 0, vieww, viewh, this.rgba(SPOTLIGHT_DARK_COLOR, 1 - g.spotnota));

		const offx = Math.floor(cam.scrox + (rm.wd - vieww) / 2);
		const offy = Math.floor(cam.scroy + (rm.ht - viewh) / 2);
		const slx = cam.follow.x - offx;
		const sly = cam.follow.y - offy;
		if (g.spotlightRad > 0) this.circle(slx, sly, g.spotlightRad, this.rgba(SPOTLIGHT_DARK_COLOR, 1), BLEND_CUT);

		const zoomdif = cam.curzoom - curzoom;
		let zoffw = 0;
		let zoffh = 0;
		if (zoomdif !== 0) {
			zoffw = viewW * (zoomdif / curzoom);
			zoffh = viewH * (zoomdif / curzoom);
		}
		this.setTarget(this.main);
		this.matrix(this.screenScale, 0, 0, this.screenScale, 0, 0);
		this.drawSurface(this.spotlightSurf, -Math.floor(zoffw / 2) + shx, -Math.floor(zoffh / 2) + shy,
			viewW + zoffw, viewH + zoffh, BLEND_OVER);
	},


	// The canvas zoom: the middle of the finished frame, scanlines, the GUI layer and screens
	// included, is copied into its own texture and magnified back over the whole page with hard
	// pixels, before the debug overlay and key help, so those and what draws after the frame stay
	// at normal size.
	debugZoomFrame() {
		const z = this.debugZoom;
		if (z === 1) return;
		const gl = this.gl;
		this.setTarget(this.screen);
		this.flush();
		const w = this.screen.width;
		const h = this.screen.height;
		if (this.debugZoomTex === null) {
			this.debugZoomTex = { tex: this.newTexture(), fb: null, image: null, width: 0, height: 0, flip: true };
		}
		const t = this.debugZoomTex;
		gl.bindTexture(gl.TEXTURE_2D, t.tex);
		if (t.width !== w || t.height !== h) {
			// the page has no see-through part, so its copy has none either, or the copy is refused
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null);
			t.width = w;
			t.height = h;
		}
		gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
		const sw = w / z;
		const sh = h / z;
		this.debugPanClamp();
		const sx = (this.viewW() / 2 + this.debugPanX) / this.viewW() * w - sw / 2;
		const sy = (this.viewH() / 2 + this.debugPanY) / this.viewH() * h - sh / 2;
		// the copy counts from its bottom as the card does, so it is read back flipped
		this.matrix(1, 0, 0, 1, 0, 0);
		this.quad(t, sx, sy, sw, sh, 0, 0, w, h, OPAQUE_WHITE, MODE_PICTURE, BLEND_OVER);
		this.flush();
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
		for (const l of Debug.lines) {
			this.strokeLine((l.x1 - g.cam.scrox) * toGui + 0.5, (l.y1 - g.cam.scroy) * toGui + 0.5,
				(l.x2 - g.cam.scrox) * toGui + 0.5, (l.y2 - g.cam.scroy) * toGui + 0.5, this.rgba(l.color, 1));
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
		lines.push(this.scene.width + "," + this.scene.height + "  " + this.screen.width + "," + this.screen.height
			+ "  G:W  D:" + this.debugZoom);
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
		this.fill(lx, ly, w, h, this.rgba(INSPECT_BACK_COLOR, INSPECT_BACK_ALPHA));
		this.guiText(lx + INSPECT_PAD, ly + INSPECT_PAD, text, INSPECT_TEXT_COLOR, 1, INSPECT_FONT);
	}
};
