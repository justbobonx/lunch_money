// The game shell: loads the world, the sprites and the fonts, then runs the world at a fixed
// rate whatever the display rate. Each browser frame runs the updates that are due, then draws
// once if any ran, telling the drawing how many it covers so animation keeps update pace.

// the most steps run to catch up after a slow frame
const MAX_CATCHUP_STEPS = 2;
// A browser frame whose length is this close to one update, in milliseconds, counts as one
// update, so a display near the update rate does not drift into frames that skip an update or
// run two.
const PACE_SNAP_MIN_MS = 13;
const PACE_SNAP_MAX_MS = 20;
// every file read asks the server whether it changed, so edits show without clearing the cache
const FILE_FETCH_CACHE = "no-cache";
// player key that pauses and resumes play
const PAUSE_KEY = "Space";
// player keys that enter fullscreen and leave it again, only while in play as the pause key is
const FULLSCREEN_KEY = "Enter";
const FULLSCREEN_KEY_NUMPAD = "NumpadEnter";

// The saved game, kept in the browser: the room and the player's spot, layer and facing, and the
// world save with it. The key it is kept under, and how many updates pass between saves. It is
// also saved when the room changes and when the page closes.
const SAVE_KEY = "lunch_money_save";
const SAVE_EVERY_UPDATES = 300;
// adding this to the page address clears the save and neither reads nor writes it that visit
const NO_SAVE_PARAM = "nosave";

// The loading screen on the page canvas while the object files and sprite sheets arrive: its
// background, text and bar colours, the text's font and gap above the bar, and the bar's size,
// all in display pixels.
const LOADING_BG_COLOR = "#101018";
const LOADING_TEXT_COLOR = "#ffffff";
const LOADING_BAR_COLOR = "#6688cc";
const LOADING_BAR_BACK_COLOR = "#303040";
const LOADING_FONT = "16px monospace";
const LOADING_TEXT = "Loading";
const LOADING_TEXT_GAP = 12;
const LOADING_BAR_W = 320;
const LOADING_BAR_H = 8;

// Debug keys, all listed in the debug key table further down. The browser's own meaning of them
// is blocked. Tab switches the debug overlay and backspace shows the list, both without control.
// With control (or command): restart the room fresh with the player alive at its start spot, from
// the room as read before or, with shift too, from its file read again,
// bring the player back alive where they stand with everything else about them reset,
// open the reset panel, which clears the parts of the world save that are ticked,
// switch scanlines, and switch pixel perfect scaling against the smooth fit to the window.
// The weather key switches the weather on and off, with shift it steps to the next kind and turns
// it on. The original used W, but the browser keeps control W (and with shift) to close the tab
// and window and never lets the page have it, and control Q with shift quits the browser, so it is
// on a letter nothing else uses in the game or the editor.
// The renderer key switches between the 2D and the WebGL renderer and reloads the page, as a
// canvas cannot change its kind of drawing once it has one.
// The camera zoom keys ease the camera's zoom to the next level up or down the list, stopping at
// the ends, over the same number of updates each time, the way scripts zoom the camera.
// The canvas zoom keys, and the wheel with control held over the canvas, show the game frame
// larger or smaller by half steps, by magnifying part of it on the canvas itself, so the scanlines
// grow with the pixels and the debug overlay, key help, room picker and reset panel stay at normal
// size on top. The wheel zooms toward the mouse, keeping the spot under it in place. Dragging with
// the middle mouse button moves the magnified part around while zoomed in.
// Holding either control key shows the mouse pointer for as long as it is held.
// The spotlight key turns the spotlight on and steps it smaller on each press, then off.
const DEBUG_KEY_OVERLAY = "Tab";
const DEBUG_KEY_HELP = "Backspace";
const DEBUG_KEY_RESTART_ROOM = "KeyR";
const DEBUG_KEY_REVIVE_PLAYER = "KeyE";
const DEBUG_KEY_RESET_PANEL = "Backspace";
const DEBUG_KEY_SCANLINES = "KeyF";
const DEBUG_KEY_PIXEL_PERFECT = "KeyS";
const DEBUG_KEY_WEATHER = "KeyK";
const DEBUG_KEY_RENDERER = "KeyG";
const DEBUG_KEY_SPOTLIGHT = "KeyL";
const DEBUG_KEY_CAM_ZOOM = "KeyZ";
// The camera zoom levels the camera zoom keys step through, starting at one.
const DEBUG_CAM_ZOOM_LEVELS = [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1, 1.5, 2, 3, 4];
// how many updates a camera zoom key takes to ease to its level
const DEBUG_CAM_ZOOM_FRAMES = 30;
const DEBUG_KEY_CANVAS_ZOOM_OUT = "Comma";
const DEBUG_KEY_CANVAS_ZOOM_IN = "Period";
// Digit keys 0 to 5 switch the shader lab fade slots, with 0 returning to the room shader.
const DEBUG_KEY_SHADER_SLOTS = ["Digit0", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5"];
// The canvas zoom levels, how many times larger the game frame is shown, starting at the first:
// from one to ten in half steps.
const DEBUG_CANVAS_ZOOM_LEVELS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
// The middle mouse button, which drags the magnified part around.
const DEBUG_PAN_BUTTON = 1;
// The two control keys, either of which shows the mouse pointer while held.
const DEBUG_CTRL_CODES = ["ControlLeft", "ControlRight"];

// Whether the debug keys, the debug wheel and drag, and the control key showing the pointer are
// listened for at all. Off for a production build, where the canvas stays unzoomed and the pointer
// stays hidden as for a player.
const DEBUG_INPUT_ON = true;
// The spotlight key turns the spotlight on at the view's diagonal easing down to the first of
// these radii, each press after eases to the next, over this many updates, and past the last turns
// it off.
const DEBUG_SPOTLIGHT_RADII = [90, 60, 30];
const DEBUG_SPOTLIGHT_FRAMES = 30;
// With the arrows, the player hops this far that way, straight through anything in the way.
const DEBUG_HOP_DIST = 30;

// Where the scanline and pixel perfect switches are kept between visits, and how they start the
// first time. The overlay's own key and start are with the world and the drawing.
const SCANLINES_KEY = "lunch_money_scanlines";
const SCANLINES_AT_START = true;
const PIXEL_PERFECT_KEY = "lunch_money_pixel_perfect";
const PIXEL_PERFECT_AT_START = false;
// Where the renderer switch is kept; the page reads it under the same name to pick which renderer
// to load, before any of the game's code is there, and off is the 2D one.
const WEBGL_KEY = "lunch_money_webgl";
// what the renderer key says when this browser has no WebGL 2 to switch to
const WEBGL_MISSING_TEXT = "WebGL 2 not available";

// The mouse pointer over the page: hidden in play, shown while the debug overlay is on or the room
// picker is up.
const PLAYER_CURSOR_HIDDEN = "none";
const PLAYER_CURSOR_SHOWN = "default";

// Counts the files still to arrive and draws the loading screen each time the count changes.
// The first frame of play draws over it, so it is gone once the first room is built.
const Loading = {
	total: 0,
	loaded: 0,

	expect(count) {
		this.total += count;
		this.draw();
	},
	done() {
		this.loaded++;
		this.draw();
	},

	draw() {
		Draw.loading(this.total > 0 ? Math.min(this.loaded / this.total, 1) : 0);
	}
};

// The saved game: the room, the player's spot, layer and facing, and whether each of the room's
// layers is switched on, so the player comes back in a layer that runs. Every layer is kept, not
// just those that differ from the room file, since starting a room already switches off the areas
// away from where the player starts. The world save goes in with it: the game and object states,
// saved fields, loose items, inventories and the player's status, which come back as rooms are
// built. Nothing is saved while the player is dead, so a restore never puts them back in the middle
// of a pit. A browser that will not keep data just means nothing is saved.
const Save = {
	enabled: true,
	updates: 0,
	lastRoomi: -1,

	attach(target) {
		if (typeof location !== "undefined" && new RegExp("[?&]" + NO_SAVE_PARAM + "(&|=|$)").test(location.search || "")) {
			this.enabled = false;
			try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* nothing kept */ }
			console.log("save cleared and off for this visit");
		}
		target.addEventListener("beforeunload", () => this.write());
		target.addEventListener("pagehide", () => this.write());
	},

	// The saved game, or nothing when there is none, it is off, or it does not read right.
	// A save with no layer list just has no layers to switch.
	read() {
		if (!this.enabled) return null;
		try {
			const text = localStorage.getItem(SAVE_KEY);
			if (text === null) return null;
			const sv = JSON.parse(text);
			if (sv.world !== WORLD_NAME || typeof sv.room !== "string" || typeof sv.x !== "number" || typeof sv.y !== "number") return null;
			if (sv.layers === null || typeof sv.layers !== "object") sv.layers = {};
			return sv;
		} catch (e) {
			return null;
		}
	},

	// What a save keeps of play as it is now, or nothing when there is no room or the player is
	// dead. The layers are kept by name as switched on or not. Writing the save takes it, and so
	// does the editor's link, to carry on where it was after building the room again.
	snapshot() {
		if (game.curroom === null || game.curroom.layers === null || game.guy === null || game.guy.dead) return null;
		const guy = game.guy;
		const layers = {};
		for (const lyr of game.curroom.layers) layers[lyr.name] = !lyr.disabled;
		return {
			world: WORLD_NAME, room: game.curroom.name, x: guy.x, y: guy.y,
			layer: guy.mylayer ? guy.mylayer.name : undefined, facing: guy.facing, facingy: guy.facingy,
			layers: layers
		};
	},

	// Writes the position and the world save, the world save brought up to date first.
	write() {
		if (!this.enabled) return;
		const sv = this.snapshot();
		if (sv === null) return;
		WorldState.saveInto(sv);
		try { localStorage.setItem(SAVE_KEY, JSON.stringify(sv)); } catch (e) { /* nothing kept */ }
	},

	// Takes the save out of the browser's keeping.
	clear() {
		try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* nothing kept */ }
	},

	// Back to where a save was taken, in the room just started, unless that is not the save's room,
	// as when the saved room was not there to start in. The saved layers are switched first, through
	// the same switch scripts use, so their objects run or stop with them; a layer the room no
	// longer has is passed over. The page's start and the editor's link both come back this way.
	restore(sv) {
		if (sv === null || game.curroom === null || game.curroom.layers === null || game.curroom.name !== sv.room) return;
		for (const lyr of game.curroom.layers) {
			const on = sv.layers[lyr.name];
			if (on !== undefined) game.layerSetEnabled(lyr, on);
		}
		if (game.guy !== null) game.placeGuyAt(sv.x, sv.y, sv.layer, sv.facing, sv.facingy);
	},

	// Each update: saves on a change of room, and every so often.
	update() {
		if (game.curroomi !== this.lastRoomi) {
			this.lastRoomi = game.curroomi;
			this.updates = 0;
			this.write();
		} else if (++this.updates >= SAVE_EVERY_UPDATES) {
			this.updates = 0;
			this.write();
		}
	}
};

// The debug key table, the one list both the key catching and the help read. Each has the keys
// that set it off, whether control is held, whether shift or alt is when that matters, how the help
// names the keys and what it does, and what it does, run between updates. Switches also have
// their setting, where it is kept between visits and how it starts, and flipping one keeps the
// new setting. The weather switch shows its setting but is not kept. Holding a key down repeats
// only the hops.
const DEBUG_KEYS = [
	{
		codes: [DEBUG_KEY_OVERLAY], ctrl: false, keys: "Tab", label: "debug overlay",
		kept: DEBUG_OVERLAY_KEY, start: DRAW_STATS_AT_START,
		get: () => game.drawStats,
		set: (on) => { game.drawStats = on; }
	},
	{
		codes: [DEBUG_KEY_RESTART_ROOM], ctrl: true, shift: false, keys: "ctrl R", label: "restart room",
		// the world cleared and the room started again from the copy in memory, as the room picker does
		act: () => {
			if (game.curroom !== null && game.enterRoom(game.curroomi)) Save.write();
		}
	},
	{
		codes: [DEBUG_KEY_RESTART_ROOM], ctrl: true, shift: true, keys: "ctrl shift R", label: "restart room from file",
		// the room's file read again first, then restarted, unless another room was entered meanwhile;
		// the browser's own hard reload is held back
		act: () => {
			if (game.curroom === null) return;
			const rmi = game.curroomi;
			game.freshenRoom(rmi).then(() => {
				if (game.curroomi === rmi && game.enterRoom(rmi)) Save.write();
			}, (e) => console.warn("room " + game.rooms[rmi].name + " sprites failed to load", e));
		}
	},
	{
		codes: [DEBUG_KEY_REVIVE_PLAYER], ctrl: true, keys: "ctrl E", label: "revive",
		act: () => {
			if (game.curroom === null || game.guy === null) return;
			game.guy.reviveInPlace();
			game.findAndGotoAreaAtGuy();
			game.settleGuy();
			// every particle goes, the blood with the rest, as the original did on its revive
			for (const o of game.instances) {
				if (o instanceof oFxParticler) o.particles.length = 0;
			}
			Save.write();
		}
	},
	{
		codes: [DEBUG_KEY_RESET_PANEL], ctrl: true, keys: "ctrl Backspace", label: "reset world save panel",
		// opens the panel that clears parts of the world save, or closes it; not over the room picker
		act: () => {
			if (game.curroom === null || roomPicker.open) return;
			if (resetPanel.open) resetPanel.close();
			else resetPanel.show();
		}
	},
	{
		codes: ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"], ctrl: true, keys: "ctrl arrows", label: "hop",
		repeats: true,
		// a plain jump to the new spot with all motion dropped, so the movers see no travel
		act: (code) => {
			if (game.curroom === null || game.guy === null) return;
			const guy = game.guy;
			if (code === "ArrowLeft") guy.x -= DEBUG_HOP_DIST;
			else if (code === "ArrowRight") guy.x += DEBUG_HOP_DIST;
			else if (code === "ArrowUp") guy.y -= DEBUG_HOP_DIST;
			else guy.y += DEBUG_HOP_DIST;
			guy.xspd = 0;
			guy.yspd = 0;
			guy.rx = 0;
			guy.ry = 0;
			guy.lastx = guy.x;
			guy.lasty = guy.y;
		}
	},
	{
		codes: [DEBUG_KEY_SCANLINES], ctrl: true, shift: false, keys: "ctrl F", label: "scanlines",
		// in the WebGL renderer this steps through three states: the room's own effects, then the
		// shader lab's override with the screen effects off, then the override with the lab's
		// effects on, and then the room's own effects again. The lab keeps these under its own
		// names. In the 2D renderer it switches the simple scanlines.
		kept: SCANLINES_KEY, start: SCANLINES_AT_START,
		webglOverride: true,
		cycle: () => {
			if (Draw.cycleShaderOverride !== undefined) Draw.cycleShaderOverride();
		},
		get: () => Draw.getShaderOverride !== undefined ? Draw.getShaderOverride() : Draw.scanlines,
		set: (on) => {
			if (Draw.setShaderOverride !== undefined) Draw.setShaderOverride(on);
			else Draw.scanlines = on;
		}
	},
	{
		codes: [DEBUG_KEY_SCANLINES], ctrl: true, shift: true, keys: "ctrl shift F", label: "shader settings",
		// opens the shader settings popup, or closes it; only the WebGL renderer has one, so with
		// the 2D one this does nothing
		act: () => {
			if (Draw.toggleShaderPopup !== undefined) Draw.toggleShaderPopup();
		}
	},
	{
		codes: [DEBUG_KEY_PIXEL_PERFECT], ctrl: true, keys: "ctrl S", label: "pixel perfect",
		kept: PIXEL_PERFECT_KEY, start: PIXEL_PERFECT_AT_START,
		get: () => Draw.pixelPerfect,
		// the canvas fits again at once, as a window resize does
		set: (on) => {
			Draw.pixelPerfect = on;
			Shell.fit();
		}
	},
	{
		codes: [DEBUG_KEY_WEATHER], ctrl: true, shift: false, keys: "ctrl K", label: "weather",
		get: () => game.weather.on,
		act: () => { game.weather.on = !game.weather.on; }
	},
	{
		codes: [DEBUG_KEY_WEATHER], ctrl: true, shift: true, keys: "ctrl shift K", label: "next weather kind",
		act: () => {
			game.weather.set_weather((game.weather.type + 1) % WEATHER_KIND_COUNT);
			game.weather.on = true;
		}
	},
	{
		codes: [DEBUG_KEY_RENDERER], ctrl: true, keys: "ctrl G", label: "webgl renderer",
		get: () => {
			try { return localStorage.getItem(WEBGL_KEY) === "1"; } catch (e) { return false; }
		},
		// The page loads the renderer at start, so the switch only shows after a reload. Going to
		// WebGL first asks a spare canvas for a WebGL 2 context, and without one says so over the room
		// and stays as it is.
		act: () => {
			let on = false;
			try { on = localStorage.getItem(WEBGL_KEY) === "1"; } catch (e) { /* nothing kept */ }
			if (!on && document.createElement("canvas").getContext("webgl2") === null) {
				if (game.curroom !== null) game.sayScreen(WEBGL_MISSING_TEXT);
				return;
			}
			try { localStorage.setItem(WEBGL_KEY, on ? "0" : "1"); } catch (e) { /* nothing kept */ }
			location.reload();
		}
	},
	{
		codes: [DEBUG_KEY_SPOTLIGHT], ctrl: true, keys: "ctrl L", label: "spotlight",
		get: () => game.spotOn,
		act: () => {
			if (!game.spotOn) {
				const curzoom = game.cam.get_cur_minzoom();
				game.spotlightRad = Math.hypot(game.curroom.wd / curzoom, game.curroom.ht / curzoom);
				game.setSpotlight("circle", DEBUG_SPOTLIGHT_RADII[0], DEBUG_SPOTLIGHT_FRAMES);
				return;
			}
			const next = DEBUG_SPOTLIGHT_RADII.indexOf(game.tspotlightRad) + 1;
			if (next > 0 && next < DEBUG_SPOTLIGHT_RADII.length) {
				game.setSpotlight("circle", DEBUG_SPOTLIGHT_RADII[next], DEBUG_SPOTLIGHT_FRAMES);
			} else {
				game.setSpotlight("off", 0, 0);
			}
		}
	},
	{
		codes: [DEBUG_KEY_CAM_ZOOM], ctrl: true, shift: false, alt: false, keys: "ctrl Z", label: "camera zoom in",
		// eases the camera to the first level above the zoom it is heading for, stopping at the last
		act: () => {
			const levels = DEBUG_CAM_ZOOM_LEVELS;
			const next = levels.find((z) => z > game.cam.tarz);
			game.cam.switchZoom(next !== undefined ? next : levels[levels.length - 1], DEBUG_CAM_ZOOM_FRAMES);
		}
	},
	{
		codes: [DEBUG_KEY_CAM_ZOOM], ctrl: true, shift: false, alt: true, keys: "ctrl alt Z", label: "camera zoom out",
		// eases the camera to the last level below the zoom it is heading for, stopping at the first
		act: () => {
			const below = DEBUG_CAM_ZOOM_LEVELS.filter((z) => z < game.cam.tarz);
			game.cam.switchZoom(below.length > 0 ? below[below.length - 1] : DEBUG_CAM_ZOOM_LEVELS[0], DEBUG_CAM_ZOOM_FRAMES);
		}
	},
	{
		codes: [DEBUG_KEY_CANVAS_ZOOM_IN], ctrl: true, shift: false, alt: false, keys: "ctrl .", label: "canvas zoom in",
		// steps to the next canvas zoom level, stopping at the last, keeping the middle of what shows
		act: () => { Draw.debugZoomTo(Debug.canvasZoomStep(1)); }
	},
	{
		codes: [DEBUG_KEY_CANVAS_ZOOM_OUT], ctrl: true, shift: false, alt: false, keys: "ctrl ,", label: "canvas zoom out",
		// steps to the canvas zoom level before, stopping at the first, keeping the middle of what shows
		act: () => { Draw.debugZoomTo(Debug.canvasZoomStep(-1)); }
	},
	{
		codes: [], ctrl: true, keys: "ctrl wheel", label: "canvas zoom toward mouse",
		act: () => {}
	},
	{
		codes: [], ctrl: false, keys: "middle drag", label: "move zoomed canvas",
		act: () => {}
	},
	{
		codes: [], ctrl: false, keys: "ctrl held", label: "show mouse pointer",
		act: () => {}
	},
	{
		codes: DEBUG_KEY_SHADER_SLOTS, ctrl: false, shift: false, alt: false, skipInField: true,
		keys: "0-5", label: "shader slot (0 room)",
		act: (code) => {
			const slot = DEBUG_KEY_SHADER_SLOTS.indexOf(code);
			if (slot >= 0 && typeof ShaderPopup !== "undefined") ShaderPopup.pickSlotKey(slot);
		}
	},
	{
		codes: [DEBUG_KEY_HELP], ctrl: false, keys: "Backspace", label: "this help",
		act: () => { Debug.helpOpen = !Debug.helpOpen; }
	}
];

// The debug keys. The keys are caught ahead of everything else so the browser and the game
// never see them, their releases included, so a debug key that shares a letter with a game button
// never shows the game a press or a release. What they ask for happens at the start of the next
// frame, between updates.
const Debug = {
	pending: null,
	told: {},
	// paths the movers report, shown by the debug overlay
	lines: [],

	// Logs something not ported yet, the first time only.
	todo(what) {
		if (this.told[what]) return;
		this.told[what] = true;
		console.log("not yet: " + what);
	},
	// A path the movers report, kept for the debug overlay to draw.
	line(x1, y1, x2, y2, color) {
		if (game.drawStats) this.lines.push({ x1: x1, y1: y1, x2: x2, y2: y2, color: color });
	},
	// keys caught on the way down whose release is caught too
	held: {},
	helpOpen: false,
	// whether either control key is held, which shows the mouse pointer
	ctrlHeld: false,
	// where the middle mouse button went down and the magnified part's middle then, while it drags
	panDrag: null,

	// The canvas zoom level one step up or down from the current one, stopping at the ends.
	canvasZoomStep(dir) {
		const levels = DEBUG_CANVAS_ZOOM_LEVELS;
		if (dir > 0) {
			const next = levels.find((z) => z > Draw.debugZoom);
			return next !== undefined ? next : levels[levels.length - 1];
		}
		const below = levels.filter((z) => z < Draw.debugZoom);
		return below.length > 0 ? below[below.length - 1] : levels[0];
	},

	// A mouse spot on the canvas, in room view pixels.
	canvasSpot(canvas, e) {
		const r = canvas.getBoundingClientRect();
		return { x: (e.clientX - r.left) / r.width * Draw.viewW(), y: (e.clientY - r.top) / r.height * Draw.viewH() };
	},

	// Brings back the switches as they were last left, then listens for the keys, the wheel, the
	// middle mouse drag and the control keys.
	attach(target) {
		for (const d of DEBUG_KEYS) {
			if (!d.kept) continue;
			// the override is kept by the shader lab, which has already brought it back, so it is left as it is
			if (d.webglOverride && Draw.getShaderOverride !== undefined) continue;
			let kept = null;
			try { kept = localStorage.getItem(d.kept); } catch (e) { /* nothing kept */ }
			d.set(kept === null ? d.start : kept === "1");
		}
		target.addEventListener("keydown", (e) => {
			const d = DEBUG_KEYS.find((k) => k.codes.includes(e.code) && k.ctrl === (e.ctrlKey || e.metaKey)
				&& (k.shift === undefined || k.shift === e.shiftKey)
				&& (k.alt === undefined || k.alt === e.altKey));
			if (d === undefined) return;
			if (d.skipInField && e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			// a key the game already saw go down keeps its release, so it is not left stuck down
			if (!Input.down[e.code]) this.held[e.code] = true;
			if (!e.repeat || d.repeats) this.pending = { entry: d, code: e.code };
		}, true);
		this.showCursor();
		target.addEventListener("keyup", (e) => {
			if (!this.held[e.code]) return;
			this.held[e.code] = false;
			e.stopImmediatePropagation();
		}, true);

		target.addEventListener("keydown", (e) => {
			if (!DEBUG_CTRL_CODES.includes(e.code) || this.ctrlHeld) return;
			this.ctrlHeld = true;
			this.showCursor();
		});
		target.addEventListener("keyup", (e) => {
			if (!DEBUG_CTRL_CODES.includes(e.code)) return;
			// the other control key may still be held
			this.ctrlHeld = e.ctrlKey;
			this.showCursor();
		});
		target.addEventListener("blur", () => {
			this.ctrlHeld = false;
			this.panDrag = null;
			this.showCursor();
		});

		const canvas = Shell.canvas;
		// the wheel with control held steps the canvas zoom toward the mouse, one level per turn
		canvas.addEventListener("wheel", (e) => {
			if (!e.ctrlKey) return;
			e.preventDefault();
			if (e.deltaY === 0) return;
			const at = this.canvasSpot(canvas, e);
			Draw.debugZoomTo(this.canvasZoomStep(e.deltaY < 0 ? 1 : -1), at.x, at.y);
		}, { passive: false });
		// the middle mouse button starts a drag of the magnified part while zoomed in
		canvas.addEventListener("mousedown", (e) => {
			if (e.button !== DEBUG_PAN_BUTTON) return;
			e.preventDefault();
			if (Draw.debugZoom === 1) return;
			this.panDrag = { at: this.canvasSpot(canvas, e), px: Draw.debugPanX, py: Draw.debugPanY };
		});
		target.addEventListener("mousemove", (e) => {
			if (this.panDrag === null) return;
			const at = this.canvasSpot(canvas, e);
			const z = Draw.debugZoom;
			Draw.debugPan(this.panDrag.px - (at.x - this.panDrag.at.x) / z, this.panDrag.py - (at.y - this.panDrag.at.y) / z);
		});
		target.addEventListener("mouseup", (e) => {
			if (e.button === DEBUG_PAN_BUTTON) this.panDrag = null;
		});
	},

	update() {
		const p = this.pending;
		this.pending = null;
		if (p === null) return;
		const d = p.entry;
		if (!d.kept) {
			d.act(p.code);
			return;
		}
		if (d.cycle !== undefined && Draw.cycleShaderOverride !== undefined) {
			d.cycle();
			this.showCursor();
			return;
		}
		d.set(!d.get());
		// the override is kept by the shader lab when it is set
		if (!(d.webglOverride && Draw.getShaderOverride !== undefined)) {
			try { localStorage.setItem(d.kept, d.get() ? "1" : "0"); } catch (e) { /* nothing kept */ }
		}
		this.showCursor();
	},

	// Hides the mouse pointer over the whole page, black bars included, unless the debug overlay is
	// on, the room picker, the reset panel or the shader popup is up, or a control key is held. Called at start, when a kept switch flips, and
	// when either opens or closes.
	showCursor() {
		const shown = game.drawStats || roomPicker.open || resetPanel.open || (typeof ShaderPopup !== "undefined" && ShaderPopup.open)
			|| this.ctrlHeld;
		document.body.style.cursor = shown ? PLAYER_CURSOR_SHOWN : PLAYER_CURSOR_HIDDEN;
	}
};

const Shell = {
	lastTime: 0,
	acc: 0,
	canvas: null,

	// The canvas fits the window, on a resize and when the scaling switch flips.
	fit() {
		Draw.fitCanvas(this.canvas, window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
	},

	async start(canvas) {
		this.canvas = canvas;
		// the switches come back first, so the first fit already knows how to scale
		if (DEBUG_INPUT_ON) Debug.attach(window);
		else Debug.showCursor();
		this.fit();
		window.addEventListener("resize", () => this.fit());
		Input.attach(window, canvas);
		// Fullscreen is asked for from the key press itself, since the browser only allows it there.
		// While the room picker, the reset panel or the shader lab is open, the keys are left to it.
		// Holding the keys down does not flip it again.
		window.addEventListener("keydown", (e) => {
			if (!e.altKey || (e.code !== FULLSCREEN_KEY && e.code !== FULLSCREEN_KEY_NUMPAD) || e.repeat) return;
			if (game.curroom === null || resetPanel.open || roomPicker.open) return;
			if (typeof ShaderPopup !== "undefined" && ShaderPopup.open) return;
			e.preventDefault();
			if (document.fullscreenElement) {
				document.exitFullscreen().catch(() => { /* the browser refused to leave fullscreen */ });
			} else if (document.fullscreenEnabled) {
				document.documentElement.requestFullscreen().catch(() => { /* the browser refused fullscreen */ });
			}
		});
		Sound.listenForGesture(window);
		Sound.listenForMasterKeys(window);
		Save.attach(window);
		roomPicker.attach(canvas);
		resetPanel.attach(canvas);

		const readText = (path) => fetch(path, { cache: FILE_FETCH_CACHE }).then((r) => {
			if (!r.ok) throw new Error(path + " " + r.status);
			return r.text();
		});
		const readJson = (path) => readText(path).then((t) => JSON.parse(t));
		const readBuffer = (path) => fetch(path, { cache: FILE_FETCH_CACHE }).then((r) => {
			if (!r.ok) throw new Error(path + " " + r.status);
			return r.arrayBuffer();
		});
		const loadImage = (path) => new Promise((resolve, reject) => {
			const img = new Image();
			img.onload = () => resolve(img);
			img.onerror = reject;
			img.src = path;
		});
		const loadScript = (path) => new Promise((resolve, reject) => {
			const script = document.createElement("script");
			script.onload = resolve;
			script.onerror = () => reject(new Error(path));
			script.src = path;
			document.head.appendChild(script);
		});

		Loading.draw();

		// A room asked for in the address wins over the save's, and the save then comes back only
		// when it is of that room. A drop asked for with it, a spot and a layer, wins over the save
		// just this once, and the start puts the player there or, with that layer switched off in
		// play, starts the room as usual. The drop then comes off the address, so a refresh starts
		// the usual way.
		const params = new URLSearchParams(location.search);
		const saved = Save.read();
		WorldState.load(saved);
		let startName = params.has(LINK_ROOM_PARAM) ? params.get(LINK_ROOM_PARAM) : undefined;
		if (startName === undefined && saved !== null) startName = saved.room;
		const dropx = parseFloat(params.get(LINK_X_PARAM));
		const dropy = parseFloat(params.get(LINK_Y_PARAM));
		const drop = startName !== undefined && isFinite(dropx) && isFinite(dropy) && params.has(LINK_LAYER_PARAM)
			? { x: dropx, y: dropy, layer: params.get(LINK_LAYER_PARAM) } : undefined;
		if (params.has(LINK_X_PARAM) || params.has(LINK_Y_PARAM) || params.has(LINK_LAYER_PARAM)) {
			params.delete(LINK_X_PARAM);
			params.delete(LINK_Y_PARAM);
			params.delete(LINK_LAYER_PARAM);
			const rest = params.toString();
			history.replaceState(history.state, "", location.pathname + (rest !== "" ? "?" + rest : "") + location.hash);
		}
		const roomText = await game.loadFiles(readText, startName, loadScript, Loading);
		await Sound.load(readJson, readBuffer, game.worldInfo, Loading);
		await Sprites.load(readJson, loadImage, spriteNamesInRoom(roomText), undefined, Loading);
		await Draw.loadFonts(readJson, loadImage);
		game.start(startName, drop);
		if (drop === undefined) Save.restore(saved);
		// the editor can find this tab once it is playing; nothing happens when there is none
		PlayerLink.start(window, params.get(LINK_NAME_PARAM));

		const stepMs = 1000 / GAME_FPS;
		const tick = (now) => {
			// sound holds still with play
			Sound.setPaused(game.simPaused);
			if (this.lastTime === 0) this.lastTime = now;
			let dt = now - this.lastTime;
			this.lastTime = now;
			// near the update rate, one update per frame, with nothing left over to add to later frames
			if (dt >= PACE_SNAP_MIN_MS && dt <= PACE_SNAP_MAX_MS) {
				dt = stepMs;
				this.acc = 0;
			}
			this.acc += dt;
			let steps = 0;
			while (this.acc >= stepMs && steps < MAX_CATCHUP_STEPS) {
				// open panels pause play and use up the frame's keys; otherwise the pause key flips pause
				Debug.update();
				resetPanel.update();
				roomPicker.update();
				if (!resetPanel.open && !roomPicker.open && Input.consumeKey(PAUSE_KEY)) {
					game.simPaused = !game.simPaused;
				}
				game.step();
				Save.update();
				PlayerLink.update();
				this.acc -= stepMs;
				steps++;
			}
			// too far behind, drop the rest rather than spiral
			if (steps === MAX_CATCHUP_STEPS) this.acc = 0;
			if (steps > 0) {
				Draw.frameSteps = steps;
				game.draw();
				drawPauseOverlay();
				roomPicker.draw();
				resetPanel.draw();
				// what drew over the room after the canvas zoom goes onto the page, in the WebGL renderer
				Draw.finishFrame();
			}
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}
};
