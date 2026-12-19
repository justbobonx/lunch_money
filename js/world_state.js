// The world save: everything about play that lasts beyond a room being built. It is kept in one
// store that is read from the browser's saved game, brought up to date from the live world before
// a room is torn down, before another is built and whenever the game is saved, and laid back onto
// objects as their room is built.
// What the store holds:
// - the game state and the object state scripts keep, which are the world's own and never cleared
//   with a room;
// - the saved fields of room objects, kept by object name, only for fields that differ from where
//   the object started, so the room file still decides everything else;
// - persistent items that are not held: where they were left (room, layer and spot), or that they
//   are used up;
// - every inventory: the player's, with the player's status, and each room object that holds
//   things, such as a locker, in the order the items are in, with the item in hand;
// - the last made object number, so names made up in play are never handed out twice.
// An object's name is its unique id across the whole world, so everything is found by name.
// A held item always stays with whoever holds it, whatever its tier. When nobody holds an item, a
// respawn one goes back to its spot in its room, a persistent one stays where it was left, and a
// disposable one is not kept.
// A class lists the fields it saves in a static list called saveFields.

// the deepest a saved value may nest, past which it is left out
const WS_COPY_DEPTH = 6;
// settings that are never kept with an item's made-with settings, since they are saved on their own
const WS_CFG_LEFT_OUT = ["x", "y", "name"];
// the place in an inventory of the item in hand when there is none
const WS_NONE_HELD = -1;

// A copy of a value made only of plain data, or nothing when it has something else in it. Things
// that are not plain, such as other objects or functions, are left out of what is kept.
function wsPlainCopy(v, depth) {
	if (v === null || typeof v === "string" || typeof v === "boolean") return v;
	if (typeof v === "number") return isFinite(v) ? v : undefined;
	if (typeof v !== "object" || depth >= WS_COPY_DEPTH) return undefined;
	if (Array.isArray(v)) {
		const list = [];
		for (const e of v) {
			const c = wsPlainCopy(e, depth + 1);
			if (c === undefined) return undefined;
			list.push(c);
		}
		return list;
	}
	if (Object.getPrototypeOf(v) !== Object.prototype) return undefined;
	const map = {};
	for (const k of Object.keys(v)) {
		const c = wsPlainCopy(v[k], depth + 1);
		if (c !== undefined) map[k] = c;
	}
	return map;
}

function wsIsRecord(v) {
	return v !== null && typeof v === "object" && !Array.isArray(v);
}

// a store with nothing in it
function wsBlankData() {
	return {
		objects: {},
		looseItems: {},
		inventories: {},
		player: { items: [], held: WS_NONE_HELD, last: WS_NONE_HELD, status: null },
		roomShaders: {},
		uid: 0
	};
}

const WorldState = {
	data: wsBlankData(),

	// ------------------------------------------------------------ the saved game

	// Starts the store from a saved game, or empty when there is none. The scripts' state is read
	// into the world, where scripts look for it. A part of the save that does not read right is
	// left out.
	load(sv) {
		const d = wsBlankData();
		this.data = d;
		game.gameState = {};
		game.objState = {};
		if (sv === null) return;
		if (wsIsRecord(sv.gameState)) game.gameState = sv.gameState;
		if (wsIsRecord(sv.instState)) game.objState = sv.instState;
		if (wsIsRecord(sv.objects)) d.objects = sv.objects;
		if (wsIsRecord(sv.looseItems)) d.looseItems = sv.looseItems;
		if (wsIsRecord(sv.inventories)) {
			for (const name of Object.keys(sv.inventories)) {
				if (wsIsRecord(sv.inventories[name]) && Array.isArray(sv.inventories[name].items)) d.inventories[name] = sv.inventories[name];
			}
		}
		if (wsIsRecord(sv.player) && Array.isArray(sv.player.items)) d.player = sv.player;
		if (wsIsRecord(sv.roomShaders)) {
			for (const name of Object.keys(sv.roomShaders)) {
				const rec = sv.roomShaders[name];
				if (wsIsRecord(rec) && typeof rec.remember === "boolean" && wsIsRecord(rec.settings)) d.roomShaders[name] = rec;
			}
		}
		if (typeof sv.uid === "number") d.uid = sv.uid;
	},

	// Brings the store up to date and adds it to a save being written.
	saveInto(sv) {
		this.capture();
		const d = this.data;
		sv.gameState = game.gameState;
		sv.instState = game.objState;
		sv.objects = d.objects;
		sv.looseItems = d.looseItems;
		sv.inventories = d.inventories;
		sv.player = d.player;
		sv.roomShaders = d.roomShaders;
		sv.uid = d.uid;
	},

	// Clears the parts asked for: the loose items, the inventories, and the states. A part not
	// asked for stays as the store has it. The store should be brought up to date first.
	clear(parts) {
		const d = this.data;
		if (parts.loose) d.looseItems = {};
		if (parts.inventories) {
			d.inventories = {};
			d.player.items = [];
			d.player.held = WS_NONE_HELD;
			d.player.last = WS_NONE_HELD;
		}
		if (parts.states) {
			game.gameState = {};
			game.objState = {};
			d.objects = {};
			d.roomShaders = {};
			d.player.status = null;
		}
	},

	// ------------------------------------------------------------ watching objects

	// Remembers the values of an object's saved fields as it starts, once its settings are laid on,
	// so only what changes after is kept.
	noteBase(obj) {
		const fields = obj.constructor.saveFields;
		if (fields === undefined) return;
		obj.saveBase = {};
		for (const f of fields) obj.saveBase[f] = wsPlainCopy(obj[f], 0);
	},

	// A persistent object used up during play is remembered as gone. Nothing is remembered while
	// the world is being taken apart, when everything is destroyed alike.
	noteDestroyed(obj) {
		if (obj.destroyed || game.tearingDown || obj.persist !== PERSIST_PERSISTENT || !this.hasName(obj)) return;
		this.data.looseItems[obj.name] = { destroyed: true };
		delete this.data.objects[obj.name];
	},

	hasName(obj) {
		return obj.name !== undefined && obj.name !== 0;
	},

	// The saved fields of an object that differ from where it started
	changedFields(obj) {
		const out = {};
		if (obj.saveBase === undefined) return out;
		for (const f of Object.keys(obj.saveBase)) {
			const now = wsPlainCopy(obj[f], 0);
			if (now !== undefined && JSON.stringify(now) !== JSON.stringify(obj.saveBase[f])) out[f] = now;
		}
		return out;
	},

	// ------------------------------------------------------------ taking the world's state

	// Remembered shader settings for a room, saved with the room so returning or reloading restores them.
	getRoomShader(roomName) {
		return this.data.roomShaders[roomName];
	},

	setRoomShader(roomName, settings) {
		const copy = wsPlainCopy(settings, 0);
		if (copy === undefined) return;
		this.data.roomShaders[roomName] = { remember: true, settings: copy };
	},

	clearRoomShader(roomName) {
		delete this.data.roomShaders[roomName];
	},

	// Brings the store up to date from every object alive in the world, in every room built so far.
	// What is not alive, such as the rooms not built yet, is left as the store has it.
	capture() {
		const d = this.data;
		d.uid = Math.max(d.uid, game.curuid);
		if (game.shaders !== undefined) game.shaders.captureCurrentRoom();

		// the names of items held right now, in the player's inventory and every holder's
		const liveHeld = new Set();
		const noteHeld = (rec) => {
			for (const item of rec.items) {
				if (item.name !== undefined) liveHeld.add(item.name);
			}
			return rec;
		};
		if (game.guy !== null) {
			d.player = noteHeld(this.inventoryRecord(game.guy.inv));
			const status = wsPlainCopy(game.guy.status, 0);
			d.player.status = status !== undefined ? status : null;
		}
		for (const o of game.instances) {
			if (this.isHolder(o)) d.inventories[o.name] = noteHeld(this.inventoryRecord(o.inv));
		}

		// persistent items that are not held, with where they are
		const roomOf = this.roomsByLayer();
		const fresh = {};
		for (const o of game.instances) {
			if (o.persist !== PERSIST_PERSISTENT || !this.hasName(o) || o instanceof oChar || liveHeld.has(o.name)) continue;
			const room = roomOf.get(o.mylayer);
			if (room === undefined) continue;
			fresh[o.name] = this.looseRecord(o, room);
		}
		// one alive that is no longer loose, picked up or changed to another tier, is forgotten
		for (const name of Object.keys(d.looseItems)) {
			if (d.looseItems[name].destroyed || fresh[name] !== undefined) continue;
			if (liveHeld.has(name) || game.allObjects[name] !== undefined) delete d.looseItems[name];
		}
		Object.assign(d.looseItems, fresh);

		// the saved fields of room objects, unless a held or loose item keeps them with itself
		for (const o of game.instances) {
			if (o.homeRoom === undefined || o.saveBase === undefined) continue;
			const tracked = liveHeld.has(o.name) || fresh[o.name] !== undefined;
			const changed = tracked ? {} : this.changedFields(o);
			if (Object.keys(changed).length > 0) d.objects[o.name] = changed;
			else delete d.objects[o.name];
		}
	},

	// whether an object is a room object that holds things in an inventory of its own; the player
	// characters are kept apart, since the player changes characters with the inventory
	isHolder(obj) {
		return obj.homeRoom !== undefined && obj.inv instanceof Inventory && !(obj instanceof oChar);
	},

	// each built room's layers by layer, leaving out the layers every room shares
	roomsByLayer() {
		const shared = [game.popupLayer, game.guiLayer, game.etcLayer];
		const map = new Map();
		for (const rm of game.rooms) {
			if (rm.layers === null) continue;
			for (const lyr of rm.layers) {
				if (!shared.includes(lyr)) map.set(lyr, rm.name);
			}
		}
		return map;
	},

	// What is kept of one item: its kind, its name, the settings it was made with, its place in
	// the inventory, its tier when not the usual one, and the saved fields that changed.
	itemRecord(item) {
		const rec = { cls: item.constructor.name, pos: item._inv_pos };
		if (this.hasName(item)) rec.name = item.name;
		const cfg = this.madeWith(item);
		if (Object.keys(cfg).length > 0) rec.cfg = cfg;
		if (item.persist !== PERSIST_RESPAWN) rec.persist = item.persist;
		const f = this.changedFields(item);
		if (Object.keys(f).length > 0) rec.f = f;
		return rec;
	},

	// the plain settings an object was made with, without its spot and name
	madeWith(obj) {
		const cfg = {};
		if (!wsIsRecord(obj.startCfg)) return cfg;
		for (const k of Object.keys(obj.startCfg)) {
			if (WS_CFG_LEFT_OUT.includes(k)) continue;
			const c = wsPlainCopy(obj.startCfg[k], 0);
			if (c !== undefined) cfg[k] = c;
		}
		return cfg;
	},

	inventoryRecord(inv) {
		return {
			items: inv.inv_list.map((item) => this.itemRecord(item)),
			held: inv.cur_held_i,
			last: inv.last_held_i
		};
	},

	// where a persistent item that nobody holds was left
	looseRecord(obj, room) {
		const rec = { cls: obj.constructor.name, room: room, layer: obj.mylayer.name, x: obj.x, y: obj.y };
		const cfg = this.madeWith(obj);
		if (Object.keys(cfg).length > 0) rec.cfg = cfg;
		const f = this.changedFields(obj);
		if (Object.keys(f).length > 0) rec.f = f;
		return rec;
	},

	// ------------------------------------------------------------ laying the state back

	// The names of everything held in any saved inventory
	heldNames() {
		const names = new Set();
		const add = (rec) => {
			for (const item of rec.items) {
				if (item.name !== undefined) names.add(item.name);
			}
		};
		add(this.data.player);
		for (const name of Object.keys(this.data.inventories)) add(this.data.inventories[name]);
		return names;
	},

	// What a room file's object does as its room is built, given the names held: "absent" when it
	// is held, used up, or left in another room, so the room does not make it; the record of where
	// it was left when it was left in this room; nothing when it is made as the file says.
	placement(held, name, roomName) {
		if (held.has(name)) return "absent";
		const loose = this.data.looseItems[name];
		if (loose === undefined) return undefined;
		if (loose.destroyed || loose.room !== roomName) return "absent";
		return loose;
	},

	// Lays the saved state on an object a room file just made and set up, before its own setup runs:
	// its saved fields, and when it was left elsewhere in its room, that spot, its layer to follow
	// once the room has all its layers. The room it is placed by is kept on it.
	applyPlaced(obj, roomName, loose, moves) {
		if (!(obj instanceof oBaseObject)) return;
		obj.homeRoom = roomName;
		if (this.data.objects[obj.name] !== undefined) Object.assign(obj, this.data.objects[obj.name]);
		if (loose === undefined) return;
		Object.assign(obj, loose.f);
		obj.x = loose.x;
		obj.y = loose.y;
		moves.push({ obj: obj, layer: loose.layer });
	},

	// Makes what was left in a room that its file does not place itself, such as an item dropped
	// there from another room, each at its spot in its layer. The names the file placed are given.
	spawnLoose(roomName, layers, placed) {
		for (const name of Object.keys(this.data.looseItems)) {
			const rec = this.data.looseItems[name];
			if (rec.destroyed || rec.room !== roomName || placed.has(name)) continue;
			const cls = objectType(rec.cls);
			const lyr = layers.find((l) => l.name === rec.layer);
			if (cls === undefined || lyr === undefined) {
				console.log("an item left in room " + roomName + " could not be put back: " + name);
				continue;
			}
			const cfg = Object.assign({}, rec.cfg, { name: name, x: rec.x, y: rec.y });
			const saved = Object.assign({}, rec.f, { persist: PERSIST_PERSISTENT });
			game.createObject(cls, cfg, lyr, undefined, saved);
		}
	},

	// Puts back what a room object that holds things held, when something was saved of it, then
	// lets it know. One with nothing saved is left to stock itself.
	restoreHolder(obj) {
		const rec = this.data.inventories[obj.name];
		if (rec === undefined) return;
		this.restoreItems(obj.inv, rec);
		if (typeof obj.inventoryRestored === "function") obj.inventoryRestored();
	},

	// Puts the player's saved status and inventory on the player character
	restorePlayer(guy) {
		const rec = this.data.player;
		if (rec.status !== null) guy.status = rec.status;
		this.restoreItems(guy.inv, rec);
	},

	// Makes each saved item, with its saved fields laid on before its own setup, and puts it into
	// the inventory in its place, then takes the one that was in hand out. While a room is being
	// placed the items in a layer are set up with the room's own pass, and the ones kept out of
	// play are set up here.
	restoreItems(inv, rec) {
		for (const itemRec of rec.items) {
			const cls = objectType(itemRec.cls);
			if (cls === undefined) {
				console.log("a saved item is of a kind that is not known: " + itemRec.cls);
				continue;
			}
			const cfg = Object.assign({}, itemRec.cfg);
			if (itemRec.name !== undefined) cfg.name = itemRec.name;
			const saved = Object.assign({}, itemRec.f);
			if (itemRec.persist !== undefined) saved.persist = itemRec.persist;
			const item = game.createObject(cls, cfg, undefined, undefined, saved);
			if (inv.pickup(item, itemRec.pos, true) === undefined) {
				console.log("a saved item would not go back in its inventory: " + itemRec.cls);
				game.forgetObject(item);
				continue;
			}
			if (game.placingRoom && item.mylayer === null) item.init();
		}
		inv.last_held_i = rec.last < inv.inv_list.length ? rec.last : WS_NONE_HELD;
		const item = inv.inv_list[rec.held];
		if (!inv.stows && item !== undefined && !(item instanceof oInvNone)) {
			inv.cur_held_i = rec.held;
			inv.owner.carrying = item;
			game.moveObjToLayer(item, inv.owner.mylayer);
		}
	}
};
