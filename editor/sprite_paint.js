// Pixel editor for the sprite editor. Operates directly on the current sprite's offscreen strip
// canvas so every stroke updates the strip view and animated preview at once. Supports pencil,
// selection, fill and eyedropper tools, modifier shortcuts, customizable palette with alpha,
// clipboard copy/paste across frames, and per-sprite undo history.

// storage key for the user's palette
const SP_PALETTE_KEY = "lunch_money_sprite_editor_palette";

// tool names
const SP_TOOL_PENCIL = "pencil";
const SP_TOOL_SELECT = "select";
const SP_TOOL_FILL = "fill";
const SP_TOOL_PICK = "eyedropper";
const SP_TOOL_MOVE = "move";

// brush shapes
const SP_SHAPE_SQUARE = "square";
const SP_SHAPE_CIRCLE = "circle";
const SP_SHAPE_SELECT = "selection";
const SP_SHAPE_STAMP = "stamp";

// brush size bounds and undo depth
const SP_BRUSH_MIN = 1;
const SP_BRUSH_MAX = 64;
const SP_UNDO_LIMIT = 50;
const SP_MAX_SPRITE_COLORS = 63;

// alpha values: none is fully transparent, full is fully opaque
const SP_ALPHA_NONE = 0;
const SP_ALPHA_FULL = 255;

// canvas rendering constants, colors strictly six-digit hex
// checker square size in sprite pixels, so the checker scales with the zoom
const SP_CHECKER_CELLS = 1;
const SP_CHECKER_LIGHT = "#2a2a36";
const SP_CHECKER_DARK = "#1e1e28";
const SP_GRID_COLOR = "#000000";
const SP_GRID_MIN_ZOOM = 4;

// pixel editor zoom limits, and the middle-button double-click time that fits the view again
const SP_ZOOM_MAX = 64;
// Each wheel notch multiplies or divides the zoom by this factor, so every notch changes the size by about the same proportion.
const SP_ZOOM_FACTOR = 1.25;
const SP_MIDDLE_DOUBLE_MS = 400;
const SP_VIEW_BACK = "#14141c";
const SP_FRAME_BORDER_COLOR = "#666688";
const SP_SEL_DARK = "#000000";
const SP_SEL_LIGHT = "#ffffff";
const SP_SEL_DASH = 4;
const SP_CURSOR_COLOR = "#ffff33";
const SP_CURSOR_DARK = "#000000";
const SP_ERASE_PREVIEW_BORDER = "#aaaacc";
const SP_LINE_SNAP = 0.5;

// Mouse cursors for the tools, drawn as small pixel pictures with a dark outline and an off-white inside.
// Each one has its picture and the spot in it that points: the pencil tip, the tip of the drop pouring from the bucket,
// the tip of the dropper, the tip of the select arrow, and the middle of the move cross.
// The browser cursor is hidden over the pixel canvas, and these pictures are drawn there in its place,
// so a change shows as soon as a modifier key is pressed or released.
const SP_CURSOR_PENCIL = { src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAABmJLR0QA/wD/AP+gvaeTAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAB3RJTUUH6gwUBSM1j1HOJAAAAIVJREFUSMftlbEKwCAMRFX6IdkFZ/9/6lzontFZcE6nlFRKO3hDC96mw0u8yMW5v8sjYUQkymVmbKdEJK0WabWIKYSH90UCypaYMn6AvS16thb5Efi+rZc7fQUzn9yAgqssHDZQ2M+Z8Amf8I/CH7MopjyeLW8LY1TLXdeQVLT7wHaLAqsOsBhMeHegHysAAAAASUVORK5CYII=", x: 2, y: 22 };
const SP_CURSOR_FILL = { src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAABmJLR0QA9QDyAOhhBqmmAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAB3RJTUUH6gwUBTIZ7lCB1wAAANVJREFUSMftlbEOAyEIQMH0Q9hNnP3/6eZLbvdP7HI2aAHFpkmHMt7pewqoAF8O9E4gIvVfKeUzARHVcf51HgAAEFMWReiFj8DrPDpG+94kYQc+iLpd8TFLAgk+kywLLLgm4bVQa3B3yhQu5R4A0CyyBR9XZ7V/kzx24Nau7nG1LR49aYkpL6WMtSoGrWhWQWfBxwXp+MeUPfk2Iyx2hiv4vGBcXLgj4fmf7sArGeFLV8WqRIJ3AqtDZhIN/joHQxdVaaB1ZWvwt4MmvUizR0cD/+N34gkNlYbXxigx+AAAAABJRU5ErkJggg==", x: 4, y: 17 };
const SP_CURSOR_PICK = { src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAABmJLR0QA/wD/AP+gvaeTAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAB3RJTUUH6gwUBSwn+3CjowAAAK1JREFUSMftlbEKwzAMRE/+Eu2Fzv3/KXMg+42dA52dJQaj2m1jy6RDDgxGGD1LOmNgsMQGVDWmPUlxBeTJvSBSSr7MEwDgdn90Q4INpOSmMrgBktLtd8VhM8jb1dKqjy6y7WqBhIprikmWeSpW2SxVja/1+bb+ChK+HSApxlGH7CtHKikNHYCQ7AfkDstBv0C656Kqsee1X5AxEPevsQYJXoDag5QRlXj+6edrAyRDwp6ik1N8AAAAAElFTkSuQmCC", x: 21, y: 20 };
const SP_CURSOR_ARROW = { src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAApklEQVR4nN3TMQuDMBAF4GfoD3l7IHP+/+QsuN/YudA5nSyJ1SZN7ij4QDBB7rucCpIJhnEAYIk4AFiX2Qxx240V4vKFBeL2G9rIB6CNHAKayCmghXwFNJAqMIo0ASPIrfaAD7FYk0wiMnUDPkSsy1zs/VJwn2JEPkSIyJR3rfaSt+K9hU5DMh11SDI9H/f3NfQVmXTeEo1TNP8HvamOJu/6b6O8dl6f3GOWdHppywAAAABJRU5ErkJggg==", x: 0, y: 0 };
const SP_CURSOR_MOVE = { src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAABmJLR0QA/wD/AP+gvaeTAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAB3RJTUUH6gwUBgA4TQ97oQAAANpJREFUSMfNVbEOhDAIBeOHsDfp3P+fnE3cGZ1NnHvL0XBerdjqnUwmre8V3gMAnhREFIko3ga+LnNcl/l6Eg1+lgQt4NM4ZM+cD8DMWE1ARPIZAQCEyPnw8T8z72J0xiphTfa3iKyy/s6g1R1v8KhJuq2YjSRiiETS55xiISndmcYBnA8RABBLNmwN54PZRdWBIkzG49nUT97BpL7YcK+2FptqDBG5U52IltY/qoi8XLo7acDMreDpoXp09MZZVDzTgNu5dOgiaZxCU/13XN++cJ6xMn+y9GvjBVizvO3YsqbLAAAAAElFTkSuQmCC", x: 12, y: 12 };
const SP_CURSOR_SIZE = 24;
const SP_DASH_STEP_MS = 160;

// default four-by-eight palette: top-left is fixed erase, followed by black, white and classic colors
const SP_DEFAULT_PALETTE = [
	{ hex: "#000000", a: 0 },
	{ hex: "#000000", a: 255 },
	{ hex: "#666666", a: 255 },
	{ hex: "#bcbcbc", a: 255 },

	{ hex: "#ffffff", a: 255 },
	{ hex: "#7c0800", a: 255 },
	{ hex: "#d82800", a: 255 },
	{ hex: "#f87858", a: 255 },

	{ hex: "#881400", a: 255 },
	{ hex: "#e45c10", a: 255 },
	{ hex: "#fca044", a: 255 },
	{ hex: "#f8b800", a: 255 },

	{ hex: "#503000", a: 255 },
	{ hex: "#ac7c00", a: 255 },
	{ hex: "#f8d878", a: 255 },
	{ hex: "#d8f878", a: 255 },

	{ hex: "#005800", a: 255 },
	{ hex: "#00a800", a: 255 },
	{ hex: "#00b800", a: 255 },
	{ hex: "#58f898", a: 255 },

	{ hex: "#004058", a: 255 },
	{ hex: "#008888", a: 255 },
	{ hex: "#00e8d8", a: 255 },
	{ hex: "#3cbcfc", a: 255 },

	{ hex: "#0000bc", a: 255 },
	{ hex: "#0058f8", a: 255 },
	{ hex: "#6888fc", a: 255 },
	{ hex: "#b8b8f8", a: 255 },

	{ hex: "#4428bc", a: 255 },
	{ hex: "#940084", a: 255 },
	{ hex: "#d800cc", a: 255 },
	{ hex: "#f878f8", a: 255 }
];

function spClampByte(n) {
	const v = Math.round(Number(n));
	if (!Number.isFinite(v)) return 0;
	return Math.max(0, Math.min(255, v));
}

function spHexToRgb(hex) {
	const clean = String(hex || "").trim();
	const m = /^#([0-9a-fA-F]{6})$/.exec(clean);
	if (!m) return { r: 0, g: 0, b: 0 };
	const v = parseInt(m[1], 16);
	return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
}

function spRgbToHex(r, g, b) {
	const to2 = (n) => spClampByte(n).toString(16).padStart(2, "0");
	return "#" + to2(r) + to2(g) + to2(b);
}

function spColorToCss(col) {
	const rgb = spHexToRgb(col.hex);
	const a = spClampByte(col.a) / 255;
	return "rgba(" + rgb.r + "," + rgb.g + "," + rgb.b + "," + a.toFixed(3) + ")";
}

function spColorToRgba(col) {
	const rgb = spHexToRgb(col.hex);
	const a = spClampByte(col.a);
	if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
	return { r: rgb.r, g: rgb.g, b: rgb.b, a: a };
}

// Draws a swatch color. A partly transparent color gets a diagonal split from the top-right corner
// to the bottom-left corner: the upper-left triangle shows the color with its alpha over the
// checkerboard behind the swatch, and the bottom-right triangle shows it fully opaque.
function spApplySwatchColor(el, col) {
	const a = spClampByte(col.a);
	if (a > SP_ALPHA_NONE && a < SP_ALPHA_FULL) {
		const faded = spColorToCss({ hex: col.hex, a: a });
		const solid = spColorToCss({ hex: col.hex, a: SP_ALPHA_FULL });
		// Two triangles stretched to the swatch keep the split on the line from the top-right corner
		// to the bottom-left corner, even when the swatch is not square or is not shown yet.
		const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1' preserveAspectRatio='none'>"
			+ "<polygon points='0,0 1,0 0,1' fill='" + faded + "'/>"
			+ "<polygon points='1,0 1,1 0,1' fill='" + solid + "'/></svg>";
		el.style.background = "url(\"data:image/svg+xml," + encodeURIComponent(svg) + "\") center / 100% 100% no-repeat";
		return;
	}
	el.style.background = spColorToCss(col);
}

// Writes a paint color over one pixel using standard source-over blending, reading the pixel
// underneath from the given base pixels so repeated passes of one stroke start from the same color.
// A fully opaque color replaces the pixel, and a fully transparent paint color erases it.
function spBlendPaint(dst, p, rgba, base, bp) {
	if (rgba.a >= SP_ALPHA_FULL) {
		dst[p] = rgba.r;
		dst[p + 1] = rgba.g;
		dst[p + 2] = rgba.b;
		dst[p + 3] = SP_ALPHA_FULL;
		return;
	}
	if (rgba.a <= SP_ALPHA_NONE) {
		dst[p] = 0;
		dst[p + 1] = 0;
		dst[p + 2] = 0;
		dst[p + 3] = SP_ALPHA_NONE;
		return;
	}
	spBlendOver(dst, p, rgba.r, rgba.g, rgba.b, rgba.a, base, bp);
}

// Lays a source color with its own alpha over the base pixel. The result alpha adds the part of the
// base alpha the source lets through, and the result color is the weighted mix of both.
function spBlendOver(dst, p, sr, sg, sb, saByte, base, bp) {
	const sa = saByte / SP_ALPHA_FULL;
	const da = base[bp + 3] / SP_ALPHA_FULL;
	const keep = da * (1 - sa);
	const outA = sa + keep;
	if (outA <= 0) {
		dst[p] = 0;
		dst[p + 1] = 0;
		dst[p + 2] = 0;
		dst[p + 3] = SP_ALPHA_NONE;
		return;
	}
	dst[p] = Math.round((sr * sa + base[bp] * keep) / outA);
	dst[p + 1] = Math.round((sg * sa + base[bp + 1] * keep) / outA);
	dst[p + 2] = Math.round((sb * sa + base[bp + 2] * keep) / outA);
	dst[p + 3] = Math.round(outA * SP_ALPHA_FULL);
}

function spColorsEqual(a, b) {
	if (!a || !b) return false;
	if (a.a === 0 && b.a === 0) return true;
	return a.hex.toLowerCase() === b.hex.toLowerCase() && a.a === b.a;
}

function spClonePalette(list) {
	return list.map((c) => ({ hex: c.hex.toLowerCase(), a: spClampByte(c.a) }));
}

const SpritePaint = {
	host: null,
	el: {},

	// active tool, brush settings and zoom
	tool: SP_TOOL_PENCIL,
	brushSize: 1,
	brushShape: SP_SHAPE_SQUARE,
	zoom: 1,
	// view: auto-fit follows the viewport size; otherwise zoom and pan are the user's
	autoFit: true,
	panX: 0,
	panY: 0,
	showGrid: true,
	panDrag: null,

	// modifier keys held down, which change the cursor over the pixel canvas
	modShift: false,
	modCtrl: false,
	modAlt: false,

	// the cursor picture drawn over the pixel canvas, and where the mouse is
	cursorEl: null,
	cursorInside: false,
	cursorX: 0,
	cursorY: 0,
	lastMiddleDown: 0,

	// palette and active left/right colors
	palette: [],
	leftIndex: 1,
	rightIndex: 0,
	leftColor: { hex: "#000000", a: 255 },
	rightColor: { hex: "#000000", a: 0 },
	editingSwatchIndex: -1,

	// selection mask for the current frame dimensions
	selW: 0,
	selH: 0,
	selMask: null,

	// copied pixels and mask, shared across frames and also used by the stamp brush
	clipboard: null,

	// active pointer operation: paint, selectRect, or moveSel
	drag: null,
	hoverPixel: null,

	// per-sprite undo and redo stacks
	undoStack: [],
	redoStack: [],

	// animation phase for the dashed selection outline
	lastDashPhase: 0,

	init(host) {
		this.host = host;
		this.bindElements();
		this.loadPalette();
		this.bindEvents();
		this.renderPalette();
		this.syncToolUi();
		this.createToolCursor();
		this.updateToolCursor();
		this.syncBrushUi();
		this.syncActionButtons();
	},

	bindElements() {
		const byId = (id) => document.getElementById(id);
		this.el = {
			stage: byId("sp_stage"),
			canvas: byId("sp_canvas"),
			frameReadout: byId("sp_frame_readout"),
			zoomReadout: byId("sp_zoom_readout"),
			hoverReadout: byId("sp_hover_readout"),
			btnPrev: byId("sp_btn_prev"),
			btnNext: byId("sp_btn_next"),
			btnFit: byId("sp_btn_fit"),
			gridToggle: byId("sp_grid_toggle"),

			toolPencil: byId("sp_tool_pencil"),
			toolSelect: byId("sp_tool_select"),
			toolFill: byId("sp_tool_fill"),
			toolPick: byId("sp_tool_pick"),
			toolMove: byId("sp_tool_move"),

			btnUndo: byId("sp_btn_undo"),
			btnRedo: byId("sp_btn_redo"),

			brushSize: byId("sp_brush_size"),
			shapeSquare: byId("sp_shape_square"),
			shapeCircle: byId("sp_shape_circle"),
			shapeSelect: byId("sp_shape_select"),
			shapeStamp: byId("sp_shape_stamp"),

			btnCopy: byId("sp_btn_copy"),
			btnCut: byId("sp_btn_cut"),
			btnPaste: byId("sp_btn_paste"),
			btnClearSel: byId("sp_btn_clear_sel"),
			btnDeselect: byId("sp_btn_deselect"),

			leftSwatch: byId("sp_left_swatch"),
			rightSwatch: byId("sp_right_swatch"),
			leftInfo: byId("sp_left_info"),
			rightInfo: byId("sp_right_info"),
			paletteGrid: byId("sp_palette_grid"),
			btnPalAdd: byId("sp_pal_add"),
			btnPalRemove: byId("sp_pal_remove"),
			btnPalFromSprite: byId("sp_pal_from_sprite"),
			btnPalReset: byId("sp_pal_reset"),

			colorDialog: byId("sp_color_dialog"),
			colorPicker: byId("sp_color_picker"),
			colorHex: byId("sp_color_hex"),
			colorAlpha: byId("sp_color_alpha"),
			colorAlphaVal: byId("sp_color_alpha_val"),
			colorPreview: byId("sp_color_preview"),
			colorOk: byId("sp_color_ok"),
			colorCancel: byId("sp_color_cancel")
		};
	},

	bindEvents() {
		this.el.toolPencil.addEventListener("click", () => this.setTool(SP_TOOL_PENCIL));
		this.el.toolSelect.addEventListener("click", () => this.setTool(SP_TOOL_SELECT));
		this.el.toolFill.addEventListener("click", () => this.setTool(SP_TOOL_FILL));
		this.el.toolPick.addEventListener("click", () => this.setTool(SP_TOOL_PICK));
		this.el.toolMove.addEventListener("click", () => this.setTool(SP_TOOL_MOVE));

		this.el.btnUndo.addEventListener("click", () => this.undo());
		this.el.btnRedo.addEventListener("click", () => this.redo());

		this.el.brushSize.addEventListener("input", () => {
			const v = parseInt(this.el.brushSize.value, 10);
			if (Number.isInteger(v)) {
				this.brushSize = Math.max(SP_BRUSH_MIN, Math.min(SP_BRUSH_MAX, v));
				this.draw();
			}
		});
		this.el.brushSize.addEventListener("change", () => {
			const v = parseInt(this.el.brushSize.value, 10);
			this.brushSize = Number.isInteger(v) ? Math.max(SP_BRUSH_MIN, Math.min(SP_BRUSH_MAX, v)) : SP_BRUSH_MIN;
			this.el.brushSize.value = String(this.brushSize);
			this.draw();
		});

		this.el.shapeSquare.addEventListener("click", () => this.setBrushShape(SP_SHAPE_SQUARE));
		this.el.shapeCircle.addEventListener("click", () => this.setBrushShape(SP_SHAPE_CIRCLE));
		this.el.shapeSelect.addEventListener("click", () => this.setBrushShape(SP_SHAPE_SELECT));
		this.el.shapeStamp.addEventListener("click", () => this.setBrushShape(SP_SHAPE_STAMP));

		this.el.btnCopy.addEventListener("click", () => this.copySelection());
		this.el.btnCut.addEventListener("click", () => this.cutSelection());
		this.el.btnPaste.addEventListener("click", () => this.pasteSelection());
		this.el.btnClearSel.addEventListener("click", () => this.clearSelectionPixels());
		this.el.btnDeselect.addEventListener("click", () => this.clearSelection());

		this.el.btnPrev.addEventListener("click", () => this.host.stepFrame(-1));
		this.el.btnNext.addEventListener("click", () => this.host.stepFrame(1));
		this.el.btnFit.addEventListener("click", () => this.fitView());
		this.el.gridToggle.addEventListener("change", () => {
			this.showGrid = this.el.gridToggle.checked;
			this.draw();
		});

		this.el.stage.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
		this.el.stage.addEventListener("mousedown", (e) => {
			if (e.button === 1) e.preventDefault();
		});
		this.el.stage.addEventListener("auxclick", (e) => {
			if (e.button === 1) e.preventDefault();
		});

		this.el.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
		this.el.canvas.addEventListener("mousedown", (e) => this.onMouseDown(e));
		window.addEventListener("mousemove", (e) => this.onMouseMove(e));
		window.addEventListener("mouseup", (e) => this.onMouseUp(e));
		window.addEventListener("keydown", (e) => this.onModifierKeys(e));
		window.addEventListener("keyup", (e) => this.onModifierKeys(e));
		window.addEventListener("blur", () => {
			this.modShift = false;
			this.modCtrl = false;
			this.modAlt = false;
			if (!this.panDrag) this.updateToolCursor();
		});
		this.el.canvas.addEventListener("mouseleave", () => {
			this.cursorInside = false;
			this.updateToolCursor();
			if (this.drag) return;
			this.hoverPixel = null;
			this.updateHoverReadout();
			this.draw();
		});

		this.el.paletteGrid.addEventListener("contextmenu", (e) => e.preventDefault());
		this.el.btnPalAdd.addEventListener("click", () => this.addSwatch());
		this.el.btnPalRemove.addEventListener("click", () => this.removeSwatch());
		this.el.btnPalFromSprite.addEventListener("click", () => this.grabPaletteFromSprite());
		this.el.btnPalReset.addEventListener("click", () => this.resetPalette());

		this.el.colorPicker.addEventListener("input", () => {
			this.el.colorHex.value = this.el.colorPicker.value.toLowerCase();
			this.updateColorDialogPreview();
		});
		this.el.colorHex.addEventListener("input", () => {
			const clean = this.el.colorHex.value.trim();
			if (/^#[0-9a-fA-F]{6}$/.test(clean)) this.el.colorPicker.value = clean.toLowerCase();
			this.updateColorDialogPreview();
		});
		this.el.colorAlpha.addEventListener("input", () => {
			this.el.colorAlphaVal.textContent = this.el.colorAlpha.value;
			this.updateColorDialogPreview();
		});
		this.el.colorOk.addEventListener("click", () => this.commitColorDialog());

		for (const [box, slot] of [[this.el.leftSwatch.parentElement, "left"], [this.el.rightSwatch.parentElement, "right"]]) {
			box.classList.add("editable");
			box.title = "Double-click to edit this color";
			box.addEventListener("dblclick", (e) => {
				e.preventDefault();
				this.openActiveColorDialog(slot);
			});
		}
		this.el.colorCancel.addEventListener("click", () => this.el.colorDialog.close());
	},

	// ---- sprite lifecycle hooks

	onSpriteLoaded() {
		this.undoStack = [];
		this.redoStack = [];
		this.drag = null;
		this.panDrag = null;
		this.hoverPixel = null;
		this.autoFit = true;
		this.clearSelection();
		this.syncActionButtons();
		this.draw();
	},

	onFrameChanged() {
		if (this.drag && this.drag.kind === "moveSel") this.commitMoveSelection();
		if (this.drag && this.drag.kind === "movePixel") this.commitMovePixel();
		this.syncFrameReadout();
		this.draw();
	},

	onLayoutChanged() {
		this.draw();
	},

	// ---- tool and brush state

	setTool(tool) {
		if (this.drag && this.drag.kind === "moveSel") this.commitMoveSelection();
		if (this.drag && this.drag.kind === "movePixel") this.commitMovePixel();
		this.tool = tool;
		this.syncToolUi();
		this.updateToolCursor();
		this.draw();
	},

	// Remember which modifier keys are held, so the cursor can show the action they give.
	onModifierKeys(e) {
		const shift = e.shiftKey;
		const ctrl = e.ctrlKey || e.metaKey;
		const alt = e.altKey;
		if (shift === this.modShift && ctrl === this.modCtrl && alt === this.modAlt) return;
		this.modShift = shift;
		this.modCtrl = ctrl;
		this.modAlt = alt;
		if (!this.panDrag) this.updateToolCursor();
	},

	// Make the picture that stands in for the browser cursor over the pixel canvas.
	// It ignores the mouse, so clicks and movement still reach the canvas underneath.
	createToolCursor() {
		const img = document.createElement("img");
		img.alt = "";
		img.draggable = false;
		img.style.position = "fixed";
		img.style.left = "0";
		img.style.top = "0";
		img.style.width = SP_CURSOR_SIZE + "px";
		img.style.height = SP_CURSOR_SIZE + "px";
		img.style.pointerEvents = "none";
		img.style.zIndex = "1000";
		img.style.imageRendering = "pixelated";
		img.style.display = "none";
		document.body.appendChild(img);
		this.cursorEl = img;
		this.el.canvas.style.cursor = "none";
	},

	// Remember where the mouse is, and whether it is over the pixel canvas.
	// Anything covering the canvas, such as an open dialog, means the mouse is not over the canvas.
	trackCursor(e) {
		this.cursorX = e.clientX;
		this.cursorY = e.clientY;
		this.cursorInside = document.elementFromPoint(e.clientX, e.clientY) === this.el.canvas;
		this.updateToolCursor();
	},

	// The cursor over the pixel canvas follows the tool: a pencil, a paint bucket for fill,
	// a dropper for pick, the four arrow cross for move, and the arrow for select.
	// Held modifier keys take over while they are down, matching the action they give on click:
	// Shift, including Ctrl with Shift, shows the select arrow, Ctrl shows the dropper, and Alt shows the paint bucket.
	// While panning with the middle button, the browser's grabbing hand is shown instead.
	updateToolCursor() {
		if (!this.cursorEl) return;
		if (this.panDrag) {
			this.cursorEl.style.display = "none";
			this.el.canvas.style.cursor = "grabbing";
			return;
		}
		this.el.canvas.style.cursor = "none";
		let cursor = SP_CURSOR_ARROW;
		if (this.tool === SP_TOOL_PENCIL) cursor = SP_CURSOR_PENCIL;
		else if (this.tool === SP_TOOL_FILL) cursor = SP_CURSOR_FILL;
		else if (this.tool === SP_TOOL_PICK) cursor = SP_CURSOR_PICK;
		else if (this.tool === SP_TOOL_MOVE) cursor = SP_CURSOR_MOVE;
		if (this.modCtrl && this.modShift) cursor = SP_CURSOR_ARROW;
		else if (this.modShift && !this.modCtrl && !this.modAlt) cursor = SP_CURSOR_ARROW;
		else if (this.modCtrl && !this.modShift && !this.modAlt) cursor = SP_CURSOR_PICK;
		else if (this.modAlt && !this.modCtrl && !this.modShift) cursor = SP_CURSOR_FILL;
		if (this.cursorEl.getAttribute("src") !== cursor.src) this.cursorEl.setAttribute("src", cursor.src);
		this.cursorEl.style.left = (this.cursorX - cursor.x) + "px";
		this.cursorEl.style.top = (this.cursorY - cursor.y) + "px";
		this.cursorEl.style.display = this.cursorInside ? "block" : "none";
	},

	syncToolUi() {
		this.el.toolPencil.classList.toggle("active", this.tool === SP_TOOL_PENCIL);
		this.el.toolSelect.classList.toggle("active", this.tool === SP_TOOL_SELECT);
		this.el.toolFill.classList.toggle("active", this.tool === SP_TOOL_FILL);
		this.el.toolPick.classList.toggle("active", this.tool === SP_TOOL_PICK);
		this.el.toolMove.classList.toggle("active", this.tool === SP_TOOL_MOVE);
	},

	setBrushShape(shape) {
		this.brushShape = shape;
		this.syncBrushUi();
		this.draw();
	},

	syncBrushUi() {
		this.el.brushSize.value = String(this.brushSize);
		const sized = this.brushShape === SP_SHAPE_SQUARE || this.brushShape === SP_SHAPE_CIRCLE;
		this.el.brushSize.disabled = !sized;
		this.el.shapeSquare.classList.toggle("active", this.brushShape === SP_SHAPE_SQUARE);
		this.el.shapeCircle.classList.toggle("active", this.brushShape === SP_SHAPE_CIRCLE);
		this.el.shapeSelect.classList.toggle("active", this.brushShape === SP_SHAPE_SELECT);
		this.el.shapeStamp.classList.toggle("active", this.brushShape === SP_SHAPE_STAMP);
	},

	syncActionButtons() {
		const hasSel = this.hasSelection();
		this.el.btnUndo.disabled = this.undoStack.length === 0;
		this.el.btnRedo.disabled = this.redoStack.length === 0;
		this.el.btnCopy.disabled = !hasSel;
		this.el.btnCut.disabled = !hasSel;
		this.el.btnPaste.disabled = this.clipboard === null;
		this.el.btnClearSel.disabled = !hasSel;
		this.el.btnDeselect.disabled = !hasSel;
	},

	syncFrameReadout() {
		const total = this.host.validFrameCount();
		const cur = this.currentFrameIndex();
		this.el.frameReadout.textContent = "Frame " + (cur + 1) + " / " + total;
	},

	currentFrameIndex() {
		const total = this.host.validFrameCount();
		return Math.floor(this.host.framePos) % total;
	},

	frameRect() {
		const fw = this.host.effectiveFrameW();
		const fh = this.host.effectiveFrameH();
		const idx = this.currentFrameIndex();
		const srcX = idx * fw;
		const copyW = Math.max(0, Math.min(fw, this.host.stripWidth - srcX));
		const copyH = Math.max(0, Math.min(fh, this.host.stripHeight));
		return { idx: idx, x: srcX, y: 0, w: copyW, h: copyH, fw: fw, fh: fh };
	},

	readFrameImageData(rect) {
		const ctx = this.host.stripCtx;
		if (!ctx || rect.w <= 0 || rect.h <= 0) return null;
		return ctx.getImageData(rect.x, rect.y, rect.w, rect.h);
	},

	writeFrameImageData(rect, imgData) {
		const ctx = this.host.stripCtx;
		if (!ctx || !imgData) return;
		ctx.putImageData(imgData, rect.x, rect.y);
		this.host.onPixelsEdited();
	},

	// ---- selection mask helpers

	ensureSelectionSize(w, h) {
		if (this.selW === w && this.selH === h && this.selMask !== null) return;
		this.selW = w;
		this.selH = h;
		this.selMask = w > 0 && h > 0 ? new Uint8Array(w * h) : null;
	},

	hasSelection() {
		if (!this.selMask) return false;
		for (let i = 0; i < this.selMask.length; i++) {
			if (this.selMask[i] !== 0) return true;
		}
		return false;
	},

	isSelected(x, y) {
		if (!this.selMask || x < 0 || y < 0 || x >= this.selW || y >= this.selH) return false;
		return this.selMask[y * this.selW + x] !== 0;
	},

	clearSelection() {
		if (this.drag && this.drag.kind === "moveSel") this.commitMoveSelection();
		if (this.drag && this.drag.kind === "movePixel") this.commitMovePixel();
		if (this.selMask) this.selMask.fill(0);
		this.syncActionButtons();
		this.draw();
	},

	applyRectToSelection(x0, y0, x1, y1, mode) {
		const rect = this.frameRect();
		this.ensureSelectionSize(rect.w, rect.h);
		if (!this.selMask) return;
		if (mode === "replace") this.selMask.fill(0);
		const minX = Math.max(0, Math.min(x0, x1));
		const maxX = Math.min(rect.w - 1, Math.max(x0, x1));
		const minY = Math.max(0, Math.min(y0, y1));
		const maxY = Math.min(rect.h - 1, Math.max(y0, y1));
		const val = mode === "sub" ? 0 : 1;
		for (let y = minY; y <= maxY; y++) {
			const row = y * rect.w;
			for (let x = minX; x <= maxX; x++) this.selMask[row + x] = val;
		}
		this.syncActionButtons();
	},

	selectionBounds() {
		if (!this.selMask) return null;
		let minX = this.selW;
		let minY = this.selH;
		let maxX = -1;
		let maxY = -1;
		for (let y = 0; y < this.selH; y++) {
			const row = y * this.selW;
			for (let x = 0; x < this.selW; x++) {
				if (this.selMask[row + x] === 0) continue;
				if (x < minX) minX = x;
				if (y < minY) minY = y;
				if (x > maxX) maxX = x;
				if (y > maxY) maxY = y;
			}
		}
		if (maxX < minX) return null;
		return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
	},

	// ---- undo / redo

	// The whole strip, its size, the frame fields, origin and mask, so frame edits and resizes
	// undo together with pixel edits.
	captureState() {
		const host = this.host;
		const ctx = host.stripCtx;
		if (!ctx) return null;
		return {
			stripW: host.stripWidth,
			stripH: host.stripHeight,
			pixels: ctx.getImageData(0, 0, host.stripWidth, host.stripHeight),
			form: JSON.parse(JSON.stringify(host.form)),
			framePos: Math.floor(host.framePos)
		};
	},

	statesEqual(a, b) {
		if (a.stripW !== b.stripW || a.stripH !== b.stripH) return false;
		const fa = a.form;
		const fb = b.form;
		for (const k of ["w", "h", "frames", "ox", "oy", "maskX", "maskY", "maskW", "maskH", "maskR", "frameNames"]) {
			if (fa[k] !== fb[k]) return false;
		}
		const pa = a.pixels.data;
		const pb = b.pixels.data;
		for (let i = 0; i < pa.length; i++) {
			if (pa[i] !== pb[i]) return false;
		}
		return true;
	},

	pushUndo(rect, beforeData, afterData) {
		const a = beforeData.data;
		const b = afterData.data;
		let changed = false;
		for (let i = 0; i < a.length; i++) {
			if (a[i] !== b[i]) {
				changed = true;
				break;
			}
		}
		if (!changed) return;
		const before = this.captureState();
		const after = this.captureState();
		if (!before || !after) return;
		// put the earlier frame pixels back into the copy of the whole strip
		for (let y = 0; y < rect.h; y++) {
			const src = y * rect.w * 4;
			const dst = ((rect.y + y) * before.stripW + rect.x) * 4;
			before.pixels.data.set(a.subarray(src, src + rect.w * 4), dst);
		}
		this.recordHistory(before, after);
	},

	recordHistory(before, after) {
		this.undoStack.push({ before: before, after: after });
		if (this.undoStack.length > SP_UNDO_LIMIT) this.undoStack.shift();
		this.redoStack = [];
		this.syncActionButtons();
	},

	// called before a frame edit or resize, paired with the finish call afterwards
	beginHistory() {
		return this.captureState();
	},

	finishHistory(before) {
		const after = this.captureState();
		if (!before || !after || this.statesEqual(before, after)) return;
		this.recordHistory(before, after);
	},

	applyHistoryState(state) {
		this.host.restoreEditState(state);
		this.selW = 0;
		this.selH = 0;
		this.selMask = null;
		this.drag = null;
		this.syncActionButtons();
	},

	undo() {
		if (this.drag && this.drag.kind === "moveSel") this.commitMoveSelection();
		if (this.drag && this.drag.kind === "movePixel") this.commitMovePixel();
		if (this.undoStack.length === 0) return;
		const entry = this.undoStack.pop();
		this.redoStack.push(entry);
		this.applyHistoryState(entry.before);
	},

	redo() {
		if (this.drag && this.drag.kind === "moveSel") this.commitMoveSelection();
		if (this.drag && this.drag.kind === "movePixel") this.commitMovePixel();
		if (this.redoStack.length === 0) return;
		const entry = this.redoStack.pop();
		this.undoStack.push(entry);
		this.applyHistoryState(entry.after);
	},

	// ---- selection clipboard and pixel actions

	copySelection() {
		if (!this.host.stripCtx) return false;
		const rect = this.frameRect();
		this.ensureSelectionSize(rect.w, rect.h);
		const bounds = this.selectionBounds();
		if (!bounds) return false;
		const img = this.readFrameImageData(rect);
		if (!img) return false;

		const data = new Uint8ClampedArray(bounds.w * bounds.h * 4);
		const mask = new Uint8Array(bounds.w * bounds.h);
		for (let y = 0; y < bounds.h; y++) {
			for (let x = 0; x < bounds.w; x++) {
				const sx = bounds.x + x;
				const sy = bounds.y + y;
				if (this.selMask[sy * rect.w + sx] === 0) continue;
				const di = y * bounds.w + x;
				mask[di] = 1;
				const si4 = (sy * rect.w + sx) * 4;
				const di4 = di * 4;
				data[di4] = img.data[si4];
				data[di4 + 1] = img.data[si4 + 1];
				data[di4 + 2] = img.data[si4 + 2];
				data[di4 + 3] = img.data[si4 + 3];
			}
		}
		this.clipboard = { x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h, data: data, mask: mask };
		this.syncActionButtons();
		this.host.setStatus("Copied " + bounds.w + " x " + bounds.h + " selection.");
		return true;
	},

	cutSelection() {
		if (!this.copySelection()) return;
		this.clearSelectionPixels();
	},

	clearSelectionPixels() {
		if (!this.host.stripCtx) return;
		const rect = this.frameRect();
		this.ensureSelectionSize(rect.w, rect.h);
		if (!this.hasSelection()) return;
		const before = this.readFrameImageData(rect);
		if (!before) return;
		const after = new ImageData(new Uint8ClampedArray(before.data), rect.w, rect.h);
		for (let i = 0; i < this.selMask.length; i++) {
			if (this.selMask[i] === 0) continue;
			const p = i * 4;
			after.data[p] = 0;
			after.data[p + 1] = 0;
			after.data[p + 2] = 0;
			after.data[p + 3] = 0;
		}
		this.writeFrameImageData(rect, after);
		this.pushUndo(rect, before, after);
	},

	pasteSelection() {
		if (!this.host.stripCtx || !this.clipboard) return;
		const rect = this.frameRect();
		this.ensureSelectionSize(rect.w, rect.h);
		const before = this.readFrameImageData(rect);
		if (!before) return;
		const after = new ImageData(new Uint8ClampedArray(before.data), rect.w, rect.h);
		const clip = this.clipboard;
		this.selMask.fill(0);
		for (let y = 0; y < clip.h; y++) {
			const ty = clip.y + y;
			if (ty < 0 || ty >= rect.h) continue;
			for (let x = 0; x < clip.w; x++) {
				const tx = clip.x + x;
				if (tx < 0 || tx >= rect.w) continue;
				const ci = y * clip.w + x;
				if (clip.mask[ci] === 0) continue;
				this.selMask[ty * rect.w + tx] = 1;
				const ci4 = ci * 4;
				const ti4 = (ty * rect.w + tx) * 4;
				after.data[ti4] = clip.data[ci4];
				after.data[ti4 + 1] = clip.data[ci4 + 1];
				after.data[ti4 + 2] = clip.data[ci4 + 2];
				after.data[ti4 + 3] = clip.data[ci4 + 3];
			}
		}
		this.writeFrameImageData(rect, after);
		this.pushUndo(rect, before, after);
		this.syncActionButtons();
		this.draw();
	},

	// ---- painting, fill and eyedropper

	brushOffsets() {
		const offsets = [];
		if (this.brushShape === SP_SHAPE_SQUARE) {
			const s = this.brushSize;
			const start = -Math.floor(s / 2);
			for (let dy = 0; dy < s; dy++) {
				for (let dx = 0; dx < s; dx++) offsets.push([start + dx, start + dy]);
			}
			return offsets;
		}
		if (this.brushShape === SP_SHAPE_CIRCLE) {
			const s = this.brushSize;
			if (s <= 1) return [[0, 0]];
			const start = -Math.floor(s / 2);
			const c = s / 2;
			const r2 = c * c;
			for (let dy = 0; dy < s; dy++) {
				for (let dx = 0; dx < s; dx++) {
					const rx = dx + 0.5 - c;
					const ry = dy + 0.5 - c;
					if (rx * rx + ry * ry <= r2) offsets.push([start + dx, start + dy]);
				}
			}
			return offsets;
		}
		if (this.brushShape === SP_SHAPE_SELECT) {
			const bounds = this.selectionBounds();
			if (!bounds) return [];
			const cx = Math.floor(bounds.w / 2);
			const cy = Math.floor(bounds.h / 2);
			for (let y = 0; y < bounds.h; y++) {
				for (let x = 0; x < bounds.w; x++) {
					if (this.selMask[(bounds.y + y) * this.selW + (bounds.x + x)] !== 0) {
						offsets.push([x - cx, y - cy]);
					}
				}
			}
			return offsets;
		}
		return [];
	},

	// The stroke remembers which pixels it already painted, so each pixel is blended only once
	// per stroke, starting from the frame pixels as they were before the stroke.
	stampAt(imgData, w, h, px, py, rgba, offsets, stroke) {
		if (this.brushShape === SP_SHAPE_STAMP) {
			const clip = this.clipboard;
			if (!clip) return;
			const cx = Math.floor(clip.w / 2);
			const cy = Math.floor(clip.h / 2);
			for (let y = 0; y < clip.h; y++) {
				const ty = py + y - cy;
				if (ty < 0 || ty >= h) continue;
				for (let x = 0; x < clip.w; x++) {
					const tx = px + x - cx;
					if (tx < 0 || tx >= w) continue;
					const ci = y * clip.w + x;
					if (clip.mask[ci] === 0) continue;
					const ci4 = ci * 4;
					if (clip.data[ci4 + 3] === 0) continue;
					const ti = ty * w + tx;
					if (stroke.painted[ti] !== 0) continue;
					stroke.painted[ti] = 1;
					const ti4 = ti * 4;
					const ca = clip.data[ci4 + 3];
					if (ca >= SP_ALPHA_FULL) {
						imgData.data[ti4] = clip.data[ci4];
						imgData.data[ti4 + 1] = clip.data[ci4 + 1];
						imgData.data[ti4 + 2] = clip.data[ci4 + 2];
						imgData.data[ti4 + 3] = clip.data[ci4 + 3];
					} else {
						// a partly transparent copied pixel blends over the pixel underneath
						spBlendOver(imgData.data, ti4, clip.data[ci4], clip.data[ci4 + 1], clip.data[ci4 + 2], ca, stroke.base, ti4);
					}
				}
			}
			return;
		}
		for (const [dx, dy] of offsets) {
			const tx = px + dx;
			const ty = py + dy;
			if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
			const ti = ty * w + tx;
			if (stroke.painted[ti] !== 0) continue;
			stroke.painted[ti] = 1;
			const p = ti * 4;
			spBlendPaint(imgData.data, p, rgba, stroke.base, p);
		}
	},

	paintLine(imgData, w, h, x0, y0, x1, y1, rgba, offsets, stroke) {
		let cx = x0;
		let cy = y0;
		const dx = Math.abs(x1 - x0);
		const dy = Math.abs(y1 - y0);
		const sx = x0 < x1 ? 1 : -1;
		const sy = y0 < y1 ? 1 : -1;
		let err = dx - dy;
		while (true) {
			this.stampAt(imgData, w, h, cx, cy, rgba, offsets, stroke);
			if (cx === x1 && cy === y1) break;
			const e2 = err * 2;
			if (e2 > -dy) { err -= dy; cx += sx; }
			if (e2 < dx) { err += dx; cy += sy; }
		}
	},

	doFill(px, py, col) {
		const rect = this.frameRect();
		this.ensureSelectionSize(rect.w, rect.h);
		const before = this.readFrameImageData(rect);
		if (!before) return;
		const after = new ImageData(new Uint8ClampedArray(before.data), rect.w, rect.h);
		const rgba = spColorToRgba(col);

		if (this.hasSelection()) {
			for (let i = 0; i < this.selMask.length; i++) {
				if (this.selMask[i] === 0) continue;
				const p = i * 4;
				spBlendPaint(after.data, p, rgba, before.data, p);
			}
			this.writeFrameImageData(rect, after);
			this.pushUndo(rect, before, after);
			return;
		}

		if (px < 0 || py < 0 || px >= rect.w || py >= rect.h) return;
		const start = (py * rect.w + px) * 4;
		const sr = after.data[start];
		const sg = after.data[start + 1];
		const sb = after.data[start + 2];
		const sa = after.data[start + 3];
		// a partly transparent fill still changes a pixel that already has the same color,
		// so only an opaque fill or erase that matches the clicked pixel stops here
		const partial = rgba.a > SP_ALPHA_NONE && rgba.a < SP_ALPHA_FULL;
		if (!partial && sr === rgba.r && sg === rgba.g && sb === rgba.b && sa === rgba.a) return;

		const visited = new Uint8Array(rect.w * rect.h);
		const stack = [py * rect.w + px];
		visited[py * rect.w + px] = 1;
		while (stack.length > 0) {
			const idx = stack.pop();
			const p = idx * 4;
			spBlendPaint(after.data, p, rgba, before.data, p);
			const x = idx % rect.w;
			const y = (idx - x) / rect.w;
			const neighbors = [];
			if (x > 0) neighbors.push(idx - 1);
			if (x + 1 < rect.w) neighbors.push(idx + 1);
			if (y > 0) neighbors.push(idx - rect.w);
			if (y + 1 < rect.h) neighbors.push(idx + rect.w);
			for (const ni of neighbors) {
				if (visited[ni] !== 0) continue;
				const np = ni * 4;
				if (after.data[np] !== sr || after.data[np + 1] !== sg || after.data[np + 2] !== sb || after.data[np + 3] !== sa) continue;
				visited[ni] = 1;
				stack.push(ni);
			}
		}
		this.writeFrameImageData(rect, after);
		this.pushUndo(rect, before, after);
	},

	doEyedropper(px, py, isRight) {
		const rect = this.frameRect();
		if (px < 0 || py < 0 || px >= rect.w || py >= rect.h) return;
		const img = this.readFrameImageData(rect);
		if (!img) return;
		const p = (py * rect.w + px) * 4;
		const a = img.data[p + 3];
		const picked = a === 0
			? { hex: "#000000", a: 0 }
			: { hex: spRgbToHex(img.data[p], img.data[p + 1], img.data[p + 2]), a: a };
		const match = this.palette.findIndex((c) => spColorsEqual(c, picked));
		if (isRight) {
			this.rightColor = picked;
			this.rightIndex = match;
		} else {
			this.leftColor = picked;
			this.leftIndex = match;
		}
		this.renderPalette();
	},

	// ---- pointer handling on the frame canvas

	pixelFromMouse(e) {
		const cvs = this.el.canvas;
		const rect = cvs.getBoundingClientRect();
		const scaleX = rect.width ? (cvs.width / rect.width) : 1;
		const scaleY = rect.height ? (cvs.height / rect.height) : 1;
		const cx = (e.clientX - rect.left) * scaleX;
		const cy = (e.clientY - rect.top) * scaleY;
		return {
			x: Math.floor((cx - this.panX) / this.zoom),
			y: Math.floor((cy - this.panY) / this.zoom)
		};
	},

	// ---- zoom and pan of the pixel editor view

	stagePos(e) {
		const cvs = this.el.canvas;
		const rect = cvs.getBoundingClientRect();
		const scaleX = rect.width ? (cvs.width / rect.width) : 1;
		const scaleY = rect.height ? (cvs.height / rect.height) : 1;
		return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
	},

	fitView() {
		this.autoFit = true;
		this.draw();
	},

	onWheel(e) {
		if (!this.host || !this.host.image) return;
		e.preventDefault();
		if (e.deltaY === 0) return;
		// The zoom stays a whole number so sprite pixels stay crisp. At low zoom, rounding can leave
		// the zoom unchanged, so it moves by at least one in the direction of the wheel.
		const zoomIn = e.deltaY < 0;
		let next = Math.round(zoomIn ? this.zoom * SP_ZOOM_FACTOR : this.zoom / SP_ZOOM_FACTOR);
		if (zoomIn && next <= this.zoom) next = this.zoom + 1;
		if (!zoomIn && next >= this.zoom) next = this.zoom - 1;
		next = Math.max(1, Math.min(SP_ZOOM_MAX, next));
		if (next === this.zoom) return;
		const p = this.stagePos(e);
		const sx = (p.x - this.panX) / this.zoom;
		const sy = (p.y - this.panY) / this.zoom;
		this.panX = p.x - sx * next;
		this.panY = p.y - sy * next;
		this.zoom = next;
		this.autoFit = false;
		this.draw();
	},

	startPan(e) {
		e.preventDefault();
		const now = performance.now();
		if (now - this.lastMiddleDown <= SP_MIDDLE_DOUBLE_MS) {
			this.lastMiddleDown = 0;
			this.fitView();
			return;
		}
		this.lastMiddleDown = now;
		const p = this.stagePos(e);
		this.panDrag = { startX: p.x, startY: p.y, panX: this.panX, panY: this.panY };
		this.updateToolCursor();
	},

	onMouseDown(e) {
		if (!this.host.stripCtx) return;
		if (e.button === 1) {
			this.startPan(e);
			return;
		}
		if (e.button !== 0 && e.button !== 2) return;
		e.preventDefault();
		const isRight = e.button === 2;
		const col = isRight ? this.rightColor : this.leftColor;
		const pix = this.pixelFromMouse(e);
		const rect = this.frameRect();
		this.ensureSelectionSize(rect.w, rect.h);

		// modifier shortcuts override the active tool
		const ctrl = e.ctrlKey || e.metaKey;
		if (ctrl && e.shiftKey) {
			this.startSelectRect(pix, "sub");
			return;
		}
		if (e.shiftKey && !ctrl && !e.altKey) {
			this.startSelectRect(pix, "add");
			return;
		}
		if (ctrl && !e.shiftKey && !e.altKey) {
			this.doEyedropper(pix.x, pix.y, isRight);
			return;
		}
		if (e.altKey && !ctrl && !e.shiftKey) {
			this.doFill(pix.x, pix.y, col);
			return;
		}

		// active tool behaviour
		if (this.tool === SP_TOOL_PICK) {
			this.doEyedropper(pix.x, pix.y, isRight);
			return;
		}
		if (this.tool === SP_TOOL_FILL) {
			this.doFill(pix.x, pix.y, col);
			return;
		}
		if (this.tool === SP_TOOL_MOVE) {
			if (isRight) return;
			if (this.hasSelection()) {
				this.startMoveSelection(rect, pix);
			} else if (pix.x >= 0 && pix.y >= 0 && pix.x < rect.w && pix.y < rect.h) {
				this.startMovePixel(rect, pix);
			}
			return;
		}
		if (this.tool === SP_TOOL_SELECT) {
			if (!isRight && this.isSelected(pix.x, pix.y)) {
				this.startMoveSelection(rect, pix);
			} else {
				this.startSelectRect(pix, "replace");
			}
			return;
		}

		// pencil stroke
		if (this.brushShape === SP_SHAPE_SELECT && !this.hasSelection()) {
			this.host.setStatus("Make a selection first to paint with the selection shape.");
			return;
		}
		if (this.brushShape === SP_SHAPE_STAMP && !this.clipboard) {
			this.host.setStatus("Copy a selection first to paint with the stamp brush.");
			return;
		}
		const before = this.readFrameImageData(rect);
		if (!before) return;
		const work = new ImageData(new Uint8ClampedArray(before.data), rect.w, rect.h);
		const rgba = spColorToRgba(col);
		const offsets = this.brushOffsets();
		const stroke = { base: before.data, painted: new Uint8Array(rect.w * rect.h) };
		this.stampAt(work, rect.w, rect.h, pix.x, pix.y, rgba, offsets, stroke);
		this.writeFrameImageData(rect, work);
		this.drag = {
			kind: "paint",
			rect: rect,
			before: before,
			work: work,
			rgba: rgba,
			offsets: offsets,
			stroke: stroke,
			lastX: pix.x,
			lastY: pix.y
		};
	},

	startSelectRect(pix, mode) {
		this.drag = {
			kind: "selectRect",
			mode: mode,
			startX: pix.x,
			startY: pix.y,
			curX: pix.x,
			curY: pix.y,
			moved: false
		};
		this.draw();
	},

	// With nothing selected, the move tool lifts the single pixel that was pressed.
	startMovePixel(rect, pix) {
		const before = this.readFrameImageData(rect);
		if (!before) return;
		const base = new ImageData(new Uint8ClampedArray(before.data), rect.w, rect.h);
		const p = (pix.y * rect.w + pix.x) * 4;
		const pixel = [before.data[p], before.data[p + 1], before.data[p + 2], before.data[p + 3]];
		base.data[p] = 0;
		base.data[p + 1] = 0;
		base.data[p + 2] = 0;
		base.data[p + 3] = 0;
		this.drag = {
			kind: "movePixel",
			rect: rect,
			before: before,
			base: base,
			pixel: pixel,
			startX: pix.x,
			startY: pix.y,
			dx: 0,
			dy: 0
		};
		this.updateMovePixelPreview();
	},

	composeMovedPixel(drag) {
		const w = drag.rect.w;
		const h = drag.rect.h;
		const out = new ImageData(new Uint8ClampedArray(drag.base.data), w, h);
		const tx = drag.startX + drag.dx;
		const ty = drag.startY + drag.dy;
		if (tx >= 0 && ty >= 0 && tx < w && ty < h) {
			const p = (ty * w + tx) * 4;
			out.data[p] = drag.pixel[0];
			out.data[p + 1] = drag.pixel[1];
			out.data[p + 2] = drag.pixel[2];
			out.data[p + 3] = drag.pixel[3];
			return { img: out, inside: true };
		}
		// dropped outside the frame, so the pixel goes back where it came from
		return { img: new ImageData(new Uint8ClampedArray(drag.before.data), w, h), inside: false };
	},

	updateMovePixelPreview() {
		const drag = this.drag;
		if (!drag || drag.kind !== "movePixel") return;
		this.writeFrameImageData(drag.rect, this.composeMovedPixel(drag).img);
	},

	commitMovePixel() {
		const drag = this.drag;
		if (!drag || drag.kind !== "movePixel") return;
		const composed = this.composeMovedPixel(drag);
		this.writeFrameImageData(drag.rect, composed.img);
		this.pushUndo(drag.rect, drag.before, composed.img);
		this.drag = null;
		this.draw();
	},

	startMoveSelection(rect, pix) {
		const before = this.readFrameImageData(rect);
		if (!before) return;
		const base = new ImageData(new Uint8ClampedArray(before.data), rect.w, rect.h);
		const lifted = new Uint8ClampedArray(before.data.length);
		const origMask = new Uint8Array(this.selMask);
		for (let i = 0; i < origMask.length; i++) {
			if (origMask[i] === 0) continue;
			const p = i * 4;
			lifted[p] = before.data[p];
			lifted[p + 1] = before.data[p + 1];
			lifted[p + 2] = before.data[p + 2];
			lifted[p + 3] = before.data[p + 3];
			base.data[p] = 0;
			base.data[p + 1] = 0;
			base.data[p + 2] = 0;
			base.data[p + 3] = 0;
		}
		this.drag = {
			kind: "moveSel",
			rect: rect,
			before: before,
			base: base,
			lifted: lifted,
			origMask: origMask,
			startX: pix.x,
			startY: pix.y,
			dx: 0,
			dy: 0
		};
		this.updateMovePreview();
	},

	composeMovedFrame(drag) {
		const w = drag.rect.w;
		const h = drag.rect.h;
		const out = new ImageData(new Uint8ClampedArray(drag.base.data), w, h);
		const nextMask = new Uint8Array(w * h);
		for (let y = 0; y < h; y++) {
			const ty = y + drag.dy;
			if (ty < 0 || ty >= h) continue;
			for (let x = 0; x < w; x++) {
				const si = y * w + x;
				if (drag.origMask[si] === 0) continue;
				const tx = x + drag.dx;
				if (tx < 0 || tx >= w) continue;
				const ti = ty * w + tx;
				nextMask[ti] = 1;
				const si4 = si * 4;
				const ti4 = ti * 4;
				out.data[ti4] = drag.lifted[si4];
				out.data[ti4 + 1] = drag.lifted[si4 + 1];
				out.data[ti4 + 2] = drag.lifted[si4 + 2];
				out.data[ti4 + 3] = drag.lifted[si4 + 3];
			}
		}
		return { img: out, mask: nextMask };
	},

	updateMovePreview() {
		const drag = this.drag;
		if (!drag || drag.kind !== "moveSel") return;
		const composed = this.composeMovedFrame(drag);
		this.selMask = composed.mask;
		this.writeFrameImageData(drag.rect, composed.img);
	},

	commitMoveSelection() {
		const drag = this.drag;
		if (!drag || drag.kind !== "moveSel") return;
		const composed = this.composeMovedFrame(drag);
		this.selMask = composed.mask;
		this.writeFrameImageData(drag.rect, composed.img);
		this.pushUndo(drag.rect, drag.before, composed.img);
		this.drag = null;
		this.syncActionButtons();
		this.draw();
	},

	onMouseMove(e) {
		this.onModifierKeys(e);
		this.trackCursor(e);
		if (!this.host.stripCtx) return;
		if (this.panDrag) {
			const p = this.stagePos(e);
			this.panX = this.panDrag.panX + (p.x - this.panDrag.startX);
			this.panY = this.panDrag.panY + (p.y - this.panDrag.startY);
			this.autoFit = false;
			this.draw();
			return;
		}
		if (this.drag) {
			const pix = this.pixelFromMouse(e);
			this.hoverPixel = pix;
			this.updateHoverReadout();
			if (this.drag.kind === "paint") {
				if (pix.x !== this.drag.lastX || pix.y !== this.drag.lastY) {
					this.paintLine(
						this.drag.work,
						this.drag.rect.w,
						this.drag.rect.h,
						this.drag.lastX,
						this.drag.lastY,
						pix.x,
						pix.y,
						this.drag.rgba,
						this.drag.offsets,
						this.drag.stroke
					);
					this.drag.lastX = pix.x;
					this.drag.lastY = pix.y;
					this.writeFrameImageData(this.drag.rect, this.drag.work);
				}
				return;
			}
			if (this.drag.kind === "selectRect") {
				if (pix.x !== this.drag.curX || pix.y !== this.drag.curY) {
					this.drag.curX = pix.x;
					this.drag.curY = pix.y;
					this.drag.moved = true;
					this.draw();
				}
				return;
			}
			if (this.drag.kind === "movePixel") {
				const dx = pix.x - this.drag.startX;
				const dy = pix.y - this.drag.startY;
				if (dx !== this.drag.dx || dy !== this.drag.dy) {
					this.drag.dx = dx;
					this.drag.dy = dy;
					this.updateMovePixelPreview();
				}
				return;
			}
			if (this.drag.kind === "moveSel") {
				const dx = pix.x - this.drag.startX;
				const dy = pix.y - this.drag.startY;
				if (dx !== this.drag.dx || dy !== this.drag.dy) {
					this.drag.dx = dx;
					this.drag.dy = dy;
					this.updateMovePreview();
				}
				return;
			}
		}
		if (e.target !== this.el.canvas) return;
		const pix = this.pixelFromMouse(e);
		if (!this.hoverPixel || this.hoverPixel.x !== pix.x || this.hoverPixel.y !== pix.y) {
			this.hoverPixel = pix;
			this.updateHoverReadout();
			this.draw();
		}
	},

	onMouseUp() {
		if (this.panDrag) {
			this.panDrag = null;
			this.updateToolCursor();
		}
		if (!this.drag) return;
		const drag = this.drag;
		if (drag.kind === "paint") {
			this.pushUndo(drag.rect, drag.before, drag.work);
			this.drag = null;
			return;
		}
		if (drag.kind === "selectRect") {
			this.drag = null;
			if (drag.mode === "replace" && !drag.moved && this.hasSelection()) {
				this.clearSelection();
			} else {
				this.applyRectToSelection(drag.startX, drag.startY, drag.curX, drag.curY, drag.mode);
				this.draw();
			}
			return;
		}
		if (drag.kind === "moveSel") {
			this.commitMoveSelection();
		}
		if (drag.kind === "movePixel") {
			this.commitMovePixel();
		}
	},

	updateHoverReadout() {
		if (!this.hoverPixel) {
			this.el.hoverReadout.textContent = "Left/right click to draw";
			return;
		}
		const rect = this.frameRect();
		const x = this.hoverPixel.x;
		const y = this.hoverPixel.y;
		if (x < 0 || y < 0 || x >= rect.w || y >= rect.h) {
			this.el.hoverReadout.textContent = "Pixel: -";
			return;
		}
		this.el.hoverReadout.textContent = "Pixel: " + x + ", " + y;
	},

	// ---- palette storage, rendering and color picker

	loadPalette() {
		let loaded = null;
		try {
			const raw = localStorage.getItem(SP_PALETTE_KEY);
			if (raw) {
				const arr = JSON.parse(raw);
				if (Array.isArray(arr) && arr.length >= 2) {
					loaded = arr
						.filter((c) => c && typeof c.hex === "string" && /^#[0-9a-fA-F]{6}$/.test(c.hex))
						.map((c) => ({ hex: c.hex.toLowerCase(), a: spClampByte(c.a) }));
				}
			}
		} catch (e) {
			loaded = null;
		}
		this.palette = loaded && loaded.length >= 2 ? loaded : spClonePalette(SP_DEFAULT_PALETTE);
		// top-left swatch is always erase with zero alpha
		this.palette[0] = { hex: "#000000", a: 0 };
		this.leftIndex = Math.min(1, this.palette.length - 1);
		this.rightIndex = 0;
		this.leftColor = { hex: this.palette[this.leftIndex].hex, a: this.palette[this.leftIndex].a };
		this.rightColor = { hex: this.palette[0].hex, a: 0 };
	},

	savePalette() {
		try {
			localStorage.setItem(SP_PALETTE_KEY, JSON.stringify(this.palette));
		} catch (e) {}
	},

	// Shows the active left and right colors and highlights the matching swatches in place,
	// leaving the swatch buttons themselves alone so a double-click still reaches them.
	syncActiveColors() {
		spApplySwatchColor(this.el.leftSwatch, this.leftColor);
		this.el.leftSwatch.classList.toggle("is-erase", this.leftColor.a === 0);
		spApplySwatchColor(this.el.rightSwatch, this.rightColor);
		this.el.rightSwatch.classList.toggle("is-erase", this.rightColor.a === 0);
		this.el.leftInfo.textContent = this.leftColor.a === 0
			? "L: erase"
			: "L: " + this.leftColor.hex + (this.leftColor.a < 255 ? " a" + this.leftColor.a : "");
		this.el.rightInfo.textContent = this.rightColor.a === 0
			? "R: erase"
			: "R: " + this.rightColor.hex + (this.rightColor.a < 255 ? " a" + this.rightColor.a : "");
		const cells = this.el.paletteGrid.children;
		for (let i = 0; i < cells.length; i++) {
			cells[i].classList.toggle("is-left", i === this.leftIndex);
			cells[i].classList.toggle("is-right", i === this.rightIndex);
		}
	},

	renderPalette() {
		const grid = this.el.paletteGrid;
		grid.innerHTML = "";
		for (let i = 0; i < this.palette.length; i++) {
			const c = this.palette[i];
			const cell = document.createElement("button");
			cell.type = "button";
			cell.className = "sp-swatch";
			if (i === 0) cell.classList.add("is-erase");
			cell.title = i === 0
				? "Erase (alpha 0) — left or right click to assign"
				: c.hex + " (alpha " + c.a + ") — left/right click to assign, double-click to edit";

			const fill = document.createElement("span");
			fill.className = "sp-swatch-fill";
			spApplySwatchColor(fill, c);
			cell.appendChild(fill);

			cell.addEventListener("mousedown", (e) => {
				e.preventDefault();
				const picked = this.palette[i];
				if (e.button === 2) {
					this.rightIndex = i;
					this.rightColor = { hex: picked.hex, a: picked.a };
					this.syncActiveColors();
				} else if (e.button === 0) {
					this.leftIndex = i;
					this.leftColor = { hex: picked.hex, a: picked.a };
					this.syncActiveColors();
				}
			});
			if (i > 0) {
				cell.addEventListener("dblclick", (e) => {
					e.preventDefault();
					this.openColorDialog(i);
				});
			}
			grid.appendChild(cell);
		}
		this.el.btnPalRemove.disabled = this.palette.length <= 1;
		this.syncActiveColors();
	},

	openColorDialog(index) {
		if (index <= 0 || index >= this.palette.length) return;
		this.editingTarget = "swatch";
		const c = this.palette[index];
		this.editingSwatchIndex = index;
		this.el.colorPicker.value = c.hex;
		this.el.colorHex.value = c.hex;
		this.el.colorAlpha.value = String(c.a);
		this.el.colorAlphaVal.textContent = String(c.a);
		this.updateColorDialogPreview();
		this.el.colorDialog.showModal();
	},

	openActiveColorDialog(slot) {
		const c = slot === "left" ? this.leftColor : this.rightColor;
		this.editingTarget = slot;
		this.editingSwatchIndex = -1;
		const hex = c.a === 0 ? "#000000" : c.hex;
		this.el.colorPicker.value = hex;
		this.el.colorHex.value = hex;
		this.el.colorAlpha.value = String(c.a);
		this.el.colorAlphaVal.textContent = String(c.a);
		this.updateColorDialogPreview();
		this.el.colorDialog.showModal();
	},

	updateColorDialogPreview() {
		const rawHex = this.el.colorHex.value.trim();
		const hex = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex.toLowerCase() : this.el.colorPicker.value.toLowerCase();
		const a = spClampByte(this.el.colorAlpha.value);
		spApplySwatchColor(this.el.colorPreview, { hex: hex, a: a });
	},

	commitColorDialog() {
		const idx = this.editingSwatchIndex;
		const editingActive = this.editingTarget === "left" || this.editingTarget === "right";
		// editing an active color directly uses no palette index, so the swatch range check
		// only applies to palette swatches, and keeps the fixed erase swatch uneditable
		if (!editingActive && (idx <= 0 || idx >= this.palette.length)) {
			this.el.colorDialog.close();
			return;
		}
		const rawHex = this.el.colorHex.value.trim();
		const hex = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex.toLowerCase() : this.el.colorPicker.value.toLowerCase();
		const a = spClampByte(this.el.colorAlpha.value);
		if (this.editingTarget === "left" || this.editingTarget === "right") {
			// editing an active color directly leaves it no longer tied to a palette swatch
			if (this.editingTarget === "left") {
				this.leftColor = { hex: hex, a: a };
				this.leftIndex = -1;
			} else {
				this.rightColor = { hex: hex, a: a };
				this.rightIndex = -1;
			}
			this.syncActiveColors();
			this.el.colorDialog.close();
			return;
		}
		this.palette[idx] = { hex: hex, a: a };
		if (this.leftIndex === idx) this.leftColor = { hex: hex, a: a };
		if (this.rightIndex === idx) this.rightColor = { hex: hex, a: a };
		this.savePalette();
		const cell = this.el.paletteGrid.children[idx];
		spApplySwatchColor(cell.querySelector(".sp-swatch-fill"), this.palette[idx]);
		cell.title = hex + " (alpha " + a + ") — left/right click to assign, double-click to edit";
		this.syncActiveColors();
		this.el.colorDialog.close();
	},

	addSwatch() {
		const seed = this.leftColor.a > 0 ? { hex: this.leftColor.hex, a: this.leftColor.a } : { hex: "#ffffff", a: 255 };
		this.palette.push(seed);
		this.leftIndex = this.palette.length - 1;
		this.leftColor = { hex: seed.hex, a: seed.a };
		this.savePalette();
		this.renderPalette();
		this.openColorDialog(this.leftIndex);
	},

	removeSwatch() {
		if (this.palette.length <= 1) return;
		const removeIdx = this.leftIndex > 0 && this.leftIndex < this.palette.length ? this.leftIndex : this.palette.length - 1;
		if (removeIdx <= 0) return;
		this.palette.splice(removeIdx, 1);
		if (this.leftIndex === removeIdx) {
			this.leftIndex = Math.min(removeIdx, this.palette.length - 1);
			this.leftColor = { hex: this.palette[this.leftIndex].hex, a: this.palette[this.leftIndex].a };
		} else if (this.leftIndex > removeIdx) {
			this.leftIndex--;
		}
		if (this.rightIndex === removeIdx) {
			this.rightIndex = 0;
			this.rightColor = { hex: this.palette[0].hex, a: 0 };
		} else if (this.rightIndex > removeIdx) {
			this.rightIndex--;
		}
		this.savePalette();
		this.renderPalette();
	},

	grabPaletteFromSprite() {
		if (!this.host.stripCtx) return;
		const w = this.host.stripWidth;
		const h = this.host.stripHeight;
		if (w <= 0 || h <= 0) return;
		const img = this.host.stripCtx.getImageData(0, 0, w, h);
		const counts = new Map();
		const d = img.data;
		for (let i = 0; i < d.length; i += 4) {
			const a = d[i + 3];
			if (a === 0) continue;
			const key = spRgbToHex(d[i], d[i + 1], d[i + 2]) + ":" + a;
			counts.set(key, (counts.get(key) || 0) + 1);
		}
		const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, SP_MAX_SPRITE_COLORS);
		const next = [{ hex: "#000000", a: 0 }];
		for (const [key] of sorted) {
			const parts = key.split(":");
			next.push({ hex: parts[0], a: parseInt(parts[1], 10) });
		}
		this.palette = next;
		this.leftIndex = this.palette.length > 1 ? 1 : 0;
		this.rightIndex = 0;
		this.leftColor = { hex: this.palette[this.leftIndex].hex, a: this.palette[this.leftIndex].a };
		this.rightColor = { hex: "#000000", a: 0 };
		this.savePalette();
		this.renderPalette();
		this.host.setStatus("Loaded " + (next.length - 1) + " colors from sprite.");
	},

	resetPalette() {
		this.palette = spClonePalette(SP_DEFAULT_PALETTE);
		this.leftIndex = 1;
		this.rightIndex = 0;
		this.leftColor = { hex: this.palette[1].hex, a: this.palette[1].a };
		this.rightColor = { hex: "#000000", a: 0 };
		this.savePalette();
		this.renderPalette();
	},

	// ---- drawing the single-frame editor canvas

	computeZoom(fw, fh) {
		const stage = this.el.stage;
		if (!stage || fw <= 0 || fh <= 0) return 1;
		const availW = Math.max(1, stage.clientWidth - 4);
		const availH = Math.max(1, stage.clientHeight - 4);
		return Math.max(1, Math.floor(Math.min(availW / fw, availH / fh)));
	},

	// Checker squares are sprite pixels, placed by the view offset so they line up with the art.
	drawChecker(ctx, fw, fh, z, ox, oy) {
		for (let y = 0; y < fh; y += SP_CHECKER_CELLS) {
			for (let x = 0; x < fw; x += SP_CHECKER_CELLS) {
				const even = ((x / SP_CHECKER_CELLS) + (y / SP_CHECKER_CELLS)) % 2 === 0;
				ctx.fillStyle = even ? SP_CHECKER_LIGHT : SP_CHECKER_DARK;
				ctx.fillRect(ox + x * z, oy + y * z, SP_CHECKER_CELLS * z, SP_CHECKER_CELLS * z);
			}
		}
	},

	tick(now) {
		if (!this.hasSelection() && !(this.drag && this.drag.kind === "selectRect")) return;
		const phase = Math.floor(now / SP_DASH_STEP_MS) % (SP_SEL_DASH * 2);
		if (phase !== this.lastDashPhase) {
			this.lastDashPhase = phase;
			this.draw();
		}
	},

	draw() {
		const cvs = this.el.canvas;
		const ctx = cvs.getContext("2d");
		this.syncFrameReadout();
		if (!this.host || !this.host.image) {
			cvs.width = 1;
			cvs.height = 1;
			this.el.zoomReadout.textContent = "-";
			return;
		}
		const rect = this.frameRect();
		this.ensureSelectionSize(rect.w, rect.h);
		// the canvas fills its viewport so panning and zooming stay inside it
		const cw = Math.max(1, this.el.stage.clientWidth);
		const ch = Math.max(1, this.el.stage.clientHeight);
		if (cvs.width !== cw || cvs.height !== ch) {
			cvs.width = cw;
			cvs.height = ch;
		}
		if (this.autoFit) {
			this.zoom = this.computeZoom(rect.fw, rect.fh);
			this.panX = Math.floor((cw - rect.fw * this.zoom) / 2);
			this.panY = Math.floor((ch - rect.fh * this.zoom) / 2);
		}
		const z = this.zoom;
		const ox = Math.round(this.panX);
		const oy = Math.round(this.panY);

		ctx.fillStyle = SP_VIEW_BACK;
		ctx.fillRect(0, 0, cw, ch);
		ctx.save();
		ctx.beginPath();
		ctx.rect(ox, oy, rect.fw * z, rect.fh * z);
		ctx.clip();
		this.drawChecker(ctx, rect.fw, rect.fh, z, ox, oy);
		if (rect.w > 0 && rect.h > 0) {
			ctx.imageSmoothingEnabled = false;
			ctx.drawImage(this.host.image, rect.x, rect.y, rect.w, rect.h, ox, oy, rect.w * z, rect.h * z);
		}
		ctx.restore();
		ctx.strokeStyle = SP_FRAME_BORDER_COLOR;
		ctx.lineWidth = 1;
		ctx.strokeRect(ox - SP_LINE_SNAP, oy - SP_LINE_SNAP, rect.fw * z + 1, rect.fh * z + 1);

		// everything drawn on the frame uses frame coordinates from here on
		ctx.save();
		ctx.translate(ox, oy);

		// black pixel grid, as spacing between pixels, when zoomed in enough and the grid is switched on.
		// The lines stop at the edges of the frame.
		if (this.showGrid && z >= SP_GRID_MIN_ZOOM) {
			ctx.strokeStyle = SP_GRID_COLOR;
			ctx.lineWidth = 1;
			ctx.beginPath();
			for (let x = 1; x < rect.fw; x++) {
				const sx = x * z + SP_LINE_SNAP;
				ctx.moveTo(sx, 0);
				ctx.lineTo(sx, rect.fh * z);
			}
			for (let y = 1; y < rect.fh; y++) {
				const sy = y * z + SP_LINE_SNAP;
				ctx.moveTo(0, sy);
				ctx.lineTo(rect.fw * z, sy);
			}
			ctx.stroke();
		}

		this.drawSelectionOverlay(ctx, rect.w, rect.h, z);
		this.drawBrushCursor(ctx, rect.w, rect.h, z);
		ctx.restore();
		this.el.zoomReadout.textContent = z + "x";
	},

	drawSelectionOverlay(ctx, w, h, z) {
		const dash = this.lastDashPhase;
		// active mask outline: only draw outer edges between selected and unselected cells
		if (this.selMask && this.hasSelection()) {
			const edges = [];
			for (let y = 0; y < h; y++) {
				const row = y * w;
				for (let x = 0; x < w; x++) {
					if (this.selMask[row + x] === 0) continue;
					const x0 = x * z;
					const y0 = y * z;
					const x1 = x0 + z;
					const y1 = y0 + z;
					if (y === 0 || this.selMask[(y - 1) * w + x] === 0) edges.push([x0, y0 + SP_LINE_SNAP, x1, y0 + SP_LINE_SNAP]);
					if (y === h - 1 || this.selMask[(y + 1) * w + x] === 0) edges.push([x0, y1 - SP_LINE_SNAP, x1, y1 - SP_LINE_SNAP]);
					if (x === 0 || this.selMask[row + x - 1] === 0) edges.push([x0 + SP_LINE_SNAP, y0, x0 + SP_LINE_SNAP, y1]);
					if (x === w - 1 || this.selMask[row + x + 1] === 0) edges.push([x1 - SP_LINE_SNAP, y0, x1 - SP_LINE_SNAP, y1]);
				}
			}
			ctx.save();
			ctx.lineWidth = 1;
			ctx.strokeStyle = SP_SEL_DARK;
			ctx.setLineDash([]);
			ctx.beginPath();
			for (const e of edges) { ctx.moveTo(e[0], e[1]); ctx.lineTo(e[2], e[3]); }
			ctx.stroke();

			ctx.strokeStyle = SP_SEL_LIGHT;
			ctx.setLineDash([SP_SEL_DASH, SP_SEL_DASH]);
			ctx.lineDashOffset = -dash;
			ctx.beginPath();
			for (const e of edges) { ctx.moveTo(e[0], e[1]); ctx.lineTo(e[2], e[3]); }
			ctx.stroke();
			ctx.restore();
		}

		// live drag rectangle preview
		if (this.drag && this.drag.kind === "selectRect") {
			const minX = Math.max(0, Math.min(this.drag.startX, this.drag.curX));
			const maxX = Math.min(w - 1, Math.max(this.drag.startX, this.drag.curX));
			const minY = Math.max(0, Math.min(this.drag.startY, this.drag.curY));
			const maxY = Math.min(h - 1, Math.max(this.drag.startY, this.drag.curY));
			if (maxX >= minX && maxY >= minY) {
				const rx = minX * z + SP_LINE_SNAP;
				const ry = minY * z + SP_LINE_SNAP;
				const rw = (maxX - minX + 1) * z - 1;
				const rh = (maxY - minY + 1) * z - 1;
				ctx.save();
				ctx.lineWidth = 1;
				ctx.strokeStyle = SP_SEL_DARK;
				ctx.strokeRect(rx, ry, rw, rh);
				ctx.strokeStyle = SP_CURSOR_COLOR;
				ctx.setLineDash([SP_SEL_DASH, SP_SEL_DASH]);
				ctx.lineDashOffset = -dash;
				ctx.strokeRect(rx, ry, rw, rh);
				ctx.restore();
			}
		}
	},

	// Shows what a left-click with the pencil would draw: the brush footprint in the left color,
	// the checker where erasing would clear, or the copied stamp pixels, all kept inside the frame.
	drawBrushCursor(ctx, w, h, z) {
		if (!this.hoverPixel || this.drag) return;
		const px = this.hoverPixel.x;
		const py = this.hoverPixel.y;

		if (this.tool === SP_TOOL_PENCIL) {
			if (this.brushShape === SP_SHAPE_STAMP) {
				const clip = this.clipboard;
				if (!clip) return;
				const cx = Math.floor(clip.w / 2);
				const cy = Math.floor(clip.h / 2);
				for (let y = 0; y < clip.h; y++) {
					const ty = py + y - cy;
					if (ty < 0 || ty >= h) continue;
					for (let x = 0; x < clip.w; x++) {
						const tx = px + x - cx;
						if (tx < 0 || tx >= w) continue;
						const ci = y * clip.w + x;
						if (clip.mask[ci] === 0 || clip.data[ci * 4 + 3] === 0) continue;
						ctx.fillStyle = spColorToCss({ hex: spRgbToHex(clip.data[ci * 4], clip.data[ci * 4 + 1], clip.data[ci * 4 + 2]), a: clip.data[ci * 4 + 3] });
						ctx.fillRect(tx * z, ty * z, z, z);
					}
				}
				return;
			}
			const erase = this.leftColor.a === 0;
			ctx.save();
			ctx.lineWidth = 1;
			for (const [dx, dy] of this.brushOffsets()) {
				const tx = px + dx;
				const ty = py + dy;
				if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
				if (erase) {
					const even = (tx + ty) % 2 === 0;
					ctx.fillStyle = even ? SP_CHECKER_LIGHT : SP_CHECKER_DARK;
				} else {
					ctx.fillStyle = spColorToCss(this.leftColor);
				}
				ctx.fillRect(tx * z, ty * z, z, z);
				if (erase) {
					ctx.strokeStyle = SP_ERASE_PREVIEW_BORDER;
					ctx.strokeRect(tx * z + SP_LINE_SNAP, ty * z + SP_LINE_SNAP, Math.max(1, z - 1), Math.max(1, z - 1));
				}
			}
			ctx.restore();
			return;
		}

		if (px < 0 || py < 0 || px >= w || py >= h) return;
		// single pixel highlight for fill, eyedropper, selection and move tools
		ctx.save();
		ctx.lineWidth = 1;
		ctx.strokeStyle = SP_CURSOR_COLOR;
		ctx.strokeRect(px * z + SP_LINE_SNAP, py * z + SP_LINE_SNAP, Math.max(1, z - 1), Math.max(1, z - 1));
		ctx.restore();
	}
};
