// Sprite records: size, origin, collision mask, animation speed and sheet frames.
// Every sprite is a record by name. The facts for all of them come from sprites/src/index.json,
// so sizes and masks are right from the start. Pictures come from one of two places:
//   packed: sheets listed in sprites/sheets.json, one per group of related sprites
//   loose:  one horizontal strip png and one json per sprite under sprites/src/<group>/
// In packed mode a sprite that is not on a sheet falls back to its loose files.
// Both ways fill the same record, so nothing outside this file can tell them apart.

// "packed" or "loose", the page address can override it with ?packed or ?loose
const SPRITE_SOURCE = "packed";

const SPRITE_DIR = "sprites/";

// Sprites whose names start like this are always loaded before play begins in loose mode,
// so the characters do not flash as boxes while their poses arrive.
const SPRITE_PRELOAD_PREFIXES = ["guy_", "tem_"];

// The engine's own interface sprites. No room places them, so they are always loaded before play
// begins, from a sheet when one has them and loose otherwise.
const SPRITE_ALWAYS_LOAD = ["sBgBlox3", "sBgBlox_btm_out", "s_msg_done"];

// size used for any level sprite that is neither in the index nor guessed
const UNKNOWN_SPRITE_SIZE = 16;

// How a sprite's frames play. Loop is the default and is left out of the files. Ping pong bounces
// between the ends. Once and hold plays through and stays on the last frame. Once and reset plays
// through, goes back to the first frame and stops. State frames are poses the code picks or plays
// by hand: a placed sprite of this type starts stopped, so it sits still in the editors and in the
// game until code gives it a speed. After that it plays like a looping sprite, at its own pace
// times that speed, until the code stops it again.
const PLAY_LOOP = "loop";
const PLAY_PINGPONG = "pingpong";
const PLAY_ONCE_HOLD = "once_hold";
const PLAY_ONCE_RESET = "once_reset";
const PLAY_STATE = "state";
const PLAY_TYPES = [PLAY_LOOP, PLAY_PINGPONG, PLAY_ONCE_HOLD, PLAY_ONCE_RESET, PLAY_STATE];

// the mask kind that keeps a shape's numbers in the file but gives the sprite no collision
const MASK_KIND_NONE = "none";

// how far inside its last edge a ping pong sprite that lands on it is kept, in frames
const PINGPONG_EDGE_GAP = 0.000001;

// Sprites a room can place that are not in the converted set, with a guessed size and a mask
// of the whole picture, so they show as a faint box until their art arrives.
const SPRITE_GUESSES = {};

// picks the source from the page address when there is one
function spriteSourceFromAddress() {
	if (typeof location === "undefined") return SPRITE_SOURCE;
	const q = location.search || "";
	if (/[?&]loose\b/.test(q)) return "loose";
	if (/[?&]packed\b/.test(q)) return "packed";
	return SPRITE_SOURCE;
}

// A stored mask is measured from the frame's top left. The rest of the game uses the same box
// or circle measured from the origin, so the loader shifts it once here. A mask set to none
// becomes no mask at all, whatever numbers it keeps.
function maskFromStored(mask, ox, oy) {
	if (!mask || mask.kind === MASK_KIND_NONE) return null;
	const out = Object.assign({}, mask);
	if (out.x !== undefined) out.x = out.x - ox;
	if (out.y !== undefined) out.y = out.y - oy;
	return out;
}

// The play type a placed sprite plays by: its own, when one was set on it, otherwise its sprite's.
// A set one that is not a known type is ignored.
function effectivePlayType(s, rec) {
	return PLAY_TYPES.includes(s.play_type) ? s.play_type : rec.playType;
}

// Moves a playing sprite on by a number of updates, at its record's own pace times the sprite's
// speed, as the play type of the placed sprite says. The playing sprite is anything holding a frame number, a
// direction and a speed, so the game, the room editor and the sprite editor all step the same
// way. Tells whether the type's end was reached, for the caller to act on. A record of one frame,
// or a sprite at no speed never moves and never reaches an end. A state sprite is stepped the
// same as a looping one; that it starts stopped is done where a sprite is set on a placed sprite.
//   loop: wraps round either end, reaching an end at each wrap
//   ping pong: turns at each end, reaching one at each turn; its end frames each show about
//     twice as long, as the turn comes past them
//   once and hold, and once and reset: stops the sprite by setting its speed to nothing, on the
//     last frame for hold, or the first when running backwards, and on the first for reset
function advanceAnimation(s, rec, steps) {
	const n = rec.frameCount;
	if (!(n > 1)) return false;
	const rate = s.spd * rec.imageSpeed * steps;
	if (rate === 0) return false;
	const type = effectivePlayType(s, rec);
	if (type === PLAY_PINGPONG) return advancePingpong(s, n, rate);
	if (type === PLAY_ONCE_HOLD || type === PLAY_ONCE_RESET) return advanceOnce(s, n, rate, type === PLAY_ONCE_HOLD);
	return advanceLoop(s, n, rate);
}

function advanceLoop(s, n, rate) {
	let ended = false;
	s.ifr += rate;
	if (s.ifr >= n) {
		s.ifr -= n * Math.floor(s.ifr / n);
		ended = true;
	}
	if (s.ifr < 0) {
		s.ifr += n * Math.ceil(-s.ifr / n);
		ended = true;
	}
	return ended;
}

// The frame number runs along a track twice the frame count long, the first half forward and the
// second back, so any step size turns the right number of times.
function advancePingpong(s, n, rate) {
	const lap = n * 2;
	const here = Math.min(Math.max(s.ifr, 0), n);
	const before = s.animdir > 0 ? here : lap - here;
	const after = before + rate;
	const turned = Math.floor(after / n) !== Math.floor(before / n);
	const onTrack = after - lap * Math.floor(after / lap);
	s.animdir = onTrack < n ? 1 : -1;
	// a turn landing exactly on the last edge is kept just inside it, so it shows the last frame
	s.ifr = Math.min(onTrack < n ? onTrack : lap - onTrack, n - PINGPONG_EDGE_GAP);
	return turned;
}

function advanceOnce(s, n, rate, hold) {
	s.ifr += rate;
	if (s.ifr >= n) s.ifr = hold ? n - 1 : 0;
	else if (s.ifr < 0) s.ifr = 0;
	else return false;
	s.spd = 0;
	return true;
}

// Every sprite name a saved room places, found by reading the text, so they can be loaded first.
function spriteNamesInRoom(text) {
	const names = new Set();
	const re = /"spi"\s*:\s*"([^"]+)"/g;
	let m;
	while ((m = re.exec(text)) !== null) names.add(m[1]);
	return [...names];
}

// Holds every sprite record by name and the loaded pictures.
const Sprites = {
	records: {},
	mode: "packed",
	readJson: null,
	loadImage: null,
	// loose strips already asked for, by group and name, so each is fetched once
	pending: {},

	// Reads the index, then in packed mode the sheets, then loads the wanted names that are still loose.
	// The readers are handed in so the same code runs in the page and in a test harness.
	// When a progress is given, each sheet counts on it as it arrives.
	async load(readJson, loadImage, wanted, mode, progress) {
		this.readJson = readJson;
		this.loadImage = loadImage;
		this.mode = mode || spriteSourceFromAddress();
		this.records = {};
		this.pending = {};

		const index = (await readJson(SPRITE_DIR + "src/index.json")).sprites;
		for (const name of Object.keys(index)) {
			const s = index[name];
			this.records[name] = this.makeRecord(name, s, s.group);
		}

		if (this.mode === "packed") {
			const list = (await readJson(SPRITE_DIR + "sheets.json")).sheets;
			if (progress) progress.expect(list.length);
			await Promise.all(list.map(async (entry) => {
				const sheet = await readJson(SPRITE_DIR + entry.file);
				const image = await loadImage(SPRITE_DIR + sheet.image_file);
				for (const name of Object.keys(sheet.sprites)) {
					const rec = this.records[name];
					if (!rec) continue;
					const s = sheet.sprites[name];
					rec.frames = s.frames;
					rec.image = image;
					rec.state = "packed";
				}
				if (progress) progress.done();
			}));
		}

		for (const name of Object.keys(SPRITE_GUESSES)) {
			if (this.records[name]) continue;
			const g = SPRITE_GUESSES[name];
			this.records[name] = {
				name: name, w: g.w, h: g.h, ox: 0, oy: 0,
				mask: { kind: "rect", w: g.w, h: g.h, x: 0, y: 0, rotates: false },
				imageSpeed: 0, playType: PLAY_LOOP, frameNames: [], frameCount: 1, frames: null, image: null, state: "guessed", guessed: true
			};
		}

		const eager = new Set([...(wanted || []), ...SPRITE_ALWAYS_LOAD]);
		if (this.mode === "loose") {
			for (const name of Object.keys(index)) {
				if (SPRITE_PRELOAD_PREFIXES.some((p) => name.startsWith(p))) eager.add(name);
			}
		}
		await this.ensure([...eager]);
	},

	// Waits until the named sprites that are still loose have their pictures,
	// so a room about to be entered does not flash empty while they arrive.
	ensure(names) {
		return Promise.all(names.map((name) => this.fetchLoose(name)));
	},

	// a record made from index facts, with frames laid out as in the loose strip
	makeRecord(name, s, group) {
		const frames = [];
		for (let i = 0; i < s.frames; i++) frames.push([i * s.w, 0, s.w, s.h]);
		const playType = PLAY_TYPES.includes(s.play_type) ? s.play_type : PLAY_LOOP;
		return {
			name: name, w: s.w, h: s.h, ox: s.ox, oy: s.oy,
			mask: maskFromStored(s.mask, s.ox, s.oy),
			// a missing speed is none
			imageSpeed: s.image_speed === undefined ? 0 : s.image_speed,
			playType: playType, frameNames: Array.isArray(s.frame_names) ? s.frame_names : [],
			frameCount: s.frames, frames: frames,
			image: null, group: group, state: "index", guessed: false
		};
	},

	// Loads a sprite's loose strip unless it is already packed or loading.
	// The record is filled in place, so anything holding it sees the picture arrive.
	fetchLoose(name) {
		const rec = this.records[name];
		if (!rec || rec.state !== "index") return Promise.resolve();
		if (this.pending[name]) return this.pending[name];
		const base = SPRITE_DIR + "src/" + rec.group + "/" + name;
		this.pending[name] = (async () => {
			try {
				// the json beside the strip wins over the index, so a hand edited sprite shows at once
				const s = await this.readJson(base + ".json");
				const fresh = this.makeRecord(name, s, rec.group);
				rec.image = await this.loadImage(base + ".png");
				Object.assign(rec, fresh, { image: rec.image, state: "loose" });
			} catch (e) {
				rec.state = "failed";
				console.warn("sprite would not load: " + name, e);
			}
		})();
		return this.pending[name];
	},

	exists(name) {
		return name !== null && name !== undefined && this.records[name] !== undefined;
	},

	// The record if there is one, started loading if it is still waiting. Never invents a record.
	peek(name) {
		const rec = this.records[name];
		if (rec && rec.state === "index") this.fetchLoose(name);
		return rec;
	},

	// Every level sprite gets a record, unknown names get the default square so they still collide.
	get(name) {
		if (name === null || name === undefined) return null;
		let s = this.peek(name);
		if (!s) {
			const n = UNKNOWN_SPRITE_SIZE;
			s = this.records[name] = {
				name: name, w: n, h: n, ox: 0, oy: 0,
				mask: { kind: "rect", w: n, h: n, x: 0, y: 0 },
				imageSpeed: 0, playType: PLAY_LOOP, frameNames: [], frameCount: 1, frames: null, image: null, state: "unknown",
				guessed: true, unknown: true
			};
		}
		return s;
	},

	// number of animation frames, one for sprites without a sheet
	frameCount(name) {
		const s = this.records[name];
		return s ? s.frameCount : 1;
	}
};
