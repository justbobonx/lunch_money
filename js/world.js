// The world: rooms, their layers and layer groups (areas), every object and room picture,
// turning layers, areas and objects on and off, moving between rooms, and the order of each frame.
// A port of the original's player side: the game object's room and layer scripts and its
// start, room loading and room switching. The global name is the original's, so every
// object reaches the world the same way the original reached its game object.
// Switching something off is the engine's deactivation: it stops running and colliding,
// and the layer drawing leaves out whole switched off layers.

// The world file lists the rooms. Without one the test room is the whole world.
const WORLD_FILE = "assets/world.dat";
const ROOM_DIR = "assets/";
// the named shader presets a room's setup can pick by name
const SHADER_PRESETS_FILE = ROOM_DIR + "shader_presets.dat";
const DEFAULT_WORLD = { rooms: [{ name: "TestDev" }], startroomi: 0 };

// A generated list gives every original object's parent.
const UNPORTED_OBJECT_FILE = "assets/unported_object_list.json";

// The world file names the object folders it uses, and every world also loads these: the objects
// placed in rooms only as marks for loading and editing, and the shared objects any game can use.
// A generated list says which files each folder under the object directory holds, since the page
// cannot list a folder either.
const OBJECT_DIR = "objects/";
const OBJECT_FILE_LIST = OBJECT_DIR + "object_file_map.json";
const ALWAYS_OBJECT_FOLDERS = ["editor", "common"];

// The original's name for the world, which names its script and goal files.
// The goal file keeps the original's spelling.
const WORLD_NAME = "world";
const WORLD_SCRIPTS_FILE = ROOM_DIR + WORLD_NAME + "_scripts.dat";
const WORLD_GOALS_FILE = ROOM_DIR + WORLD_NAME + "_golas.dat";
// where the debug overlay remembers being on or off between visits
const DEBUG_OVERLAY_KEY = "lunch_money_debug_overlay";
// the room setting that names a room's object settings file, beside the room files
const ROOM_OBJ_DEFS_FILE_KEY = "obj_defs_file";

// The room play starts in. It overrides the world file's own start room, which is kept as the
// fallback for a world that has no room of this name.
const START_ROOM_NAME = "TestDev";

// Names made up for objects count on from the world's last saved number, bumped well clear
// so things made during play never meet names designed into future levels.
const UID_PLAY_BUMP = 0x1000000;
const UID_DIGITS = 5;

// room width when a room does not say, its height always follows at sixteen by nine
const DEFAULT_ROOM_W = 320;
const DEFAULT_LAYER_W = 320;

// The spotlight's circle starts at this radius, easing at this share of the way each update, as in
// the original. It lands on its target once less than this far, in view pixels, is left.
const SPOTLIGHT_START_RAD = 50;
const SPOTLIGHT_START_RATE = 0.1;
const SPOTLIGHT_SNAP_DIST = 1;

// kinds of layer group, as the editor saved them
const LGT_NON = 0;
const LGT_CONNECTED = 1;
const LGT_POPUP = 3;
const LGT_EDGE = 4;

// The layers every room gets on top: effects at room size, and the overlay.
// One more holds things that run without drawing and is never in a room's layer list.
const POPUP_LAYER_NAME = "_popup";
const GUI_LAYER_NAME = "_gui";
const ETC_LAYER_NAME = "_etc";
const ETC_LAYER_SIZE = 10;

// What a plain say shows: updates before it fades and updates the fade takes.
const SAY_FADE_START = 60;
const SAY_FADE_TIME = 10;
// How much lower words sit when they have no box, so they line up where the box would have begun.
const SAY_NO_BOX_LOWER = 2;
// A message across the screen: how far above the camera's spot, how long before it fades, the
// fade, its backing color, and its font.
const SAY_SCREEN_OFFY = -40;
const SAY_SCREEN_FADE_START = 60;
const SAY_SCREEN_FADE_TIME = 60;
const SAY_SCREEN_BG_COLOR = "#000000";
const SAY_SCREEN_FONT = "ftScreenTitle";

// A layer of a room. A dot in the name puts it in the group, or area, named before the dot.
class Layer {
	constructor(name) {
		this.lsprites = [];
		this.group = undefined;
		this.lgroup = undefined;
		this.subname = name;
		this.visible = 1;
		this.locked = 0;
		this.plx_x = 1;
		this.plx_y = 1;
		// the camera scroll when it last drew, so parallax catches up after being off
		this.lastscrox = 0;
		this.lastscroy = 0;
		this.loop_x = 0;
		this.loop_y = 0;
		this.zsort = 0;
		this.disabled = 0;
		// overlay layers neither zoom nor scroll
		this.gui = 0;
		this.wd = DEFAULT_LAYER_W;
		this.ht = DEFAULT_LAYER_W * 9 / 16;
		this.offset0 = 0;
		this.layerSurf = null;
		this.maskSurf = null;
		this.mask_list = [];
		this.set_name(name);
	}

	set_name(name) {
		this.name = name;
		const pdi = name.indexOf(".");
		if (pdi >= 0) {
			this.group = name.substring(0, pdi);
			this.subname = name.substring(pdi + 1);
		} else {
			this.group = undefined;
			this.subname = name;
		}
	}
}

// A room of the world. Its layers are made the first time it is entered and kept after.
class Room {
	constructor(name) {
		this.name = name;
		this.layers = null;
		this.wd = DEFAULT_ROOM_W;
		this.disabled = 0;
		this.lastscrox = 0;
		this.lastscroy = 0;
		this.last_layer_st = null;
		// the room file's text, read before play so switching rooms needs no waiting
		this.text = null;
		// the room's object settings file text, when it names one and it reads
		this.objDefsText = null;
		// set when the file was read again for the editor after the room was built, so the next
		// time the player enters it the built copy goes and it is built again from the new file
		this.textNewer = false;
	}

	// A room's own logic. Setup runs once the room is built, with everything in it made and set up.
	// Update runs every frame of play while it is the current room, before any object updates.
	// Teardown runs when the room is cleared away, before everything in it is destroyed.
	// A room named in the room types gets its own class with these filled in, any other does nothing.
	setup() {}
	update() {}
	teardown() {}
}

// Room classes by room name, for rooms with logic of their own. Each extends the room.
const ROOM_TYPES = {};

// A named set of objects switched on and off together.
class lp_Group {
	constructor(name) {
		this.name = name;
		this.spr_list = [];
		this.enabled = 1;
	}
}

class World {
	constructor() {
		// the grid the overlap tests use, empty until a room is built
		this.hitChanged = [];
		this.hitHuge = [];
		this.hitCells = new Map();
		this.hitCheckId = 0;
		attachCollisionWorld(this);
		// every live object in creation order, which is also the order they update in
		this.instances = [];
		this.rooms = [];
		this.roombyname = {};
		this.curroom = null;
		this.curroomi = -1;
		this.worldInfo = null;
		this.guy = null;
		// made before anything in a room, so it runs ahead of them
		this.controller = new Controller();
		// the one messages and menus read, never switched off, so they answer while the player's is
		this.uiController = new Controller();
		this.cam = new oCamera();
		this.cam.configure({});
		this.cam.init();
		this.allObjects = Object.create(null);
		this.obj_groups = Object.create(null);
		this.cur_areas_inview = [];
		// scripts from the world's script file, by name
		this.script_defs = {};
		// what scripts remember while playing: values by name, and values kept per object name.
		// They are part of the world save and last through clearing the world.
		this.gameState = {};
		this.objState = {};
		// on while the world or a room is being taken apart, when what is destroyed is not used up
		this.tearingDown = false;
		// settings for named objects, gathered from each room's object file as rooms are built
		this.object_defs = {};
		// the world's goal list, for the goal keeper that comes with a later stage
		this.goals = [];
		this.goto_room = null;
		// how files are read, kept so a room's file can be read again when the room is built later
		this.readText = null;
		this.frames = 0;
		this.loading = 0;
		// on while a room's own objects are being placed, so their setup waits until all of them exist
		this.placingRoom = false;
		// play paused stops every update, scripts, all animation and the camera; the frame still draws
		this.simPaused = false;
		// objects that come along when the player changes rooms, waiting to be placed in the new one
		this.carryOver = [];
		this.curuid = 0;
		// the debug keys bring the overlay back the way it was last left
		this.drawStats = DRAW_STATS_AT_START;
		this.popupLayer = null;
		this.guiLayer = null;
		this.etcLayer = null;
		this.spotOn = false;
		// the spotlight's circle: its radius now, the one it eases to, and the share of the way it
		// closes each update, starting as the original's did
		this.spotlightRad = SPOTLIGHT_START_RAD;
		this.tspotlightRad = SPOTLIGHT_START_RAD;
		this.spotlightChRat = SPOTLIGHT_START_RATE;
		// how much of the dark around the circle can be seen through, none to start
		this.spotnota = 0;
		this.last_cp = null;
		// none to start, as in the original
		this.weather = new Weather();
		// the engine's shader controller, registered under its own name so scripts can reach it
		this.shaders = new Shaders();
		this.allObjects[SHADERS_OBJECT_NAME] = this.shaders;
	}

	// ------------------------------------------------------------ files

	// Reads the world: its room list, every file in its object folders, the object parents, the world's
	// script and goal files, then every room's file and the object settings file it names, so switching
	// rooms needs no waiting. The optional world files are always asked for, and one that won't read
	// counts as absent. Each object file counts on the progress as it arrives.
	// Gives back the text of the room play starts in so the sprites it places can be loaded first,
	// every other room's sprites load when it is entered.
	async loadFiles(readText, startName, loadScript, progress) {
		this.readText = readText;
		const tryRead = async (path) => {
			try {
				return await readText(path);
			} catch (e) {
				return null;
			}
		};

		const worldText = await tryRead(WORLD_FILE);
		let info;
		if (worldText !== null) {
			info = JSON.parse(worldText);
		} else {
			console.log("no world file, playing " + DEFAULT_WORLD.rooms[0].name + " alone");
			info = DEFAULT_WORLD;
		}
		this.worldInfo = info;
		this.rooms = [];
		this.roombyname = {};
		for (const r of info.rooms) {
			const rm = new (ROOM_TYPES[r.name] || Room)(r.name);
			this.rooms.push(rm);
			this.roombyname[r.name] = this.rooms.length - 1;
		}

		// Every file in the always loaded object folders and the world's own, all at once. They only
		// build on the two base files, so the order they arrive in does not matter. Classes still
		// missing get stand ins later.
		const worldFolders = Array.isArray(info.object_folders) ? info.object_folders : [];
		const folders = ALWAYS_OBJECT_FOLDERS.concat(worldFolders.filter((f) => !ALWAYS_OBJECT_FOLDERS.includes(f)));
		const filesText = await tryRead(OBJECT_FILE_LIST);
		const fileList = filesText !== null ? JSON.parse(filesText) : null;
		if (fileList === null) console.log("no object file list " + OBJECT_FILE_LIST + ", object folders not loaded");
		const paths = [];
		for (const folder of fileList !== null ? folders : []) {
			if (!Array.isArray(fileList[folder])) {
				console.log("object folder " + folder + " is not in " + OBJECT_FILE_LIST + ", run tools/build_object_list.js");
				continue;
			}
			for (const file of fileList[folder]) paths.push(OBJECT_DIR + folder + "/" + file);
		}
		progress.expect(paths.length);
		await Promise.all(paths.map(async (path) => {
			try {
				await loadScript(path);
			} catch (e) {
				console.log("object file would not load: " + path);
			}
			progress.done();
		}));

		const treeText = await tryRead(UNPORTED_OBJECT_FILE);
		if (treeText !== null) {
			standins.load(JSON.parse(treeText));
		} else {
			console.log("no object parent list, objects without a class are plain pictures");
			standins.load(null);
		}

		this.script_defs = {};
		this.goals = [];
		const scriptText = await tryRead(WORLD_SCRIPTS_FILE);
		if (scriptText !== null) {
			const defs = this.parseHandWritten(scriptText, WORLD_SCRIPTS_FILE);
			if (defs) this.script_defs = defs;
		}
		const goalText = await tryRead(WORLD_GOALS_FILE);
		if (goalText !== null) {
			const g = this.parseHandWritten(goalText, WORLD_GOALS_FILE);
			if (g && Array.isArray(g.goals)) this.goals = g.goals;
		}
		this.object_defs = {};

		// the shader preset file, only the WebGL renderer uses it
		if (Draw.loadShaderPresets !== undefined) Draw.loadShaderPresets(await tryRead(SHADER_PRESETS_FILE));

		await Promise.all(this.rooms.map(async (rm) => {
			rm.text = await tryRead(ROOM_DIR + "room_" + rm.name + ".dat");
			if (rm.text === null) console.log("room file missing: " + rm.name);
			await this.readObjectDefs(rm);
		}));

		const start = this.rooms[this.findRoomIndex(startName !== undefined ? startName : START_ROOM_NAME)];
		return start && start.text ? start.text : "";
	}

	// Reads a room's file again, for the room picker, the restart from file and the editor's link,
	// so the room is built from its file as it is now, then loads the sprites it places. Room changes
	// by doors and scripts never come here; they go to the room as it is in memory, unless the
	// editor's link marked it as read again since it was built. When the read fails the copy in memory stays, with a warning.
	async freshenRoom(rmi) {
		const rm = this.rooms[rmi];
		try {
			rm.text = await this.readText(ROOM_DIR + "room_" + rm.name + ".dat");
		} catch (e) {
			console.warn("room " + rm.name + " could not be read again, using the copy in memory", e);
		}
		await this.readObjectDefs(rm);
		await Sprites.ensure(this.roomSpriteNames(rmi));
	}

	// Reads the object settings file a room's file names, if it names one, so a room that names none
	// never asks for a file. A named file that won't read is left out, with one warning naming the
	// room and the file.
	async readObjectDefs(rm) {
		const file = this.objectDefsFile(rm);
		rm.objDefsFile = file;
		rm.objDefsText = null;
		if (file === null) return;
		try {
			rm.objDefsText = await this.readText(ROOM_DIR + file);
		} catch (e) {
			console.warn("room " + rm.name + " names the object settings file " + ROOM_DIR + file + ", which could not be read");
		}
	}

	// The object settings file named by a room's file, or none when it names none or can't be read.
	objectDefsFile(rm) {
		if (rm.text === null || rm.text === undefined) return null;
		let smap;
		try {
			smap = this.parseRoom(rm.text);
		} catch (e) {
			return null;
		}
		const file = smap !== null && typeof smap === "object" ? smap[ROOM_OBJ_DEFS_FILE_KEY] : undefined;
		return typeof file === "string" && file !== "" ? file : null;
	}

	// Every sprite name a room's file places, for loading before the room is entered.
	roomSpriteNames(rmi) {
		const rm = this.rooms[rmi];
		return rm && rm.text ? spriteNamesInRoom(rm.text) : [];
	}

	// A room by number, by exact name, or failing that by name in any letter case.
	findRoomIndex(which) {
		if (typeof which === "number") return which >= 0 && which < this.rooms.length ? which : -1;
		if (this.roombyname[which] !== undefined) return this.roombyname[which];
		const lower = String(which).toLowerCase();
		return this.rooms.findIndex((rm) => rm.name.toLowerCase() === lower);
	}

	// The room file is JSON except for setup blocks, kept as text and read on their own.
	parseRoom(text) {
		text = text.replace(/\r\n/g, "\n");
		return JSON.parse(text.replace(/»([\s\S]*?)«/g, (m, body) => JSON.stringify(body)));
	}

	// Setup blocks and the world's script files are hand written. When strict reading fails,
	// trailing commas and numbers with a bare leading or trailing dot are fixed outside of
	// strings, then it is tried again. A file that still cannot be read is left out.
	parseHandWritten(body, name) {
		try {
			return JSON.parse(body);
		} catch (e) {
			const fixed = body.replace(/("(?:[^"\\]|\\.)*")|,(\s*[}\]])|(^|[^\d.])\.(\d)|(\d)\.(?!\d)/g,
				(m, str, close, pre, dig, lastDig) => {
					if (str !== undefined) return str;
					if (close !== undefined) return close;
					if (dig !== undefined) return pre + "0." + dig;
					return lastDig;
				});
			try {
				return JSON.parse(fixed);
			} catch (e2) {
				console.log("could not read " + name + ", it is left out");
				return null;
			}
		}
	}

	// ------------------------------------------------------------ start

	// The player start: camera reset with room limits off, the start room entered, a top down
	// stand in made if the room has no player, then the player moved into whatever area they stand
	// in and settled into the room.
	// The start room is given by number or name. With none given it is the set start room,
	// and when the world has no room of that name, the world file's own.
	// A drop, the editor's start at the mouse as the original's was, gives a spot and a layer by
	// name. When the start room is the one asked for and has that layer switched on, the player goes
	// on that layer at the spot, keeping their facing, and stays on it rather than moving into the
	// area there. The area kept is the one the layer belongs to, or for a layer in no area the one at
	// the spot, and every other area is switched off as entering one does. Otherwise the drop is
	// passed over and the room starts as usual.
	start(startrmi, drop) {
		const cam = this.cam;
		cam.reset();
		cam.roomlimit = false;
		this.simPaused = false;
		cam.fastjump = 1;
		this.controller.conOff = false;
		this.uiController.conOff = false;

		this.loading = 1;
		const info = this.worldInfo || DEFAULT_WORLD;
		// the numbers names are made from go on past the last the world save handed out
		this.curuid = Math.max((info.curuid !== undefined ? hexToDec(info.curuid) : 0) + UID_PLAY_BUMP, WorldState.data.uid);
		let rmi = this.findRoomIndex(startrmi !== undefined ? startrmi : START_ROOM_NAME);
		if (rmi < 0 || this.rooms[rmi].text === null) {
			const fallback = info.startroomi !== undefined ? info.startroomi : 0;
			console.log("start room not available, using room " + fallback);
			rmi = fallback;
			drop = undefined;
		}
		this.switchRoom(rmi);
		this.loading = 0;
		if (this.curroom === null || this.curroom.layers === null) return;

		if (this.guy === null) this.placeStandInGuy();
		const guy = this.guy;
		WorldState.restorePlayer(guy);
		const dropLyr = drop !== undefined ? this.findLayer(drop.layer) : undefined;
		if (dropLyr !== undefined && !Array.isArray(dropLyr) && !dropLyr.disabled) {
			if (guy.mylayer !== dropLyr) this.layerInsert(dropLyr, guy);
			guy.x = drop.x;
			guy.y = drop.y;
			const grp = dropLyr.lgroup !== undefined && dropLyr.lgroup.type === LGT_CONNECTED ? dropLyr.lgroup : this.findGroupAt(guy.x, guy.y);
			if (grp !== undefined) this.keepOnlyArea(grp.name);
		} else {
			this.findAndGotoAreaAtGuy();
		}

		this.settleGuy();
		this.frames = 0;
		// Kept from the original: areas brought into view while starting are forgotten here.
		this.cur_areas_inview.length = 0;
		this.last_cp = { x: this.guy.x, y: this.guy.y };
	}

	// What follows entering a room with the player in it, once they are in their area: what they
	// hold comes into their layer, the camera takes the room's size, top down players are lifted
	// onto what they stand on, and the camera jumps to them.
	settleGuy() {
		const cam = this.cam;
		const guy = this.guy;
		// the original takes the size from the room the editor had open, the start room
		cam.curw = this.curroom.wd;
		cam.curh = this.curroom.wd * 9 / 16;
		// what they hold is where they are
		guy.inv.gather();

		if (guy.ch_topd) {
			guy.calcOnFloorAtWallTopd();
			if (guy.onFloorObj !== null && guy.onFloorObj.ht < BIGGEST_INT) guy.z = guy.onFloorObj.ht;
		}
		cam.fastjump = 1;
	}

	// Puts the player where a save says: the spot, the layer by name when the room has it, the way
	// they face, then moved into the area there and settled into the room as at the start, with the
	// camera on them.
	placeGuyAt(x, y, layerName, facing, facingy) {
		const guy = this.guy;
		const lyr = typeof layerName === "string" ? this.findLayer(layerName) : undefined;
		if (lyr !== undefined && !Array.isArray(lyr) && guy.mylayer !== lyr) this.layerInsert(lyr, guy);
		guy.x = x;
		guy.y = y;
		if (facing !== undefined) guy.facing = facing;
		if (facingy !== undefined) guy.facingy = facingy;
		this.findAndGotoAreaAtGuy();
		this.settleGuy();
		this.last_cp = { x: guy.x, y: guy.y };
	}

	// Gives a room with no player of its own one, as the original's start does: a plain top down
	// character named as the main one.
	// The original puts it at the origin in the overlay layer, which only suits the editor.
	// Guess: here it goes in the topmost room layer that is on, at the middle of the camera
	// bounds the room was saved with, or at the origin when it has none.
	placeStandInGuy() {
		const rm = this.curroom;
		const guy = this.createObject(oCharTopd, { x: 0, y: 0, name: "main_char", skin: "char" });
		this.setCharAsGuy(guy);
		let layer = null;
		for (const lyr of rm.layers) {
			if (lyr.name.charAt(0) === "_") continue;
			if (layer === null || !lyr.disabled) layer = lyr;
		}
		if (layer === null) layer = rm.layers[rm.layers.length - 1];
		this.layerInsert(layer, guy);
		const hasBounds = rm.camx !== undefined && rm.camw !== undefined;
		guy.x = hasBounds ? Math.floor(rm.camx + rm.camw / 2) : 0;
		guy.y = hasBounds ? Math.floor(rm.camy + rm.camh / 2) : 0;
		rm.mainchar = guy;
	}

	// A port of the original's world clearing, which it runs when play ends: every room's layers
	// and everything in them destroyed, the shared system layers dropped, the lists of names,
	// groups and object settings emptied, and the player forgotten.
	// The world save is brought up to date first, and what scripts remembered stays, as does
	// everything the save holds, so the world starts again with it laid back on.
	// The rooms themselves stay listed with their files so any of them can be built again. The
	// world's script and goal files are fixed data, so they stay loaded instead of being read again.
	clearWorld() {
		WorldState.capture();
		this.guy = null;
		// a screen over play goes with the world it showed
		Screens.forget();
		for (const rm of this.rooms) this.dropRoom(rm);
		// whatever was left in no layer, such as masks and objects that never run
		const wasTearingDown = this.tearingDown;
		this.tearingDown = true;
		try {
			for (const name of Object.keys(this.allObjects)) {
				const obj = this.allObjects[name];
				if (obj === this.shaders) continue;
				if (obj instanceof oBaseObject) obj.destroy();
				else this.forgetObject(obj);
			}
		} finally {
			this.tearingDown = wasTearingDown;
		}
		this.instances.length = 0;
		rebuildCollisionGrid(this);
		this.carryOver.length = 0;
		this.allObjects = Object.create(null);
		this.allObjects[SHADERS_OBJECT_NAME] = this.shaders;
		this.obj_groups = Object.create(null);
		this.object_defs = {};
		this.cur_areas_inview.length = 0;
		this.popupLayer = null;
		this.guiLayer = null;
		this.etcLayer = null;
		this.curroom = null;
		this.curroomi = -1;
		this.goto_room = null;
		this.spotOn = false;
		this.last_cp = null;
		this.weather.set_weather(WEATHER_NONE);
	}

	// Takes a built room apart so it can be built again: its own teardown, then everything in its
	// layers destroyed, so objects take what they own with them while pictures are just dropped, and
	// gone from the named groups too, then the room back as before it was first entered. Clearing the
	// world does this to every room; entering a room whose file was read again does it to that one.
	dropRoom(rm) {
		if (rm.layers !== null) {
			rm.teardown();
			const wasTearingDown = this.tearingDown;
			this.tearingDown = true;
			try {
				for (const lyr of rm.layers) {
					for (const obj of lyr.lsprites.slice()) {
						if (obj instanceof oBaseObject) obj.destroy();
						else this.forgetObject(obj);
					}
				}
			} finally {
				this.tearingDown = wasTearingDown;
			}
			for (const name of Object.keys(this.obj_groups)) {
				const gp = this.obj_groups[name];
				gp.spr_list = gp.spr_list.filter((obj) => !obj.destroyed);
			}
		}
		rm.layers = null;
		rm.mainchar = null;
		rm.disabled = 0;
		rm.last_layer_st = null;
		rm.lastlyr = undefined;
		rm.lastx = undefined;
		rm.lasty = undefined;
	}

	// Plays from a room the way the editor's play button does: the world cleared, then the
	// start run again with this room as the start room. The player comes from the room's own
	// setup, or is made as a stand in if it has none. Starting fresh matters: a player kept from
	// another room would be of the wrong kind, since players share a name across rooms.
	// A drop goes to the start. Gives back false when the room has no file, leaving everything as it
	// was.
	enterRoom(which, drop) {
		const rmi = this.findRoomIndex(which);
		if (rmi < 0 || this.rooms[rmi].text === null) return false;
		this.clearWorld();
		this.start(rmi, drop);
		return this.curroom !== null && this.curroom.layers !== null;
	}

	// Starts the current room again as a restart does, but with the parts of the world save asked
	// for cleared first: the loose items, the inventories and the states. Everything else about the
	// world carries over as it was. The live world is taken into the save before the clearing, so
	// what is not asked for is kept as it is now. Gives back whether the room came up.
	resetWorldState(parts) {
		if (this.curroom === null) return false;
		const rmi = this.curroomi;
		this.clearWorld();
		WorldState.clear(parts);
		this.start(rmi);
		return this.curroom !== null && this.curroom.layers !== null;
	}

	// Reads a room's object settings file, which adds to the settings of earlier rooms.
	loadObjectDefs(rm) {
		if (rm.objDefsText === null || rm.objDefsText === undefined) return;
		const defs = this.parseHandWritten(rm.objDefsText, ROOM_DIR + rm.objDefsFile);
		if (defs) Object.assign(this.object_defs, defs);
	}

	// ------------------------------------------------------------ names and objects

	// A name in a script: the player, the asker, or any object by name. Anything else is
	// taken as already found.
	lookupInst(v, self) {
		if (v === "main") return this.guy;
		if (v === "self" || v === "actor") return self;
		if (v === SHADERS_OBJECT_NAME) return this.shaders;
		if (typeof v === "string") return this.allObjects[v];
		return v;
	}

	nextUid() {
		return (++this.curuid).toString(16).toUpperCase().padStart(UID_DIGITS, "0");
	}

	// A free name based on the one asked for: a bare number gets a fresh number,
	// a name ending in a number counts up from it, anything else gets one added.
	uniqueName(oname) {
		if (oname === "") return this.nextUid();
		if (this.allObjects[oname] === undefined) return oname;
		if (oname === hexToDec(oname).toString(16).toUpperCase()) return this.nextUid();
		let base = oname;
		let tries = 0;
		const lastus = oname.lastIndexOf("_");
		if (lastus >= 0) {
			const pfix = oname.substring(lastus + 1);
			if (/^\d*$/.test(pfix)) {
				base = oname.substring(0, lastus);
				tries = Number(pfix);
			}
		}
		for (;;) {
			const gname = base + "_" + (++tries);
			if (this.allObjects[gname] === undefined) return gname;
		}
	}

	// The one way objects are made: from a class or an object name and one config, made with its
	// defaults, the config laid on, joining the frame in creation order, put in a layer when one is
	// given, then set up. A name asked for is made unique. While a room places its own objects their
	// setup waits, since the room runs it once everything exists.
	// Saved values, from the world save, are laid on after the config and after its saved fields
	// have noted where they started, and before the setup.
	createObject(cls, cfg, layer, idx, saved) {
		if (typeof cls === "string") cls = objectType(cls);
		const obj = new cls();
		obj.configure(cfg === undefined ? {} : cfg);
		WorldState.noteBase(obj);
		if (saved !== undefined) Object.assign(obj, saved);
		if (obj.name !== undefined) obj.name = this.uniqueName(obj.name);
		this.instances.push(obj);
		trackCollision(obj);
		if (layer !== undefined) this.layerInsert(layer, obj, idx);
		if (!this.placingRoom) obj.init();
		return obj;
	}

	// A one time animation of a sprite, by name, made at a spot in a layer. It plays through once and is gone.
	addOneFx(sprite, x, y, layer) {
		return this.createObject(oFxOneShot, { x: x, y: y, spi: sprite }, layer);
	}

	// A picture of a sprite, by name, that fades out over a number of updates while drifting by a
	// set amount each update, made at a spot in a layer. It is gone when the fade is done.
	addFxFader(sprite, x, y, layer, time, xdir = 0, ydir = 0) {
		const fader = this.createObject("oFxSprFader", { x: x, y: y, xdir: xdir, ydir: ydir }, layer);
		fader.setObjTime(sprite, time);
		return fader;
	}

	// Takes an object or a picture out of play for good: out of its layer, its name and the frame.
	// Objects call this from their destroy, anything else that owns them goes through that.
	forgetObject(o) {
		if (!o || o.destroyed) return;
		if (o.mylayer) this.layerRemove(o.mylayer, o);
		if (this.allObjects[o.name] === o) delete this.allObjects[o.name];
		o.destroyed = true;
		const i = this.instances.indexOf(o);
		if (i >= 0) this.instances.splice(i, 1);
		unfileCollision(o);
	}

	// Makes this character the one the player controls and the camera follows. When it takes over
	// from another, it takes the inventory and the status along, whatever kind of character each is.
	setCharAsGuy(newguy) {
		if (this.guy && this.guy !== newguy) newguy.inv.takeOver(this.guy.inv);
		// forces the sprite to be picked again
		newguy.drawSprite = null;
		this.guy = newguy;
		this.guy.con = this.controller;
		this.cam.follow = this.guy;
	}

	// The state scripts keep for an object, by the object or its name, made empty the first time.
	objStateOf(obj) {
		const key = typeof obj === "string" ? obj : String(obj.name);
		if (this.objState[key] === undefined) this.objState[key] = {};
		return this.objState[key];
	}

	// Brings the player back to life where they are: switched on, alive, shown, standing off any
	// ladder or ledge, still, with their controls back and their sprite picked again.
	// A place given after that moves them: "last_cp" the last checkpoint, "last_stand" where they
	// last stood still, or a spot as x and y. With no place they stay where they are.
	reviveGuy(where, x, hasSpot) {
		const guy = this.guy;
		this.setObjEnabled(guy, 1);
		guy.dead = false;
		guy.hit = 0;
		guy.hit_dead = 0;
		guy.visible = true;
		guy.paused = 0;
		guy.con.conOff = 0;
		guy.diving = false;
		guy.crawling = false;
		guy.climbing = false;
		guy.hanging = false;
		guy.rolling = 0;
		guy.xspd = 0;
		guy.rx = 0;
		guy.yspd = 0;
		guy.ry = 0;
		guy.zspd = 0;
		guy.z = 0;
		guy.drawSprite = null;
		guy.spd = 1;
		guy.otherstate = false;
		if (where === "last_cp") {
			guy.x = this.last_cp.x;
			guy.y = this.last_cp.y;
		} else if (where === "last_stand") {
			guy.x = guy.lastsx;
			guy.y = guy.lastsy;
			// only top down players remember a height
			if (guy.lastsz !== undefined) guy.z = guy.lastsz;
		} else if (hasSpot) {
			guy.x = where;
			guy.y = x;
		}
	}

	// ------------------------------------------------------------ layers

	// Puts an object in a layer, at a place in its order or on top, out of any layer it was in,
	// named if it has no name yet, and switched to match the layer.
	layerInsert(lyr, obj, idx) {
		if (obj.mylayer) this.layerRemove(obj.mylayer, obj);
		if (idx !== undefined) lyr.lsprites.splice(idx, 0, obj);
		else lyr.lsprites.push(obj);
		obj.mylsprites = lyr.lsprites;
		obj.mylayer = lyr;
		if (obj.name === undefined || obj.name === 0) obj.name = this.nextUid();
		this.allObjects[obj.name] = obj;
		this.updateActive(obj);
	}

	layerRemove(lyr, obj) {
		const i = lyr.lsprites.indexOf(obj);
		if (i >= 0) lyr.lsprites.splice(i, 1);
	}

	// by object or name, to a layer by layer or name
	moveObjToLayer(obj, lyr, idx) {
		if (typeof obj === "string") obj = this.allObjects[obj];
		if (typeof lyr === "string") lyr = this.findLayer(lyr);
		if (lyr && !Array.isArray(lyr)) this.layerInsert(lyr, obj, idx);
	}

	// A layer of the current room by its exact name, or with a star at the end, the list of every
	// layer whose name starts with the text before the star.
	findLayer(name) {
		const layers = this.curroom.layers;
		if (name.endsWith("*")) {
			const part = name.substring(0, name.length - 1);
			return layers.filter((lyr) => lyr.name.startsWith(part));
		}
		return layers.find((lyr) => lyr.name === name);
	}

	// Switches a layer on or off, or with no switch given just brings its objects in line with
	// the room and layer. Each object is on only when the room, the layer and the object are.
	// A trigger that ends up on forgets that someone was inside it, unless it is one that is not
	// to fire again on coming back, so one the player is standing in fires again, as when a room
	// is come back to.
	layerSetEnabled(lyr, enabled) {
		if (enabled !== undefined) lyr.disabled = enabled ? 0 : 1;
		for (const spr of lyr.lsprites) {
			if (!(spr instanceof oBaseObject)) continue;
			this.updateActive(spr);
			if (spr.active && spr.inTrigger !== undefined && !spr.no_trig_on_reenter) {
				spr.inTrigger = false;
				spr.triggered = false;
			}
		}
	}

	// Shows or hides a layer, by layer or name, or every layer a starred name finds.
	// Lists skip the layers whose names start with an underscore, the system ones.
	// Showing is switching on, a hidden layer neither draws nor runs.
	layerViz(lyr, vis) {
		if (typeof lyr === "string") lyr = this.findLayer(lyr);
		if (!lyr) return;
		if (Array.isArray(lyr)) {
			for (const l of lyr) {
				if (l.name.charAt(0) === "_") continue;
				this.layerSetEnabled(l, vis);
			}
		} else {
			this.layerSetEnabled(lyr, vis);
		}
	}

	// A whole room on or off, every one shot effect cleared first: the one time animations and the
	// particle bursts, in every room and the shared layers alike, so none waits frozen for the
	// player's return or carries on over the next room.
	roomSetEnabled(rm, enabled) {
		rm.disabled = enabled ? 0 : 1;
		for (const o of this.instances.slice()) {
			if (o instanceof oFxOneShot || o instanceof oFxParticlerOneShot) o.destroy();
		}
		for (const lyr of rm.layers) this.layerSetEnabled(lyr);
	}

	// One object on or off. Off also takes it out of its layer's order, on puts it back on top.
	setObjEnabled(obj, enabled) {
		const disabled = !enabled;
		if (!!obj.disabled !== disabled && obj.mylayer) {
			if (disabled) this.layerRemove(obj.mylayer, obj);
			else obj.mylayer.lsprites.push(obj);
		}
		obj.disabled = disabled ? 1 : 0;
		this.updateActive(obj);
	}

	// The one place an object's active comes from: on only when the current room, its layer and
	// the object itself are all switched on. Out of any layer it is never on.
	updateActive(obj) {
		if (!(obj instanceof oBaseObject)) return;
		const lyr = obj.mylayer;
		obj.active = !!lyr && !this.curroom.disabled && !lyr.disabled && !obj.disabled;
	}

	groupSetEnabled(grp, enabled) {
		for (const spr of grp.spr_list.slice()) this.setObjEnabled(spr, enabled);
	}

	// Shifts everything in a group by the same amount, leaving out the one doing the moving. Whatever
	// stands on, hangs from or climbs a shifted piece is carried along with it, once, even when it
	// touches two pieces. Whoever stands on or hangs from the mover itself is left alone, since riding a
	// moving thing already carries them the usual way.
	groupMove(grp, dx, dy, mover) {
		const pieces = new Set();
		for (const spr of grp.spr_list) {
			if (spr === mover) continue;
			pieces.add(spr);
			spr.x += dx;
			spr.y += dy;
		}
		for (const o of this.instances) {
			if (o === mover || pieces.has(o)) continue;
			const standsOn = o.onFloor && o.onFloorObj;
			const hangsFrom = o.hanging && o.hangingObj;
			const climbsOn = o.climbing && o.climbobj;
			if ((standsOn && o.onFloorObj === mover) || (hangsFrom && o.hangingObj === mover)) continue;
			if ((standsOn && pieces.has(o.onFloorObj)) || (hangsFrom && pieces.has(o.hangingObj))
				|| (climbsOn && pieces.has(o.climbobj))) {
				o.x += dx;
				o.y += dy;
			}
		}
	}

	// Remembers every layer's shown and switched state, to put back later.
	saveLayersState() {
		const copy = this.curroom.layers.map((lyr) => ({ visible: lyr.visible, disabled: lyr.disabled }));
		this.curroom.last_layer_st = copy;
		return copy;
	}

	restoreLastLayersState() {
		const llst = this.curroom.last_layer_st;
		if (llst !== null) {
			this.setLayersState(llst);
			this.curroom.last_layer_st = null;
		}
	}

	setLayersState(copy) {
		const layers = this.curroom.layers;
		for (let li = 0; li < layers.length; li++) {
			const lyr = layers[li];
			const c = copy[li];
			lyr.visible = c.visible;
			if (!!lyr.disabled !== !!c.disabled) this.layerSetEnabled(lyr, !c.disabled);
		}
	}

	// Kept from the original: a persistent insertion sort by height on screen, so things lower
	// down draw in front, and equal ones keep their order.
	zsortLayer(lyr) {
		const ls = lyr.lsprites;
		for (let i = 1; i < ls.length; i++) {
			for (let j = i; j > 0; j--) {
				if (ls[j].y < ls[j - 1].y) {
					const t = ls[j];
					ls[j] = ls[j - 1];
					ls[j - 1] = t;
				} else {
					break;
				}
			}
		}
	}

	// ------------------------------------------------------------ areas

	// Brings an area into view or out. Only connected and edge areas switch their layers,
	// every kind is tracked for the backdrops.
	areaSetVis(group, enabled) {
		if (group.type === LGT_CONNECTED || group.type === LGT_EDGE) {
			this.layerViz(group.name + ".*", enabled);
		}
		if (enabled) {
			this.cur_areas_inview.push(group);
		} else {
			const i = this.cur_areas_inview.indexOf(group);
			if (i >= 0) this.cur_areas_inview.splice(i, 1);
		}
	}

	// Shows only one level of the player's current area.
	areaSetLevel(lvl) {
		const group = this.guy.mylayer.lgroup;
		this.layerViz(group.name + ".lvl:*", 0);
		this.layerViz(group.name + ".lvl:" + lvl + "*", 1);
	}

	// Moves the player, and whatever they ride or carry, into an area's main layer.
	enterArea(grp) {
		if (typeof grp === "string") grp = this.curroom.layer_groups[grp];
		const areaLyr = this.findLayer(grp.name + ".");
		if (areaLyr === undefined) return;
		const guy = this.guy;
		this.moveObjToLayer(guy, areaLyr);
		if (guy.riding) this.moveObjToLayer(guy.riding, areaLyr);
		if (guy.carrying) this.moveObjToLayer(guy.carrying, areaLyr);
		this.curroom.bd_sprite = grp.bd_sprite !== undefined ? grp.bd_sprite : undefined;
		this.curroom.grp_bounds = grp.bounds;
		if (grp.enter_script !== undefined) game.runScript(grp.enter_script);
	}

	// the connected area whose bounds hold a spot, edges included
	findGroupAt(x, y) {
		const groups = this.curroom.layer_groups;
		for (const key of Object.keys(groups)) {
			const grp = groups[key];
			if (grp.type !== LGT_CONNECTED || !grp.bounds) continue;
			const b = grp.bounds;
			if (x >= b.bbox_left && x <= b.bbox_right && y >= b.bbox_top && y <= b.bbox_bottom) return grp;
		}
		return undefined;
	}

	// On entering a room: when the player starts inside an area, move them into it
	// and switch off every other area except the system ones.
	findAndGotoAreaAtGuy() {
		const gb = this.findGroupAt(this.guy.x, this.guy.y);
		if (gb === undefined) return;
		this.moveObjToLayer(this.guy, this.findLayer(gb.name + "."));
		this.keepOnlyArea(gb.name);
	}

	// Switches off the layers of every area but the one named, the system ones aside, leaving that
	// one's as they are.
	keepOnlyArea(name) {
		for (const lyr of this.curroom.layers) {
			if (lyr.group !== undefined && lyr.group !== name && lyr.group.charAt(0) !== "_") this.layerViz(lyr, 0);
		}
	}

	// ------------------------------------------------------------ rooms

	// Builds a room in the original's order: its areas, every layer and its things, then every
	// object's own setup, then the layers saved as switched off, then masks, then layers
	// regrouped by area, then the system layers on top, then the room's own setup block, then its setup.
	// The world save is brought up to date first, so it knows what was moved or picked up in the
	// rooms already built. As the room's things are placed the save is laid on them: what is held,
	// used up or left in another room is not made, saved fields are laid on, and what was left in
	// this room goes where it was left. Once all the layers exist, the things that hold items are
	// given what they held, and items left here from elsewhere are made. All of it comes before any
	// object's own setup.
	loadRoom(rmi) {
		const rm = this.rooms[rmi];
		if (rm.text === null) return;
		WorldState.capture();
		rm.textNewer = false;
		const smap = this.parseRoom(rm.text);
		this.loadObjectDefs(rm);

		const layers = [];
		rm.layers = layers;
		// the room's layers in the order its file lists them, before any regrouping by area
		rm.layerOrder = [];
		const maskList = [];

		rm.wd = smap.roomw !== undefined ? smap.roomw : DEFAULT_ROOM_W;
		rm.ht = rm.wd * 9 / 16;
		rebuildCollisionGrid(this);
		// the color the screen clears to; the original saved it but always cleared to black
		rm.bd_color = smap.bd_color !== undefined ? "#" + smap.bd_color : SCREEN_CLEAR_COLOR;
		rm.bd_sprite = undefined;
		rm.camx = smap.camx;
		rm.camy = smap.camy;
		rm.camw = smap.camw;
		rm.camh = smap.camh;
		rm.mainchar = rm.mainchar || null;

		// Areas. Guess: an area saved without its own name takes its key.
		// Animation speed is kept per frame, the original stored it per second and divided when drawing.
		rm.layer_groups = smap.layer_groups || {};
		for (const key of Object.keys(rm.layer_groups)) {
			const grp = rm.layer_groups[key];
			if (grp.name === undefined) grp.name = key;
			grp.bgcolor = grp.bgcolor ? "#" + grp.bgcolor : "";
			grp.foundz = 0;
			grp.bounds = undefined;
			grp.vbounds = undefined;
			grp.bd_sprite = (grp.bd_sprite !== undefined && Sprites.exists(grp.bd_sprite)) ? grp.bd_sprite : null;
			const rec = grp.bd_sprite !== null ? Sprites.get(grp.bd_sprite) : null;
			grp.sp_w = rec ? rec.w : -1;
			grp.sp_h = rec ? rec.h : -1;
			grp.sp_fnum = rec ? rec.frameCount : -1;
			grp.sp_spd = rec ? rec.imageSpeed : 0;
			if (typeof grp.grp_init === "string") {
				const gi = this.parseHandWritten(grp.grp_init, key);
				if (gi) Object.assign(grp, gi);
				grp.grp_init = undefined;
			}
		}

		this.placingRoom = true;
		const held = WorldState.heldNames();
		const placedNames = new Set();
		const leftMoves = [];
		const holders = [];
		for (const laymap of smap.layers) {
			let lyr;
			// a name starting with a caret adds to the layer before it
			if (laymap.name.charAt(0) === "^") {
				lyr = layers[layers.length - 1];
			} else {
				lyr = new Layer(laymap.name);
				layers.push(lyr);
				lyr.plx_x = laymap.plx_x !== undefined ? laymap.plx_x : 1;
				lyr.plx_y = laymap.plx_y !== undefined ? laymap.plx_y : 1;
				lyr.loop_x = laymap.loop_x !== undefined ? laymap.loop_x : 0;
				lyr.loop_y = laymap.loop_y !== undefined ? laymap.loop_y : 0;
				lyr.zsort = laymap.zsort !== undefined ? laymap.zsort : 0;
				lyr.wd = laymap.wd !== undefined ? laymap.wd : DEFAULT_LAYER_W;
				lyr.ht = lyr.wd * 9 / 16;
				lyr.gui = laymap.gui !== undefined ? laymap.gui : 0;
				rm.layerOrder.push(lyr);
				// stays on until every object has set itself up
				lyr._idisabled = laymap.disabled !== undefined ? laymap.disabled : 0;
				lyr.visible = laymap.visible !== undefined ? laymap.visible : 1;
				// the layer's own setup block, whose shader list is kept ready for drawing; a layer
				// without one starts with its shaders off and an empty list
				if (Draw.layerShaderConfig !== undefined) {
					const li = typeof laymap.lyr_init === "string" ? this.parseHandWritten(laymap.lyr_init, lyr.name) : null;
					lyr.shaderCfg = Draw.layerShaderConfig(li);
				}
			}

			for (const spri of laymap.spriteList) {
				const oimap = spri.objinit !== undefined ? this.parseHandWritten(spri.objinit, spri.name) : null;
				const oname = spri.name;

				let cls = spri.isobj !== undefined ? objectType(spri.isobj) : undefined;
				// held, used up or left in another room, so this room does not make it
				const left = cls !== undefined ? WorldState.placement(held, oname, rm.name) : undefined;
				if (left === "absent") continue;
				let spi = Sprites.exists(spri.spi) ? spri.spi : "sNoSprite";
				if (spri.isobj !== undefined && cls === undefined) {
					console.log("unknown object type " + spri.isobj + ", placed as a plain picture");
					spi = "sNoSprite";
				}

				// The entry as saved is the config, picture or object, under the same names. Only what
				// it actually saved goes in, so anything it leaves out keeps whatever the thing set up for
				// itself, a plain picture's defaults or an object's own starting frame and speed. The
				// color gets its mark, the speed is made a number since some files keep it as text, and
				// the spot moves by the draw offset, so the thing stands at its footprint and its picture
				// draws back where it was placed.
				// Its setup block goes on top, then any settings kept for its name in the object file.
				const cfg = { name: oname };
				for (const k of LP_SAVED_FIELDS) if (spri[k] !== undefined) cfg[k] = spri[k];
				cfg.spi = spi;
				if (spri.col !== undefined) cfg.col = "#" + spri.col;
				if (spri.spd !== undefined) cfg.spd = Number(spri.spd);
				cfg.x = (spri.x !== undefined ? spri.x : 0) + (spri.exoffx !== undefined ? spri.exoffx : 0);
				cfg.y = (spri.y !== undefined ? spri.y : 0) + (spri.exoffy !== undefined ? spri.exoffy : 0);
				if (spri.paths !== undefined) cfg.paths = spri.paths;
				if (oimap) Object.assign(cfg, oimap);
				if (this.object_defs[oname] !== undefined) Object.assign(cfg, this.object_defs[oname]);

				let obj;
				if (cls !== undefined) {
					if (oimap && oimap.objtype !== undefined) {
						if (objectType(oimap.objtype) !== undefined) cls = objectType(oimap.objtype);
						else console.log("unknown replacement object type " + oimap.objtype);
					}
					// Kept from the original: an object of this name that already exists, from another
					// room or of another type, is taken over instead of a new one being made.
					if (this.allObjects[oname] !== undefined) {
						obj = this.allObjects[oname];
						obj.configure(cfg);
					} else {
						obj = this.createObject(cls, cfg);
					}
					if (oimap && oimap.mainchar !== undefined) {
						this.setCharAsGuy(obj);
						rm.mainchar = obj;
					}
				} else {
					obj = new lpSprite(cfg);
				}
				WorldState.applyPlaced(obj, rm.name, left, leftMoves);
				placedNames.add(obj.name);
				if (WorldState.isHolder(obj)) holders.push(obj);

				if (spri.groups !== undefined) {
					obj.groups = spri.groups.map((gname) => {
						let gp = this.obj_groups[gname];
						if (gp === undefined) {
							gp = new lp_Group(gname);
							this.obj_groups[gname] = gp;
						}
						gp.spr_list.push(obj);
						return gp;
					});
				}

				// area bounds find their area; an edge area's box counts as its bounds too
				if (obj.constructor === oGroupBounds || obj.constructor === oEdgeGroup || obj.constructor === oVisBounds) {
					const grp = rm.layer_groups[obj.group];
					if (grp === undefined) {
						console.log("bounds " + oname + " name an area the room does not have: " + obj.group);
					} else {
						obj.group = grp;
						if (obj.constructor === oVisBounds) grp.vbounds = obj;
						else grp.bounds = obj;
					}
				}

				if (obj._mask !== undefined) {
					// masks sit in no layer but can still be found by name
					maskList.push(obj);
					this.allObjects[obj.name] = obj;
				} else if (obj.st_nolayer === undefined) {
					this.layerInsert(lyr, obj);
				} else {
					// in no layer means never on
					obj.active = false;
					this.allObjects[obj.name] = obj;
				}
			}
		}

		for (const mv of leftMoves) {
			const lyr = layers.find((l) => l.name === mv.layer);
			if (lyr === undefined) console.log("the layer " + mv.layer + " an item was left in is not in room " + rm.name);
			else this.layerInsert(lyr, mv.obj);
		}
		WorldState.spawnLoose(rm.name, layers, placedNames);
		for (const holder of holders) WorldState.restoreHolder(holder);

		this.placingRoom = false;

		// setup runs once everything exists, so it can find things in other layers
		for (const lyr of layers) {
			for (const obj of lyr.lsprites.slice()) {
				if (typeof obj.init === "function") obj.init();
			}
		}

		for (const lyr of layers) {
			if (lyr._idisabled) this.layerSetEnabled(lyr, 0);
		}

		// Masks join the layers they name. A starred name would fail in the original and is skipped here.
		for (const mobj of maskList) {
			for (const lname of mobj.layer_list) {
				const lyr = this.findLayer(lname);
				if (lyr !== undefined && !Array.isArray(lyr)) lyr.mask_list.push(mobj);
			}
		}

		// Layers regrouped by area: in each area, the layers before its sorted layer, the sorted one,
		// then the ones after. Only one layer per area should sort. Layers in no area that come before
		// the first layer in an area stay first, under everything, so they can be global layers
		// underneath. Layers in no area after that go last, on top, in their file order, including
		// any left between areas.
		if (Object.keys(rm.layer_groups).length > 0) {
			const sorted = [];
			// the end of each band: layers in no area before the first area, layers before each
			// area's sorted layer, the sorted layers, and layers after each area's sorted layer
			const sti = [0, 0, 0, 0];
			let seenArea = false;
			for (const lyr of layers) {
				// Guess: a layer naming an area the room lacks is kept with the layers in no area.
				const inArea = lyr.group !== undefined && rm.layer_groups[lyr.group] !== undefined;
				if (lyr.group !== undefined) {
					lyr.lgroup = rm.layer_groups[lyr.group];
				}
				if (inArea) {
					seenArea = true;
					const lgroup = lyr.lgroup;
					if (!lgroup.foundz) {
						if (lyr.zsort) {
							sorted.splice(sti[2], 0, lyr);
							sti[2]++;
							sti[3]++;
							lgroup.foundz = 1;
						} else {
							sorted.splice(sti[1], 0, lyr);
							sti[1]++;
							sti[2]++;
							sti[3]++;
						}
					} else {
						sorted.splice(sti[3], 0, lyr);
						sti[3]++;
					}
				} else if (!seenArea) {
					sorted.splice(sti[0], 0, lyr);
					sti[0]++;
					sti[1]++;
					sti[2]++;
					sti[3]++;
				} else {
					sorted.push(lyr);
				}
			}
			layers.length = 0;
			for (const lyr of sorted) layers.push(lyr);
		}

		// the system layers, shared by every room
		if (this.popupLayer === null) this.popupLayer = new Layer(POPUP_LAYER_NAME);
		layers.push(this.popupLayer);
		this.popupLayer.wd = rm.wd;
		this.popupLayer.ht = rm.ht;
		// Kept from the original, which notes the overlay layer does not handle scroll or zoom right.
		if (this.guiLayer === null) {
			this.guiLayer = new Layer(GUI_LAYER_NAME);
			this.guiLayer.wd = GUI_W;
			this.guiLayer.ht = GUI_H;
			this.guiLayer.offset0 = 1;
		}
		layers.push(this.guiLayer);
		if (this.etcLayer === null) {
			this.etcLayer = new Layer(ETC_LAYER_NAME);
			this.etcLayer.wd = ETC_LAYER_SIZE;
			this.etcLayer.ht = ETC_LAYER_SIZE;
		}

		// cleared first, so a room built again from a file that dropped it does not keep the old set
		rm.shaders = undefined;
		if (typeof smap.room_init === "string") {
			const ri = this.parseHandWritten(smap.room_init, rm.name);
			if (ri) Object.assign(rm, ri);
		}
		rm.setup();
	}

	// Leaves the current room switched off where the player was, and enters another by number or
	// name, building it the first time. A room's own enter script runs, the camera jumps.
	switchRoom(rmi) {
		console.log("room switch: " + rmi);
		Sound.roomChanged();
		if (typeof rmi === "string") rmi = this.roombyname[rmi];
		if (this.curroom) {
			this.shaders.onRoomLeave();
			this.curroom.lastlyr = this.guy.mylayer;
			this.curroom.lastx = this.guy.x;
			this.curroom.lasty = this.guy.y;
			this.takeCarryOver();
			this.roomSetEnabled(this.curroom, 0);
		}
		this.cur_areas_inview.length = 0;

		// a room whose file the editor saved since it was built is built again from that file
		if (this.rooms[rmi].textNewer) this.dropRoom(this.rooms[rmi]);
		this.curroomi = rmi;
		this.curroom = this.rooms[rmi];
		if (this.curroom.layers === null) {
			this.loadRoom(rmi);
			if (this.curroom.layers === null) return;
			// switching on again fires triggers
			this.roomSetEnabled(this.curroom, 1);
		} else {
			rebuildCollisionGrid(this);
			this.setCharAsGuy(this.curroom.mainchar);
			this.roomSetEnabled(this.curroom, 1);
			this.reviveGuy();
		}

		// the room's remembered shader set or its own setup takes over on every entry
		this.shaders.onRoomEnter(this.curroom);

		this.weather.set_weather(WEATHER_NONE);
		this.spotOn = false;
		if (this.curroom.enter_script !== undefined) game.runScript(this.curroom.enter_script, this, undefined, undefined, undefined, this);
		this.cam.fastjump = 1;
	}

	// Lifts everything marked to come along with the player out of the room being left, remembering
	// each one's offset from the player. The player itself moves rooms by its own rule: the room's
	// main character, taken over by name, so it is never in this list.
	takeCarryOver() {
		for (const lyr of this.curroom.layers) {
			for (const obj of lyr.lsprites.slice()) {
				if (!(obj instanceof oBaseObject) || !obj.persistent || obj === this.guy) continue;
				this.layerRemove(lyr, obj);
				obj.mylayer = null;
				obj.carryx = obj.x - this.guy.x;
				obj.carryy = obj.y - this.guy.y;
				this.carryOver.push(obj);
			}
		}
	}

	// Puts what came along into the player's layer in the new room, at the same offsets from them.
	placeCarryOver() {
		for (const obj of this.carryOver) {
			obj.x = this.guy.x + obj.carryx;
			obj.y = this.guy.y + obj.carryy;
			this.layerInsert(this.guy.mylayer, obj);
		}
		this.carryOver.length = 0;
	}

	// A room change asked for during a frame happens at the start of the next.
	gotoRoom(toroom, leaveat, enterat, offsettoento, syncCam) {
		this.goto_room = [toroom, leaveat, enterat, offsettoento, syncCam];
	}

	// The actor jumps to an object in the same room, by default keeping their offset from the one
	// they came from, as from one door to another, with an optional extra shift in pixels. The
	// camera can keep its offset from the actor, or from whoever it last followed, so the view
	// does not jump.
	gotoObj(actor, from, to, keepOffset, syncCam, ox, oy) {
		const cam = this.cam;
		const camofx = cam.x - actor.x;
		const camofy = cam.y - actor.y;
		const eox = actor.x - from.x;
		const eoy = actor.y - from.y;

		actor.x = to.x;
		actor.y = to.y;
		actor.rx = 0;
		actor.ry = 0;
		if (keepOffset) {
			actor.x += eox;
			actor.y += eoy;
		}
		if (ox) actor.x += ox;
		if (oy) actor.y += oy;

		// arriving overlapping a trigger counts as already in it, so it does not bounce back
		if (to.inTrigger !== undefined
			&& actor.bbox_left < to.bbox_right && actor.bbox_right > to.bbox_left
			&& actor.bbox_top < to.bbox_bottom && actor.bbox_bottom > to.bbox_top) {
			to.inTrigger = 1;
			to.triggered = 1;
		}

		if (syncCam) {
			if (syncCam === 2) {
				cam.setTo(actor.x + cam.lastfolofx, actor.y + cam.lastfolofy);
			} else {
				cam.setTo(actor.x + camofx, actor.y + camofy);
			}
		}
	}

	// Into another room at a named object, or back where we left it, in the same layer as that
	// object, keeping our offset from the door we left by when asked, then the camera on us, or with
	// the camera kept at its offset from us when syncing is asked for, so the view does not jump.
	gotoRoomGo(toroom, leaveat, enterat, offsettoento, syncCam) {
		let guy = this.guy;
		if (offsettoento === undefined) offsettoento = 0;

		let curcamofx = 0;
		let curcamofy = 0;
		if (syncCam) {
			curcamofx = this.cam.x - guy.x;
			curcamofy = this.cam.y - guy.y;
		}
		let eox = 0;
		let eoy = 0;
		if (offsettoento) {
			eox = guy.x - leaveat.x;
			eoy = guy.y - leaveat.y;
		}

		this.switchRoom(toroom);
		guy = this.guy;
		guy.active = true;

		let enterato;
		if (enterat === "last_spot" && this.curroom.lastlyr !== undefined) {
			enterato = { mylayer: this.curroom.lastlyr, x: this.curroom.lastx, y: this.curroom.lasty };
		} else {
			enterato = this.allObjects[enterat];
		}

		if (enterato) {
			this.moveObjToLayer(guy, enterato.mylayer.name, undefined);
			// coming in standing in a trigger counts as already in it
			if (enterato.inTrigger !== undefined) {
				enterato.inTrigger = 1;
				enterato.triggered = 1;
				enterato.whotriggered = guy;
			}
			guy.x = enterato.x;
			guy.y = enterato.y;
			if (offsettoento) {
				guy.x += eox;
				guy.y += eoy;
			}
		}

		this.placeCarryOver();
		this.findAndGotoAreaAtGuy();
		// what they hold goes with them into the area they ended in
		guy.inv.gather();

		if (syncCam === 1) {
			this.cam.setTo(guy.x + curcamofx, guy.y + curcamofy);
		} else if (syncCam === 2) {
			this.cam.setTo(guy.x + this.cam.lastfolofx, guy.y + this.cam.lastfolofy);
		} else {
			// entering the room already marked the jump that centres the camera on us
			this.cam.fastjump = 1;
		}
	}

	// ------------------------------------------------------------ the frame

	// One fixed step: the controller reads input first, then a waiting room change, then while play
	// is not paused any screen over play, the room's own update, every object's update, every
	// after update, the animation of every shown object, the weather and the camera, and last the
	// sound, which holds still by itself while paused. Every object updates before any settles in its after update, so
	// an after update sees where everyone ended up: carried things following their carrier, riders
	// and followers.
	// The camera goes last so it frames where everything settled, and the sound after it, so what is
	// heard follows what is seen. A timer that runs out goes just
	// before its object's update.
	step() {
		Input.pollPad();
		// the controller is read ahead of everyone so characters see this frame's buttons
		this.controller.poll();
		this.uiController.poll();

		if (this.goto_room !== null) {
			const g = this.goto_room;
			this.goto_room = null;
			this.gotoRoomGo(g[0], g[1], g[2], g[3], g[4]);
		}

		Debug.lines.length = 0;

		if (!this.simPaused) {
			this.frames++;
			this.updateSpotlight();
			// a screen over play goes first, so everyone this update sees what it changed
			Screens.update();
			if (this.curroom !== null) this.curroom.update();
			// a copy, so objects made or destroyed during the step do not upset the walk
			const live = this.instances.slice();
			for (const o of live) {
				if (!o.active || o.destroyed) continue;
				if (o.timers !== null) o.countDownTimers();
				if (o.destroyed) continue;
				// every mover remembers where it started the frame, so anything riding it can copy its move
				if (o.lastx !== undefined) {
					o.lastx = o.x;
					o.lasty = o.y;
				}
				o.update();
			}
			for (const o of live) {
				if (!o.active || o.destroyed || o.afterUpdate === undefined) continue;
				o.afterUpdate();
			}
			// Animation goes after everyone has settled on a picture. Only what would draw moves on:
			// active means its room and layer are on, and hidden ones hold their frame.
			for (const o of live) {
				if (!o.active || o.destroyed || !o.visible) continue;
				Draw.animate(o, 1);
			}
			this.weather.update();
			this.cam.update();
		}
		Sound.update();

		Input.endFrame();
	}

	draw() {
		Draw.frame(this);
	}

	// ------------------------------------------------------------ spotlight

	// While the spotlight is on, its circle eases toward its target radius, closing a share of the
	// way each update and landing on it once less than a pixel is left.
	updateSpotlight() {
		if (!this.spotOn) return;
		const sld = this.tspotlightRad - this.spotlightRad;
		this.spotlightRad += Math.abs(sld) < SPOTLIGHT_SNAP_DIST ? sld : sld * this.spotlightChRat;
	}

	// Turns the spotlight on as a circle easing to a radius over a number of updates, starting from
	// wherever its radius is now. Any other shape turns it off.
	setSpotlight(shape, radius, frames) {
		if (shape === "circle") {
			this.spotOn = true;
			this.tspotlightRad = radius;
			this.spotlightChRat = calcDecayRate(frames);
		} else {
			this.spotOn = false;
		}
	}

	// A pop up message above someone, or at a room spot when who is 0, by default a little above
	// the top of their sprite. Text that is a list shows one after another. The options can set its
	// fade start and time, float speeds, backing and its color, text color, fade, and quick print,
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

		const msg = this.createObject(oPuMsg, cfg, this.popupLayer);
		if (o.quick_print) msg.endTexting();
		return msg;
	}

	// Shown above the sayer for a while and fading, not waited on. The same values whether the box
	// is drawn or not. When the box is off, the words sit a little lower so they line up where the
	// box would have begun. A value left out uses the usual fade and no drift. Kept from the
	// original: a sayer that cannot be found means nothing is said.
	say(who, text, offx, offy, fadeStart, driftY, driftX, withBox) {
		const msg = this.popMessage(who, text, offx, offy, {
			fadestart: fadeStart !== undefined ? fadeStart : SAY_FADE_START, fadetime: SAY_FADE_TIME,
			floatspdx: driftX !== undefined ? driftX : 0, floatspdy: driftY !== undefined ? driftY : 0,
			drawbg: withBox
		});
		if (msg !== undefined && !withBox) msg.y += SAY_NO_BOX_LOWER;
		return msg;
	}

	// Shown until a button moves it on, with the player's controls off meanwhile. Picked choices
	// run as part of the script it belongs to, which is told when it is done. Offsets left out use
	// the usual spot above the sayer. Gives back the message, or nothing when nothing was said.
	sayWait(who, text, offx, offy, choices, script, onDone) {
		const msg = this.popMessage(who, text, offx, offy, { fadetime: 0, drawbg: true });
		if (msg === undefined) return undefined;
		msg.conwasoff = this.controller.conOff;
		this.controller.conOff = true;
		if (Array.isArray(choices)) msg.choice_list = choices;
		msg.call_script = script;
		msg.onDone = onDone;
		return msg;
	}

	// big text over the camera's spot, all at once
	sayScreen(text) {
		const msg = this.popMessage(this.cam, text, 0, SAY_SCREEN_OFFY, {
			fadestart: SAY_SCREEN_FADE_START, fadetime: SAY_SCREEN_FADE_TIME,
			drawbg: false, bgcolor: SAY_SCREEN_BG_COLOR, quick_print: true
		});
		if (msg !== undefined) msg.font = SAY_SCREEN_FONT;
		return msg;
	}

	// The nearest switched on object of a kind to a spot, centre to centre, leaving one out.
	nearestInstance(cls, x, y, exclude) {
		let obj;
		let best = Infinity;
		for (const o of this.instances) {
			if (!(o instanceof cls) || !o.active || o === exclude) continue;
			const d = pointDistance(x, y, o.x, o.y);
			if (d < best) {
				best = d;
				obj = o;
			}
		}
		return obj;
	}

	// How far a spot is, edge to edge, from the nearest switched on object of a kind, or from one
	// object. Nothing there, or no object, is infinitely far.
	distanceToObj(clsOrObj, x, y) {
		const isCls = typeof clsOrObj === "function";
		let dist = Infinity;
		for (const o of isCls ? this.instances : [clsOrObj]) {
			if (!o || (isCls && (!(o instanceof clsOrObj) || !o.active))) continue;
			const dx = Math.max(o.bbox_left - x, 0, x - o.bbox_right);
			const dy = Math.max(o.bbox_top - y, 0, y - o.bbox_bottom);
			dist = Math.min(dist, Math.sqrt(dx * dx + dy * dy));
		}
		return dist;
	}

	// a value of an object eased to a new one over a number of updates, in the object's own layer
	fadeObj(obj, prop, val, time) {
		this.createObject(oFader, { obj: obj, obj_var: prop, final_val: val, time: time },
			obj.mylayer ? obj.mylayer : undefined);
	}

	// one update for an object, even one switched off
	stepObj(obj) {
		obj.update();
		if (obj.afterUpdate !== undefined) obj.afterUpdate();
	}

	// Starts a script running for someone, the actor, and takes its first step now. A script or a
	// skip script given by name is looked up in the world's script file. The caller is whoever
	// started it, usually a trigger, and is what the script means by itself. When done is given,
	// it is called once the script finishes. Gives back the runner.
	runScript(script, who, skippable, skipScript, done, caller) {
		if (typeof script === "string") {
			if (this.script_defs[script] === undefined) {
				Debug.todo("script not in the world's script file: " + script);
				return undefined;
			}
			script = this.script_defs[script];
		}
		if (!Array.isArray(script)) return undefined;
		if (typeof skipScript === "string") skipScript = this.script_defs[skipScript];
		// a single action stands for a script of one
		if (script.length > 0 && !Array.isArray(script[0])) script = [script];

		// kept in the system layer no room switches off, so it carries on through a room change
		const runner = this.createObject(oScripty, {
			x: caller && typeof caller.x === "number" ? caller.x : 0,
			y: caller && typeof caller.y === "number" ? caller.y : 0,
			trigger: caller !== undefined ? caller : null,
			script: script,
			actor: this.lookupInst(who, caller) || null,
			skippable: !!skippable,
			skipScript: Array.isArray(skipScript) ? skipScript : null,
			onDone: done !== undefined ? done : null
		}, this.etcLayer !== null ? this.etcLayer : undefined);
		runner.update();
		return runner;
	}
}

// the engine's reading of a hex number, ignoring anything that is not a hex digit
function hexToDec(hex) {
	let result = 0;
	for (const c of String(hex).toUpperCase()) {
		const d = "0123456789ABCDEF".indexOf(c);
		if (d >= 0) result = result * 16 + d;
	}
	return result;
}

const game = new World();
