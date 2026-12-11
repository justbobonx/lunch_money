// The game shell: loads the world, the sprites and the fonts, then runs the world at a fixed
// rate whatever the display rate. Each browser frame runs the updates that are due, then draws
// once if any ran, telling the drawing how many it covers so animation keeps update pace.
// The inventory is a stand in here that logs once what was asked of it, until its own stage exists.

// the most steps run to catch up after a slow frame
const MAX_CATCHUP_STEPS = 2;
// every file read asks the server whether it changed, so edits show without clearing the cache
const FILE_FETCH_CACHE = "no-cache";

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
// and window and never lets the page have it.
// The spotlight key turns the spotlight on and steps it smaller on each press, then off.
const DEBUG_KEY_OVERLAY = "Tab";
const DEBUG_KEY_HELP = "Backspace";
const DEBUG_KEY_RESTART_ROOM = "KeyR";
const DEBUG_KEY_REVIVE_PLAYER = "KeyE";
const DEBUG_KEY_RESET_PANEL = "Backspace";
const DEBUG_KEY_SCANLINES = "KeyF";
const DEBUG_KEY_PIXEL_PERFECT = "KeyS";
const DEBUG_KEY_WEATHER = "KeyG";
const DEBUG_KEY_SPOTLIGHT = "KeyL";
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

// The mouse pointer over the page: hidden in play, shown while the debug overlay is on or the room
// picker is up.
const PLAYER_CURSOR_HIDDEN = "none";
const PLAYER_CURSOR_SHOWN = "default";

// Calls out to systems that come in later stages. Each one logs the first time it is asked.
const Hooks = {
	told: {},
	// paths the movers report, shown by the debug overlay
	lines: [],

	todo(what) {
		if (this.told[what]) return;
		this.told[what] = true;
		console.log("not yet: " + what);
	},
	debugLine(x1, y1, x2, y2, color) {
		if (game.drawStats) this.lines.push({ x1: x1, y1: y1, x2: x2, y2: y2, color: color });
	},
	// Plays a sound by name, with the options the sound player takes, and gives back the play.
	sound(name, opts) {
		return Sound.play(name, opts);
	},
	// A pop up message above someone, or at a room spot when who is 0, by default a little above
	// the top of their sprite. Text that is a list shows one after another. The options can set its
	// fade start and time, float speeds, backing and its colour, text colour, fade, and quick print,
	// which shows the whole text at once. Gives back the message.
	popMessage(who, text, offx, offy, opts) {
		if (who === undefined || who === null || text === undefined) return undefined;
		const o = opts || {};
		let mx = 0;
		let my = 0;
		if (who !== 0) {
			const rec = who.spi ? Sprites.peek(who.spi) : null;
			mx = who.x;
			my = who.y - (rec ? rec.oy : 0) - 2;
		}
		mx += offx !== undefined ? offx : 0;
		my += offy !== undefined ? offy : -10;

		const cfg = { x: mx, y: my, sayer: who, center: true };
		if (Array.isArray(text)) cfg.text_list = text;
		else cfg.text = text;
		for (const k of ["fadestart", "fadetime", "floatspdx", "floatspdy", "drawbg", "bgcolor", "alpha"]) {
			if (o[k] !== undefined) cfg[k] = o[k];
		}
		if (o.textcolor !== undefined) cfg.color = o.textcolor;

		const msg = game.createObject(oPuMsg, cfg, game.popupLayer);
		if (o.quick_print) msg.endTexting();
		return msg;
	},
	say(who, text) {
		this.todo("speech bubbles");
	},
	// Starts a script running for someone, the actor, and takes its first step now. A script or a
	// skip script given by name is looked up in the world's script file. The caller is whoever
	// started it, usually a trigger, and is what the script means by itself. When done is given,
	// it is called once the script finishes. Gives back the runner.
	runScript(script, who, skippable, skipScript, done, caller) {
		if (typeof script === "string") {
			if (game.script_defs[script] === undefined) {
				this.todo("script not in the world's script file: " + script);
				return undefined;
			}
			script = game.script_defs[script];
		}
		if (!Array.isArray(script)) return undefined;
		if (typeof skipScript === "string") skipScript = game.script_defs[skipScript];
		// a single action stands for a script of one
		if (script.length > 0 && !Array.isArray(script[0])) script = [script];

		// kept in the system layer no room switches off, so it carries on through a room change
		const runner = game.createObject(oScripty, {
			x: caller && typeof caller.x === "number" ? caller.x : 0,
			y: caller && typeof caller.y === "number" ? caller.y : 0,
			trigger: caller !== undefined ? caller : null,
			script: script,
			actor: game.lookupInst(who, caller) || null,
			skippable: !!skippable,
			skipScript: Array.isArray(skipScript) ? skipScript : -1,
			onDone: done !== undefined ? done : null
		}, game.etcLayer !== null ? game.etcLayer : undefined);
		runner.update();
		return runner;
	}
};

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
		const ctx = Draw.ctx;
		// kept apart from the game's own draw state
		ctx.save();
		ctx.setTransform(Draw.screenScale, 0, 0, Draw.screenScale, 0, 0);
		ctx.globalAlpha = 1;
		ctx.fillStyle = LOADING_BG_COLOR;
		ctx.fillRect(0, 0, DISPLAY_W, DISPLAY_H);

		const barx = Math.floor((DISPLAY_W - LOADING_BAR_W) / 2);
		const bary = Math.floor((DISPLAY_H - LOADING_BAR_H) / 2);
		ctx.fillStyle = LOADING_TEXT_COLOR;
		ctx.font = LOADING_FONT;
		ctx.textAlign = "center";
		ctx.textBaseline = "bottom";
		ctx.fillText("Loading", DISPLAY_W / 2, bary - LOADING_TEXT_GAP);

		ctx.fillStyle = LOADING_BAR_BACK_COLOR;
		ctx.fillRect(barx, bary, LOADING_BAR_W, LOADING_BAR_H);
		ctx.fillStyle = LOADING_BAR_COLOR;
		const share = this.total > 0 ? Math.min(this.loaded / this.total, 1) : 0;
		ctx.fillRect(barx, bary, Math.round(LOADING_BAR_W * share), LOADING_BAR_H);
		ctx.restore();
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
// that set it off, whether control is held, whether shift is when that matters, how the help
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
		codes: [DEBUG_KEY_SCANLINES], ctrl: true, keys: "ctrl F", label: "scanlines",
		kept: SCANLINES_KEY, start: SCANLINES_AT_START,
		get: () => Draw.scanlines,
		set: (on) => { Draw.scanlines = on; }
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
		codes: [DEBUG_KEY_WEATHER], ctrl: true, shift: false, keys: "ctrl G", label: "weather",
		get: () => game.weather.on,
		act: () => { game.weather.on = !game.weather.on; }
	},
	{
		codes: [DEBUG_KEY_WEATHER], ctrl: true, shift: true, keys: "ctrl shift G", label: "next weather kind",
		act: () => {
			game.weather.set_weather((game.weather.type + 1) % WEATHER_KIND_COUNT);
			game.weather.on = true;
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
	// keys caught on the way down whose release is caught too
	held: {},
	helpOpen: false,

	// Brings back the switches as they were last left, then listens for the keys.
	attach(target) {
		for (const d of DEBUG_KEYS) {
			if (!d.kept) continue;
			let kept = null;
			try { kept = localStorage.getItem(d.kept); } catch (e) { /* nothing kept */ }
			d.set(kept === null ? d.start : kept === "1");
		}
		target.addEventListener("keydown", (e) => {
			const d = DEBUG_KEYS.find((k) => k.codes.includes(e.code) && k.ctrl === (e.ctrlKey || e.metaKey)
				&& (k.shift === undefined || k.shift === e.shiftKey));
			if (d === undefined) return;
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
		d.set(!d.get());
		try { localStorage.setItem(d.kept, d.get() ? "1" : "0"); } catch (e) { /* nothing kept */ }
		this.showCursor();
	},

	// Hides the mouse pointer over the whole page, black bars included, unless the debug overlay is
	// on or the room picker or the reset panel is up. Called at start, when a kept switch flips, and
	// when either opens or closes.
	showCursor() {
		const shown = game.drawStats || roomPicker.open || resetPanel.open;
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
		Debug.attach(window);
		this.fit();
		window.addEventListener("resize", () => this.fit());
		Input.attach(window, canvas);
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
			// sound holds still with play and with the room picker
			Sound.setPaused(game.simPaused || roomPicker.open || resetPanel.open);
			if (this.lastTime === 0) this.lastTime = now;
			this.acc += now - this.lastTime;
			this.lastTime = now;
			let steps = 0;
			while (this.acc >= stepMs && steps < MAX_CATCHUP_STEPS) {
				// the reset panel and the room picker pause the game while they are up
				Debug.update();
				if (resetPanel.update() && roomPicker.update()) {
					game.step();
					Save.update();
				}
				PlayerLink.update();
				this.acc -= stepMs;
				steps++;
			}
			// too far behind, drop the rest rather than spiral
			if (steps === MAX_CATCHUP_STEPS) this.acc = 0;
			if (steps > 0) {
				Draw.frameSteps = steps;
				game.draw();
				roomPicker.draw();
				resetPanel.draw();
			}
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}
};
