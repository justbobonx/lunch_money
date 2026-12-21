// The settings panel, a page panel by the mouse that edits the values of whatever it is opened on:
// entries (the original editor's right click panel and setup block box), layers with their group,
// or the room. Its top half has the plain values as typed fields; its bottom half has the setup
// block of what it is open on as a table of keys and values, or as its whole text. With several
// things open a value they differ in shows blank, and only what is actually changed goes to every
// one of them, block keys one by one. Every change is one undo step, after which the room shows,
// hits and links as the new settings say. A block the panel changes is written anew from no
// indent and moved in to its place when saved; any other keeps its text.

// the panel's font, at its own size of one font pixel to a page pixel, times a whole number
const ED_PANEL_FONT_FILE = "assets/fonts/m5x7.ttf";
const ED_PANEL_FONT_NAME = "m5x7";
const ED_PANEL_FONT_PX = 16;
const ED_PANEL_FONT_SCALE = 2;
// where the panel opens from the mouse, in page pixels, as the original's
const ED_PANEL_OFFSET_X = 6;
const ED_PANEL_OFFSET_Y = -15;
// sizes, in font pixels
const ED_PANEL_PAD = 4;
const ED_PANEL_LINE_H = 12;
const ED_PANEL_GAP = 4;
const ED_PANEL_INPUT_W = 72;
const ED_PANEL_KEY_W = 64;
const ED_PANEL_VALUE_W = 110;
const ED_PANEL_CHECK_SIZE = 7;
const ED_PANEL_SWATCH_W = 14;
const ED_PANEL_RAW_ROWS = 14;
// the most setup blocks one panel shows, a layer's own and its group's
const ED_PANEL_BLOCKS_MAX = 2;
// how many lines tall the big box for one table value is
const ED_PANEL_VALUE_ROWS = 8;
// colors, and how see through the panel's back is
const ED_PANEL_BACK_COLOR = "#12121a";
const ED_PANEL_BACK_ALPHA = 0.85;
const ED_PANEL_BORDER_COLOR = "#5a5a78";
const ED_PANEL_TEXT_COLOR = "#ccccdd";
const ED_PANEL_TITLE_COLOR = "#ffff33";
const ED_PANEL_LABEL_COLOR = "#8888a0";
const ED_PANEL_SECTION_COLOR = "#33ffff";
const ED_PANEL_READ_COLOR = "#aaaabb";
const ED_PANEL_LINE_COLOR = "#2e2e42";
const ED_PANEL_FOCUS_COLOR = "#ffff33";
const ED_PANEL_FOCUS_BACK = "#000000";
const ED_PANEL_MIXED_COLOR = "#666680";
const ED_PANEL_SPECIAL_COLOR = "#ffaa55";
const ED_PANEL_ERROR_COLOR = "#ff6666";
// a key's remove button once clicked, waiting for the second click
const ED_PANEL_CONFIRM_COLOR = "#ff3333";
const ED_PANEL_REMOVE_TEXT = "x";
const ED_PANEL_CONFIRM_TEXT = "?";
// what a value the open things differ in shows
const ED_PANEL_MIXED_TEXT = "mixed";
// how far the wheel steps a number field: a notch, with shift a finer one, with control a coarser
// one; the sum is rounded to this many decimals so tenths do not gather stray digits
const ED_PANEL_WHEEL_STEP = 1;
const ED_PANEL_WHEEL_FINE = 0.1;
const ED_PANEL_WHEEL_COARSE = 10;
const ED_PANEL_WHEEL_DECIMALS = 6;

// The code boxes of the block half: one indent step, counted in spaces, which is one tab since
// the data files indent with tabs; and their colors for quoted text, numbers, the words true, false
// and null, keys, brackets, the fold arrows, a found matching bracket, selected text and the caret.
const ED_PANEL_CODE_TAB = 4;
const ED_PANEL_CODE_STRING_COLOR = "#99dd88";
const ED_PANEL_CODE_NUMBER_COLOR = "#ffcc66";
const ED_PANEL_CODE_KEYWORD_COLOR = "#ff88cc";
const ED_PANEL_CODE_KEY_COLOR = "#88ccff";
const ED_PANEL_CODE_BRACKET_COLOR = "#aaaabb";
const ED_PANEL_CODE_FOLD_COLOR = "#8888a0";
const ED_PANEL_CODE_MATCH_COLOR = "#ffff33";
const ED_PANEL_CODE_SELECT_COLOR = "#2e3a5c";
const ED_PANEL_CODE_CARET_COLOR = "#ffff33";

// the kinds of layer group, as the player knows them
const ED_PANEL_GROUP_TYPES = [
	{ v: LGT_NON, label: "none" },
	{ v: LGT_CONNECTED, label: "connected" },
	{ v: LGT_POPUP, label: "popup" },
	{ v: LGT_EDGE, label: "edge" }
];

// the choices for an entry's play type; the first is none set, which plays by the sprite's own type
const ED_PANEL_PLAY_DEFAULT = "default";
const ED_PANEL_PLAY_TYPES = [
	{ v: ED_PANEL_PLAY_DEFAULT, label: "sprite default" },
	{ v: PLAY_LOOP, label: "loop" },
	{ v: PLAY_PINGPONG, label: "ping pong" },
	{ v: PLAY_ONCE_HOLD, label: "once, hold" },
	{ v: PLAY_ONCE_RESET, label: "once, reset" },
	{ v: PLAY_STATE, label: "state" }
];

// entry block keys the player treats on their own, with what they do
const ED_PANEL_SPECIAL_KEYS = {
	objtype: "special: plays as this object type instead",
	mainchar: "special: becomes the player"
};

// Fields every object has that only its running uses, never offered as block keys. The placed
// sprite fields are left out as well, the shared values among them.
const ED_PANEL_INTERNAL_KEYS = ["mask", "dmi", "persistent", "active", "timers", "xspd", "yspd", "rspd", "zspd", "z",
	"rz", "moving", "inFallWall", "jumped", "cur_stayin", "facingy"];

// The kinds of thing the panel opens on. Each gives its title; its fields; what holds its setup
// block, how that block is read and written, the fields an undo step keeps for it, and what its
// rows are called; the lists of keys its suggestions come from, the classes whose starting fields
// are offered too and the keys marked special; whether the things are still there; and what is
// worked out again after a field changes.
// A field has a label and a type: read only, text, number (one above zero when it must be),
// box, color (may be left empty when allowed), sprite name or a choice. It reads and writes each
// thing open, or with the holder mark the things holding the block, as a layer's group. Its undo
// step keeps the field of its key on each thing, or the fields it lists when it sets more than that
// one. A field with its own put does its own checking and undo step, and tells why it refused, if it
// did.
const ED_PANEL_KINDS = {
	entry: {
		title: (ts) => (ts.length > 1 ? ts.length + " entries" : "entry " + ts[0].name),
		blocks: [{
			blockLabel: "setup block",
			holders: (ts, primary) => [primary].concat(ts.filter((r) => r !== primary)),
			getBlock: (r) => r.objinit,
			blockKeeps: ["objinit", "initFresh"],
			setBlock: (r, text) => {
				r.objinit = text;
				r.initFresh = text !== undefined;
			},
			lists: (ts) => ts.map((r) => "entry " + (r.isobj !== undefined ? r.isobj : ""))
		}],
		// the shared values, in the original's order; the spot is the entry's own, not its picture's
		fields: [
			{ key: "name", label: "name", type: "text", get: (r) => r.name, put: (ts, v) => {
				const taken = EdEdit.names();
				for (const r of ts) taken.delete(r.name);
				if (v === "") return "a name can't be empty";
				if (ts.length > 1) return "several entries can't share one name";
				if (taken.has(v)) return "the name " + v + " is taken in this room";
				if (v === ts[0].name) return "";
				EdEdit.push(ts[0], ["name"]);
				ts[0].name = v;
				return "";
			} },
			{ key: "type", label: "type", type: "read", get: (r) => (r.isobj !== undefined ? r.isobj + " : " + r.spi : r.spi) },
			{ key: "x", label: "x", type: "num", get: (r) => r.x - r.exoffx, set: (r, v) => { r.x = v + r.exoffx; } },
			{ key: "y", label: "y", type: "num", get: (r) => r.y - r.exoffy, set: (r, v) => { r.y = v + r.exoffy; } },
			{ key: "tiledx", label: "tile x", type: "check", get: (r) => (r.tiledx ? 1 : 0), set: (r, v) => { r.tiledx = v; } },
			{ key: "tiledy", label: "tile y", type: "check", get: (r) => (r.tiledy ? 1 : 0), set: (r, v) => { r.tiledy = v; } },
			{ key: "x_sc", label: "x scale", type: "num", get: (r) => r.x_sc, set: (r, v) => { r.x_sc = v; } },
			{ key: "y_sc", label: "y scale", type: "num", get: (r) => r.y_sc, set: (r, v) => { r.y_sc = v; } },
			{ key: "size", label: "size", type: "read", get: (r) => {
				const sr = Sprites.get(r.spi);
				return EdFile.number(sr.w * r.x_sc) + " x " + EdFile.number(sr.h * r.y_sc);
			} },
			// shown live on the entries while it is being picked or typed, put on once at the end
			{ key: "col", label: "blend", type: "color", live: true, get: (r) => r.col.replace("#", "").toUpperCase(), set: (r, v) => { r.col = "#" + v; } },
			{ key: "alpha", label: "alpha", type: "num", get: (r) => r.alpha, set: (r, v) => { r.alpha = v; } },
			{ key: "ang", label: "angle", type: "num", get: (r) => r.ang, set: (r, v) => { r.ang = v; } },
			{ key: "start_ifr", label: "start frame", type: "num", keeps: ["start_ifr", "ifr"], get: (r) => r.start_ifr, set: (r, v) => { r.start_ifr = v; r.ifr = v; } },
			{ key: "play_type", label: "play type", type: "choice", text: true, options: ED_PANEL_PLAY_TYPES,
				get: (r) => (r.play_type === null ? ED_PANEL_PLAY_DEFAULT : r.play_type),
				set: (r, v) => { r.play_type = v === ED_PANEL_PLAY_DEFAULT ? null : v; } },
			{ key: "spd", label: "image speed", type: "num", get: (r) => r.spd, set: (r, v) => { r.spd = v; } }
		],
		holders: (ts, primary) => [primary].concat(ts.filter((r) => r !== primary)),
		classes: (ts) => ts.filter((r) => r.isobj !== undefined).map((r) => objectType(r.isobj)),
		special: ED_PANEL_SPECIAL_KEYS,
		alive: (ts) => EdEdit.selects.length === ts.length && ts.every((r) => EdEdit.selects.includes(r)),
		after: (ts, room) => {
			for (const r of ts) EdRoom.refresh(r);
			EdRoom.relink(room);
		}
	},
	layer: {
		title: (ts) => (ts.length > 1 ? ts.length + " layers of group " + ts[0].group : "layer " + ts[0].name),
		// the layer's own setup block first, then the setup block of the group it is in
		blocks: [{
			blockLabel: "layer setup block",
			holders: (ts) => ts,
			getBlock: (l) => l.lyr_init,
			blockKeeps: ["lyr_init", "initFresh"],
			setBlock: (l, text) => {
				l.lyr_init = text;
				l.initFresh = text !== undefined;
			},
			lists: () => ["layer"]
		}, {
			blockLabel: "group setup block",
			holders: (ts) => ED_PANEL_KINDS.layer.holders(ts),
			getBlock: (g) => g.grp_init,
			blockKeeps: ["grp_init", "initFresh"],
			setBlock: (g, text) => {
				g.grp_init = text;
				g.initFresh = text !== undefined;
			},
			lists: () => ["group"]
		}],
		fields: [
			{ key: "name", label: "name", type: "text", get: (l) => l.name, put: (ts, v) => {
				if (ts.length > 1) return "several layers can't share one name";
				EdGui.renameLayer(ts[0], v, false);
				return "";
			} },
			{ key: "group", label: "group", type: "read", get: (l) => (l.group !== undefined ? l.group : "none") },
			{ key: "plx_x", label: "parallax x", type: "num", get: (l) => l.plx_x, set: (l, v) => { l.plx_x = v; } },
			{ key: "plx_y", label: "parallax y", type: "num", get: (l) => l.plx_y, set: (l, v) => { l.plx_y = v; } },
			{ key: "loop_x", label: "loop x", type: "num", get: (l) => l.loop_x, set: (l, v) => { l.loop_x = v; } },
			{ key: "loop_y", label: "loop y", type: "num", get: (l) => l.loop_y, set: (l, v) => { l.loop_y = v; } },
			{ key: "wd", label: "width", type: "num", positive: true, keeps: ["wd", "ht"], get: (l) => l.wd, set: (l, v) => {
				l.wd = v;
				l.ht = v * 9 / 16;
			} },
			{ key: "ht", label: "height", type: "read", get: (l) => EdFile.number(l.ht) },
			{ key: "zsort", label: "sorted", type: "check", get: (l) => (l.zsort ? 1 : 0), set: (l, v) => { l.zsort = v; } },
			{ key: "disabled", label: "disabled", type: "check", get: (l) => (l.disabled ? 1 : 0), set: (l, v) => { l.disabled = v; } },
			{ key: "visible", label: "visible", type: "check", get: (l) => (l.visible ? 1 : 0), set: (l, v) => { l.visible = v; } },
			{ key: "locked", label: "locked", type: "check", get: (l) => (l.locked ? 1 : 0), set: (l, v) => { l.locked = v; } },
			{ key: "gui", label: "gui", type: "check", get: (l) => (l.gui ? 1 : 0), set: (l, v) => { l.gui = v; } },
			{ key: "count", label: "entries", type: "read", get: (l) => l.lsprites.length },
			{ key: "type", label: "group type", type: "choice", holder: true, options: ED_PANEL_GROUP_TYPES,
				get: (g) => g.type, set: (g, v) => { g.type = v; } },
			{ key: "bgcolor", label: "group color", type: "color", empty: true, holder: true,
				get: (g) => String(g.bgcolor).toUpperCase(), set: (g, v) => { g.bgcolor = v; } },
			{ key: "bd_sprite", label: "backdrop", type: "sprite", holder: true, keeps: ["bdName", "bd_sprite"],
				get: (g) => (g.bdName !== undefined ? g.bdName : ""), set: (g, v) => {
					g.bdName = v === "" ? undefined : v;
					g.bd_sprite = v !== "" && Sprites.exists(v) ? v : null;
				} }
		],
		// the group every open layer is in, when they all are in one
		holders: (ts) => {
			const room = Editor.room;
			if (!ts.every((l) => l.group !== undefined && room.lgroups[l.group] !== undefined)) return [];
			return [...new Set(ts.map((l) => room.lgroups[l.group]))];
		},
		lists: () => ["group"],
		classes: () => [],
		special: {},
		alive: (ts) => ts.every((l) => Editor.room.layers.includes(l)),
		// a folded group's header row keeps the fold's own look
		after: (ts, room) => {
			for (const l of ts) {
				const lg = l.group !== undefined ? room.lgroups[l.group] : undefined;
				if (lg === undefined || !lg.folded || lg.col_head_lyr !== l) EdGui.pretext(l);
				l.txt.disabled = !l.visible;
			}
			EdRoom.relink(room);
			EdGui.needLyrGuiReset = true;
		}
	},
	room: {
		title: (ts) => "room " + ts[0].name,
		blocks: [{
			blockLabel: "room setup block",
			holders: (ts) => ts,
			getBlock: (r) => r.room_init,
			blockKeeps: ["room_init", "initFresh"],
			setBlock: (r, text) => {
				r.room_init = text;
				r.initFresh = text !== undefined;
			},
			lists: () => ["room"]
		}],
		fields: [
			// a saved room keeps its name, which its file carries
			{ key: "name", label: "name", type: "text", readOnly: (ts) => Editor.world.savedRooms.includes(ts[0].name),
				get: (r) => r.name, put: (ts, v) => EdGui.renameRoom(v) },
			// every layer keeps its scale to the room, the entries staying where they are
			{ key: "roomw", label: "width", type: "num", positive: true, get: (r) => r.roomw, put: (ts, v) => {
				const room = ts[0];
				if (v === room.roomw) return "";
				EdEdit.push(room, ["roomw", "roomh"]);
				EdEdit.keep(room.layers, ["wd", "ht"]);
				const k = v / room.roomw;
				for (const l of room.layers) {
					l.wd *= k;
					l.ht = l.wd * 9 / 16;
				}
				room.roomw = v;
				room.roomh = v * 9 / 16;
				return "";
			} },
			{ key: "roomh", label: "height", type: "read", get: (r) => EdFile.number(r.roomh) },
			// six hex digits as the room file holds them; the screen clears to it, empty leaves it out
			{ key: "bd_color", label: "backdrop color", type: "color", empty: true,
				get: (r) => (r.bd_color !== undefined ? String(r.bd_color).toUpperCase() : ""), set: (r, v) => { r.bd_color = v === "" ? undefined : v; } },
			{ key: "grid_size", label: "grid size", type: "num", positive: true, get: (r) => r.grid_size, set: (r, v) => { r.grid_size = v; } },
			{ key: "grid_lock", label: "grid lock", type: "check", get: (r) => (r.grid_lock ? 1 : 0), set: (r, v) => { r.grid_lock = v; } },
			// saving makes the area bounds again while on; turned off it goes back to how the file
			// left it off, so a room never saved with it on keeps its file as it was
			{ key: "autogen", label: "auto bounds", type: "check", get: (r) => (r.autogen ? 1 : 0), set: (r, v) => {
				r.autogen = v || r.data.autogen_boundry_layers ? v : r.data.autogen_boundry_layers;
			} },
			// the object settings file beside the room files that adds to the room's objects; empty
			// leaves it out, so the room loads no such file
			{ key: "obj_defs_file", label: "object settings file", type: "text",
				get: (r) => (r.obj_defs_file !== undefined ? String(r.obj_defs_file) : ""), set: (r, v) => { r.obj_defs_file = v === "" ? undefined : v; } }
		],
		holders: (ts) => ts,
		classes: () => [],
		special: {},
		alive: (ts) => Editor.room === ts[0],
		after: (ts, room) => {
			EdRoom.relink(room);
		}
	}
};

const EdPanel = {
	el: null,
	isOpen: false,
	// what it is open on: the kind, the things, the one clicked, the room they are in, the change
	// last shown, and the frame it opened in, whose press opened it rather than closing it
	kind: null,
	targets: [],
	primary: null,
	room: null,
	rev: -1,
	openedFrame: -1,
	// whether a field is being let go by closing
	closing: false,
	// a color shown live on the things of a field before it is put on, or nothing: the field and
	// what each thing showed before, so each gets its own back when the preview is dropped
	shown: null,
	// the keys used in setup blocks across the room files, by list, each with a value seen
	used: null,
	// the title, the value fields with their inputs by key, the block's heading and its switch to
	// the whole text, the block half, the note line, and the sprite names offered
	title: null,
	grid: null,
	inputs: {},
	// one part for each setup block the open kind can show: its heading with its switch to the
	// whole text, its half below, and whether it shows as its whole text
	blockParts: [],
	msg: null,
	spriteList: null,
	// the names of the holders the fields were laid out for, so a rename into or out of a group
	// lays them out again
	builtFor: "",
	// where the title was dragged to, kept while this panel stays open, or nothing
	dragSpot: null,
	// a title drag in progress: how far the pointer is from the panel's corner
	drag: null,
	// the big box opened on a table value, or nothing: the small input it replaced, the box,
	// the remove button beside that row, and the text escape puts back
	bigEdit: null,

	// Makes the panel, hidden, with its look and font, and the closing by escape.
	install() {
		const p = "var(--p)";
		const px = (n) => "calc(var(--p) * " + n + ")";
		const n = parseInt(ED_PANEL_BACK_COLOR.slice(1), 16);
		const back = "rgba(" + (n >> 16) + ", " + ((n >> 8) & 255) + ", " + (n & 255) + ", " + ED_PANEL_BACK_ALPHA + ")";
		const style = document.createElement("style");
		style.textContent = "@font-face { font-family: \"" + ED_PANEL_FONT_NAME + "\"; src: url(\"" + ED_PANEL_FONT_FILE + "\"); }\n"
			+ "#ed_panel { position: fixed; display: none; box-sizing: border-box; max-height: 100vh; overflow: auto;"
			+ " background: " + back + "; border: " + p + " solid " + ED_PANEL_BORDER_COLOR + "; border-radius: 0; box-shadow: none;"
			+ " padding: " + px(ED_PANEL_PAD) + "; color: " + ED_PANEL_TEXT_COLOR + ";"
			+ " font-family: \"" + ED_PANEL_FONT_NAME + "\", monospace; font-size: " + px(ED_PANEL_FONT_PX) + "; line-height: " + px(ED_PANEL_LINE_H) + ";"
			+ " -webkit-font-smoothing: none; -moz-osx-font-smoothing: grayscale; font-smooth: never; text-rendering: optimizeSpeed; }\n"
			+ "#ed_panel .title { color: " + ED_PANEL_TITLE_COLOR + "; white-space: nowrap; margin-bottom: " + px(ED_PANEL_GAP / 2) + "; cursor: move; user-select: none; }\n"
			+ "#ed_panel .grid { display: grid; grid-template-columns: auto auto auto; column-gap: " + px(ED_PANEL_GAP) + "; align-items: center; }\n"
			+ "#ed_panel .label { color: " + ED_PANEL_LABEL_COLOR + "; white-space: nowrap; }\n"
			+ "#ed_panel .read { color: " + ED_PANEL_READ_COLOR + "; white-space: nowrap; }\n"
			+ "#ed_panel .special { color: " + ED_PANEL_SPECIAL_COLOR + "; }\n"
			+ "#ed_panel .msg { color: " + ED_PANEL_ERROR_COLOR + "; white-space: pre-line; }\n"
			+ "#ed_panel .note { color: " + ED_PANEL_LABEL_COLOR + "; white-space: pre-line; }\n"
			+ "#ed_panel .section { grid-column: 1 / -1; color: " + ED_PANEL_SECTION_COLOR + "; margin-top: " + px(ED_PANEL_GAP) + ";"
			+ " padding-top: " + px(ED_PANEL_GAP / 2) + "; border-top: " + p + " solid " + ED_PANEL_LINE_COLOR + "; }\n"
			+ "#ed_panel .head { display: flex; justify-content: space-between; margin-top: " + px(ED_PANEL_GAP) + ";"
			+ " padding-top: " + px(ED_PANEL_GAP / 2) + "; border-top: " + p + " solid " + ED_PANEL_LINE_COLOR + "; }\n"
			+ "#ed_panel input, #ed_panel textarea, #ed_panel button, #ed_panel select { font: inherit; color: inherit; background: transparent; margin: 0;"
			+ " border: 0; border-bottom: " + p + " solid " + ED_PANEL_LINE_COLOR + "; border-radius: 0; box-shadow: none; outline: none;"
			+ " padding: 0 " + p + "; box-sizing: border-box; }\n"
			+ "#ed_panel select { appearance: none; width: " + px(ED_PANEL_INPUT_W) + "; cursor: pointer; }\n"
			+ "#ed_panel option { background: " + ED_PANEL_FOCUS_BACK + "; }\n"
			+ "#ed_panel input[type=text] { width: " + px(ED_PANEL_INPUT_W) + "; }\n"
			+ "#ed_panel input.key { width: " + px(ED_PANEL_KEY_W) + "; }\n"
			+ "#ed_panel input.value { width: " + px(ED_PANEL_VALUE_W) + "; }\n"
			+ "#ed_panel input:focus, #ed_panel textarea:focus, #ed_panel select:focus { border-bottom-color: " + ED_PANEL_FOCUS_COLOR + "; background: " + ED_PANEL_FOCUS_BACK + "; }\n"
			+ "#ed_panel ::placeholder { color: " + ED_PANEL_MIXED_COLOR + "; opacity: 1; }\n"
			+ "#ed_panel input[type=checkbox] { appearance: none; width: " + px(ED_PANEL_CHECK_SIZE) + "; height: " + px(ED_PANEL_CHECK_SIZE) + ";"
			+ " padding: 0; border: " + p + " solid " + ED_PANEL_BORDER_COLOR + "; vertical-align: middle; }\n"
			+ "#ed_panel input[type=checkbox]:checked { background: " + ED_PANEL_TEXT_COLOR + "; }\n"
			+ "#ed_panel input[type=checkbox]:indeterminate { background: " + ED_PANEL_MIXED_COLOR + "; }\n"
			+ "#ed_panel input[type=checkbox]:focus { border-color: " + ED_PANEL_FOCUS_COLOR + "; }\n"
			+ "#ed_panel input[type=color] { appearance: none; width: " + px(ED_PANEL_SWATCH_W) + "; height: " + px(ED_PANEL_CHECK_SIZE + 2) + ";"
			+ " padding: 0; border: " + p + " solid " + ED_PANEL_BORDER_COLOR + "; vertical-align: middle; cursor: pointer; }\n"
			+ "#ed_panel input[type=color]::-webkit-color-swatch-wrapper { padding: 0; }\n"
			+ "#ed_panel input[type=color]::-webkit-color-swatch { border: 0; border-radius: 0; }\n"
			+ "#ed_panel input[type=color]::-moz-color-swatch { border: 0; border-radius: 0; }\n"
			+ "#ed_panel button { border: " + p + " solid " + ED_PANEL_LINE_COLOR + "; padding: 0 " + px(2) + "; cursor: pointer; }\n"
			+ "#ed_panel button:hover, #ed_panel button:focus { color: " + ED_PANEL_FOCUS_COLOR + "; border-color: " + ED_PANEL_FOCUS_COLOR + "; }\n"
			+ "#ed_panel textarea { display: block; width: 100%; resize: both; white-space: pre; tab-size: 4; }\n"
			+ "#ed_panel textarea.big { grid-column: 1 / -1; }\n"
			+ "#ed_panel .rowend { grid-column: 3; }\n"
			+ "#ed_panel button.confirm, #ed_panel button.confirm:hover, #ed_panel button.confirm:focus { color: " + ED_PANEL_CONFIRM_COLOR + "; border-color: " + ED_PANEL_CONFIRM_COLOR + "; }\n"
			// The code boxes: the panel's font, size, line height and unsmoothed drawing, its text and
			// back colors, no border of their own, the resize corner of the plain text boxes, a gutter
			// in the panel's colors, and the coloring of the text, the fold arrows and a matching bracket.
			+ "#ed_panel .CodeMirror { box-sizing: border-box; width: 100%; resize: both; overflow: hidden;"
			+ " background: transparent; color: " + ED_PANEL_TEXT_COLOR + "; border: 0; border-bottom: " + p + " solid " + ED_PANEL_LINE_COLOR + ";"
			+ " font-family: \"" + ED_PANEL_FONT_NAME + "\", monospace; font-size: " + px(ED_PANEL_FONT_PX) + "; line-height: " + px(ED_PANEL_LINE_H) + ";"
			+ " -webkit-font-smoothing: none; -moz-osx-font-smoothing: grayscale; font-smooth: never; text-rendering: optimizeSpeed; }\n"
			+ "#ed_panel .CodeMirror.raw { height: " + px(ED_PANEL_LINE_H * ED_PANEL_RAW_ROWS) + "; }\n"
			+ "#ed_panel .CodeMirror.big { grid-column: 1 / -1; height: " + px(ED_PANEL_LINE_H * ED_PANEL_VALUE_ROWS) + "; }\n"
			+ "#ed_panel .CodeMirror-focused { border-bottom-color: " + ED_PANEL_FOCUS_COLOR + "; background: " + ED_PANEL_FOCUS_BACK + "; }\n"
			+ "#ed_panel .CodeMirror-lines { padding: " + px(1) + " 0; }\n"
			+ "#ed_panel .CodeMirror pre.CodeMirror-line, #ed_panel .CodeMirror pre.CodeMirror-line-like { padding: 0 " + px(1) + "; }\n"
			+ "#ed_panel .CodeMirror-gutters { background: transparent; border-right: " + p + " solid " + ED_PANEL_LINE_COLOR + "; }\n"
			+ "#ed_panel .CodeMirror-scrollbar-filler, #ed_panel .CodeMirror-gutter-filler { background: transparent; }\n"
			+ "#ed_panel .CodeMirror-cursor { border-left: " + p + " solid " + ED_PANEL_CODE_CARET_COLOR + "; }\n"
			+ "#ed_panel .CodeMirror-selected, #ed_panel .CodeMirror-focused .CodeMirror-selected,"
			+ " #ed_panel .CodeMirror-line::selection, #ed_panel .CodeMirror-line > span::selection,"
			+ " #ed_panel .CodeMirror-line > span > span::selection { background: " + ED_PANEL_CODE_SELECT_COLOR + "; }\n"
			+ "#ed_panel .CodeMirror .cm-string { color: " + ED_PANEL_CODE_STRING_COLOR + "; }\n"
			+ "#ed_panel .CodeMirror .cm-number { color: " + ED_PANEL_CODE_NUMBER_COLOR + "; }\n"
			+ "#ed_panel .CodeMirror .cm-atom, #ed_panel .CodeMirror .cm-keyword { color: " + ED_PANEL_CODE_KEYWORD_COLOR + "; }\n"
			+ "#ed_panel .CodeMirror .cm-property { color: " + ED_PANEL_CODE_KEY_COLOR + "; }\n"
			+ "#ed_panel .CodeMirror .cm-bracket { color: " + ED_PANEL_CODE_BRACKET_COLOR + "; }\n"
			+ "#ed_panel .CodeMirror-foldgutter-open, #ed_panel .CodeMirror-foldgutter-folded { color: " + ED_PANEL_CODE_FOLD_COLOR + "; }\n"
			+ "#ed_panel .CodeMirror-foldmarker { color: " + ED_PANEL_CODE_FOLD_COLOR + "; text-shadow: none; font-family: inherit; line-height: inherit; }\n"
			+ "#ed_panel div.CodeMirror span.CodeMirror-matchingbracket { color: " + ED_PANEL_CODE_MATCH_COLOR + "; text-decoration: underline; }\n";
		document.head.appendChild(style);

		const el = this.el = document.createElement("div");
		el.id = "ed_panel";
		el.addEventListener("contextmenu", (e) => e.stopPropagation());
		const part = (tag, cls) => {
			const d = document.createElement(tag);
			if (cls !== "") d.className = cls;
			el.appendChild(d);
			return d;
		};
		this.title = part("div", "title");
		this.title.addEventListener("pointerdown", (e) => this.startDrag(e));
		this.title.addEventListener("pointermove", (e) => this.moveDrag(e));
		this.title.addEventListener("pointerup", (e) => this.endDrag(e));
		this.title.addEventListener("pointercancel", (e) => this.endDrag(e));
		this.grid = part("div", "grid");
		this.blockParts = [];
		// the fields of the things holding the second setup block, such as a layer's group, laid out
		// under the first setup block so each setup block follows the fields it belongs with
		this.holderGrid = null;
		for (let n = 0; n < ED_PANEL_BLOCKS_MAX; n++) {
			const bp = { head: part("div", "head"), rawButton: null, block: null, raw: false };
			const label = document.createElement("span");
			label.className = "label";
			bp.head.appendChild(label);
			bp.rawButton = document.createElement("button");
			// switching between table and text fits the panel in the window again, as it grew or shrank
			bp.rawButton.addEventListener("click", () => {
				bp.raw = !bp.raw;
				this.table(null);
				const r = this.el.getBoundingClientRect();
				this.placeAt(r.left, r.top);
				this.refreshCodeBoxes();
			});
			bp.head.appendChild(bp.rawButton);
			bp.block = part("div", "");
			this.blockParts.push(bp);
			if (n === 0) this.holderGrid = part("div", "grid");
		}
		this.msg = part("div", "msg");
		this.spriteList = part("datalist", "");
		this.spriteList.id = "ed_panel_sprites";
		document.body.appendChild(el);
		// a code box whose size changes, by its resize corner or the window, is laid out again
		if (typeof ResizeObserver !== "undefined") {
			new ResizeObserver(() => this.refreshCodeBoxes()).observe(el);
		}
		window.addEventListener("resize", () => { if (this.isOpen) this.refreshCodeBoxes(); });

		// escape cancels the big box on a table value if one is open, otherwise closes the panel
		// and drops a change still being typed
		window.addEventListener("keydown", (e) => {
			if (!this.isOpen || e.key !== "Escape") return;
			// inside a code box of the whole block text escape is left to the code editor, so the panel
			// stays open
			if (this.bigEdit === null && e.target instanceof Element && e.target.closest(".CodeMirror") !== null) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			if (this.bigEdit !== null) {
				this.cancelBig();
				return;
			}
			this.close(false);
		}, true);
	},

	// Opens on things of a kind by a page spot, the one clicked first among them, sized so each font
	// pixel is a whole number of screen pixels. Opening again on the same thing closes it instead.
	open(kind, targets, primary, x, y) {
		if (this.isOpen && this.kind === kind && this.primary === primary) {
			this.close(true);
			return;
		}
		// swapping to another thing while the panel is open keeps a spot the title was dragged to
		const held = this.isOpen ? this.dragSpot : null;
		this.close(true);
		this.dragSpot = held;
		const el = this.el;
		const dpr = window.devicePixelRatio || 1;
		el.style.setProperty("--p", ED_PANEL_FONT_SCALE * Math.max(1, Math.round(dpr)) / dpr + "px");
		this.kind = kind;
		this.targets = targets.slice();
		this.primary = primary;
		this.room = Editor.room;
		for (const bp of this.blockParts) bp.raw = false;
		this.openedFrame = Editor.frames;
		this.msg.textContent = "";
		if (this.spriteList.children.length === 0) {
			for (const name of EdPicker.spriteNames) {
				const o = document.createElement("option");
				o.value = name;
				this.spriteList.appendChild(o);
			}
		}
		this.build();
		this.isOpen = true;
		el.style.display = "block";
		this.fill();
		this.table(null);
		if (this.dragSpot !== null) this.placeAt(this.dragSpot.left, this.dragSpot.top);
		else this.placeAt(x + ED_PANEL_OFFSET_X, y + ED_PANEL_OFFSET_Y);
		this.refreshCodeBoxes();
	},

	// Puts the panel at a page spot, kept inside the window.
	placeAt(left, top) {
		const el = this.el;
		const w = el.offsetWidth;
		const h = el.offsetHeight;
		el.style.left = Math.max(0, Math.min(left, window.innerWidth - w)) + "px";
		el.style.top = Math.max(0, Math.min(top, window.innerHeight - h)) + "px";
	},

	startDrag(e) {
		if (e.button !== 0) return;
		const r = this.el.getBoundingClientRect();
		this.drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, left: r.left, top: r.top };
		this.title.setPointerCapture(e.pointerId);
		e.preventDefault();
	},

	moveDrag(e) {
		if (this.drag === null) return;
		this.placeAt(e.clientX - this.drag.dx, e.clientY - this.drag.dy);
		const r = this.el.getBoundingClientRect();
		if (r.left !== this.drag.left || r.top !== this.drag.top) {
			this.dragSpot = { left: r.left, top: r.top };
		}
	},

	endDrag(e) {
		if (this.drag === null) return;
		this.drag = null;
		if (this.title.hasPointerCapture(e.pointerId)) this.title.releasePointerCapture(e.pointerId);
		this.refreshCodeBoxes();
	},

	// Closes, putting on or dropping a change still being typed.
	close(keep) {
		if (!this.isOpen) return;
		const act = document.activeElement;
		if (this.el.contains(act)) {
			this.closing = !keep;
			act.blur();
			this.closing = false;
		}
		this.dropShown();
		this.isOpen = false;
		this.el.style.display = "none";
		this.targets = [];
		this.primary = null;
		this.dragSpot = null;
		this.drag = null;
		this.bigEdit = null;
	},

	// At the end of each step: a press on the room or the overlay closes the panel, unless that press
	// opened it, putting on what was being typed; it also closes when what it is open on went, as
	// undoing or selecting other entries does; and it shows changes made other ways, as nudging does.
	step() {
		if (!this.isOpen) return;
		const inp = Editor.inp;
		if ((inp.pressed.left || inp.pressed.right || inp.pressed.middle) && this.openedFrame !== Editor.frames) {
			this.close(true);
			return;
		}
		if (Editor.room !== this.room || !ED_PANEL_KINDS[this.kind].alive(this.targets)) {
			this.close(false);
			return;
		}
		if (EdEdit.rev !== this.rev) {
			// something else changed the room, as undoing does, so a color shown live is not put
			// back over it
			this.shown = null;
			this.fill();
			if (!this.blockParts.some((bp) => bp.block.contains(document.activeElement))) this.table(null);
		}
	},

	// Lays every code box in the panel out again, after the panel is shown, moved or resized, since
	// the code editor measures its text only when asked once it has a size.
	refreshCodeBoxes() {
		for (const w of this.el.querySelectorAll(".CodeMirror")) w.CodeMirror.refresh();
	},

	// Turns a plain text box of the block half into a code box with colored text, fold arrows in a
	// gutter and matching brackets shown, when the code editor library is loaded; without it the
	// plain text box stays as it is. The code box sits in the plain box's place, keeps the plain
	// box's text up to date as it is typed so the same commit reads it, marks it changed, puts it on
	// with control enter or when it loses the focus, and takes the focus when the plain box is asked
	// for it. Tab and the other editing keys are the code editor's own, in both boxes.
	codeBox(area, go, big) {
		if (typeof CodeMirror === "undefined") return;
		// control enter puts the text on, as in the plain text box; every other key is the code
		// editor's own
		const extraKeys = { "Ctrl-Enter": () => go(area), "Cmd-Enter": () => go(area) };
		const cm = CodeMirror.fromTextArea(area, {
			mode: { name: "javascript", json: false },
			lineNumbers: false,
			gutters: ["CodeMirror-foldgutter"],
			foldGutter: true,
			matchBrackets: true,
			indentWithTabs: true,
			indentUnit: ED_PANEL_CODE_TAB,
			tabSize: ED_PANEL_CODE_TAB,
			lineWrapping: big,
			extraKeys: extraKeys
		});
		const wrap = cm.getWrapperElement();
		wrap.classList.add(big ? "big" : "raw");
		cm.on("change", () => {
			cm.save();
			area.dataset.dirty = "1";
		});
		cm.on("blur", (editor, e) => {
			cm.save();
			if (!this.closing) go(e.relatedTarget);
		});
		area.focus = () => cm.focus();
	},

	// Swaps a table value's one line input for a big text box under that row, as wide as the panel.
	// The box uses the same commit as the small input. Enter adds a line; control enter or leaving
	// puts it on. The text put back by escape is what the box opened with.
	expandValue(input, rm, edit, modelShown, mixed, commit, field) {
		if (this.bigEdit !== null) {
			if (this.bigEdit.inline === input) return;
			this.cancelBig();
		}
		const wasDirty = input.dataset.dirty === "1";
		const text = wasDirty ? input.value : modelShown;
		delete input.dataset.dirty;
		input.remove();
		const area = field("textarea", "big", input.dataset.slot, text, mixed, commit);
		area.rows = ED_PANEL_VALUE_ROWS;
		if (wasDirty) area.dataset.dirty = "1";
		rm.classList.add("rowend");
		rm.after(area);
		this.codeBox(area, area.codeGo, true);
		this.refreshCodeBoxes();
		edit.el = area;
		this.bigEdit = { inline: input, area: area, rm: rm, edit: edit, original: text };
		area.focus();
	},

	// Puts the small input back and drops what was typed in the big box.
	cancelBig() {
		const b = this.bigEdit;
		if (b === null) return;
		delete b.area.dataset.dirty;
		this.bigEdit = null;
		b.inline.value = b.original;
		b.rm.classList.remove("rowend");
		b.rm.before(b.inline);
		// the code box, when the plain box was turned into one, sits right after it
		const wrap = b.area.nextElementSibling;
		if (wrap !== null && wrap.classList.contains("CodeMirror")) wrap.remove();
		b.area.remove();
		b.edit.el = b.inline;
		b.inline.focus();
	},

	say(text) {
		this.msg.textContent = text;
	},

	// Lays out the value fields of the kind open: a label and an input each, colors with a swatch,
	// and the holder's fields under a heading of their own, shown only when there is a holder.
	// Typing marks a field changed; enter or leaving it puts the change on. Boxes, choices and the
	// swatch put theirs on at once.
	build() {
		const kind = ED_PANEL_KINDS[this.kind];
		const grid = this.grid;
		grid.textContent = "";
		this.holderGrid.textContent = "";
		this.inputs = {};
		const holders = kind.holders(this.targets, this.primary);
		this.builtFor = holders.map((h) => h.name).join("\n");
		let section = false;
		for (const f of kind.fields) {
			if (f.holder && holders.length === 0) continue;
			if (f.holder && !section) {
				section = true;
				const s = document.createElement("div");
				s.className = "section";
				s.textContent = "group " + holders[0].name;
				this.holderGrid.appendChild(s);
			}
			const label = document.createElement("span");
			label.className = "label";
			label.textContent = f.label;
			const into = f.holder ? this.holderGrid : grid;
			into.appendChild(label);
			const box = { input: null, swatch: null, read: f.type === "read" || (f.readOnly !== undefined && f.readOnly(this.targets)) };
			if (box.read) {
				box.input = document.createElement("span");
				box.input.className = "read";
			} else if (f.type === "choice") {
				box.input = document.createElement("select");
				for (const o of [{ v: "", label: ED_PANEL_MIXED_TEXT }].concat(f.options)) {
					const opt = document.createElement("option");
					opt.value = String(o.v);
					opt.textContent = o.label;
					box.input.appendChild(opt);
				}
				box.input.addEventListener("change", () => {
					box.input.dataset.dirty = "1";
					this.commitField(f);
				});
			} else {
				box.input = document.createElement("input");
				box.input.type = f.type === "check" ? "checkbox" : "text";
				box.input.spellcheck = false;
				if (f.type === "sprite") box.input.setAttribute("list", this.spriteList.id);
				if (f.type === "check") {
					box.input.addEventListener("change", () => {
						box.input.dataset.dirty = "1";
						this.commitField(f);
					});
				} else {
					if (f.type === "num") {
						box.input.addEventListener("wheel", (e) => this.wheelStep(e, box.input, () => this.commitField(f)), { passive: false });
					}
					box.input.addEventListener("input", () => {
						box.input.dataset.dirty = "1";
						if (f.live) this.showTyped(f);
					});
					box.input.addEventListener("keydown", (e) => {
						if (e.key === "Enter") this.commitField(f);
					});
					box.input.addEventListener("blur", () => {
						if (!this.closing) this.commitField(f);
					});
				}
			}
			into.appendChild(box.input);
			if (f.type === "color" && !box.read) {
				box.swatch = document.createElement("input");
				box.swatch.type = "color";
				if (f.live) {
					box.swatch.addEventListener("input", () => {
						const v = box.swatch.value.slice(1).toUpperCase();
						box.input.value = v;
						this.show(f, v);
					});
				}
				// a color shown live and never put on by the picker closing goes back once the
				// swatch lets go of the focus
				if (f.live) box.swatch.addEventListener("blur", () => this.endShown(f));
				box.swatch.addEventListener("change", () => {
					box.input.value = box.swatch.value.slice(1).toUpperCase();
					box.input.dataset.dirty = "1";
					this.commitField(f);
				});
				into.appendChild(box.swatch);
			} else {
				into.appendChild(document.createElement("span"));
			}
			this.inputs[f.key] = box;
		}
	},

	// Steps a number field with the wheel while the mouse is over it, wheel up adding as the
	// original's did: one a notch, a tenth with shift, ten with control. The new number goes on the
	// way typing it would, through the given commit, so it is one undo step and a refused one shows
	// its note. The wheel never also scrolls the panel or the page, and a field that holds no number,
	// as one showing mixed values, is left alone.
	wheelStep(e, input, put) {
		e.preventDefault();
		const dir = -Math.sign(e.deltaY !== 0 ? e.deltaY : e.deltaX);
		const t = input.value.trim();
		const v = Number(t);
		if (dir === 0 || t === "" || !Number.isFinite(v)) return;
		const step = e.ctrlKey || e.metaKey ? ED_PANEL_WHEEL_COARSE : (e.shiftKey ? ED_PANEL_WHEEL_FINE : ED_PANEL_WHEEL_STEP);
		input.value = String(Number((v + dir * step).toFixed(ED_PANEL_WHEEL_DECIMALS)));
		input.dataset.dirty = "1";
		put();
	},

	// Shows a color live on every thing a field is for, so the room draws with it while it is being
	// picked or typed. The first time, what each thing showed is kept, each its own, so they can all
	// get it back. Nothing is kept for undo and the room is not marked changed.
	show(f, v) {
		if (this.shown === null) {
			this.shown = { f: f, was: this.of(f).map((x) => ({ thing: x, value: f.get(x) })) };
		}
		for (const w of this.shown.was) this.paint(f, w.thing, v);
	},

	// Puts a color on one thing, and on the stand in a shaped object draws through.
	paint(f, thing, v) {
		f.set(thing, v);
		if (thing.look !== null && thing.look !== undefined) thing.look.col = thing.col;
	},

	// Gives every thing back what it showed before the live color, and ends the preview.
	dropShown() {
		const shown = this.shown;
		if (shown === null) return;
		this.shown = null;
		for (const w of shown.was) this.paint(shown.f, w.thing, w.value);
	},

	// Ends a live color that was never put on: the old colors go back and the fields show them.
	endShown(f) {
		if (this.shown === null || this.shown.f !== f) return;
		this.dropShown();
		this.fill();
	},

	// While a live color's text is typed: six hex digits show live, anything else gives the old
	// colors back until it is six again.
	showTyped(f) {
		const m = /^#?([0-9a-f]{6})$/i.exec(this.inputs[f.key].input.value.trim());
		if (m === null) this.dropShown();
		else this.show(f, m[1].toUpperCase());
	},

	// what a field reads and writes: the things open, or the things holding their block
	of(f) {
		const kind = ED_PANEL_KINDS[this.kind];
		return f.holder ? kind.holders(this.targets, this.primary) : this.targets;
	},

	// Shows the values: each the things agree on, blank where they differ. A field being typed in
	// keeps what is typed. When the holders changed, as renaming a layer into a group does, the
	// fields are laid out again first.
	fill() {
		const kind = ED_PANEL_KINDS[this.kind];
		this.rev = EdEdit.rev;
		this.title.textContent = kind.title(this.targets);
		if (kind.holders(this.targets, this.primary).map((h) => h.name).join("\n") !== this.builtFor) this.build();
		for (const f of kind.fields) {
			const box = this.inputs[f.key];
			if (box === undefined) continue;
			const vals = this.of(f).map((t) => {
				const v = f.get(t);
				return f.type === "num" ? EdFile.number(v) : String(v);
			});
			const same = vals.every((v) => v === vals[0]);
			if (box.read) {
				box.input.textContent = same ? vals[0] : ED_PANEL_MIXED_TEXT;
				continue;
			}
			if (f.type === "check") {
				box.input.checked = same && vals[0] === "1";
				box.input.indeterminate = !same;
				continue;
			}
			if (f.type === "choice") {
				box.input.value = same ? vals[0] : "";
				continue;
			}
			if (document.activeElement === box.input && box.input.dataset.dirty) continue;
			delete box.input.dataset.dirty;
			box.input.value = same ? vals[0] : "";
			box.input.placeholder = same ? "" : ED_PANEL_MIXED_TEXT;
			if (box.swatch !== null) box.swatch.value = "#" + (same && vals[0] !== "" ? vals[0] : "000000").toLowerCase();
		}
	},

	// Puts a changed field on every thing it is for, as one undo step, or refuses it with a note and
	// shows the values again. Afterwards the room's mapping, the selection's box and what is under
	// the mouse are worked out again.
	commitField(f) {
		const kind = ED_PANEL_KINDS[this.kind];
		const input = this.inputs[f.key].input;
		// a color shown live goes back first, so the change is kept from what was there before it,
		// and the fields show the values again when nothing is put on
		const wasShown = this.shown !== null;
		this.dropShown();
		if (!input.dataset.dirty) {
			if (wasShown) this.fill();
			return;
		}
		delete input.dataset.dirty;
		const t = input.value.trim();
		const refuse = (why) => {
			this.say(why);
			this.fill();
		};
		let v = t;
		if (f.type === "check") v = input.checked ? 1 : 0;
		if (f.type === "choice") {
			if (t === "") return;
			v = f.text ? t : Number(t);
		}
		if (f.type === "num") {
			v = Number(t);
			if (t === "" || !Number.isFinite(v)) return refuse(f.label + ": \"" + t + "\" is not a number");
			if (f.positive && !(v > 0)) return refuse(f.label + " must be above zero");
		}
		if (f.type === "color" && !(f.empty && t === "")) {
			const m = /^#?([0-9a-f]{6})$/i.exec(t);
			if (m === null) return refuse(f.label + ": give six hex digits, as FFFFFF" + (f.empty ? ", or nothing" : ""));
			v = m[1].toUpperCase();
		}
		const things = this.of(f);
		if (f.put !== undefined) {
			const why = f.put(things, v);
			if (why !== "") return refuse(why);
		} else {
			if (things.every((x) => String(f.get(x)) === String(v))) return refuse("");
			EdEdit.push(things, f.keeps !== undefined ? f.keeps : [f.key]);
			for (const x of things) f.set(x, v);
		}
		const room = Editor.room;
		if (kind.alive(this.targets)) kind.after(this.targets, room);
		EdView.lenses();
		EdEdit.updateBox();
		Editor.rehover = true;
		this.say("");
		this.fill();
	},

	// A block's text with the indent its lines share taken off, so it reads from the left.
	rebase(text) {
		const lines = text.split("\n");
		let cut = Infinity;
		for (const line of lines.slice(1)) {
			if (line.trim() !== "") cut = Math.min(cut, line.length - line.trimStart().length);
		}
		if (cut === Infinity) return text;
		return [lines[0]].concat(lines.slice(1).map((line) => line.slice(Math.min(cut, line.length - line.trimStart().length)))).join("\n");
	},

	// A block's text read the way the player reads it: nothing for no block, the map it holds, or
	// null when it can't be read as a map.
	read(text) {
		if (text === undefined) return undefined;
		const v = game.parseHandWritten(text, "setup block");
		return v !== null && typeof v === "object" && !Array.isArray(v) ? v : null;
	},

	// Builds the block half again: the table of every key the holders' blocks hold, with the line
	// to add one, or the first holder's whole block text. With no holder it is left out. A field that
	// had the focus before gets it back.
	// Builds every block half again, one setup block after another in the kind's order.
	table(slot) {
		this.bigEdit = null;
		const blocks = ED_PANEL_KINDS[this.kind].blocks;
		for (let n = 0; n < this.blockParts.length; n++) {
			const bp = this.blockParts[n];
			if (n < blocks.length) this.tableBlock(bp, blocks[n], n, slot);
			else {
				bp.head.style.display = "none";
				bp.block.textContent = "";
			}
		}
	},

	// Builds one block half again: the table of every key the holders' blocks hold, with the line
	// to add one, or the first holder's whole block text. With no holder it is left out. A field that
	// had the focus before gets it back.
	tableBlock(bp, kind, n, slot) {
		const block = bp.block;
		block.textContent = "";
		const holders = kind.holders(this.targets, this.primary);
		bp.head.style.display = holders.length > 0 ? "" : "none";
		if (holders.length === 0) return;
		bp.head.firstChild.textContent = kind.blockLabel;
		bp.rawButton.textContent = bp.raw ? "table" : "text";
		const first = holders[0];
		const name = (h) => (h.name !== undefined ? h.name : ED_PANEL_KINDS[this.kind].title([h]));
		// Every field of the block half: typing marks it changed, enter or leaving it puts the change
		// on, through the given commit. A refused one stays as typed.
		const field = (tag, cls, slotName, text, mixed, commit) => {
			const input = document.createElement(tag);
			if (tag === "input") input.type = "text";
			input.className = cls;
			input.spellcheck = false;
			input.value = text;
			input.placeholder = mixed ? ED_PANEL_MIXED_TEXT : "";
			input.dataset.slot = n + ":" + slotName;
			input.addEventListener("input", () => { input.dataset.dirty = "1"; });
			const go = (next) => {
				if (!input.dataset.dirty) return;
				delete input.dataset.dirty;
				commit(input.value, next && next.dataset ? next.dataset.slot : null);
			};
			input.addEventListener("keydown", (e) => {
				if (e.key === "Enter" && (tag === "input" || e.ctrlKey || e.metaKey)) {
					e.preventDefault();
					go(input);
				}
			});
			input.addEventListener("blur", (e) => {
				if (!this.closing) go(e.relatedTarget);
			});
			// once the box is in the panel, since the code box is put in right after it
			if (tag === "textarea") input.codeGo = go;
			return input;
		};
		const note = (text, cls) => {
			const d = document.createElement("div");
			d.className = cls;
			d.textContent = text;
			block.appendChild(d);
		};
		const inits = new Map(holders.map((h) => [h, this.read(kind.getBlock(h))]));
		const unread = holders.filter((h) => inits.get(h) === null);

		if (bp.raw) {
			if (holders.length > 1) note("the text of " + name(first) + "; changed keys go to all " + holders.length, "note");
			const text = kind.getBlock(first);
			const shown = text !== undefined ? this.rebase(text) : "";
			const ta = field("textarea", "", "raw", shown, false, (typed, next) => {
				const t = this.rebase(typed);
				if (t === shown) return;
				if (t.trim() === "") {
					this.applyBlock(kind, n, null, undefined, next);
					return;
				}
				const parsed = this.read(t);
				if (parsed === null) {
					this.say("the block must be a map of keys and values in braces");
					ta.dataset.dirty = "1";
					return;
				}
				const old = inits.get(first) || {};
				const changes = [];
				for (const k of Object.keys(parsed)) {
					if (!Object.prototype.hasOwnProperty.call(old, k) || JSON.stringify(old[k]) !== JSON.stringify(parsed[k])) changes.push({ key: k, value: parsed[k] });
				}
				for (const k of Object.keys(old)) if (!Object.prototype.hasOwnProperty.call(parsed, k)) changes.push({ key: k, remove: true });
				this.applyBlock(kind, n, changes, t, next);
			});
			ta.rows = ED_PANEL_RAW_ROWS;
			block.appendChild(ta);
			this.codeBox(ta, ta.codeGo, false);
			note("control enter or leaving puts it on; empty removes the block", "note");
		} else {
			if (unread.length > 0) note("can't read the block of " + unread.map(name).join(", ") + "; left alone, see its text", "msg");
			const readable = holders.filter((h) => !unread.includes(h));
			const keys = [];
			for (const h of readable) {
				const init = inits.get(h);
				if (init) for (const k of Object.keys(init)) if (!keys.includes(k)) keys.push(k);
			}
			const grid = document.createElement("div");
			grid.className = "grid";
			block.appendChild(grid);
			for (const key of keys) {
				const have = readable.filter((h) => inits.get(h) && Object.prototype.hasOwnProperty.call(inits.get(h), key));
				const v0 = inits.get(have[0])[key];
				const same = have.length === readable.length && have.every((h) => JSON.stringify(inits.get(h)[key]) === JSON.stringify(v0));
				const type = typeof v0 === "boolean" ? "bool" : typeof v0 === "number" ? "num" : typeof v0 === "string" ? "str" : "json";
				const label = document.createElement("span");
				const special = ED_PANEL_KINDS[this.kind].special[key];
				label.className = special !== undefined ? "special" : "label";
				label.textContent = key;
				label.title = special !== undefined ? special : type;
				grid.appendChild(label);
				let input;
				if (type === "bool") {
					input = document.createElement("input");
					input.type = "checkbox";
					input.checked = same && v0;
					input.indeterminate = !same;
					input.dataset.slot = n + ":v:" + key;
					input.addEventListener("change", () => this.applyBlock(kind, n, [{ key: key, value: input.checked }], undefined, "v:" + key));
				} else {
					const shown = !same ? "" : type === "json" ? JSON.stringify(v0) : String(v0);
					const edit = { el: null };
					const commit = (text, next) => {
						let v = text;
						if (type === "num") {
							v = Number(text.trim());
							if (text.trim() === "" || !Number.isFinite(v)) {
								this.say(key + " holds a number; \"" + text + "\" is not one");
								edit.el.dataset.dirty = "1";
								return;
							}
						}
						if (type === "json") {
							v = text.trim() === "" ? null : game.parseHandWritten(text, key);
							if (v === null || typeof v !== "object" || Array.isArray(v) !== Array.isArray(v0)) {
								this.say(key + " holds " + (Array.isArray(v0) ? "a list in brackets" : "a map in braces") + "; that text isn't one");
								edit.el.dataset.dirty = "1";
								return;
							}
						}
						this.applyBlock(kind, n, [{ key: key, value: v }], undefined, next);
					};
					input = field("input", "value", "v:" + key, shown, !same, commit);
					edit.el = input;
					if (type === "num") {
						input.addEventListener("wheel", (e) => this.wheelStep(e, input, () => {
							delete input.dataset.dirty;
							commit(input.value, null);
						}), { passive: false });
					}
					input.addEventListener("dblclick", (e) => {
						e.preventDefault();
						this.expandValue(input, rm, edit, shown, !same, commit, field);
					});
				}
				grid.appendChild(input);
				const rm = document.createElement("button");
				// the first click asks, the second removes; leaving the button takes the asking back
				rm.textContent = ED_PANEL_REMOVE_TEXT;
				rm.title = "remove " + key;
				rm.addEventListener("click", () => {
					if (!rm.classList.contains("confirm")) {
						rm.classList.add("confirm");
						rm.textContent = ED_PANEL_CONFIRM_TEXT;
						return;
					}
					this.applyBlock(kind, n, [{ key: key, remove: true }], undefined, "add:key");
				});
				rm.addEventListener("pointerleave", () => {
					rm.classList.remove("confirm");
					rm.textContent = ED_PANEL_REMOVE_TEXT;
				});
				grid.appendChild(rm);
			}

			// The line adding a key, offering the keys the open things' lists hold across the room
			// files and those their classes start with. A value reads as a number, true, false, a list
			// or a map when it is one, and as text otherwise. Adding waits for enter or the button, so
			// moving from the key to its value does not add.
			const offered = this.suggestions(kind);
			const list = document.createElement("datalist");
			list.id = "ed_panel_keys_" + n;
			for (const [k, v] of offered) {
				if (keys.includes(k)) continue;
				const o = document.createElement("option");
				o.value = k;
				o.label = ED_PANEL_KINDS[this.kind].special[k] !== undefined ? ED_PANEL_KINDS[this.kind].special[k] : "as " + JSON.stringify(v);
				list.appendChild(o);
			}
			block.appendChild(list);
			const keyIn = field("input", "key", "add:key", "", false, () => {});
			keyIn.setAttribute("list", list.id);
			keyIn.placeholder = "+ key";
			const valIn = field("input", "value", "add:val", "", false, () => {});
			valIn.placeholder = "value";
			const add = () => {
				const key = keyIn.value.trim();
				const vt = valIn.value.trim();
				if (key === "" || vt === "") {
					this.say("a new key needs a name and a value");
					return;
				}
				let v = vt;
				if (vt[0] === "[" || vt[0] === "{") {
					v = game.parseHandWritten(vt, key);
					if (v === null) {
						this.say("can't read the value of " + key);
						return;
					}
				} else {
					try {
						v = JSON.parse(vt);
					} catch (e) {
						v = vt;
					}
				}
				this.applyBlock(kind, n, [{ key: key, value: v }], undefined, "add:key");
			};
			for (const input of [keyIn, valIn]) {
				input.addEventListener("keydown", (e) => {
					if (e.key === "Enter") add();
				});
			}
			keyIn.addEventListener("input", () => {
				const hit = offered.get(keyIn.value.trim());
				valIn.placeholder = hit !== undefined ? JSON.stringify(hit) : "value";
			});
			const plus = document.createElement("button");
			plus.textContent = "+";
			plus.title = "add the key to every block shown";
			plus.addEventListener("click", add);
			grid.appendChild(keyIn);
			grid.appendChild(valIn);
			grid.appendChild(plus);
		}
		if (slot !== null) {
			const back = block.querySelector("[data-slot=\"" + CSS.escape(slot) + "\"]");
			if (back !== null) back.focus();
		}
		this.refreshCodeBoxes();
	},

	// The keys offered for adding, with a value to show: those the open things' lists hold across
	// the room files, entry blocks by object type, group blocks and room blocks, then those their
	// classes start with, less fields only running uses and values that are empty or not plain data.
	suggestions(block) {
		const kind = ED_PANEL_KINDS[this.kind];
		if (this.used === null) {
			this.used = new Map();
			const keep = (list, text) => {
				if (typeof text !== "string") return;
				const init = this.read(text);
				if (!init) return;
				if (!this.used.has(list)) this.used.set(list, new Map());
				const m = this.used.get(list);
				for (const k of Object.keys(init)) if (!m.has(k)) m.set(k, init[k]);
			};
			for (const rm of game.rooms) {
				if (!rm.text) continue;
				let smap;
				try {
					smap = game.parseRoom(rm.text);
				} catch (e) {
					continue;
				}
				keep("room", smap.room_init);
				for (const g of Object.values(smap.layer_groups || {})) keep("group", g.grp_init);
				for (const lyr of smap.layers || []) {
					keep("layer", lyr.lyr_init);
					for (const spri of lyr.spriteList || []) keep("entry " + (spri.isobj !== undefined ? spri.isobj : ""), spri.objinit);
				}
			}
		}
		const out = new Map();
		for (const list of block.lists(this.targets)) {
			const m = this.used.get(list);
			if (m !== undefined) for (const [k, v] of m) if (!out.has(k)) out.set(k, v);
		}
		for (const cls of kind.classes(this.targets)) {
			if (cls === undefined) continue;
			let inst;
			try {
				inst = new cls();
			} catch (e) {
				continue;
			}
			for (const k of Object.keys(inst)) {
				const v = inst[k];
				if (out.has(k) || k in LP_SPRITE_DEFAULTS || ED_PANEL_INTERNAL_KEYS.includes(k) || k[0] === "_") continue;
				if (v === null || v === undefined || typeof v === "function") continue;
				if (typeof v === "object" && (!(Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) || Object.keys(v).length === 0)) continue;
				out.set(k, v);
			}
		}
		return out;
	},

	// Puts block changes on every holder, key by key, or with no changes given removes every block.
	// The first holder can take a whole text instead. Holders whose block can't be read, and those
	// the changes leave as they were, are left alone. Changed blocks are written anew from no
	// indent, laid out at their depth when the room is saved, as one undo step. The field to give
	// the focus back to is named.
	applyBlock(block, n, changes, firstText, slot) {
		const kind = ED_PANEL_KINDS[this.kind];
		// a value laid out as the room files lay blocks out: maps a key a line, lists of plain values
		// on one line, other lists an item a line
		const layout = (v, depth) => {
			const ind = "\t".repeat(depth);
			if (Array.isArray(v)) {
				if (v.length === 0) return "[]";
				if (v.every((x) => x === null || typeof x !== "object")) return "[ " + v.map((x) => JSON.stringify(x)).join(", ") + " ]";
				return "[\n" + v.map((x) => ind + "\t" + layout(x, depth + 1)).join(",\n") + "\n" + ind + "]";
			}
			if (v !== null && typeof v === "object") {
				const keys = Object.keys(v);
				if (keys.length === 0) return "{}";
				return "{\n" + keys.map((k) => ind + "\t" + JSON.stringify(k) + ": " + layout(v[k], depth + 1)).join(",\n") + "\n" + ind + "}";
			}
			return JSON.stringify(v);
		};
		const holders = block.holders(this.targets, this.primary);
		const plan = [];
		for (const h of holders) {
			const was = block.getBlock(h);
			let next;
			if (changes === null) {
				next = undefined;
			} else if (firstText !== undefined && h === holders[0]) {
				next = firstText;
			} else {
				const before = this.read(was);
				if (before === null) continue;
				const obj = Object.assign({}, before || {});
				for (const c of changes) {
					if (c.remove) delete obj[c.key];
					else obj[c.key] = c.value;
				}
				if (JSON.stringify(obj) === JSON.stringify(before || {})) continue;
				next = Object.keys(obj).length > 0 ? layout(obj, 0) : undefined;
			}
			if (next !== was) plan.push({ holder: h, text: next });
		}
		// the room file marks a block's ends with these two, so a block can't hold them
		if (plan.some((p) => p.text !== undefined && /[»«]/.test(p.text))) {
			this.say("a setup block can't hold the marks » or «");
			return;
		}
		this.say("");
		if (plan.length === 0) {
			this.table(slot);
			return;
		}
		EdEdit.push(plan.map((p) => p.holder), block.blockKeeps);
		for (const p of plan) block.setBlock(p.holder, p.text);
		kind.after(this.targets, Editor.room);
		EdView.lenses();
		EdEdit.updateBox();
		Editor.rehover = true;
		this.fill();
		this.table(slot);
	}
};
