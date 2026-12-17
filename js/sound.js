// The sound player. Every sound lives in a folder under the sounds folder, much as objects do, each
// folder holding a table of its sounds, their volume, whether they loop, how much their pitch may
// wander and how far they carry, beside the sound files themselves. The common folder is always
// loaded, and the world file can list more, so a world or game later brings its own. Every sound is
// decoded once at the start and played through the browser's audio graph.
// A play is asked for by name, with the object making it when it has a place in the room. Such a
// play is heard by its distance on the screen from the middle of the view, so zooming out brings
// more of the room into earshot, and is pushed left or right by where it sits across the screen.
// Each update every play still going has its volume and push worked out again. One that drifts out
// of earshot goes quiet and keeps running, and comes back as it nears. A sound asked for more than
// once in the same update plays only once, as the loudest of the requests.

// where the sound folders are, the table each holds, and the kind of file its sounds are
const SOUND_DIR = "assets/sounds/";
const SOUND_TABLE_FILE = "sounds.json";
const SOUND_FILE_EXT = ".ogg";
// the folders that always load; the world file lists the rest under this key
const SOUND_ALWAYS_FOLDERS = ["common"];
const SOUND_WORLD_KEY = "sound_folders";

// What a sound's table entry gets for anything it leaves out: how far its pitch may wander either
// side of normal, as a share, and how far it carries, in pixels at the base zoom.
const SOUND_DEFAULT_SPREAD = 0.03;
const SOUND_DEFAULT_RANGE = 300;

// The share of its volume a sound still has at the very edge of its range.
const SOUND_FALLOFF_FLOOR = 0.2;
// How far the sound is pushed to a side at the edge of the screen, from none to all the way.
const SOUND_PAN_AMOUNT = 0.6;
// How long, in seconds, a change of volume or push takes to settle, so changes do not click.
const SOUND_SETTLE_TIME = 0.01;

// The master volume: where it and the mute are kept in the browser, how it starts, and how many
// steps a digit with the master key held divides it into. The key alone mutes and unmutes.
const SOUND_MASTER_KEY = "lunch_money_master_volume";
const SOUND_MUTED_KEY = "lunch_money_muted";
const SOUND_MASTER_DEFAULT = 0.1;
const SOUND_MASTER_STEPS = 9;
const SOUND_KEY_MASTER = "KeyM";
const SOUND_KEY_DIGIT = /^Digit([0-9])$/;

// The key that opens the editor's sound panel.
const SOUND_EDITOR_KEY = "F4";

// One play of a sound. It waits for the end of the update it was asked for in, so a sound asked
// for twice in one update can keep the louder, then runs until it ends, is stopped, or its object
// is gone. A play that never started, or is over, ignores being stopped.
class SoundPlay {
	constructor(name, entry, who, range, base, pitch, fade, level) {
		this.name = name;
		this.entry = entry;
		this.who = who;
		this.range = range;
		// the volume before distance and fade: the sound's own times the play's
		this.base = base;
		this.pitch = pitch;
		// updates it takes to fade in from nothing, and updates it has played
		this.fade = fade;
		this.age = 0;
		// how loud it was asked for, for choosing between plays in one update
		this.level = level;
		// where the fade in stands, from nothing to full
		this.fadeIn = 0;
		// updates a fade out takes, none while it is not fading out, and how many are left
		this.fadeOut = 0;
		this.fadeOutLeft = 0;
		// where the fade out began, as a share of full
		this.fadeOutFrom = 1;
		// waiting, playing, or over
		this.state = "waiting";
		this.source = null;
		this.gain = null;
		this.pan = null;
	}

	// Ends the play, at once when no fade is given or it is none, or else fading down to nothing
	// over that many updates. A play already fading out that is stopped again without a fade is cut
	// off at once. One that never started, or is over, ignores it.
	stop(fade) {
		if (fade > 0 && (this.state === "waiting" || this.state === "playing")) {
			this.fadeOut = fade;
			this.fadeOutLeft = fade;
			this.fadeOutFrom = this.state === "waiting" ? (this.fade > 0 ? 0 : 1) : this.fadeIn;
			return;
		}
		Sound.stopPlay(this);
	}
}

const Sound = {
	ctx: null,
	master: null,
	// every sound by name: its folder, volume, loop, spread, range and decoded buffer
	entries: {},
	// the names in each folder's table, in the table's order
	tables: {},
	masterVolume: SOUND_MASTER_DEFAULT,
	muted: false,
	// plays asked for in this update by sound name, and plays running
	pending: {},
	live: [],
	paused: false,
	// whether a key or press has come yet, which the browser wants before it lets sound play
	awake: false,
	// whether the master key is down and whether a digit was used with it
	masterHeld: false,
	masterUsed: false,
	// plays a script gave a name, by that name, so another script can stop them
	named: {},
	// sounds already complained about
	told: {},
	// what a play that never happened gives back
	none: new SoundPlay("", null, null, 0, 0, 1, 0, 0),

	// Gets the master volume and the mute back, then reads every folder's table and decodes every
	// sound in it.
	// The info is the world file's, which names the folders after the always loaded ones. Files that
	// will not read or decode are left out, with a note. The progress counts files as they arrive.
	async load(readJson, readBuffer, info, progress) {
		this.ctx = new AudioContext();
		this.master = this.ctx.createGain();
		this.master.connect(this.ctx.destination);
		try {
			const kept = parseFloat(localStorage.getItem(SOUND_MASTER_KEY));
			if (isFinite(kept)) this.masterVolume = clamp(kept, 0, 1);
			this.muted = localStorage.getItem(SOUND_MUTED_KEY) === "1";
		} catch (e) { /* nothing kept */ }
		this.applyMaster();

		const worldFolders = info !== null && info !== undefined && Array.isArray(info[SOUND_WORLD_KEY]) ? info[SOUND_WORLD_KEY] : [];
		const folders = SOUND_ALWAYS_FOLDERS.concat(worldFolders.filter((f) => !SOUND_ALWAYS_FOLDERS.includes(f)));
		const tables = await Promise.all(folders.map(async (folder) => {
			try {
				return await readJson(SOUND_DIR + folder + "/" + SOUND_TABLE_FILE);
			} catch (e) {
				console.log("sound folder " + folder + " has no readable " + SOUND_TABLE_FILE);
				return null;
			}
		}));
		const jobs = [];
		for (let i = 0; i < folders.length; i++) {
			if (tables[i] === null) continue;
			const folder = folders[i];
			this.tables[folder] = [];
			for (const name of Object.keys(tables[i])) {
				if (this.entries[name] !== undefined) {
					console.log("sound " + name + " in folder " + folder + " is already in folder " + this.entries[name].folder);
					continue;
				}
				const t = tables[i][name];
				this.entries[name] = {
					folder: folder,
					volume: t.volume,
					loop: !!t.loop,
					spread: t.spread !== undefined ? t.spread : SOUND_DEFAULT_SPREAD,
					range: t.range !== undefined ? t.range : SOUND_DEFAULT_RANGE,
					buffer: null
				};
				this.tables[folder].push(name);
				jobs.push(name);
			}
		}
		progress.expect(jobs.length);
		await Promise.all(jobs.map(async (name) => {
			const entry = this.entries[name];
			const path = SOUND_DIR + entry.folder + "/" + name + SOUND_FILE_EXT;
			try {
				entry.buffer = await this.ctx.decodeAudioData(await readBuffer(path));
			} catch (e) {
				console.log("sound file would not load: " + path);
			}
			progress.done();
		}));
	},

	// Starts listening for the first key or press, which wakes the sound up.
	listenForGesture(target) {
		const wake = () => this.wake();
		target.addEventListener("keydown", wake, true);
		target.addEventListener("pointerdown", wake, true);
	},

	// Starts listening for the master key: pressed and let go alone it mutes or unmutes, and with a
	// digit pressed while it is held, the master volume becomes that many ninths and the sound is
	// unmuted. Both are kept in the browser the moment they change.
	listenForMasterKeys(target) {
		target.addEventListener("keydown", (e) => {
			if (e.repeat) return;
			if (e.code === SOUND_KEY_MASTER) {
				this.masterHeld = true;
				this.masterUsed = false;
				return;
			}
			const digit = SOUND_KEY_DIGIT.exec(e.code);
			if (!this.masterHeld || digit === null) return;
			this.masterUsed = true;
			this.muted = false;
			this.masterVolume = parseInt(digit[1], 10) / SOUND_MASTER_STEPS;
			this.keepMaster();
			this.applyMaster();
		});
		target.addEventListener("keyup", (e) => {
			if (e.code !== SOUND_KEY_MASTER || !this.masterHeld) return;
			this.masterHeld = false;
			if (this.masterUsed) return;
			this.muted = !this.muted;
			this.keepMaster();
			this.applyMaster();
		});
		target.addEventListener("blur", () => {
			this.masterHeld = false;
		});
	},

	keepMaster() {
		try {
			localStorage.setItem(SOUND_MASTER_KEY, String(this.masterVolume));
			localStorage.setItem(SOUND_MUTED_KEY, this.muted ? "1" : "0");
		} catch (e) { /* nothing kept */ }
	},

	applyMaster() {
		this.master.gain.value = this.muted ? 0 : this.masterVolume;
	},

	// Lets sound run, from a key or a press. Does nothing more while paused.
	wake() {
		this.awake = true;
		if (this.ctx !== null && !this.paused) this.ctx.resume();
	},

	// Holds every sound still, or lets them carry on from where they were. Safe to say every update.
	setPaused(on) {
		if (on === this.paused) return;
		this.paused = on;
		if (this.ctx === null) return;
		if (on) this.ctx.suspend();
		else if (this.awake) this.ctx.resume();
	},

	// Asks for a sound by name. The options can give the object making it, anything with a spot in
	// the room, which stops the sound when it is destroyed; how far its pitch may wander either side
	// of normal; a pitch to use as it is, or a low and a high to pick between; how far it carries,
	// where none means it is heard everywhere with no push to a side; the updates it takes to come
	// up from nothing; and a share of the sound's own volume.
	// Gives back the play, which can be stopped. A sound out of range of the view's middle does not
	// start, and gives back a play that does nothing.
	play(name, opts) {
		const o = opts || {};
		const entry = this.entries[name];
		if (entry === undefined || entry.buffer === null) {
			if (!this.told[name]) {
				this.told[name] = true;
				console.log("no sound named " + name);
			}
			return this.none;
		}
		const who = o.who !== undefined ? o.who : null;
		const range = o.range !== undefined ? o.range : entry.range;
		const reach = this.reach(who, range);
		if (!reach.inRange) return this.none;

		let pitch;
		if (Array.isArray(o.pitch)) {
			pitch = lerp(o.pitch[0], o.pitch[1], Math.random());
		} else if (o.pitch !== undefined) {
			pitch = o.pitch;
		} else {
			const spread = o.spread !== undefined ? o.spread : entry.spread;
			pitch = lerp(1 - spread, 1 + spread, Math.random());
		}
		const base = entry.volume * (o.volume !== undefined ? o.volume : 1);
		const level = base * reach.gain;
		const play = new SoundPlay(name, entry, who, range, base, pitch, o.fade !== undefined ? o.fade : 0, level);

		// asked for before in this update: the louder of the two stands
		const same = this.pending[name];
		if (same !== undefined) {
			if (same.level >= level) return this.none;
			same.state = "over";
		}
		this.pending[name] = play;
		return play;
	},

	// Plays a sound at once, flat and centred, for the editor to try one out.
	preview(name) {
		this.wake();
		const play = this.play(name);
		this.flush();
		return play;
	},

	// How a thing at a spot in the room is heard: whether it is in range, its share of the volume,
	// and its push to a side, from minus one to one. The distance is on the screen from the middle
	// of the view, so it grows with zoom; at no zoom a pixel of the room is one of range. Height is
	// not counted. With no thing, or no range, it is heard flat.
	reach(who, range) {
		if (who === null || range <= 0) return { inRange: true, gain: 1, pan: 0 };
		const cam = game.cam;
		const dx = (who.x - cam.x) * cam.curzoom;
		const dy = (who.y - cam.y) * cam.curzoom;
		const dist = Math.hypot(dx, dy);
		if (dist > range) return { inRange: false, gain: 0, pan: 0 };
		return {
			inRange: true,
			gain: 1 - (1 - SOUND_FALLOFF_FLOOR) * dist / range,
			pan: clamp(dx / (cam.curw / 2), -1, 1) * SOUND_PAN_AMOUNT
		};
	},

	// Starts what was asked for in this update.
	flush() {
		const asked = Object.keys(this.pending);
		if (asked.length === 0) return;
		const plays = asked.map((name) => this.pending[name]);
		this.pending = {};
		for (const play of plays) this.start(play);
	},

	start(play) {
		if (play.who !== null && play.who.destroyed) {
			play.state = "over";
			return;
		}
		const ctx = this.ctx;
		const reach = this.reach(play.who, play.range);
		const source = ctx.createBufferSource();
		source.buffer = play.entry.buffer;
		source.loop = play.entry.loop;
		source.playbackRate.value = play.pitch;
		const gain = ctx.createGain();
		gain.gain.value = play.fade > 0 ? 0 : play.base * reach.gain;
		const pan = ctx.createStereoPanner();
		pan.pan.value = reach.pan;
		source.connect(gain);
		gain.connect(pan);
		pan.connect(this.master);
		source.onended = () => this.finish(play);
		play.source = source;
		play.gain = gain;
		play.pan = pan;
		play.state = "playing";
		this.live.push(play);
		source.start();
	},

	// Ends a play, whether it is still waiting or running.
	stopPlay(play) {
		if (play.state === "waiting") {
			if (this.pending[play.name] === play) delete this.pending[play.name];
			play.state = "over";
			return;
		}
		if (play.state !== "playing") return;
		play.source.stop();
		this.finish(play);
	},

	// Lets go of a play that has ended.
	finish(play) {
		if (play.state !== "playing") return;
		play.state = "over";
		play.source.onended = null;
		play.source.disconnect();
		play.gain.disconnect();
		play.pan.disconnect();
		this.live.splice(this.live.indexOf(play), 1);
	},

	// Each update, after everything has moved: starts what was asked for, stops what belonged to
	// something destroyed, and works out again the volume and push of every play still going.
	update() {
		this.flush();
		if (this.paused) return;
		const now = this.ctx.currentTime;
		for (const play of this.live.slice()) {
			if (play.who !== null && play.who.destroyed) {
				this.stopPlay(play);
				continue;
			}
			play.age++;
			play.fadeIn = play.fade > 0 ? Math.min(play.age / play.fade, 1) : 1;
			let fade = play.fadeIn;
			if (play.fadeOut > 0) {
				play.fadeOutLeft--;
				if (play.fadeOutLeft <= 0) {
					this.stopPlay(play);
					continue;
				}
				fade = play.fadeOutFrom * play.fadeOutLeft / play.fadeOut;
			}
			const reach = this.reach(play.who, play.range);
			play.gain.gain.setTargetAtTime(reach.inRange ? play.base * reach.gain * fade : 0, now, SOUND_SETTLE_TIME);
			play.pan.pan.setTargetAtTime(reach.pan, now, SOUND_SETTLE_TIME);
		}
	},

	// A sound heard from where the caller is, when that is an object still there: the sound, how far
	// its pitch may wander, how far it carries, none meaning everywhere, the updates it takes to
	// come up, none by default, and a name to keep the play under so any script can stop it later.
	// With no such caller it is heard flat. With no name given, the caller keeps the play under the
	// sound's name. Either way, a play already kept there is stopped first.
	playBg(name, caller, spread, range, fade, playName) {
		const from = caller instanceof oBaseObject && !caller.destroyed ? caller : null;
		if (playName === "" && from !== null && from.bgSounds !== undefined && from.bgSounds[name] !== undefined) {
			from.bgSounds[name].stop();
		}
		const play = this.play(name, { who: from, spread: spread, range: range, fade: fade });
		if (playName !== "") {
			this.keepNamed(playName, play);
		} else if (from !== null) {
			if (from.bgSounds === undefined) from.bgSounds = {};
			from.bgSounds[name] = play;
		}
	},

	// Stops a sound a script started: the name it was kept under, or else the sound's name on the
	// caller, and the updates it takes to fade out, none by default.
	stopBg(name, caller, fade) {
		const named = this.namedPlay(name);
		if (named !== undefined) {
			this.forgetNamed(name);
			named.stop(fade);
		} else if (caller instanceof oBaseObject && caller.bgSounds !== undefined
			&& caller.bgSounds[name] !== undefined) {
			const play = caller.bgSounds[name];
			delete caller.bgSounds[name];
			play.stop(fade);
		}
	},

	// Keeps a play under a name, stopping at once whatever was kept under that name before.
	keepNamed(name, play) {
		const old = this.named[name];
		if (old !== undefined) old.stop();
		this.named[name] = play;
	},

	// The play kept under a name, or nothing.
	namedPlay(name) {
		return this.named[name];
	},

	// Forgets the play kept under a name.
	forgetNamed(name) {
		delete this.named[name];
	},

	// A change of room stops every sound that belongs to something in the room left, and every
	// play kept under a name.
	roomChanged() {
		for (const name of Object.keys(this.named)) this.named[name].stop();
		this.named = {};
		for (const name of Object.keys(this.pending)) {
			if (this.pending[name].who !== null) this.stopPlay(this.pending[name]);
		}
		for (const play of this.live.slice()) {
			if (play.who !== null) this.stopPlay(play);
		}
	},

	// A folder's table as the file holds it, one sound to a line.
	tableText(folder) {
		const lines = this.tables[folder].map((name) => {
			const e = this.entries[name];
			return "\t" + JSON.stringify(name) + ": { \"volume\": " + e.volume + ", \"loop\": " + e.loop
				+ ", \"spread\": " + e.spread + ", \"range\": " + e.range + " }";
		});
		return "{\n" + lines.join(",\n") + "\n}\n";
	}
};

// the play that never happened has nothing to stop
Sound.none.state = "over";
