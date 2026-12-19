// Standalone sprite editor for the loose source strips and descriptions. It opens the game folder
// through the shared folder helper, lets the artist pick any loose or unconfigured sprite image,
// edit its frame size, count, origin, collision mask, animation speed and pixels with live strip
// and frame previews, and saves the strip image and source file before updating the index and
// repacking packed groups.

// playback speed matches the game's step rate
const SE_GAME_FPS = 60;
// channel and page address parameter used to switch sprites from outside
const SE_CHANNEL_NAME = "lunch_money_sprite_editor";
const SE_SPRITE_PARAM = "sprite";

// folders inside the game folder
const SE_SRC_DIR = "sprites/src/";
const SE_INDEX_FILE = "sprites/src/index.json";

// starting values for an image that does not have a sprite file yet
const SE_DEFAULT_FRAMES = 1;
const SE_DEFAULT_OX = 0;
const SE_DEFAULT_OY = 0;
const SE_DEFAULT_IMAGE_SPEED = 1;

// vertical area heights remembered in the browser, with minimum and maximum bounds
const SE_HEIGHTS_KEY = "lunch_money_sprite_editor_heights";
const SE_HEIGHT_DEFAULT_TOP = 240;
const SE_HEIGHT_DEFAULT_STRIP = 110;
const SE_HEIGHT_DEFAULT_EDITOR = 400;
const SE_HEIGHT_MIN_TOP = 160;
const SE_HEIGHT_MIN_STRIP = 64;
const SE_HEIGHT_MIN_EDITOR = 240;
const SE_HEIGHT_MAX = 1200;
const SE_SCROLLBAR_PAD = 16;

// checker square size in sprite pixels, so the checker scales with the zoom
const SE_CHECKER_CELLS = 1;

// starting values offered when creating a sprite, and the characters allowed in sprite and group names
const SE_NEW_DEFAULT_W = 32;
const SE_NEW_DEFAULT_H = 32;
const SE_NEW_DEFAULT_FRAMES = 1;
const SE_NEW_GROUP_OPTION = "__new_group__";
const SE_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

// limits for resizing frames, and the anchor cell values across and down
const SE_RESIZE_MAX = 4096;
const SE_ANCHOR_START = 0;
const SE_ANCHOR_MIDDLE = 1;
const SE_ANCHOR_END = 2;

// how far the mouse must move on the strip before a press becomes a frame drag, and the drop line
const SE_FRAME_DRAG_PX = 6;
const SE_DROP_LINE_COLOR = "#ff66ff";
const SE_DROP_LINE_WIDTH = 3;
const SE_DRAG_FRAME_ALPHA = 0.45;

// small margin kept round the frame in the preview, in frame pixels, plus checkerboard square size
const SE_PREVIEW_PAD = 4;

// overlay colours, strictly six-digit hex
const SE_CHECKER_LIGHT = "#2a2a36";
const SE_CHECKER_DARK = "#1e1e28";
const SE_STRIP_GRID_COLOR = "#44ccff";
const SE_STRIP_ACTIVE_COLOR = "#ffff33";
const SE_STRIP_ERROR_COLOR = "#ff4444";
const SE_STRIP_HEIGHT_COLOR = "#ffaa44";
const SE_FRAME_BORDER_COLOR = "#666688";
const SE_MASK_COLOR = "#33ff77";
const SE_MASK_FILL_ALPHA = 0.22;
const SE_ORIGIN_COLOR = "#ffff33";
const SE_ORIGIN_HALO_COLOR = "#000000";
const SE_ORIGIN_ARM_PX = 8;
const SE_ORIGIN_HIT_PX = 8;
const SE_LINE_SNAP = 0.5;

// mask handle sizes and hit tolerances in canvas pixels
const SE_MASK_HANDLE_SIZE = 7;
const SE_MASK_HANDLE_HIT = 10;
const SE_MASK_EDGE_HIT = 5;
const SE_MASK_HANDLE_FILL = "#ffffff";
const SE_MASK_HANDLE_BORDER = "#000000";
const SE_MASK_MIN_SIZE = 1;

// playback modes, off by default
const SE_PLAY_STOP = "stop";
const SE_PLAY_LOOP = "loop";
const SE_PLAY_ONCE = "once";

// The speed is stored as frames per update. It can be shown that way or as its inverse, updates
// per frame, and the choice is remembered in the browser. A typed inverse is turned back and
// rounded to this many places, and shown to this many; a speed of nothing shows as nothing.
const SE_SPEED_PER_UPDATE = "frames_per_update";
const SE_SPEED_PER_FRAME = "updates_per_frame";
const SE_SPEED_UNIT_KEY = "lunch_money_sprite_editor_speed_unit";
const SE_SPEED_UNIT_TEXT = { frames_per_update: "frames/update", updates_per_frame: "updates/frame" };
const SE_SPEED_STORE_DECIMALS = 6;
const SE_SPEED_SHOW_DECIMALS = 3;

function seAsciiOrder(a, b) {
	if (a < b) return -1;
	if (a > b) return 1;
	return 0;
}

// The frame names from the text typed for them: comma separated, each trimmed, with the empty ones
// at the end dropped so a trailing comma leaves nothing behind.
function seParseFrameNames(text) {
	const names = String(text).split(",").map((n) => n.trim());
	while (names.length > 0 && names[names.length - 1] === "") names.pop();
	return names;
}

function seNumberOrNaN(text) {
	const trimmed = String(text).trim();
	if (trimmed === "") return NaN;
	return Number(trimmed);
}

function seIsTypingTarget(el) {
	if (!el) return false;
	const tag = el.tagName;
	return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

const SpriteEditor = {
	// discovered sprites, each with name, group, hasJson and optional index summary
	sprites: [],
	packedGroups: new Set(),
	current: null,
	image: null,
	stripCanvasBuf: null,
	stripCtx: null,
	stripWidth: 0,
	stripHeight: 0,

	// editable fields; the mask is stored from the frame's top left, as shown and saved, and may
	// reach outside the frame
	form: {
		w: 0,
		h: 0,
		frames: 1,
		ox: 0,
		oy: 0,
		playType: PLAY_LOOP,
		frameNames: "",
		// rect, circle or none; none keeps the numbers of the shape it came from, in the shape field
		maskKind: "rect",
		maskShape: "rect",
		maskRotates: false,
		maskX: 0,
		maskY: 0,
		maskW: 0,
		maskH: 0,
		maskR: 0,
		maskExtra: {},
		imageSpeed: SE_DEFAULT_IMAGE_SPEED
	},
	dirty: false,
	pngDirty: false,
	saving: false,
	asking: false,
	errors: {},

	// preview animation state: the playing frame number, direction and speed are the kind of thing
	// the game steps, so the same step runs here
	playMode: SE_PLAY_STOP,
	framePos: 0,
	playhead: { ifr: 0, spd: 1, animdir: 1 },
	lastTick: 0,
	// how the speed is shown
	speedUnit: SE_SPEED_PER_UPDATE,
	hoverPixel: null,
	draggingOrigin: false,
	maskDrag: null,
	showOverlay: true,

	// frame clipboard, kept across sprite switches, and the strip frame drag
	frameClipboard: null,
	stripPress: null,

	// resize dialog anchor
	resizeAnchor: { ax: SE_ANCHOR_START, ay: SE_ANCHOR_START },
	folderOpen: false,

	// auto-fitted whole-pixel zoom of the strip and the top frame preview
	stripZoom: 1,
	previewZoom: 1,

	// remembered heights of the three resizable areas and active vertical resize drag
	areaHeights: {
		top: SE_HEIGHT_DEFAULT_TOP,
		strip: SE_HEIGHT_DEFAULT_STRIP,
		editor: SE_HEIGHT_DEFAULT_EDITOR
	},
	resizeDrag: null,

	// pending sprite name asked by page address or channel before the folder opens
	wantedSprite: "",
	channel: null,
	el: {},

	start() {
		this.bindElements();
		this.loadAreaHeights();
		this.applyAreaHeights();
		SpritePaint.init(this);
		this.readAddressRequest();
		this.openChannel();
		this.bindEvents();
		this.gate();
		const tick = (now) => {
			this.frame(now);
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	},

	bindElements() {
		const byId = (id) => document.getElementById(id);
		this.el = {
			gate: byId("ed_gate"),
			gateMsg: byId("ed_gate_msg"),
			reopen: byId("ed_reopen"),
			pick: byId("ed_pick"),
			ask: byId("ed_ask"),
			askMsg: byId("ed_ask_msg"),
			askButtons: byId("ed_ask_buttons"),

			search: byId("se_search"),
			groupFilter: byId("se_group_filter"),
			picker: byId("se_picker"),
			newBtn: byId("se_new"),
			saveBtn: byId("se_save"),
			revertBtn: byId("se_revert"),
			status: byId("se_status"),

			areaTop: byId("se_area_top"),
			areaStrip: byId("se_area_strip"),
			areaEditor: byId("se_area_editor"),
			dragTop: byId("se_drag_top"),
			dragStrip: byId("se_drag_strip"),
			dragEditor: byId("se_drag_editor"),

			spriteName: byId("se_name"),
			newBadge: byId("se_new_badge"),
			spriteGroup: byId("se_group"),
			packBadge: byId("se_pack_badge"),
			stripInfo: byId("se_strip_info"),
			errorBanner: byId("se_error_banner"),

			fieldW: byId("se_w"),
			fieldH: byId("se_h"),
			fieldFrames: byId("se_frames"),
			fieldOx: byId("se_ox"),
			fieldOy: byId("se_oy"),
			fieldMaskKind: byId("se_mask_kind"),
			fieldMaskX: byId("se_mask_x"),
			fieldMaskY: byId("se_mask_y"),
			fieldMaskW: byId("se_mask_w"),
			fieldMaskH: byId("se_mask_h"),
			fieldMaskR: byId("se_mask_r"),
			fieldMaskRotates: byId("se_mask_rotates"),
			wrapMaskRotates: byId("se_wrap_mask_rotates"),
			wrapMaskRect: byId("se_wrap_mask_wh"),
			wrapMaskR: byId("se_wrap_mask_r"),
			fieldSpeed: byId("se_image_speed"),
			wrapSpeed: byId("se_wrap_speed"),
			speedUnit: byId("se_speed_unit"),
			fieldPlayType: byId("se_play_type"),
			fieldFrameNames: byId("se_frame_names"),

			stripScroll: byId("se_strip_scroll"),
			stripCanvas: byId("se_strip_canvas"),
			stripHint: byId("se_strip_hint"),

			previewStage: byId("se_preview_stage"),
			overlayToggle: byId("se_overlay_toggle"),
			resizeBtn: byId("se_resize"),
			frameBlank: byId("se_frame_blank"),
			frameDup: byId("se_frame_dup"),
			frameCopy: byId("se_frame_copy"),
			framePaste: byId("se_frame_paste"),
			frameDelete: byId("se_frame_delete"),
			newDialog: byId("se_new_dialog"),
			newGroup: byId("se_new_group"),
			newGroupWrap: byId("se_new_group_wrap"),
			newGroupName: byId("se_new_group_name"),
			newName: byId("se_new_name"),
			newW: byId("se_new_w"),
			newH: byId("se_new_h"),
			newFrames: byId("se_new_frames"),
			newError: byId("se_new_error"),
			newCancel: byId("se_new_cancel"),
			newCreate: byId("se_new_create"),
			resizeDialog: byId("se_resize_dialog"),
			resizeW: byId("se_resize_w"),
			resizeH: byId("se_resize_h"),
			resizeScale: byId("se_resize_scale"),
			resizeCropBox: byId("se_resize_crop_box"),
			resizeScaleBox: byId("se_resize_scale_box"),
			resizeAnchorBox: byId("se_resize_anchor"),
			resizeError: byId("se_resize_error"),
			resizeCancel: byId("se_resize_cancel"),
			resizeApply: byId("se_resize_apply"),
			previewCanvas: byId("se_preview_canvas"),
			btnLoop: byId("se_btn_loop"),
			btnOnce: byId("se_btn_once"),
			btnStop: byId("se_btn_stop"),
			btnPrev: byId("se_btn_prev"),
			btnNext: byId("se_btn_next"),
		};
	},

	// ---- vertical area resize bars

	loadAreaHeights() {
		try {
			const raw = localStorage.getItem(SE_HEIGHTS_KEY);
			if (!raw) return;
			const saved = JSON.parse(raw);
			if (!saved || typeof saved !== "object") return;
			const clamp = (v, min, def) => {
				const n = Number(v);
				if (!Number.isFinite(n)) return def;
				return Math.max(min, Math.min(SE_HEIGHT_MAX, Math.round(n)));
			};
			this.areaHeights.top = clamp(saved.top, SE_HEIGHT_MIN_TOP, SE_HEIGHT_DEFAULT_TOP);
			this.areaHeights.strip = clamp(saved.strip, SE_HEIGHT_MIN_STRIP, SE_HEIGHT_DEFAULT_STRIP);
			this.areaHeights.editor = clamp(saved.editor, SE_HEIGHT_MIN_EDITOR, SE_HEIGHT_DEFAULT_EDITOR);
		} catch (e) {}
	},

	saveAreaHeights() {
		try {
			localStorage.setItem(SE_HEIGHTS_KEY, JSON.stringify(this.areaHeights));
		} catch (e) {}
	},

	applyAreaHeights() {
		this.el.areaTop.style.height = this.areaHeights.top + "px";
		this.el.areaStrip.style.height = this.areaHeights.strip + "px";
		this.el.areaEditor.style.height = this.areaHeights.editor + "px";
	},

	bindResizeBars() {
		const bars = [
			{ el: this.el.dragTop, key: "top", min: SE_HEIGHT_MIN_TOP },
			{ el: this.el.dragStrip, key: "strip", min: SE_HEIGHT_MIN_STRIP },
			{ el: this.el.dragEditor, key: "editor", min: SE_HEIGHT_MIN_EDITOR }
		];
		for (const bar of bars) {
			bar.el.addEventListener("mousedown", (e) => {
				if (e.button !== 0) return;
				e.preventDefault();
				bar.el.classList.add("dragging");
				this.resizeDrag = {
					el: bar.el,
					key: bar.key,
					min: bar.min,
					startY: e.clientY,
					startHeight: this.areaHeights[bar.key]
				};
			});
		}
		window.addEventListener("mousemove", (e) => {
			if (!this.resizeDrag) return;
			const next = Math.max(
				this.resizeDrag.min,
				Math.min(SE_HEIGHT_MAX, Math.round(this.resizeDrag.startHeight + (e.clientY - this.resizeDrag.startY)))
			);
			if (next === this.areaHeights[this.resizeDrag.key]) return;
			this.areaHeights[this.resizeDrag.key] = next;
			this.applyAreaHeights();
			this.redrawForArea(this.resizeDrag.key);
		});
		window.addEventListener("mouseup", () => {
			if (!this.resizeDrag) return;
			this.resizeDrag.el.classList.remove("dragging");
			this.resizeDrag = null;
			this.saveAreaHeights();
		});
		window.addEventListener("resize", () => {
			this.drawPreview();
			this.drawStrip();
			SpritePaint.onLayoutChanged();
		});
	},

	redrawForArea(key) {
		if (key === "top") this.drawPreview();
		else if (key === "strip") this.drawStrip();
		else if (key === "editor") SpritePaint.onLayoutChanged();
	},

	readAddressRequest() {
		const params = new URLSearchParams(window.location.search || "");
		const asked = params.get(SE_SPRITE_PARAM);
		if (asked) this.wantedSprite = asked.trim();
	},

	openChannel() {
		if (typeof BroadcastChannel === "undefined") return;
		try {
			this.channel = new BroadcastChannel(SE_CHANNEL_NAME);
		} catch (e) {
			return;
		}
		this.channel.onmessage = (e) => {
			const msg = e.data;
			let name = "";
			if (typeof msg === "string") name = msg;
			else if (msg !== null && typeof msg === "object") {
				if (typeof msg.sprite === "string") name = msg.sprite;
				else if (typeof msg.name === "string") name = msg.name;
			}
			name = name.trim();
			if (!name) return;
			this.blurActiveField();
			if (EdFolder.handle === null || this.sprites.length === 0) {
				this.wantedSprite = name;
				return;
			}
			this.openByQuery(name);
		};
	},

	// Drops the keyboard from whatever field has it, so a held key does not type there.
	blurActiveField() {
		const el = document.activeElement;
		if (el && el !== document.body && el !== document.documentElement && typeof el.blur === "function") el.blur();
	},

	bindEvents() {
		this.bindResizeBars();

		this.el.search.addEventListener("input", () => this.rebuildPicker());
		this.el.groupFilter.addEventListener("change", () => this.rebuildPicker());
		this.el.picker.addEventListener("change", () => {
			const key = this.el.picker.value;
			const entry = this.sprites.find((s) => s.key === key);
			if (entry) this.requestOpenSprite(entry);
		});

		this.el.saveBtn.addEventListener("click", () => this.save());
		this.el.revertBtn.addEventListener("click", () => this.revert());
		this.bindNewSpriteDialog();
		this.bindResizeDialog();

		this.el.overlayToggle.addEventListener("change", () => {
			this.showOverlay = this.el.overlayToggle.checked;
			this.draggingOrigin = false;
			this.maskDrag = null;
			this.drawPreview();
		});

		this.el.frameBlank.addEventListener("click", () => this.insertFrame(false));
		this.el.frameDup.addEventListener("click", () => this.insertFrame(true));
		this.el.frameCopy.addEventListener("click", () => this.copyFrame());
		this.el.framePaste.addEventListener("click", () => this.pasteFrame());
		this.el.frameDelete.addEventListener("click", () => this.deleteFrame());

		this.el.fieldW.addEventListener("input", () => this.onWidthInput());
		this.el.fieldFrames.addEventListener("input", () => this.onFramesInput());

		const plainFields = [
			[this.el.fieldH, "h"],
			[this.el.fieldOx, "ox"],
			[this.el.fieldOy, "oy"],
			[this.el.fieldMaskX, "maskX"],
			[this.el.fieldMaskY, "maskY"],
			[this.el.fieldMaskW, "maskW"],
			[this.el.fieldMaskH, "maskH"],
			[this.el.fieldMaskR, "maskR"]
		];
		for (const [input, key] of plainFields) {
			input.addEventListener("input", () => {
				this.form[key] = seNumberOrNaN(input.value);
				this.markDirty();
				this.refreshDerivedAndViews();
			});
		}
		this.el.fieldMaskKind.addEventListener("change", () => {
			this.form.maskKind = this.el.fieldMaskKind.value;
			// none keeps the shape it came from, so switching back brings the same numbers
			if (this.form.maskKind !== MASK_KIND_NONE) this.form.maskShape = this.form.maskKind;
			if (this.form.maskShape === "circle" && !(this.form.maskR > 0)) {
				this.form.maskR = Math.max(1, Math.floor(Math.min(this.form.w || 1, this.form.h || 1) / 2));
				this.el.fieldMaskR.value = String(this.form.maskR);
			}
			this.maskDrag = null;
			this.syncMaskKindVisibility();
			this.markDirty();
			this.refreshDerivedAndViews();
		});
		this.el.fieldMaskRotates.addEventListener("change", () => {
			this.form.maskRotates = this.el.fieldMaskRotates.checked;
			this.markDirty();
			this.refreshDerivedAndViews();
		});

		this.el.fieldSpeed.addEventListener("input", () => {
			this.form.imageSpeed = this.speedFromText(this.el.fieldSpeed.value);
			this.markDirty();
			this.refreshDerivedAndViews();
		});
		this.speedUnit = this.readStoredSpeedUnit();
		this.el.speedUnit.addEventListener("click", () => this.toggleSpeedUnit());
		this.showSpeed();
		this.el.fieldPlayType.addEventListener("change", () => {
			this.form.playType = this.el.fieldPlayType.value;
			this.playhead.animdir = 1;
			// a state sprite sits still on the first frame in this preview
			if (this.form.playType === PLAY_STATE) {
				this.framePos = 0;
				this.playMode = SE_PLAY_STOP;
			}
			this.markDirty();
			this.refreshDerivedAndViews();
		});
		this.el.fieldFrameNames.addEventListener("input", () => {
			this.form.frameNames = this.el.fieldFrameNames.value;
			this.markDirty();
			this.refreshDerivedAndViews();
		});

		this.el.stripCanvas.addEventListener("mousedown", (e) => this.onStripMouseDown(e));
		this.el.previewCanvas.addEventListener("mousedown", (e) => this.onPreviewMouseDown(e));
		window.addEventListener("mousemove", (e) => {
			this.onPreviewMouseMove(e);
			this.onStripMouseMove(e);
		});
		window.addEventListener("mouseup", (e) => {
			this.onPreviewMouseUp(e);
			this.onStripMouseUp();
		});
		this.el.previewCanvas.addEventListener("mouseleave", () => {
			if (this.draggingOrigin || this.maskDrag) return;
			this.hoverPixel = null;
			this.updatePreviewCursor(null);
		});

		this.el.btnLoop.addEventListener("click", () => this.setPlayMode(SE_PLAY_LOOP));
		this.el.btnOnce.addEventListener("click", () => this.startPlayOnce());
		this.el.btnStop.addEventListener("click", () => this.setPlayMode(SE_PLAY_STOP));
		this.el.btnPrev.addEventListener("click", () => this.stepFrame(-1));
		this.el.btnNext.addEventListener("click", () => this.stepFrame(1));

		window.addEventListener("focus", () => this.blurActiveField());
		window.addEventListener("keydown", (e) => this.onKeyDown(e));
		window.addEventListener("beforeunload", (e) => {
			if (!this.dirty) return;
			e.preventDefault();
			e.returnValue = "";
		});
	},

	onKeyDown(e) {
		if (this.asking || SpritePaint.el.colorDialog.open || this.el.newDialog.open || this.el.resizeDialog.open) return;
		const ctrl = e.ctrlKey || e.metaKey;
		if (ctrl && e.code === "KeyS") {
			e.preventDefault();
			if (!this.el.saveBtn.disabled) this.save();
			return;
		}
		if (seIsTypingTarget(e.target)) return;

		if (ctrl && !e.altKey) {
			if (e.code === "KeyZ" && !e.shiftKey) {
				e.preventDefault();
				SpritePaint.undo();
				return;
			}
			if (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey)) {
				e.preventDefault();
				SpritePaint.redo();
				return;
			}
			if (e.code === "KeyC") {
				e.preventDefault();
				SpritePaint.copySelection();
				return;
			}
			if (e.code === "KeyX") {
				e.preventDefault();
				SpritePaint.cutSelection();
				return;
			}
			if (e.code === "KeyV") {
				e.preventDefault();
				SpritePaint.pasteSelection();
				return;
			}
			if (e.code === "KeyD") {
				e.preventDefault();
				SpritePaint.clearSelection();
				return;
			}
		}

		if (e.key === "Escape") {
			if (SpritePaint.hasSelection()) {
				e.preventDefault();
				SpritePaint.clearSelection();
			}
			return;
		}
		if (e.key === "Delete" || e.key === "Backspace") {
			if (SpritePaint.hasSelection()) {
				e.preventDefault();
				SpritePaint.clearSelectionPixels();
			}
			return;
		}
		if (!ctrl && !e.altKey && !e.shiftKey) {
			if (e.key === ",") {
				e.preventDefault();
				this.stepFrame(-1);
				return;
			}
			if (e.key === ".") {
				e.preventDefault();
				this.stepFrame(1);
				return;
			}
			if (e.code === "Space" && (!e.target || e.target.tagName !== "BUTTON")) {
				e.preventDefault();
				this.togglePlay();
			}
		}
	},

	async gate() {
		if (!EdFolder.supported()) {
			this.el.gateMsg.textContent = "This browser cannot open a folder for the sprite editor. Open sprite_editor.html in Chrome or Edge.";
			this.el.pick.hidden = true;
			return;
		}
		const go = async (open) => {
			try {
				await open();
			} catch (e) {
				this.el.gateMsg.textContent = e.name === "AbortError" ? "No folder picked." : e.message;
				return;
			}
			this.el.gate.hidden = true;
			this.el.gate.style.display = "none";
			await this.loadCatalog();
		};
		const handle = await EdFolder.remembered();
		if (handle !== null) {
			this.el.reopen.textContent = "Open " + handle.name;
			this.el.reopen.hidden = false;
			this.el.reopen.onclick = () => go(() => EdFolder.reopen(handle));
		}
		this.el.pick.onclick = () => go(() => EdFolder.pick());
	},

	ask(message, choices) {
		return new Promise((resolve) => {
			this.asking = true;
			this.el.askMsg.textContent = message;
			this.el.askButtons.innerHTML = "";
			const finish = (value) => {
				this.asking = false;
				this.el.ask.close();
				resolve(value);
			};
			for (const choice of choices) {
				const btn = document.createElement("button");
				btn.textContent = choice.label;
				btn.onclick = () => finish(choice.value);
				this.el.askButtons.appendChild(btn);
			}
			this.el.ask.oncancel = (e) => {
				e.preventDefault();
				finish(null);
			};
			this.el.ask.showModal();
		});
	},

	// Reads the loose index, packed sheet list, and every source group folder so unconfigured images show as new.
	async loadCatalog() {
		this.setStatus("Scanning sprites...");
		let indexMap = {};
		try {
			const idx = await EdFolder.readJson(SE_INDEX_FILE);
			if (idx && idx.sprites) indexMap = idx.sprites;
		} catch (e) {
			indexMap = {};
		}

		const sheets = await EdPacker.readSheetsList(EdPacker.folderStore());
		this.packedGroups = new Set(sheets.map((s) => s.group));

		const found = [];
		const seenKeys = new Set();
		const srcListing = await EdFolder.list(SE_SRC_DIR);
		const groups = srcListing.dirs.slice().sort(seAsciiOrder);

		for (const group of groups) {
			const listing = await EdFolder.list(SE_SRC_DIR + group);
			const fileSet = new Set(listing.files);
			const pngs = listing.files.filter((f) => f.endsWith(".png")).sort(seAsciiOrder);
			for (const pngFile of pngs) {
				const name = pngFile.substring(0, pngFile.length - 4);
				const jsonFile = name + ".json";
				const key = group + "/" + name;
				seenKeys.add(key);
				found.push({
					key: key,
					name: name,
					group: group,
					pngPath: SE_SRC_DIR + group + "/" + pngFile,
					jsonPath: SE_SRC_DIR + group + "/" + jsonFile,
					hasJson: fileSet.has(jsonFile),
					indexRec: indexMap[name] && indexMap[name].group === group ? indexMap[name] : null
				});
			}
		}

		// include any index entry whose files sit outside the scanned folders, flagged if missing
		for (const name of Object.keys(indexMap).sort(seAsciiOrder)) {
			const rec = indexMap[name];
			const key = rec.group + "/" + name;
			if (seenKeys.has(key)) continue;
			found.push({
				key: key,
				name: name,
				group: rec.group,
				pngPath: SE_SRC_DIR + rec.group + "/" + name + ".png",
				jsonPath: SE_SRC_DIR + rec.group + "/" + name + ".json",
				hasJson: true,
				indexRec: rec
			});
		}

		found.sort((a, b) => seAsciiOrder(a.name.toLowerCase(), b.name.toLowerCase()) || seAsciiOrder(a.key, b.key));
		this.sprites = found;
		this.groups = groups;
		this.folderOpen = true;
		this.el.newBtn.disabled = false;
		this.rebuildGroupFilter(groups);
		this.rebuildPicker();

		let initial = null;
		if (this.wantedSprite) {
			initial = this.findSprite(this.wantedSprite);
			if (!initial) this.setStatus("Sprite not found: " + this.wantedSprite, true);
			this.wantedSprite = "";
		}
		if (!initial && this.sprites.length > 0) initial = this.sprites[0];
		if (initial) await this.openSprite(initial);
	},

	findSprite(query) {
		const q = String(query || "").trim();
		if (!q) return null;
		let hit = this.sprites.find((s) => s.key === q || s.name === q);
		if (hit) return hit;
		const low = q.toLowerCase();
		hit = this.sprites.find((s) => s.key.toLowerCase() === low || s.name.toLowerCase() === low);
		return hit || null;
	},

	rebuildGroupFilter(groups) {
		const prev = this.el.groupFilter.value;
		this.el.groupFilter.innerHTML = "";
		const allOpt = document.createElement("option");
		allOpt.value = "";
		allOpt.textContent = "All groups (" + this.sprites.length + ")";
		this.el.groupFilter.appendChild(allOpt);
		for (const g of groups) {
			const count = this.sprites.filter((s) => s.group === g).length;
			if (count === 0) continue;
			const opt = document.createElement("option");
			opt.value = g;
			opt.textContent = g + " (" + count + (this.packedGroups.has(g) ? ", packed" : ", loose") + ")";
			this.el.groupFilter.appendChild(opt);
		}
		if (prev && [...this.el.groupFilter.options].some((o) => o.value === prev)) {
			this.el.groupFilter.value = prev;
		}
	},

	rebuildPicker() {
		const term = this.el.search.value.trim().toLowerCase();
		const group = this.el.groupFilter.value;
		const picker = this.el.picker;
		picker.innerHTML = "";

		const filtered = this.sprites.filter((s) => {
			if (group && s.group !== group) return false;
			if (term && !s.name.toLowerCase().includes(term) && !s.group.toLowerCase().includes(term)) return false;
			return true;
		});

		for (const s of filtered) {
			const opt = document.createElement("option");
			opt.value = s.key;
			opt.textContent = s.name + "  [" + s.group + "]" + (s.hasJson ? "" : " (new)");
			picker.appendChild(opt);
		}
		if (this.current && filtered.some((s) => s.key === this.current.key)) {
			picker.value = this.current.key;
		}
	},

	async requestOpenSprite(entry) {
		if (this.current && entry.key === this.current.key) return;
		if (this.dirty) {
			const choice = await this.ask("Save or discard changes to " + this.current.name + "?", [
				{ label: "Discard", value: "discard" },
				{ label: "Cancel", value: "cancel" }
			]);
			if (choice !== "discard") {
				if (this.current) this.el.picker.value = this.current.key;
				return;
			}
			this.dropIfUnsavedNew(this.current);
		}
		await this.openSprite(entry);
	},

	async openByQuery(query) {
		const entry = this.findSprite(query);
		if (!entry) {
			this.setStatus("Sprite not found: " + query, true);
			return;
		}
		// ensure the requested sprite is visible in the picker
		if (this.el.groupFilter.value !== "" && this.el.groupFilter.value !== entry.group) {
			this.el.groupFilter.value = "";
			this.rebuildPicker();
		}
		if (this.el.search.value.trim() !== "" && !entry.name.toLowerCase().includes(this.el.search.value.trim().toLowerCase())) {
			this.el.search.value = "";
			this.rebuildPicker();
		}
		await this.requestOpenSprite(entry);
	},

	async openSprite(entry) {
		this.setStatus("Loading " + entry.name + "...");
		let buf;
		if (entry.unsavedNew) {
			buf = this.makeBlankStrip(entry.newW * entry.newFrames, entry.newH);
		} else {
			let bitmap;
			try {
				bitmap = await EdFolder.loadImage(entry.pngPath);
			} catch (e) {
				this.setStatus("Could not load " + entry.pngPath + ": " + e.message, true);
				return;
			}
			// copy the decoded image into a live offscreen canvas so pixel edits flow to every view
			buf = document.createElement("canvas");
			buf.width = bitmap.width;
			buf.height = bitmap.height;
			const c = buf.getContext("2d", { willReadFrequently: true });
			c.imageSmoothingEnabled = false;
			c.drawImage(bitmap, 0, 0);
			if (typeof bitmap.close === "function") bitmap.close();
		}
		const bctx = buf.getContext("2d", { willReadFrequently: true });

		let rec = null;
		let hasJson = false;
		try {
			rec = await EdFolder.readJson(entry.jsonPath);
			hasJson = true;
		} catch (e) {
			hasJson = false;
		}
		entry.hasJson = hasJson;

		this.current = entry;
		this.stripCanvasBuf = buf;
		this.stripCtx = bctx;
		this.image = buf;
		this.stripWidth = buf.width;
		this.stripHeight = buf.height;

		if (rec) {
			const m = rec.mask || { kind: "rect", w: rec.w, h: rec.h, x: 0, y: 0 };
			const extra = {};
			if (m.gm_kind !== undefined) extra.gm_kind = m.gm_kind;
			// a mask of none keeps the numbers of a circle when it has a radius and no size
			const shape = m.kind === "circle" || (m.kind === MASK_KIND_NONE && m.r !== undefined && m.w === undefined) ? "circle" : "rect";
			this.form = {
				w: rec.w,
				h: rec.h,
				frames: rec.frames,
				ox: rec.ox,
				oy: rec.oy,
				playType: PLAY_TYPES.includes(rec.play_type) ? rec.play_type : PLAY_LOOP,
				frameNames: Array.isArray(rec.frame_names) ? rec.frame_names.join(", ") : "",
				maskKind: m.kind === MASK_KIND_NONE ? MASK_KIND_NONE : shape,
				maskShape: shape,
				maskRotates: m.rotates === true,
				maskX: m.x,
				maskY: m.y,
				maskW: m.w !== undefined ? m.w : rec.w,
				maskH: m.h !== undefined ? m.h : rec.h,
				maskR: m.r !== undefined ? m.r : 0,
				maskExtra: extra,
				// a missing speed means none
				imageSpeed: rec.image_speed !== undefined ? rec.image_speed : 0
			};
		} else if (entry.unsavedNew) {
			this.form = {
				w: entry.newW,
				h: entry.newH,
				frames: entry.newFrames,
				ox: SE_DEFAULT_OX,
				oy: SE_DEFAULT_OY,
				playType: PLAY_LOOP,
				frameNames: "",
				maskKind: "rect",
				maskShape: "rect",
				maskRotates: false,
				maskX: 0,
				maskY: 0,
				maskW: entry.newW,
				maskH: entry.newH,
				maskR: Math.floor(Math.min(entry.newW, entry.newH) / 2),
				maskExtra: {},
				imageSpeed: SE_DEFAULT_IMAGE_SPEED
			};
		} else {
			this.form = {
				w: this.stripWidth,
				h: this.stripHeight,
				frames: SE_DEFAULT_FRAMES,
				ox: SE_DEFAULT_OX,
				oy: SE_DEFAULT_OY,
				playType: PLAY_LOOP,
				frameNames: "",
				maskKind: "rect",
				maskShape: "rect",
				maskRotates: false,
				maskX: 0,
				maskY: 0,
				maskW: this.stripWidth,
				maskH: this.stripHeight,
				maskR: Math.floor(Math.min(this.stripWidth, this.stripHeight) / 2),
				maskExtra: {},
				imageSpeed: SE_DEFAULT_IMAGE_SPEED
			};
		}

		this.dirty = entry.unsavedNew === true;
		this.pngDirty = entry.unsavedNew === true;
		this.playMode = SE_PLAY_STOP;
		this.framePos = 0;
		this.playhead.animdir = 1;
		this.lastTick = 0;
		this.draggingOrigin = false;
		this.maskDrag = null;
		this.syncHeader();
		this.syncFieldsFromForm();
		this.refreshDerivedAndViews();
		SpritePaint.onSpriteLoaded();
		this.setStatus(hasJson ? "Loaded " + entry.name + "." : "New sprite " + entry.name + " (not saved yet).");
		this.syncFrameButtons();
		this.rebuildPicker();
	},

	onPixelsEdited() {
		this.pngDirty = true;
		this.markDirty();
		this.validate();
		this.drawStrip();
		this.drawPreview();
		SpritePaint.draw();
	},

	syncHeader() {
		const s = this.current;
		if (!s) return;
		this.el.spriteName.textContent = s.name;
		this.el.newBadge.hidden = s.hasJson;
		this.el.spriteGroup.textContent = s.group;
		const packed = this.packedGroups.has(s.group);
		this.el.packBadge.textContent = packed ? "packed" : "loose";
		this.el.packBadge.className = "badge " + (packed ? "badge-packed" : "badge-loose");
		this.el.stripInfo.textContent = this.stripWidth + " x " + this.stripHeight + " strip";
		document.title = s.name + " - Sprite editor";
	},

	syncFieldsFromForm() {
		const f = this.form;
		this.el.fieldW.value = String(f.w);
		this.el.fieldH.value = String(f.h);
		this.el.fieldFrames.value = String(f.frames);
		this.el.fieldOx.value = String(f.ox);
		this.el.fieldOy.value = String(f.oy);
		this.el.fieldMaskKind.value = f.maskKind;
		this.el.fieldMaskRotates.checked = f.maskRotates;
		this.el.fieldPlayType.value = f.playType;
		this.el.fieldFrameNames.value = f.frameNames;
		this.el.fieldMaskX.value = String(f.maskX);
		this.el.fieldMaskY.value = String(f.maskY);
		this.el.fieldMaskW.value = String(f.maskW);
		this.el.fieldMaskH.value = String(f.maskH);
		this.el.fieldMaskR.value = String(f.maskR);
		this.showSpeed();
		this.syncMaskKindVisibility();
	},

	// The mask rows follow the shape, which a mask of none keeps, and a mask of none greys every
	// mask field. Turning only means anything for a rectangle that is not none.
	syncMaskKindVisibility() {
		const f = this.form;
		const isCircle = f.maskShape === "circle";
		const none = f.maskKind === MASK_KIND_NONE;
		this.el.wrapMaskRect.hidden = isCircle;
		this.el.wrapMaskR.hidden = !isCircle;
		for (const input of [this.el.fieldMaskX, this.el.fieldMaskY, this.el.fieldMaskW, this.el.fieldMaskH, this.el.fieldMaskR]) {
			input.disabled = none;
		}
		const turns = !none && !isCircle;
		this.el.fieldMaskRotates.disabled = !turns;
		this.el.wrapMaskRotates.classList.toggle("off", !turns);
	},

	// Whether the speed field is kept: only a sprite of one frame has no use for it. A state
	// sprite keeps its speed, which is the pace it plays at once code gives it a speed.
	keepsSpeed() {
		return this.validFrameCount() > 1;
	},

	// Whether the preview plays on its own. A sprite of one frame never moves, and a state sprite
	// starts stopped in the game, so it sits still here too. Stepping through frames stays, to
	// look at them.
	animates() {
		return this.keepsSpeed() && this.form.playType !== PLAY_STATE;
	},

	// Greys the speed when it is meaningless, and the playing buttons when the preview does not
	// play on its own.
	syncPlayControls() {
		const speedOn = this.keepsSpeed();
		const playOn = this.animates();
		this.el.fieldSpeed.disabled = !speedOn;
		this.el.speedUnit.disabled = !speedOn;
		this.el.wrapSpeed.classList.toggle("off", !speedOn);
		this.el.btnLoop.disabled = !playOn;
		this.el.btnOnce.disabled = !playOn;
		if (!playOn && this.playMode !== SE_PLAY_STOP) this.playMode = SE_PLAY_STOP;
	},

	// ---- speed: stored as frames per update, shown either way

	readStoredSpeedUnit() {
		try {
			const v = localStorage.getItem(SE_SPEED_UNIT_KEY);
			if (v === SE_SPEED_PER_UPDATE || v === SE_SPEED_PER_FRAME) return v;
		} catch (e) {}
		return SE_SPEED_PER_UPDATE;
	},

	// the stored speed as the text for the field in the unit being shown
	speedToText(stored) {
		if (!Number.isFinite(stored)) return "";
		if (this.speedUnit === SE_SPEED_PER_UPDATE) return String(stored);
		return stored > 0 ? String(Number((1 / stored).toFixed(SE_SPEED_SHOW_DECIMALS))) : "0";
	},

	// the stored speed for text typed in the unit being shown; not a number when it is not one
	speedFromText(text) {
		const n = seNumberOrNaN(text);
		if (this.speedUnit === SE_SPEED_PER_UPDATE || !Number.isFinite(n)) return n;
		if (n === 0) return 0;
		return n > 0 ? Number((1 / n).toFixed(SE_SPEED_STORE_DECIMALS)) : NaN;
	},

	showSpeed() {
		this.el.fieldSpeed.value = this.speedToText(this.form.imageSpeed);
		this.el.speedUnit.textContent = SE_SPEED_UNIT_TEXT[this.speedUnit];
		this.el.speedUnit.title = "Click to show the speed the other way round";
	},

	toggleSpeedUnit() {
		this.speedUnit = this.speedUnit === SE_SPEED_PER_UPDATE ? SE_SPEED_PER_FRAME : SE_SPEED_PER_UPDATE;
		try {
			localStorage.setItem(SE_SPEED_UNIT_KEY, this.speedUnit);
		} catch (e) {}
		this.showSpeed();
	},

	onWidthInput() {
		const w = seNumberOrNaN(this.el.fieldW.value);
		this.form.w = w;
		if (Number.isFinite(w) && w > 0 && this.stripWidth > 0) {
			const rawFrames = this.stripWidth / w;
			this.form.frames = Number.isInteger(rawFrames) ? rawFrames : Number(rawFrames.toFixed(3));
			this.el.fieldFrames.value = String(this.form.frames);
		} else {
			this.form.frames = NaN;
		}
		this.markDirty();
		this.refreshDerivedAndViews();
	},

	onFramesInput() {
		const n = seNumberOrNaN(this.el.fieldFrames.value);
		this.form.frames = n;
		if (Number.isFinite(n) && n > 0 && this.stripWidth > 0) {
			const rawW = this.stripWidth / n;
			this.form.w = Number.isInteger(rawW) ? rawW : Number(rawW.toFixed(3));
			this.el.fieldW.value = String(this.form.w);
		} else {
			this.form.w = NaN;
		}
		this.markDirty();
		this.refreshDerivedAndViews();
	},

	markDirty() {
		this.dirty = true;
	},

	validate() {
		const f = this.form;
		const errs = {};
		const messages = [];

		if (!Number.isInteger(f.w) || f.w < 1) {
			errs.w = true;
			messages.push("Frame width must be a whole number above zero.");
		}
		if (!Number.isInteger(f.frames) || f.frames < 1) {
			errs.frames = true;
			messages.push("Frame count must be a whole number above zero.");
		}
		if (Number.isInteger(f.w) && f.w >= 1 && this.stripWidth % f.w !== 0) {
			errs.w = true;
			errs.frames = true;
			errs.strip = true;
			messages.push("Strip width " + this.stripWidth + " does not divide evenly by frame width " + f.w + ".");
		} else if (Number.isInteger(f.frames) && f.frames >= 1 && this.stripWidth % f.frames !== 0) {
			errs.w = true;
			errs.frames = true;
			errs.strip = true;
			messages.push("Strip width " + this.stripWidth + " does not divide evenly by " + f.frames + " frames.");
		} else if (Number.isInteger(f.w) && Number.isInteger(f.frames) && f.w * f.frames !== this.stripWidth) {
			errs.w = true;
			errs.frames = true;
			errs.strip = true;
			messages.push("Width times frames must equal strip width " + this.stripWidth + ".");
		}

		if (!Number.isInteger(f.h) || f.h < 1 || f.h > this.stripHeight) {
			errs.h = true;
			messages.push("Frame height must be between 1 and " + this.stripHeight + ".");
		}
		if (!Number.isFinite(f.ox)) { errs.ox = true; messages.push("Origin x must be a number."); }
		if (!Number.isFinite(f.oy)) { errs.oy = true; messages.push("Origin y must be a number."); }
		if (!Number.isFinite(f.maskX)) { errs.maskX = true; messages.push("Mask x must be a number."); }
		if (!Number.isFinite(f.maskY)) { errs.maskY = true; messages.push("Mask y must be a number."); }
		// the numbers of a mask of none are kept in the file, so they are checked too
		if (f.maskShape === "circle") {
			if (!Number.isFinite(f.maskR) || f.maskR < 0) { errs.maskR = true; messages.push("Mask radius must be zero or above."); }
		} else {
			if (!Number.isFinite(f.maskW) || f.maskW < 0) { errs.maskW = true; messages.push("Mask width must be zero or above."); }
			if (!Number.isFinite(f.maskH) || f.maskH < 0) { errs.maskH = true; messages.push("Mask height must be zero or above."); }
		}
		if (this.keepsSpeed() && (!Number.isFinite(f.imageSpeed) || f.imageSpeed < 0)) {
			errs.imageSpeed = true;
			messages.push("Image speed must be zero or above.");
		}
		if (seParseFrameNames(f.frameNames).length > this.validFrameCount()) {
			errs.frameNames = true;
			messages.push("There are more frame names than frames.");
		}

		this.errors = errs;
		this.el.fieldW.classList.toggle("invalid", !!errs.w);
		this.el.fieldH.classList.toggle("invalid", !!errs.h);
		this.el.fieldFrames.classList.toggle("invalid", !!errs.frames);
		this.el.fieldOx.classList.toggle("invalid", !!errs.ox);
		this.el.fieldOy.classList.toggle("invalid", !!errs.oy);
		this.el.fieldMaskX.classList.toggle("invalid", !!errs.maskX);
		this.el.fieldMaskY.classList.toggle("invalid", !!errs.maskY);
		this.el.fieldMaskW.classList.toggle("invalid", !!errs.maskW);
		this.el.fieldMaskH.classList.toggle("invalid", !!errs.maskH);
		this.el.fieldMaskR.classList.toggle("invalid", !!errs.maskR);
		this.el.fieldSpeed.classList.toggle("invalid", !!errs.imageSpeed);
		this.el.fieldFrameNames.classList.toggle("invalid", !!errs.frameNames);
		this.el.stripCanvas.classList.toggle("invalid-strip", !!errs.strip);

		if (messages.length > 0) {
			this.el.errorBanner.textContent = messages[0];
			this.el.errorBanner.hidden = false;
		} else {
			this.el.errorBanner.textContent = "";
			this.el.errorBanner.hidden = true;
		}
		this.el.saveBtn.disabled = this.saving || this.current === null || messages.length > 0;
		this.el.revertBtn.disabled = this.saving || this.current === null || !this.dirty;
		this.syncFrameButtons();
	},

	refreshDerivedAndViews() {
		this.syncPlayControls();
		this.validate();
		const validFrames = this.validFrameCount();
		if (this.framePos >= validFrames) this.framePos = Math.max(0, validFrames - 1);
		this.drawStrip();
		this.drawPreview();
		this.updatePlaybackUi();
		SpritePaint.draw();
	},

	validFrameCount() {
		if (!this.image) return 1;
		if (Number.isInteger(this.form.frames) && this.form.frames >= 1 && !this.errors.strip) {
			return this.form.frames;
		}
		const w = this.form.w;
		if (Number.isFinite(w) && w >= 1) return Math.max(1, Math.floor(this.stripWidth / w));
		return 1;
	},

	effectiveFrameW() {
		if (Number.isFinite(this.form.w) && this.form.w >= 1) return Math.round(this.form.w);
		return Math.max(1, this.stripWidth);
	},

	effectiveFrameH() {
		if (Number.isFinite(this.form.h) && this.form.h >= 1) return Math.min(this.stripHeight, Math.round(this.form.h));
		return Math.max(1, this.stripHeight);
	},

	// ---- auto whole-pixel zooms for strip and top preview

	computeStripZoom() {
		const box = this.el.stripScroll;
		if (!box || this.stripHeight <= 0 || this.stripWidth <= 0) return 1;
		const fullH = Math.max(1, box.clientHeight - 2);
		let z = Math.max(1, Math.floor(fullH / this.stripHeight));
		if (this.stripWidth * z > box.clientWidth) {
			const withBarH = Math.max(1, box.clientHeight - SE_SCROLLBAR_PAD);
			z = Math.max(1, Math.floor(withBarH / this.stripHeight));
		}
		return z;
	},

	computePreviewZoom(fw, fh, padFrames) {
		const stage = this.el.previewStage;
		const totalW = fw + padFrames * 2;
		const totalH = fh + padFrames * 2;
		if (!stage || totalW <= 0 || totalH <= 0) return 1;
		const availW = Math.max(1, stage.clientWidth - 4);
		const availH = Math.max(1, stage.clientHeight - 4);
		return Math.max(1, Math.floor(Math.min(availW / totalW, availH / totalH)));
	},

	// Checker squares are sprite pixels, so they scale with the zoom and line up with the art.
	drawChecker(ctx, cols, rows, z, ox, oy) {
		for (let y = 0; y < rows; y += SE_CHECKER_CELLS) {
			for (let x = 0; x < cols; x += SE_CHECKER_CELLS) {
				const even = ((x / SE_CHECKER_CELLS) + (y / SE_CHECKER_CELLS)) % 2 === 0;
				ctx.fillStyle = even ? SE_CHECKER_LIGHT : SE_CHECKER_DARK;
				ctx.fillRect(ox + x * z, oy + y * z, SE_CHECKER_CELLS * z, SE_CHECKER_CELLS * z);
			}
		}
	},

	drawStrip() {
		const cvs = this.el.stripCanvas;
		const ctx = cvs.getContext("2d");
		if (!this.image) {
			cvs.width = 1;
			cvs.height = 1;
			return;
		}
		const z = this.computeStripZoom();
		this.stripZoom = z;
		const cw = this.stripWidth * z;
		const ch = this.stripHeight * z;
		cvs.width = cw;
		cvs.height = ch;

		this.drawChecker(ctx, this.stripWidth, this.stripHeight, z, 0, 0);
		ctx.imageSmoothingEnabled = false;
		ctx.drawImage(this.image, 0, 0, cw, ch);

		const fw = this.form.w;
		const uneven = this.errors.strip || !Number.isInteger(fw) || fw < 1;
		const gridColor = uneven ? SE_STRIP_ERROR_COLOR : SE_STRIP_GRID_COLOR;

		// frame boundary lines across the full strip
		if (Number.isFinite(fw) && fw >= 1) {
			ctx.strokeStyle = gridColor;
			ctx.lineWidth = 1;
			for (let x = fw; x < this.stripWidth; x += fw) {
				const sx = Math.round(x * z) + SE_LINE_SNAP;
				ctx.beginPath();
				ctx.moveTo(sx, 0);
				ctx.lineTo(sx, ch);
				ctx.stroke();
			}
		}

		// cut height guide if shorter than the strip image
		const fh = this.effectiveFrameH();
		if (fh < this.stripHeight) {
			const sy = Math.round(fh * z) + SE_LINE_SNAP;
			ctx.strokeStyle = SE_STRIP_HEIGHT_COLOR;
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.moveTo(0, sy);
			ctx.lineTo(cw, sy);
			ctx.stroke();
		}

		// highlight the currently active frame
		if (Number.isFinite(fw) && fw >= 1) {
			const idx = Math.floor(this.framePos) % this.validFrameCount();
			const x0 = Math.round(idx * fw * z) + SE_LINE_SNAP;
			const rw = Math.max(1, Math.round(fw * z) - 1);
			const rh = Math.max(1, Math.round(fh * z) - 1);
			ctx.strokeStyle = uneven ? SE_STRIP_ERROR_COLOR : SE_STRIP_ACTIVE_COLOR;
			ctx.lineWidth = 1;
			ctx.strokeRect(x0, SE_LINE_SNAP, rw, rh);
		}

		// dragged frame is dimmed and a line shows where it will drop
		const press = this.stripPress;
		if (press && press.dragging && Number.isFinite(fw) && fw >= 1) {
			ctx.save();
			ctx.fillStyle = SE_CHECKER_DARK;
			ctx.globalAlpha = SE_DRAG_FRAME_ALPHA;
			ctx.fillRect(Math.round(press.idx * fw * z), 0, Math.round(fw * z), ch);
			ctx.restore();
			ctx.strokeStyle = SE_STRIP_ACTIVE_COLOR;
			ctx.lineWidth = 1;
			ctx.strokeRect(Math.round(press.idx * fw * z) + SE_LINE_SNAP, SE_LINE_SNAP, Math.max(1, Math.round(fw * z) - 1), Math.max(1, ch - 1));
			const lx = Math.max(SE_DROP_LINE_WIDTH / 2, Math.min(cw - SE_DROP_LINE_WIDTH / 2, Math.round(press.slot * fw * z)));
			ctx.strokeStyle = SE_DROP_LINE_COLOR;
			ctx.lineWidth = SE_DROP_LINE_WIDTH;
			ctx.beginPath();
			ctx.moveTo(lx, 0);
			ctx.lineTo(lx, ch);
			ctx.stroke();
		}

		this.el.stripHint.textContent = "Strip " + z + "x" + (uneven ? " — uneven strip division" : " — click a frame to select it, drag to reorder");
	},

	// Small margin round the frame, grown only when a mask reaches outside the frame.
	previewPadFrames() {
		const f = this.form;
		const fw = this.effectiveFrameW();
		const fh = this.effectiveFrameH();
		let pad = SE_PREVIEW_PAD;
		if (f.maskKind !== MASK_KIND_NONE) {
			if (f.maskShape === "circle") {
				if (Number.isFinite(f.maskX) && Number.isFinite(f.maskY) && Number.isFinite(f.maskR)) {
					pad = Math.max(
						pad,
						Math.ceil(f.maskR - f.maskX),
						Math.ceil(f.maskX + f.maskR - fw),
						Math.ceil(f.maskR - f.maskY),
						Math.ceil(f.maskY + f.maskR - fh)
					);
				}
			} else if ([f.maskX, f.maskY, f.maskW, f.maskH].every(Number.isFinite)) {
				pad = Math.max(
					pad,
					Math.ceil(-f.maskX),
					Math.ceil(f.maskX + f.maskW - fw),
					Math.ceil(-f.maskY),
					Math.ceil(f.maskY + f.maskH - fh)
				);
			}
		}
		return Math.max(SE_PREVIEW_PAD, pad);
	},

	drawPreview() {
		const cvs = this.el.previewCanvas;
		const ctx = cvs.getContext("2d");
		if (!this.image) {
			cvs.width = 1;
			cvs.height = 1;
			return;
		}
		const fw = this.effectiveFrameW();
		const fh = this.effectiveFrameH();
		const padFrames = this.previewPadFrames();
		const z = this.computePreviewZoom(fw, fh, padFrames);
		this.previewZoom = z;
		const pad = padFrames * z;
		const cw = (fw + padFrames * 2) * z;
		const ch = (fh + padFrames * 2) * z;
		cvs.width = cw;
		cvs.height = ch;

		this.drawChecker(ctx, fw + padFrames * 2, fh + padFrames * 2, z, 0, 0);

		const idx = Math.floor(this.framePos) % this.validFrameCount();
		const srcX = idx * fw;
		const copyW = Math.max(0, Math.min(fw, this.stripWidth - srcX));
		const copyH = Math.max(0, Math.min(fh, this.stripHeight));
		if (copyW > 0 && copyH > 0) {
			ctx.imageSmoothingEnabled = false;
			ctx.drawImage(this.image, srcX, 0, copyW, copyH, pad, pad, copyW * z, copyH * z);
		}
		ctx.strokeStyle = SE_FRAME_BORDER_COLOR;
		ctx.lineWidth = 1;
		ctx.strokeRect(pad + SE_LINE_SNAP, pad + SE_LINE_SNAP, Math.max(1, fw * z - 1), Math.max(1, fh * z - 1));

		if (this.showOverlay) this.drawMaskOverlay(ctx, pad, z);

		// origin crosshair drawn last so it stays visible above shared mask edges
		const f = this.form;
		if (this.showOverlay && Number.isFinite(f.ox) && Number.isFinite(f.oy)) {
			const ox = Math.round(pad + f.ox * z) + SE_LINE_SNAP;
			const oy = Math.round(pad + f.oy * z) + SE_LINE_SNAP;
			ctx.strokeStyle = SE_ORIGIN_HALO_COLOR;
			ctx.lineWidth = 3;
			ctx.beginPath();
			ctx.moveTo(ox - SE_ORIGIN_ARM_PX, oy);
			ctx.lineTo(ox + SE_ORIGIN_ARM_PX, oy);
			ctx.moveTo(ox, oy - SE_ORIGIN_ARM_PX);
			ctx.lineTo(ox, oy + SE_ORIGIN_ARM_PX);
			ctx.stroke();

			ctx.strokeStyle = SE_ORIGIN_COLOR;
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.moveTo(ox - SE_ORIGIN_ARM_PX, oy);
			ctx.lineTo(ox + SE_ORIGIN_ARM_PX, oy);
			ctx.moveTo(ox, oy - SE_ORIGIN_ARM_PX);
			ctx.lineTo(ox, oy + SE_ORIGIN_ARM_PX);
			ctx.stroke();
		}
	},

	drawMaskOverlay(ctx, pad, z) {
		const f = this.form;
		if (f.maskKind === MASK_KIND_NONE) return;
		if (f.maskKind === "circle") {
			if (![f.maskX, f.maskY, f.maskR].every(Number.isFinite)) return;
			const cx = pad + f.maskX * z;
			const cy = pad + f.maskY * z;
			const r = Math.max(0, f.maskR * z);
			ctx.save();
			ctx.globalAlpha = SE_MASK_FILL_ALPHA;
			ctx.fillStyle = SE_MASK_COLOR;
			ctx.beginPath();
			ctx.arc(cx, cy, r, 0, Math.PI * 2);
			ctx.fill();
			ctx.restore();
			ctx.strokeStyle = SE_MASK_COLOR;
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.arc(cx, cy, r, 0, Math.PI * 2);
			ctx.stroke();
			return;
		}
		if (![f.maskX, f.maskY, f.maskW, f.maskH].every(Number.isFinite)) return;
		const x1 = pad + f.maskX * z;
		const y1 = pad + f.maskY * z;
		const mw = f.maskW * z;
		const mh = f.maskH * z;
		ctx.save();
		ctx.globalAlpha = SE_MASK_FILL_ALPHA;
		ctx.fillStyle = SE_MASK_COLOR;
		ctx.fillRect(x1, y1, mw, mh);
		ctx.restore();
		if (mw > 0 && mh > 0) {
			ctx.strokeStyle = SE_MASK_COLOR;
			ctx.lineWidth = 1;
			ctx.strokeRect(x1 + SE_LINE_SNAP, y1 + SE_LINE_SNAP, Math.max(1, mw - 1), Math.max(1, mh - 1));
		}
		this.drawMaskHandles(ctx, pad, z);
	},

	onStripClick(e) {
		if (!this.image) return;
		const fw = this.form.w;
		if (!Number.isFinite(fw) || fw < 1) return;
		const rect = this.el.stripCanvas.getBoundingClientRect();
		const z = this.stripZoom;
		const px = (e.clientX - rect.left) * (this.el.stripCanvas.width / rect.width) / z;
		const idx = Math.max(0, Math.min(this.validFrameCount() - 1, Math.floor(px / fw)));
		this.framePos = idx;
		this.drawStrip();
		this.drawPreview();
		this.updatePlaybackUi();
		SpritePaint.onFrameChanged();
	},

	previewCanvasPos(e) {
		const cvs = this.el.previewCanvas;
		const rect = cvs.getBoundingClientRect();
		const scaleX = rect.width ? (cvs.width / rect.width) : 1;
		const scaleY = rect.height ? (cvs.height / rect.height) : 1;
		return {
			x: (e.clientX - rect.left) * scaleX,
			y: (e.clientY - rect.top) * scaleY
		};
	},

	previewPixelFromMouse(e) {
		const z = this.previewZoom;
		const p = this.previewCanvasPos(e);
		const pad = this.previewPadFrames();
		return {
			x: Math.floor(p.x / z) - pad,
			y: Math.floor(p.y / z) - pad
		};
	},

	maskRectValid() {
		const f = this.form;
		return f.maskKind === "rect"
			&& Number.isFinite(f.maskX) && Number.isFinite(f.maskY)
			&& Number.isFinite(f.maskW) && Number.isFinite(f.maskH);
	},

	maskCircleValid() {
		const f = this.form;
		return f.maskKind === "circle"
			&& Number.isFinite(f.maskX) && Number.isFinite(f.maskY) && Number.isFinite(f.maskR);
	},

	maskCornersOnCanvas(pad, z) {
		const f = this.form;
		return {
			nw: { x: pad + f.maskX * z, y: pad + f.maskY * z },
			ne: { x: pad + (f.maskX + f.maskW) * z, y: pad + f.maskY * z },
			sw: { x: pad + f.maskX * z, y: pad + (f.maskY + f.maskH) * z },
			se: { x: pad + (f.maskX + f.maskW) * z, y: pad + (f.maskY + f.maskH) * z }
		};
	},

	drawMaskHandles(ctx, pad, z) {
		if (!this.maskRectValid()) return;
		const corners = this.maskCornersOnCanvas(pad, z);
		const half = SE_MASK_HANDLE_SIZE / 2;
		ctx.lineWidth = 1;
		for (const name of ["nw", "ne", "sw", "se"]) {
			const c = corners[name];
			const x = Math.round(c.x - half) + SE_LINE_SNAP;
			const y = Math.round(c.y - half) + SE_LINE_SNAP;
			ctx.fillStyle = SE_MASK_HANDLE_FILL;
			ctx.fillRect(x, y, SE_MASK_HANDLE_SIZE, SE_MASK_HANDLE_SIZE);
			ctx.strokeStyle = SE_MASK_HANDLE_BORDER;
			ctx.strokeRect(x, y, SE_MASK_HANDLE_SIZE, SE_MASK_HANDLE_SIZE);
		}
	},

	// Origin takes precedence over any mask edge or handle at the same spot.
	hitOrigin(e) {
		const f = this.form;
		if (!Number.isFinite(f.ox) || !Number.isFinite(f.oy)) return false;
		const z = this.previewZoom;
		const pad = this.previewPadFrames() * z;
		const p = this.previewCanvasPos(e);
		const ox = pad + f.ox * z;
		const oy = pad + f.oy * z;
		return Math.abs(p.x - ox) <= SE_ORIGIN_HIT_PX && Math.abs(p.y - oy) <= SE_ORIGIN_HIT_PX;
	},

	// Which part of the mask the mouse is on, or nothing.
	hitMaskPart(e) {
		const z = this.previewZoom;
		const pad = this.previewPadFrames() * z;
		const p = this.previewCanvasPos(e);
		if (this.maskRectValid()) {
			const hit = SE_MASK_HANDLE_HIT / 2;
			const corners = this.maskCornersOnCanvas(pad, z);
			for (const name of ["nw", "ne", "se", "sw"]) {
				const c = corners[name];
				if (Math.abs(p.x - c.x) <= hit && Math.abs(p.y - c.y) <= hit) return name;
			}
			const f = this.form;
			const mx = pad + f.maskX * z;
			const my = pad + f.maskY * z;
			const mx2 = mx + f.maskW * z;
			const my2 = my + f.maskH * z;
			if (p.x >= mx - SE_MASK_EDGE_HIT && p.x <= mx2 + SE_MASK_EDGE_HIT) {
				if (Math.abs(p.y - my) <= SE_MASK_EDGE_HIT) return "n";
				if (Math.abs(p.y - my2) <= SE_MASK_EDGE_HIT) return "s";
			}
			if (p.y >= my - SE_MASK_EDGE_HIT && p.y <= my2 + SE_MASK_EDGE_HIT) {
				if (Math.abs(p.x - mx) <= SE_MASK_EDGE_HIT) return "w";
				if (Math.abs(p.x - mx2) <= SE_MASK_EDGE_HIT) return "e";
			}
			if (p.x >= mx && p.x <= mx2 && p.y >= my && p.y <= my2) return "move";
			return null;
		}
		if (this.maskCircleValid()) {
			const f = this.form;
			const cx = pad + f.maskX * z;
			const cy = pad + f.maskY * z;
			const r = Math.max(0, f.maskR * z);
			const d = Math.hypot(p.x - cx, p.y - cy);
			if (Math.abs(d - r) <= SE_MASK_EDGE_HIT) return "circle_r";
			if (d < r) return "circle_move";
		}
		return null;
	},

	hitPreviewTarget(e) {
		if (!this.showOverlay) return null;
		if (this.hitOrigin(e)) return "origin";
		return this.hitMaskPart(e);
	},

	updatePreviewCursor(part) {
		const cvs = this.el.previewCanvas;
		if (part === "origin" || this.draggingOrigin) cvs.style.cursor = "crosshair";
		else if (part === "nw" || part === "se") cvs.style.cursor = "nwse-resize";
		else if (part === "ne" || part === "sw") cvs.style.cursor = "nesw-resize";
		else if (part === "n" || part === "s") cvs.style.cursor = "ns-resize";
		else if (part === "w" || part === "e") cvs.style.cursor = "ew-resize";
		else if (part === "circle_r") cvs.style.cursor = "ew-resize";
		else if (part === "move" || part === "circle_move" || (this.maskDrag && (this.maskDrag.kind === "move" || this.maskDrag.kind === "circle_move"))) {
			cvs.style.cursor = "move";
		} else {
			cvs.style.cursor = "default";
		}
	},

	onPreviewMouseDown(e) {
		if (e.button !== 0 || !this.image || !this.showOverlay) return;
		e.preventDefault();
		// only dragging the origin crosshair moves origin; clicking empty space does nothing
		if (this.hitOrigin(e)) {
			this.draggingOrigin = true;
			this.updatePreviewCursor("origin");
			return;
		}
		const part = this.hitMaskPart(e);
		if (!part) return;
		const f = this.form;
		const pix = this.previewPixelFromMouse(e);
		this.maskDrag = {
			kind: part,
			startX: pix.x,
			startY: pix.y,
			orig: { x: f.maskX, y: f.maskY, w: f.maskW, h: f.maskH, r: f.maskR }
		};
		this.updatePreviewCursor(part);
	},

	onPreviewMouseMove(e) {
		if (this.draggingOrigin) {
			this.pickOriginFromMouse(e);
			return;
		}
		if (this.maskDrag) {
			this.moveMaskDrag(e);
			return;
		}
		if (e.target !== this.el.previewCanvas) return;
		this.updateHoverPixel(e);
		this.updatePreviewCursor(this.hitPreviewTarget(e));
	},

	onPreviewMouseUp(e) {
		this.draggingOrigin = false;
		this.maskDrag = null;
		if (e.target === this.el.previewCanvas) this.updatePreviewCursor(this.hitPreviewTarget(e));
		else this.updatePreviewCursor(null);
	},

	// A dragged mask is whole pixels and at least the smallest size across. It may reach outside
	// the frame.
	clampMaskRect(x, y, w, h) {
		return {
			x: Math.round(x),
			y: Math.round(y),
			w: Math.max(SE_MASK_MIN_SIZE, Math.round(w)),
			h: Math.max(SE_MASK_MIN_SIZE, Math.round(h))
		};
	},

	applyMaskRect(rect) {
		const f = this.form;
		if (f.maskX === rect.x && f.maskY === rect.y && f.maskW === rect.w && f.maskH === rect.h) return;
		f.maskX = rect.x;
		f.maskY = rect.y;
		f.maskW = rect.w;
		f.maskH = rect.h;
		this.el.fieldMaskX.value = String(rect.x);
		this.el.fieldMaskY.value = String(rect.y);
		this.el.fieldMaskW.value = String(rect.w);
		this.el.fieldMaskH.value = String(rect.h);
		this.markDirty();
		this.validate();
		this.drawPreview();
	},

	moveMaskDrag(e) {
		if (!this.maskDrag) return;
		const pix = this.previewPixelFromMouse(e);
		this.hoverPixel = { x: pix.x, y: pix.y };
		const drag = this.maskDrag;
		const o = drag.orig;

		if (drag.kind === "circle_move") {
			const nx = Math.round(o.x + (pix.x - drag.startX));
			const ny = Math.round(o.y + (pix.y - drag.startY));
			if (nx !== this.form.maskX || ny !== this.form.maskY) {
				this.form.maskX = nx;
				this.form.maskY = ny;
				this.el.fieldMaskX.value = String(nx);
				this.el.fieldMaskY.value = String(ny);
				this.markDirty();
				this.validate();
				this.drawPreview();
			}
			return;
		}
		if (drag.kind === "circle_r") {
			const nr = Math.max(SE_MASK_MIN_SIZE, Math.round(Math.hypot(pix.x - o.x, pix.y - o.y)));
			if (nr !== this.form.maskR) {
				this.form.maskR = nr;
				this.el.fieldMaskR.value = String(nr);
				this.markDirty();
				this.validate();
				this.drawPreview();
			}
			return;
		}

		let x1 = o.x;
		let y1 = o.y;
		let x2 = o.x + o.w;
		let y2 = o.y + o.h;
		const px = Math.round(pix.x);
		const py = Math.round(pix.y);
		if (drag.kind === "move") {
			const dx = Math.round(pix.x - drag.startX);
			const dy = Math.round(pix.y - drag.startY);
			this.applyMaskRect(this.clampMaskRect(o.x + dx, o.y + dy, o.w, o.h));
		} else {
			if (drag.kind === "nw" || drag.kind === "sw" || drag.kind === "w") x1 = px;
			if (drag.kind === "ne" || drag.kind === "se" || drag.kind === "e") x2 = px;
			if (drag.kind === "nw" || drag.kind === "ne" || drag.kind === "n") y1 = py;
			if (drag.kind === "sw" || drag.kind === "se" || drag.kind === "s") y2 = py;
			if (x2 < x1 + SE_MASK_MIN_SIZE) {
				if (drag.kind === "nw" || drag.kind === "sw" || drag.kind === "w") x1 = x2 - SE_MASK_MIN_SIZE;
				else x2 = x1 + SE_MASK_MIN_SIZE;
			}
			if (y2 < y1 + SE_MASK_MIN_SIZE) {
				if (drag.kind === "nw" || drag.kind === "ne" || drag.kind === "n") y1 = y2 - SE_MASK_MIN_SIZE;
				else y2 = y1 + SE_MASK_MIN_SIZE;
			}
			this.applyMaskRect(this.clampMaskRect(x1, y1, x2 - x1, y2 - y1));
		}
	},

	pickOriginFromMouse(e) {
		if (!this.image) return;
		const p = this.previewPixelFromMouse(e);
		const fw = this.effectiveFrameW();
		const fh = this.effectiveFrameH();
		const nx = Math.max(0, Math.min(fw, p.x));
		const ny = Math.max(0, Math.min(fh, p.y));
		this.hoverPixel = { x: nx, y: ny };
		if (nx !== this.form.ox || ny !== this.form.oy) {
			this.form.ox = nx;
			this.form.oy = ny;
			this.el.fieldOx.value = String(nx);
			this.el.fieldOy.value = String(ny);
			this.markDirty();
			this.validate();
			this.drawPreview();
		}
	},

	updateHoverPixel(e) {
		if (!this.image) return;
		this.hoverPixel = this.previewPixelFromMouse(e);
	},


	// Starting to play always begins going forward; a sprite that does not animate cannot play.
	setPlayMode(mode) {
		this.playMode = mode !== SE_PLAY_STOP && !this.animates() ? SE_PLAY_STOP : mode;
		this.playhead.animdir = 1;
		this.lastTick = 0;
		this.updatePlaybackUi();
	},

	togglePlay() {
		if (this.playMode !== SE_PLAY_STOP) this.setPlayMode(SE_PLAY_STOP);
		else if (this.animates()) this.setPlayMode(SE_PLAY_LOOP);
	},

	startPlayOnce() {
		const total = this.validFrameCount();
		if (!this.animates()) {
			this.playMode = SE_PLAY_STOP;
			this.framePos = 0;
			this.drawStrip();
			this.drawPreview();
			this.updatePlaybackUi();
			SpritePaint.onFrameChanged();
			return;
		}
		if (Math.floor(this.framePos) >= total - 1) this.framePos = 0;
		this.setPlayMode(SE_PLAY_ONCE);
		this.drawStrip();
		this.drawPreview();
		SpritePaint.onFrameChanged();
	},

	stepFrame(delta) {
		this.playMode = SE_PLAY_STOP;
		this.lastTick = 0;
		const total = this.validFrameCount();
		const cur = Math.floor(this.framePos);
		this.framePos = ((cur + delta) % total + total) % total;
		this.drawStrip();
		this.drawPreview();
		this.updatePlaybackUi();
		SpritePaint.onFrameChanged();
	},

	updatePlaybackUi() {
		this.el.btnLoop.classList.toggle("active", this.playMode === SE_PLAY_LOOP);
		this.el.btnOnce.classList.toggle("active", this.playMode === SE_PLAY_ONCE);
		this.el.btnStop.classList.toggle("active", this.playMode === SE_PLAY_STOP);
	},

	// Plays by the sprite's own play type through the game's own animation step. Loop plays on
	// without end, and a one shot type that finishes starts over. Play once runs to the first end
	// of the type and stops there.
	frame(now) {
		SpritePaint.tick(now);
		if (this.playMode === SE_PLAY_STOP || !this.image) return;
		if (!this.animates()) {
			this.setPlayMode(SE_PLAY_STOP);
			return;
		}
		if (this.lastTick === 0) {
			this.lastTick = now;
			return;
		}
		const dt = Math.min(0.1, (now - this.lastTick) / 1000);
		this.lastTick = now;
		const total = this.validFrameCount();
		const speed = Number.isFinite(this.form.imageSpeed) && this.form.imageSpeed >= 0 ? this.form.imageSpeed : 0;
		const rec = { frameCount: total, playType: this.form.playType, imageSpeed: speed };
		const head = this.playhead;
		head.ifr = this.framePos;
		head.spd = 1;
		const prevIdx = Math.floor(this.framePos);
		const ended = advanceAnimation(head, rec, dt * SE_GAME_FPS);
		this.framePos = head.ifr;
		if (ended) this.onPlayEnded(total);

		const nextIdx = Math.floor(this.framePos);
		if (nextIdx !== prevIdx || this.playMode === SE_PLAY_STOP) {
			this.drawStrip();
			this.drawPreview();
			this.updatePlaybackUi();
			SpritePaint.onFrameChanged();
		}
	},

	// The play type's end was reached. A one shot type stopped itself: play once stays where it
	// stopped and loop starts it over from the first frame. The looping types go on in loop; in
	// play once a loop that wrapped is shown on its last frame and a ping pong that turned stays.
	onPlayEnded(total) {
		const head = this.playhead;
		const once = this.playMode === SE_PLAY_ONCE;
		if (head.spd === 0) {
			if (once) {
				this.playMode = SE_PLAY_STOP;
				this.lastTick = 0;
			} else {
				head.spd = 1;
				this.framePos = 0;
			}
			return;
		}
		if (!once) return;
		if (this.form.playType === PLAY_LOOP) this.framePos = total - 1;
		this.playMode = SE_PLAY_STOP;
		this.lastTick = 0;
	},

	// The description to write: only the fields that differ from their defaults are put in, so a
	// looping sprite has no play type, one without names has none, and a sprite that does not
	// animate has no speed. A mask of none is written with the numbers of the shape it keeps.
	buildRecordToSave() {
		const f = this.form;
		const circle = f.maskShape === "circle";
		const mask = Object.assign({}, f.maskExtra);
		mask.kind = f.maskKind;
		if (circle) {
			mask.r = f.maskR;
		} else {
			mask.w = f.maskW;
			mask.h = f.maskH;
		}
		mask.x = f.maskX;
		mask.y = f.maskY;
		if (f.maskRotates && !circle) mask.rotates = true;
		const rec = { w: f.w, h: f.h, frames: f.frames, ox: f.ox, oy: f.oy, mask: mask };
		if (f.playType !== PLAY_LOOP) rec.play_type = f.playType;
		const names = seParseFrameNames(f.frameNames);
		if (names.length > 0) rec.frame_names = names;
		if (this.keepsSpeed()) rec.image_speed = f.imageSpeed;
		rec.group = this.current.group;
		return rec;
	},

	encodeStripPng() {
		return new Promise((resolve, reject) => {
			if (!this.stripCanvasBuf) {
				reject(new Error("No strip image loaded."));
				return;
			}
			this.stripCanvasBuf.toBlob((blob) => {
				if (!blob) {
					reject(new Error("Could not encode strip image as PNG."));
					return;
				}
				blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
			}, "image/png");
		});
	},

	async save() {
		this.validate();
		if (this.el.saveBtn.disabled || this.saving || !this.current) return;
		this.saving = true;
		this.validate();
		const entry = this.current;
		const wasPacked = this.packedGroups.has(entry.group);
		this.setStatus("Saving " + entry.name + (wasPacked ? " and repacking " + entry.group + "..." : " and updating index..."));
		try {
			// save the edited strip image first so repacking picks up the new pixels
			if (this.pngDirty || entry.unsavedNew) {
				const pngBytes = await this.encodeStripPng();
				await EdFolder.save(entry.pngPath, pngBytes);
			}
			const rec = this.buildRecordToSave();
			const jsonText = EdPacker.formatSourceJson(rec);
			await EdFolder.save(entry.jsonPath, jsonText);
			const result = await EdPacker.repackIfPacked(EdPacker.folderStore(), entry.group);
			entry.hasJson = true;
			entry.unsavedNew = false;
			this.dirty = false;
			this.pngDirty = false;
			this.groups = [...new Set([...this.groups, entry.group])].sort(seAsciiOrder);
			this.rebuildGroupFilter(this.groups);
			this.syncHeader();
			this.rebuildPicker();
			if (result.packed.length > 0) {
				this.setStatus("Saved " + entry.name + ", rebuilt index, and repacked " + entry.group + " (" + result.packed.length + " sheet" + (result.packed.length === 1 ? "" : "s") + ").");
			} else {
				this.setStatus("Saved " + entry.name + " and rebuilt index (loose group " + entry.group + ").");
			}
		} catch (e) {
			this.setStatus("Save failed: " + e.message, true);
			console.error(e);
		} finally {
			this.saving = false;
			this.validate();
		}
	},

	revert() {
		if (!this.current) return;
		this.openSprite(this.current);
	},

	makeBlankStrip(w, h) {
		const buf = document.createElement("canvas");
		buf.width = Math.max(1, w);
		buf.height = Math.max(1, h);
		const ctx = buf.getContext("2d", { willReadFrequently: true });
		ctx.imageSmoothingEnabled = false;
		return buf;
	},

	dropIfUnsavedNew(entry) {
		if (!entry || !entry.unsavedNew) return;
		this.sprites = this.sprites.filter((s) => s !== entry);
		this.rebuildGroupFilter(this.groups);
	},

	// Puts back a remembered strip, its size, the frame fields, origin and mask.
	restoreEditState(state) {
		const buf = document.createElement("canvas");
		buf.width = state.stripW;
		buf.height = state.stripH;
		const ctx = buf.getContext("2d", { willReadFrequently: true });
		ctx.imageSmoothingEnabled = false;
		ctx.putImageData(state.pixels, 0, 0);
		this.stripCanvasBuf = buf;
		this.stripCtx = ctx;
		this.image = buf;
		this.stripWidth = state.stripW;
		this.stripHeight = state.stripH;
		this.form = JSON.parse(JSON.stringify(state.form));
		this.framePos = state.framePos;
		this.playMode = SE_PLAY_STOP;
		this.pngDirty = true;
		this.markDirty();
		this.syncFieldsFromForm();
		this.syncHeader();
		this.refreshDerivedAndViews();
		SpritePaint.onFrameChanged();
		this.syncFrameButtons();
	},

	// ---- new sprite

	bindNewSpriteDialog() {
		this.el.newBtn.addEventListener("click", () => this.openNewSpriteDialog());
		this.el.newCancel.addEventListener("click", () => this.el.newDialog.close());
		this.el.newCreate.addEventListener("click", () => this.createNewSprite());
		this.el.newGroup.addEventListener("change", () => {
			this.el.newGroupWrap.hidden = this.el.newGroup.value !== SE_NEW_GROUP_OPTION;
		});
		this.el.newDialog.addEventListener("cancel", () => this.el.newDialog.close());
	},

	async openNewSpriteDialog() {
		if (!this.folderOpen) return;
		if (this.dirty && this.current) {
			const choice = await this.ask("Save or discard changes to " + this.current.name + "?", [
				{ label: "Discard", value: "discard" },
				{ label: "Cancel", value: "cancel" }
			]);
			if (choice !== "discard") return;
		}
		const sel = this.el.newGroup;
		sel.innerHTML = "";
		const groups = [...new Set([...this.groups, ...this.sprites.map((s) => s.group)])].sort(seAsciiOrder);
		for (const g of groups) {
			const opt = document.createElement("option");
			opt.value = g;
			opt.textContent = g + (this.packedGroups.has(g) ? " (packed)" : "");
			sel.appendChild(opt);
		}
		const newOpt = document.createElement("option");
		newOpt.value = SE_NEW_GROUP_OPTION;
		newOpt.textContent = "New group...";
		sel.appendChild(newOpt);
		if (this.current && groups.includes(this.current.group)) sel.value = this.current.group;
		this.el.newGroupWrap.hidden = sel.value !== SE_NEW_GROUP_OPTION;
		this.el.newGroupName.value = "";
		this.el.newName.value = "";
		this.el.newW.value = String(SE_NEW_DEFAULT_W);
		this.el.newH.value = String(SE_NEW_DEFAULT_H);
		this.el.newFrames.value = String(SE_NEW_DEFAULT_FRAMES);
		this.el.newError.textContent = "";
		this.el.newDialog.showModal();
		this.el.newName.focus();
	},

	async createNewSprite() {
		const group = this.el.newGroup.value === SE_NEW_GROUP_OPTION ? this.el.newGroupName.value.trim() : this.el.newGroup.value;
		const name = this.el.newName.value.trim();
		const w = seNumberOrNaN(this.el.newW.value);
		const h = seNumberOrNaN(this.el.newH.value);
		const frames = seNumberOrNaN(this.el.newFrames.value);
		let error = "";
		if (group === "") error = "Pick a group or type a new group name.";
		else if (!SE_NAME_PATTERN.test(group)) error = "Group names may only use letters, digits, underscores and hyphens.";
		else if (name === "") error = "Type a sprite name.";
		else if (!SE_NAME_PATTERN.test(name)) error = "Sprite names may only use letters, digits, underscores and hyphens.";
		else if (this.sprites.some((s) => s.group === group && s.name === name)) error = group + "/" + name + " already exists.";
		else if (!Number.isInteger(w) || w < 1 || !Number.isInteger(h) || h < 1) error = "Frame width and height must be whole numbers above zero.";
		else if (!Number.isInteger(frames) || frames < 1) error = "Frame count must be a whole number above zero.";
		if (error) {
			this.el.newError.textContent = error;
			return;
		}
		this.el.newDialog.close();
		if (this.current) this.dropIfUnsavedNew(this.current);
		const entry = {
			key: group + "/" + name,
			name: name,
			group: group,
			pngPath: SE_SRC_DIR + group + "/" + name + ".png",
			jsonPath: SE_SRC_DIR + group + "/" + name + ".json",
			hasJson: false,
			indexRec: null,
			unsavedNew: true,
			newW: w,
			newH: h,
			newFrames: frames
		};
		this.sprites.push(entry);
		this.sprites.sort((a, b) => seAsciiOrder(a.name.toLowerCase(), b.name.toLowerCase()) || seAsciiOrder(a.key, b.key));
		this.el.groupFilter.value = "";
		this.el.search.value = "";
		this.rebuildGroupFilter([...new Set([...this.groups, group])].sort(seAsciiOrder));
		this.rebuildPicker();
		await this.openSprite(entry);
		this.el.picker.value = entry.key;
		this.setStatus("Created " + entry.key + ". It is written to disk when you save.");
	},

	// ---- canvas resize

	bindResizeDialog() {
		this.el.resizeBtn.addEventListener("click", () => this.openResizeDialog());
		this.el.resizeCancel.addEventListener("click", () => this.el.resizeDialog.close());
		this.el.resizeApply.addEventListener("click", () => this.applyResize());
		this.el.resizeScale.addEventListener("change", () => this.syncResizeMode());
		for (const btn of this.el.resizeAnchorBox.querySelectorAll("button")) {
			btn.addEventListener("click", () => {
				this.resizeAnchor = { ax: Number(btn.dataset.ax), ay: Number(btn.dataset.ay) };
				this.syncResizeAnchor();
			});
		}
	},

	syncResizeMode() {
		const scale = this.el.resizeScale.checked;
		this.el.resizeCropBox.hidden = scale;
		this.el.resizeScaleBox.hidden = !scale;
	},

	syncResizeAnchor() {
		for (const btn of this.el.resizeAnchorBox.querySelectorAll("button")) {
			btn.classList.toggle("active", Number(btn.dataset.ax) === this.resizeAnchor.ax && Number(btn.dataset.ay) === this.resizeAnchor.ay);
		}
	},

	// Frame edits and resizing need whole frame sizes that tile the strip evenly.
	framesEditable() {
		const f = this.form;
		return !!this.stripCtx && Number.isInteger(f.w) && f.w >= 1 && Number.isInteger(f.h) && f.h >= 1
			&& Number.isInteger(f.frames) && f.frames >= 1 && f.w * f.frames === this.stripWidth && f.h <= this.stripHeight;
	},

	openResizeDialog() {
		if (!this.current || !this.stripCtx) return;
		if (!this.framesEditable()) {
			this.setStatus("Fix the frame size and count before resizing.", true);
			return;
		}
		this.el.resizeW.value = String(this.form.w);
		this.el.resizeH.value = String(this.form.h);
		this.el.resizeScale.checked = false;
		this.resizeAnchor = { ax: SE_ANCHOR_START, ay: SE_ANCHOR_START };
		this.syncResizeMode();
		this.syncResizeAnchor();
		this.el.resizeError.textContent = "";
		this.el.resizeDialog.showModal();
	},

	applyResize() {
		const nw = seNumberOrNaN(this.el.resizeW.value);
		const nh = seNumberOrNaN(this.el.resizeH.value);
		if (!Number.isInteger(nw) || nw < 1 || nw > SE_RESIZE_MAX || !Number.isInteger(nh) || nh < 1 || nh > SE_RESIZE_MAX) {
			this.el.resizeError.textContent = "Width and height must be whole numbers from 1 to " + SE_RESIZE_MAX + ".";
			return;
		}
		const scale = this.el.resizeScale.checked;
		const smooth = scale && [...this.el.resizeDialog.querySelectorAll("input[name=se_resize_filter]")].some((r) => r.value === "smooth" && r.checked);
		this.el.resizeDialog.close();
		const f = this.form;
		const ow = f.w;
		const oh = f.h;
		if (nw === ow && nh === oh) return;
		const frames = f.frames;
		const before = SpritePaint.beginHistory();
		const out = this.makeBlankStrip(nw * frames, nh);
		const octx = out.getContext("2d", { willReadFrequently: true });
		if (scale) {
			// each frame is scaled on its own so neighbouring frames never bleed into it
			for (let i = 0; i < frames; i++) {
				octx.imageSmoothingEnabled = smooth;
				octx.drawImage(this.stripCanvasBuf, i * ow, 0, ow, oh, i * nw, 0, nw, nh);
			}
			const sx = nw / ow;
			const sy = nh / oh;
			if (Number.isFinite(f.ox)) f.ox = Math.round(f.ox * sx);
			if (Number.isFinite(f.oy)) f.oy = Math.round(f.oy * sy);
			if (Number.isFinite(f.maskX)) f.maskX = Math.round(f.maskX * sx);
			if (Number.isFinite(f.maskY)) f.maskY = Math.round(f.maskY * sy);
			if (Number.isFinite(f.maskW)) f.maskW = Math.round(f.maskW * sx);
			if (Number.isFinite(f.maskH)) f.maskH = Math.round(f.maskH * sy);
			if (Number.isFinite(f.maskR)) f.maskR = Math.round(f.maskR * (sx + sy) / 2);
		} else {
			const a = this.resizeAnchor;
			const dx = a.ax === SE_ANCHOR_START ? 0 : a.ax === SE_ANCHOR_MIDDLE ? Math.floor((nw - ow) / 2) : nw - ow;
			const dy = a.ay === SE_ANCHOR_START ? 0 : a.ay === SE_ANCHOR_MIDDLE ? Math.floor((nh - oh) / 2) : nh - oh;
			for (let i = 0; i < frames; i++) {
				octx.drawImage(this.stripCanvasBuf, i * ow, 0, ow, oh, i * nw + dx, dy);
			}
		}
		this.stripCanvasBuf = out;
		this.stripCtx = octx;
		this.image = out;
		this.stripWidth = out.width;
		this.stripHeight = out.height;
		f.w = nw;
		f.h = nh;
		this.pngDirty = true;
		this.markDirty();
		this.syncFieldsFromForm();
		this.syncHeader();
		this.refreshDerivedAndViews();
		SpritePaint.clearSelection();
		SpritePaint.finishHistory(before);
		this.setStatus("Resized frames to " + nw + " x " + nh + ".");
	},

	// ---- frame editing on the strip

	currentFrameIndex() {
		return Math.floor(this.framePos) % this.validFrameCount();
	},

	syncFrameButtons() {
		const ok = this.framesEditable();
		const n = ok ? this.form.frames : 0;
		this.el.frameBlank.disabled = !ok;
		this.el.frameDup.disabled = !ok;
		this.el.frameCopy.disabled = !ok;
		this.el.framePaste.disabled = !ok || this.frameClipboard === null;
		this.el.frameDelete.disabled = !ok || n <= 1;
		this.el.resizeBtn.disabled = !ok;
	},

	// Splits the strip into one canvas per frame, keeping any rows below the frame height.
	splitFrames() {
		const fw = this.form.w;
		const list = [];
		for (let i = 0; i < this.form.frames; i++) {
			const c = this.makeBlankStrip(fw, this.stripHeight);
			c.getContext("2d").drawImage(this.stripCanvasBuf, i * fw, 0, fw, this.stripHeight, 0, 0, fw, this.stripHeight);
			list.push(c);
		}
		return list;
	},

	// Rebuilds the strip from a list of frame canvases and selects the given frame.
	joinFrames(list, selectIdx, before) {
		const fw = this.form.w;
		const out = this.makeBlankStrip(fw * list.length, this.stripHeight);
		const octx = out.getContext("2d", { willReadFrequently: true });
		list.forEach((c, i) => octx.drawImage(c, i * fw, 0));
		this.stripCanvasBuf = out;
		this.stripCtx = octx;
		this.image = out;
		this.stripWidth = out.width;
		this.form.frames = list.length;
		this.framePos = Math.max(0, Math.min(list.length - 1, selectIdx));
		this.playMode = SE_PLAY_STOP;
		this.pngDirty = true;
		this.markDirty();
		this.syncFieldsFromForm();
		this.syncHeader();
		this.refreshDerivedAndViews();
		SpritePaint.onFrameChanged();
		SpritePaint.finishHistory(before);
		this.syncFrameButtons();
	},

	// Frame names follow their frames when frames are added, removed or moved.
	editFrameNames(work) {
		const names = seParseFrameNames(this.form.frameNames);
		if (names.length === 0) return;
		while (names.length < this.form.frames) names.push("");
		work(names);
		while (names.length > 0 && names[names.length - 1] === "") names.pop();
		this.form.frameNames = names.join(", ");
	},

	insertFrame(duplicate) {
		if (!this.framesEditable()) return;
		const cur = this.currentFrameIndex();
		const before = SpritePaint.beginHistory();
		const list = this.splitFrames();
		let added;
		if (duplicate) {
			added = this.makeBlankStrip(this.form.w, this.stripHeight);
			added.getContext("2d").drawImage(list[cur], 0, 0);
		} else {
			added = this.makeBlankStrip(this.form.w, this.stripHeight);
		}
		list.splice(cur + 1, 0, added);
		this.editFrameNames((names) => names.splice(cur + 1, 0, duplicate ? names[cur] : ""));
		this.joinFrames(list, cur + 1, before);
	},

	copyFrame() {
		if (!this.framesEditable()) return;
		const cur = this.currentFrameIndex();
		const c = this.makeBlankStrip(this.form.w, this.form.h);
		c.getContext("2d").drawImage(this.stripCanvasBuf, cur * this.form.w, 0, this.form.w, this.form.h, 0, 0, this.form.w, this.form.h);
		this.frameClipboard = { w: this.form.w, h: this.form.h, canvas: c };
		this.syncFrameButtons();
		this.setStatus("Copied frame " + (cur + 1) + ".");
	},

	pasteFrame() {
		if (!this.framesEditable() || !this.frameClipboard) return;
		const cur = this.currentFrameIndex();
		const before = SpritePaint.beginHistory();
		const list = this.splitFrames();
		// a copied frame of another size is cropped or padded from its top left
		const added = this.makeBlankStrip(this.form.w, this.stripHeight);
		const clip = this.frameClipboard;
		const cw = Math.min(clip.w, this.form.w);
		const ch = Math.min(clip.h, this.form.h);
		added.getContext("2d").drawImage(clip.canvas, 0, 0, cw, ch, 0, 0, cw, ch);
		list.splice(cur + 1, 0, added);
		this.editFrameNames((names) => names.splice(cur + 1, 0, ""));
		this.joinFrames(list, cur + 1, before);
	},

	deleteFrame() {
		if (!this.framesEditable() || this.form.frames <= 1) return;
		const cur = this.currentFrameIndex();
		const before = SpritePaint.beginHistory();
		const list = this.splitFrames();
		list.splice(cur, 1);
		this.editFrameNames((names) => names.splice(cur, 1));
		this.joinFrames(list, cur, before);
	},

	moveFrame(from, slot) {
		const to = slot > from ? slot - 1 : slot;
		if (to === from) {
			this.selectFrame(from);
			return;
		}
		const before = SpritePaint.beginHistory();
		const list = this.splitFrames();
		const [moved] = list.splice(from, 1);
		list.splice(to, 0, moved);
		this.editFrameNames((names) => {
			const [n] = names.splice(from, 1);
			names.splice(to, 0, n);
		});
		this.joinFrames(list, to, before);
	},

	selectFrame(idx) {
		this.framePos = idx;
		this.drawStrip();
		this.drawPreview();
		this.updatePlaybackUi();
		SpritePaint.onFrameChanged();
	},

	stripMouseX(e) {
		const cvs = this.el.stripCanvas;
		const rect = cvs.getBoundingClientRect();
		return (e.clientX - rect.left) * (cvs.width / rect.width);
	},

	onStripMouseDown(e) {
		if (e.button !== 0 || !this.image) return;
		const fw = this.form.w;
		if (!Number.isFinite(fw) || fw < 1) return;
		const px = this.stripMouseX(e) / this.stripZoom;
		const idx = Math.max(0, Math.min(this.validFrameCount() - 1, Math.floor(px / fw)));
		this.stripPress = { idx: idx, startX: e.clientX, dragging: false, slot: idx };
	},

	onStripMouseMove(e) {
		const press = this.stripPress;
		if (!press) return;
		if (!press.dragging) {
			if (Math.abs(e.clientX - press.startX) < SE_FRAME_DRAG_PX || !this.framesEditable() || this.form.frames < 2) return;
			press.dragging = true;
			this.el.stripCanvas.style.cursor = "grabbing";
		}
		const fw = this.form.w;
		const px = this.stripMouseX(e) / this.stripZoom;
		press.slot = Math.max(0, Math.min(this.form.frames, Math.round(px / fw)));
		this.drawStrip();
	},

	onStripMouseUp() {
		const press = this.stripPress;
		if (!press) return;
		this.stripPress = null;
		this.el.stripCanvas.style.cursor = "pointer";
		if (press.dragging) this.moveFrame(press.idx, press.slot);
		else this.selectFrame(press.idx);
	},

	setStatus(text, isError) {
		this.el.status.textContent = text;
		this.el.status.classList.toggle("status-err", !!isError);
	}
};
