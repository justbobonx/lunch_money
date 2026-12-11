// The sound panel, a small popup that F4 opens and F4 or escape closes, never shown while showing
// as the player. It lists every sound by the folder it is in, each with a button to play it, a
// button to stop it, and its volume to type in. Playing is flat and centred at the sound's volume
// with its random pitch, as the game would play it without an object, so levels can be tuned here
// by ear. A volume that is changed is written back to its folder's table file through the editor's
// folder access. The panel's look and font are the settings panel's.

// margin from the window's top and right edges, padding, and the gaps, in font pixels
const ED_SOUNDS_MARGIN = 8;
const ED_SOUNDS_PAD = 6;
const ED_SOUNDS_GAP = 4;
const ED_SOUNDS_FOLDER_GAP = 6;
// the width of a volume field, in font pixels
const ED_SOUNDS_VOLUME_W = 48;
// the words on the buttons and the title
const ED_SOUNDS_PLAY_TEXT = "play";
const ED_SOUNDS_STOP_TEXT = "stop";
const ED_SOUNDS_TITLE = "sounds, F4 or ESC closes";
const ED_SOUNDS_EMPTY_TEXT = "no sounds are loaded";
// colours: the title, the folder headings, the sound names and the notes
const ED_SOUNDS_TITLE_COLOR = ED_PANEL_TITLE_COLOR;
const ED_SOUNDS_FOLDER_COLOR = ED_PANEL_SECTION_COLOR;
const ED_SOUNDS_NAME_COLOR = ED_PANEL_TEXT_COLOR;
const ED_SOUNDS_NOTE_COLOR = ED_PANEL_LABEL_COLOR;
const ED_SOUNDS_ERROR_COLOR = ED_PANEL_ERROR_COLOR;

const EdSounds = {
	el: null,
	shown: false,
	// the title, the list, and the line for errors
	list: null,
	msg: null,
	// the plays started here, by sound name, so stop can end them
	plays: {},
	// the last save, so saves go one after another
	saving: Promise.resolve(),

	// Makes the panel, hidden, after the settings panel, whose font it uses.
	install() {
		const p = "var(--p)";
		const px = (n) => "calc(var(--p) * " + n + ")";
		const n = parseInt(ED_PANEL_BACK_COLOR.slice(1), 16);
		const back = "rgba(" + (n >> 16) + ", " + ((n >> 8) & 255) + ", " + (n & 255) + ", " + ED_PANEL_BACK_ALPHA + ")";
		const style = document.createElement("style");
		style.textContent = "#ed_sounds { position: fixed; display: none; box-sizing: border-box; overflow-x: hidden; overflow-y: auto; z-index: 1;"
			+ " right: " + px(ED_SOUNDS_MARGIN) + "; top: " + px(ED_SOUNDS_MARGIN) + ";"
			+ " max-height: calc(100vh - " + px(ED_SOUNDS_MARGIN * 2) + ");"
			+ " background: " + back + "; border: " + p + " solid " + ED_PANEL_BORDER_COLOR + "; border-radius: 0; box-shadow: none;"
			+ " padding: " + px(ED_SOUNDS_PAD) + "; color: " + ED_SOUNDS_NAME_COLOR + ";"
			+ " font-family: \"" + ED_PANEL_FONT_NAME + "\", monospace; font-size: " + px(ED_PANEL_FONT_PX) + "; line-height: " + px(ED_PANEL_LINE_H) + ";"
			+ " -webkit-font-smoothing: none; -moz-osx-font-smoothing: grayscale; font-smooth: never; text-rendering: optimizeSpeed; }\n"
			+ "#ed_sounds .title { color: " + ED_SOUNDS_TITLE_COLOR + "; white-space: nowrap; margin-bottom: " + px(ED_SOUNDS_GAP / 2) + "; }\n"
			+ "#ed_sounds .folder { color: " + ED_SOUNDS_FOLDER_COLOR + "; margin-top: " + px(ED_SOUNDS_FOLDER_GAP) + ";"
			+ " padding-top: " + px(ED_SOUNDS_GAP / 2) + "; border-top: " + p + " solid " + ED_PANEL_LINE_COLOR + "; }\n"
			+ "#ed_sounds .grid { display: grid; grid-template-columns: auto auto auto auto; column-gap: " + px(ED_SOUNDS_GAP) + "; align-items: center; }\n"
			+ "#ed_sounds .name { color: " + ED_SOUNDS_NAME_COLOR + "; white-space: nowrap; }\n"
			+ "#ed_sounds .note { color: " + ED_SOUNDS_NOTE_COLOR + "; white-space: nowrap; }\n"
			+ "#ed_sounds .msg { color: " + ED_SOUNDS_ERROR_COLOR + "; white-space: pre-line; }\n"
			+ "#ed_sounds input, #ed_sounds button { font: inherit; color: inherit; background: transparent; margin: 0;"
			+ " border: 0; border-bottom: " + p + " solid " + ED_PANEL_LINE_COLOR + "; border-radius: 0; box-shadow: none; outline: none;"
			+ " padding: 0 " + p + "; box-sizing: border-box; }\n"
			+ "#ed_sounds input { width: " + px(ED_SOUNDS_VOLUME_W) + "; }\n"
			+ "#ed_sounds input:focus { border-bottom-color: " + ED_PANEL_FOCUS_COLOR + "; background: " + ED_PANEL_FOCUS_BACK + "; }\n"
			+ "#ed_sounds button { border: " + p + " solid " + ED_PANEL_LINE_COLOR + "; padding: 0 " + px(2) + "; cursor: pointer; }\n"
			+ "#ed_sounds button:hover, #ed_sounds button:focus { color: " + ED_PANEL_FOCUS_COLOR + "; border-color: " + ED_PANEL_FOCUS_COLOR + "; }\n";
		document.head.appendChild(style);

		const el = this.el = document.createElement("div");
		el.id = "ed_sounds";
		el.addEventListener("contextmenu", (e) => e.stopPropagation());
		const title = document.createElement("div");
		title.className = "title";
		title.textContent = ED_SOUNDS_TITLE;
		el.appendChild(title);
		this.list = document.createElement("div");
		el.appendChild(this.list);
		this.msg = document.createElement("div");
		this.msg.className = "msg";
		el.appendChild(this.msg);
		document.body.appendChild(el);

		// the key opens and closes it, escape closes it, and neither reaches the editor or the browser
		window.addEventListener("keydown", (e) => {
			if (e.code !== SOUND_EDITOR_KEY && !(this.shown && e.code === "Escape")) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			if (!e.repeat) this.show(e.code === SOUND_EDITOR_KEY && !this.shown && !Editor.showAsPlayer);
		}, true);
	},

	// Lays out the list from the sounds loaded: a heading for each folder, then a row for each sound.
	build() {
		this.list.textContent = "";
		const add = (parent, tag, cls, text) => {
			const d = document.createElement(tag);
			if (cls !== "") d.className = cls;
			if (text !== "") d.textContent = text;
			parent.appendChild(d);
			return d;
		};
		const folders = Object.keys(Sound.tables);
		if (folders.length === 0) add(this.list, "div", "note", ED_SOUNDS_EMPTY_TEXT);
		for (const folder of folders) {
			add(this.list, "div", "folder", folder);
			const grid = add(this.list, "div", "grid", "");
			for (const name of Sound.tables[folder]) {
				add(grid, "div", "name", name);
				const play = add(grid, "button", "", ED_SOUNDS_PLAY_TEXT);
				play.addEventListener("click", () => this.play(name));
				const stop = add(grid, "button", "", ED_SOUNDS_STOP_TEXT);
				stop.addEventListener("click", () => this.stop(name));
				const volume = add(grid, "input", "", "");
				volume.type = "text";
				volume.value = Sound.entries[name].volume;
				volume.addEventListener("change", () => this.setVolume(name, volume));
			}
		}
	},

	play(name) {
		this.stop(name);
		this.plays[name] = Sound.preview(name);
	},

	stop(name) {
		if (this.plays[name] === undefined) return;
		this.plays[name].stop();
		delete this.plays[name];
	},

	// Takes a volume typed in: a number from zero up. It is kept for the next play and written to
	// the sound's folder, one write after another. A volume that is not a number goes back to what
	// it was, with a note.
	setVolume(name, input) {
		const entry = Sound.entries[name];
		const v = parseFloat(input.value);
		if (!isFinite(v) || v < 0) {
			input.value = entry.volume;
			this.msg.textContent = "a volume is a number, zero or more";
			return;
		}
		input.value = v;
		if (v === entry.volume) return;
		entry.volume = v;
		this.msg.textContent = "";
		const path = SOUND_DIR + entry.folder + "/" + SOUND_TABLE_FILE;
		this.saving = this.saving.then(() => EdFolder.save(path, Sound.tableText(entry.folder))).catch((e) => {
			this.msg.textContent = "could not save " + path + ": " + e.message;
		});
	},

	// Shows or hides it. Showing lays the list out fresh, each font pixel sized to a whole number of
	// screen pixels. Hiding lets go of any field being typed in and stops what was played here.
	show(on) {
		if (on === this.shown) return;
		this.shown = on;
		if (on) {
			this.msg.textContent = "";
			this.build();
			const dpr = window.devicePixelRatio || 1;
			this.el.style.setProperty("--p", ED_PANEL_FONT_SCALE * Math.max(1, Math.round(dpr)) / dpr + "px");
			this.el.scrollTop = 0;
		} else {
			if (this.el.contains(document.activeElement)) document.activeElement.blur();
			for (const name of Object.keys(this.plays)) this.stop(name);
		}
		this.el.style.display = on ? "block" : "none";
	}
};
