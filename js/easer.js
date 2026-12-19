// Shared easing curves for fades and motion: straight line, ease in, ease out, and ease in and
// out, using the same cubic curve the camera uses for zoom and panning. Also blends two hex
// colours by an eased share, moving hue, saturation and lightness so the colours between stay vivid.

const EASE_LINEAR = "linear";
const EASE_IN = "in";
const EASE_OUT = "out";
const EASE_IN_OUT = "in_out";
const EASE_DEFAULT = EASE_IN_OUT;
// the half way split for the in and out cubic curve
const EASE_HALF = 0.5;
// the multiplier for each half of the in and out cubic curve
const EASE_CUBIC_HALF_SCALE = 4;
const EASE_HEX_BASE = 16;
const EASE_CHANNEL_MAX = 255;
// a full turn of the hue wheel, and half of it, as shares from zero to one
const EASE_HUE_TURN = 1;
const EASE_HUE_HALF = 0.5;
// sixths of the hue wheel where each colour channel takes the lead
const EASE_HUE_SIXTH = 1 / 6;
const EASE_HUE_THIRD = 1 / 3;
const EASE_HUE_TWO_THIRDS = 2 / 3;

// Reads a six digit hex colour into red, green and blue bytes, or black when the text does not fit.
function easeHexToRgb(hex) {
	if (typeof hex !== "string" || hex.length !== 7 || hex.charAt(0) !== "#") return [0, 0, 0];
	const r = parseInt(hex.slice(1, 3), EASE_HEX_BASE);
	const g = parseInt(hex.slice(3, 5), EASE_HEX_BASE);
	const b = parseInt(hex.slice(5, 7), EASE_HEX_BASE);
	if (isNaN(r) || isNaN(g) || isNaN(b)) return [0, 0, 0];
	return [r, g, b];
}

// Turns red, green and blue bytes into hue, saturation and lightness, each from zero to one.
// A colour with no difference between its channels, such as white, black or grey, has no hue.
function easeRgbToHsl(rgb) {
	const r = rgb[0] / EASE_CHANNEL_MAX;
	const g = rgb[1] / EASE_CHANNEL_MAX;
	const b = rgb[2] / EASE_CHANNEL_MAX;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	const d = max - min;
	if (d === 0) return { h: 0, s: 0, l: l, grey: true };
	const s = l > EASE_HALF ? d / (2 - max - min) : d / (max + min);
	let h;
	if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
	else if (max === g) h = (b - r) / d + 2;
	else h = (r - g) / d + 4;
	return { h: h / 6, s: s, l: l, grey: false };
}

// Gives one channel's share from a hue and the two lightness bounds.
function easeHueChannel(p, q, t) {
	let h = t;
	if (h < 0) h += EASE_HUE_TURN;
	if (h > EASE_HUE_TURN) h -= EASE_HUE_TURN;
	if (h < EASE_HUE_SIXTH) return p + (q - p) * 6 * h;
	if (h < EASE_HUE_HALF) return q;
	if (h < EASE_HUE_TWO_THIRDS) return p + (q - p) * (EASE_HUE_TWO_THIRDS - h) * 6;
	return p;
}

// Turns hue, saturation and lightness, each from zero to one, into red, green and blue bytes.
function easeHslToRgb(h, s, l) {
	if (s === 0) {
		const v = l * EASE_CHANNEL_MAX;
		return [v, v, v];
	}
	const q = l < EASE_HALF ? l * (1 + s) : l + s - l * s;
	const p = 2 * l - q;
	return [
		easeHueChannel(p, q, h + EASE_HUE_THIRD) * EASE_CHANNEL_MAX,
		easeHueChannel(p, q, h) * EASE_CHANNEL_MAX,
		easeHueChannel(p, q, h - EASE_HUE_THIRD) * EASE_CHANNEL_MAX
	];
}

// Writes one byte as two lower case hex digits.
function easeByteToHex(v) {
	const n = clamp(Math.round(v), 0, EASE_CHANNEL_MAX);
	return (n < EASE_HEX_BASE ? "0" : "") + n.toString(EASE_HEX_BASE);
}

class Easer {
	constructor(total, mode) {
		this.elapsed = 0;
		this.total = typeof total === "number" && total > 0 ? total : 0;
		this.mode = Easer.normalize(mode);
	}

	// Turns common spellings of an easing name into one of the four curves.
	static normalize(mode) {
		if (mode === EASE_LINEAR) return EASE_LINEAR;
		if (mode === EASE_IN || mode === "ease_in" || mode === "easeIn") return EASE_IN;
		if (mode === EASE_OUT || mode === "ease_out" || mode === "easeOut") return EASE_OUT;
		if (mode === EASE_IN_OUT || mode === "inout" || mode === "ease_in_out" || mode === "easeInOut") return EASE_IN_OUT;
		return EASE_DEFAULT;
	}

	// Shapes a straight progress share from zero to one by the chosen curve.
	static curve(t, mode) {
		const p = clamp(t, 0, 1);
		const kind = Easer.normalize(mode);
		if (kind === EASE_LINEAR) return p;
		if (kind === EASE_IN) return p * p * p;
		if (kind === EASE_OUT) {
			const u = p - 1;
			return u * u * u + 1;
		}
		if (p < EASE_HALF) return EASE_CUBIC_HALF_SCALE * p * p * p;
		const u = -2 * p + 2;
		return 1 - (u * u * u) / 2;
	}

	// Eased progress after a number of updates out of a total. A total of zero finishes at once.
	static at(elapsed, total, mode) {
		if (total <= 0) return 1;
		return Easer.curve(elapsed / total, mode);
	}

	// Eased value between a start and an end after a number of updates out of a total.
	static value(elapsed, startv, endv, total, mode) {
		return startv + (endv - startv) * Easer.at(elapsed, total, mode);
	}

	// Blends two hex colours by a share from zero to one through hue, saturation and lightness.
	// The hue takes the shorter way around the wheel. If one colour is white, black or grey, the
	// fade keeps the other colour's hue and changes only saturation and lightness.
	static color(startHex, endHex, share) {
		const a = easeRgbToHsl(easeHexToRgb(startHex));
		const b = easeRgbToHsl(easeHexToRgb(endHex));
		const p = clamp(share, 0, 1);
		let ha = a.h;
		let hb = b.h;
		if (a.grey && !b.grey) ha = b.h;
		if (b.grey && !a.grey) hb = a.h;
		let dh = hb - ha;
		if (dh > EASE_HUE_HALF) dh -= EASE_HUE_TURN;
		if (dh < -EASE_HUE_HALF) dh += EASE_HUE_TURN;
		let h = ha + dh * p;
		if (h < 0) h += EASE_HUE_TURN;
		if (h >= EASE_HUE_TURN) h -= EASE_HUE_TURN;
		const sat = a.s + (b.s - a.s) * p;
		const light = a.l + (b.l - a.l) * p;
		const rgb = easeHslToRgb(h, sat, light);
		return "#" + easeByteToHex(rgb[0]) + easeByteToHex(rgb[1]) + easeByteToHex(rgb[2]);
	}

	get done() {
		return this.total <= 0 || this.elapsed >= this.total;
	}

	reset(total, mode) {
		this.elapsed = 0;
		if (total !== undefined) this.total = typeof total === "number" && total > 0 ? total : 0;
		if (mode !== undefined) this.mode = Easer.normalize(mode);
	}

	// Advances one update and gives back the eased progress from zero to one.
	step() {
		if (this.elapsed < this.total) this.elapsed++;
		return this.progress();
	}

	progress() {
		return Easer.at(this.elapsed, this.total, this.mode);
	}

	value(startv, endv) {
		return startv + (endv - startv) * this.progress();
	}

	color(startHex, endHex) {
		return Easer.color(startHex, endHex, this.progress());
	}
}
