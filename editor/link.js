// The editor's side of the link to player tabs, over the channel the player opens. On starting it
// asks who is there, then keeps a list of the player tabs from what they tell: their name, the
// room they are in, and whether this editor switched them on. Every tab starts switched off, except
// the one this editor opened itself, and the switches last only while the editor is open; nothing
// of them goes in the room or world files. After each save the switched on tabs are told which room
// was saved, and the tab this editor opened is given control shift P's drop with it. A browser
// without the channel just never lists any player.

const EdLink = {
	channel: null,
	// the player tabs in the order they were first heard from: name, room, switched on or not
	players: [],
	// the player tab this editor opened with control P, its window and name, kept until the editor
	// reloads; it is switched on whenever it is heard from anew, a refresh of it too
	opened: null,
	// the room and unsaved state last told to Shader Lab, so a change is told once
	toldRoom: null,
	toldDirty: null,

	start() {
		// named so a player tab this editor opens can bring it back to the front
		window.name = LINK_EDITOR_WINDOW;
		if (typeof BroadcastChannel === "undefined") return;
		try {
			this.channel = new BroadcastChannel(LINK_CHANNEL_NAME);
		} catch (e) {
			return;
		}
		this.channel.onmessage = (e) => {
			const m = e.data;
			if (m === null || typeof m !== "object" || typeof m.name !== "string") return;
			if (m.kind === LINK_EDITOR_WHO) {
				this.tellState();
				return;
			}
			if (m.kind === LINK_SHADERS) {
				this.takeShaders(m);
				return;
			}
			const i = this.players.findIndex((p) => p.name === m.name);
			if (m.kind === LINK_BYE) {
				if (i >= 0) this.players.splice(i, 1);
			} else if (m.kind === LINK_HERE) {
				const room = typeof m.room === "string" ? m.room : "";
				if (i >= 0) this.players[i].room = room;
				else this.players.push({ name: m.name, room: room, on: this.opened !== null && m.name === this.opened.name });
			} else if (m.kind === LINK_JUMP) {
				if (this.opened !== null && m.name === this.opened.name && typeof m.room === "string" && isFinite(m.x) && isFinite(m.y)) {
					Editor.jumpTo(m.room, m.x, m.y);
				}
			}
		};
		this.channel.postMessage({ kind: LINK_WHO });
		this.tellState();
		const bye = () => this.channel.postMessage({ kind: LINK_EDITOR_BYE });
		window.addEventListener("pagehide", bye);
	},

	// Tells Shader Lab which room is open and whether it has unsaved changes or is still loading.
	tellState() {
		if (this.channel === null) return;
		const room = Editor.room;
		this.toldRoom = room !== null ? room.name : "";
		this.toldDirty = room === null || Editor.loading || EdEdit.dirty();
		this.channel.postMessage({ kind: LINK_EDITOR_HERE, room: this.toldRoom, dirty: this.toldDirty });
	},

	// Each frame: a change of room, unsaved state or loading is told.
	update() {
		const room = Editor.room;
		const name = room !== null ? room.name : "";
		const dirty = room === null || Editor.loading || EdEdit.dirty();
		if (name !== this.toldRoom || dirty !== this.toldDirty) this.tellState();
	},

	// Reads a setup block's text into its map, nothing for no block, or null when it can't be read.
	readBlock(text) {
		if (text === undefined) return {};
		const v = game.parseHandWritten(text, "setup block");
		return v !== null && typeof v === "object" && !Array.isArray(v) ? v : null;
	},

	// A setup block's map laid out as the room files lay blocks out: maps a key a line, lists of
	// plain values on one line, other lists an item a line.
	blockText(v, depth) {
		const ind = "\t".repeat(depth);
		if (Array.isArray(v)) {
			if (v.length === 0) return "[]";
			if (v.every((x) => x === null || typeof x !== "object")) return "[ " + v.map((x) => JSON.stringify(x)).join(", ") + " ]";
			return "[\n" + v.map((x) => ind + "\t" + this.blockText(x, depth + 1)).join(",\n") + "\n" + ind + "]";
		}
		if (v !== null && typeof v === "object") {
			const keys = Object.keys(v);
			if (keys.length === 0) return "{}";
			return "{\n" + keys.map((k) => ind + "\t" + JSON.stringify(k) + ": " + this.blockText(v[k], depth + 1)).join(",\n") + "\n" + ind + "}";
		}
		return JSON.stringify(v);
	},

	// Puts a shader setup into a setup block's map, or takes the shaders out when the setup has an
	// empty list. A layer's own switch beside its shaders goes, since the shaders carry theirs.
	putShaders(block, spec, layer) {
		if (layer) delete block.screen_on;
		if (spec === null) delete block.shaders;
		else block.shaders = spec;
	},

	// Shader Lab sent a room's shaders to save: only when that room is open here with no unsaved
	// changes. The final shaders go in the room's setup block and each layer's in its own, keeping
	// every other key there, then the room is saved and read again, and Shader Lab is told how it went.
	async takeShaders(m) {
		const reply = (ok, reason) => {
			if (this.channel !== null) this.channel.postMessage({ kind: LINK_SHADERS_ACK, room: m.room, ok: ok, reason: reason });
		};
		const room = Editor.room;
		if (room === null || room.name !== m.room) {
			reply(false, "wrong room");
			return;
		}
		if (Editor.loading || Editor.saving || EdEdit.dirty()) {
			reply(false, "editor not saved");
			return;
		}
		const sent = m.shaders;
		if (sent === null || typeof sent !== "object" || sent.layers === null || typeof sent.layers !== "object") {
			reply(false, "bad shaders");
			return;
		}
		const roomBlock = this.readBlock(room.room_init);
		const layerBlocks = room.layers.map((lyr) => (lyr.name.charAt(0) === "^" ? {} : this.readBlock(lyr.lyr_init)));
		if (roomBlock === null || layerBlocks.includes(null)) {
			reply(false, "setup block unreadable");
			return;
		}
		this.putShaders(roomBlock, sent.final !== undefined ? sent.final : null, false);
		room.room_init = Object.keys(roomBlock).length > 0 ? this.blockText(roomBlock, 0) : undefined;
		room.initFresh = room.room_init !== undefined;
		room.layers.forEach((lyr, i) => {
			if (lyr.name.charAt(0) === "^") return;
			const block = layerBlocks[i];
			this.putShaders(block, sent.layers[lyr.name] !== undefined ? sent.layers[lyr.name] : null, true);
			lyr.lyr_init = Object.keys(block).length > 0 ? this.blockText(block, 0) : undefined;
			lyr.initFresh = lyr.lyr_init !== undefined;
		});
		EdEdit.touch();
		const ok = await Editor.save();
		if (!ok) {
			reply(false, "save failed");
			return;
		}
		await Editor.openRoom(room.index, true);
		this.tellState();
		reply(true, "");
	},

	// Tells the switched on player tabs a room was saved, when any are, and gives a drop, when there
	// is one, to the tab this editor opened while it is open, switched on or not.
	saved(name, drop) {
		const names = this.players.filter((p) => p.on).map((p) => p.name);
		const to = drop !== undefined && this.opened !== null && !this.opened.win.closed
			? { name: this.opened.name, x: drop.x, y: drop.y, layer: drop.layer } : undefined;
		if (this.channel !== null && (names.length > 0 || to !== undefined)) this.channel.postMessage({ kind: LINK_SAVED, room: name, names: names, drop: to });
	},

	// Control P, once the room is saved: the player tab this editor opened comes to the front, already
	// told of the save when switched on and given the drop with it. With none open, a new tab opens
	// in the room with a name no listed tab has, and the drop when there is one.
	play(room, drop) {
		if (this.opened !== null && !this.opened.win.closed) {
			this.opened.win.focus();
			return;
		}
		const name = linkPickName(this.players.map((p) => p.name));
		const q = new URLSearchParams();
		q.set(LINK_ROOM_PARAM, room);
		q.set(LINK_NAME_PARAM, name);
		if (drop !== undefined) {
			q.set(LINK_X_PARAM, String(drop.x));
			q.set(LINK_Y_PARAM, String(drop.y));
			q.set(LINK_LAYER_PARAM, drop.layer);
		}
		const win = window.open("index.html?" + q.toString(), "_blank");
		this.opened = win !== null ? { win: win, name: name } : null;
		if (win !== null) win.focus();
	}
};
