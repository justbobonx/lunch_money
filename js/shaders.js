// The engine's shader controller. Holds the room's shader settings and exposes them to scripts
// and game objects under one registered name, so scripts can change settings, switch presets,
// fade one or many settings smoothly, and ask a room to remember its current look across visits.
// In the 2D fallback renderer, changes are kept quietly without touching the screen so scripts
// never break.

const SHADERS_OBJECT_NAME = "shaders";
const SHADER_TARGET_ROOM = "room";
const SHADER_TARGET_LAB = "lab";

// Scanlines make the room look like an old screen, over the room and the dialog popups but under
// the GUI layer and the overlay. Each game pixel row is drawn as a wave of light centred in the
// row: a flat top at full brightness as tall as the thickness, then on each side a smooth fall
// toward the gap colour as long as the depth, cut off hard at the row's edge, so a row never lights
// its neighbours. The gap colour starts as black, and a room can set another, such as pink or white. A full thickness fills every row and looks like no filter. Each page pixel takes
// the wave's average over the part of the rows it covers, so the shape changes smoothly even below
// a whole pixel. The bleed works on the colours after the wave has shaped them. It looks at the
// shaped colours nearby, out as far as the reach, and blends toward them: a brighter spot nearby
// lends its light, and a darker spot nearby darkens this one. Scanlines bleed sideways, and dots
// bleed up and down as well, so light from a bright shape spreads into the dark gaps around it.
// The streak comes after the bleed. It smears the colour here toward the wave-shaped colours
// sampled along the row to the left and right, as many game pixels out as the length. Each place
// blends the colour here toward it by a weight set from its distance: the place one pixel away
// gets the full streak strength, and each place farther out gets an equal step less, down to one
// step at the end of the length. The farthest places are applied first and the nearest last.
// Only sampled places brighter than the colour here count, so brighter places smear into darker
// ones. It blends toward them rather than adding their light.
// Each sampled place blends the colours of the two game pixels whose middles are on either side
// of it, by how far it lies between those middles, so the fade changes smoothly across game pixels.
// the colour the scanlines and dots mix toward where the wave falls away from full
const CRT_SCAN_GAP_COLOR = "#000000";

// The tint filter runs before the scanlines. It turns each pixel into a luminance from the red,
// green and blue weights, changes that luminance by how it differs from its neighbours when the
// edge strength is above zero, and colours it with the overall tint. Each of the three bands,
// shadows, midtones and highlights, can use its own tint instead, by its amount. Each of the four
// tints has a gain that multiplies its luminance. Then the brightness is added, and the dry/wet
// amount blends the result with the original colour.
// whether the tint filter is on
const TINT_ON = false;
// the share of red, green and blue in the luminance
const TINT_LUM_R = 0.299;
const TINT_LUM_G = 0.587;
const TINT_LUM_B = 0.114;
// the overall tint colour, and its gain on the luminance, where one leaves it as it is
const TINT_COLOR = "#ffffff";
const TINT_GAIN = 1;
// the tint colour of each band, its gain, and how much it uses its own colour instead of the overall tint
const TINT_SHADOW_COLOR = "#000000";
const TINT_SHADOW_GAIN = 1;
const TINT_SHADOW_AMOUNT = 0;
const TINT_MID_COLOR = "#808080";
const TINT_MID_GAIN = 1;
const TINT_MID_AMOUNT = 0;
const TINT_HIGH_COLOR = "#ffffff";
const TINT_HIGH_GAIN = 1;
const TINT_HIGH_AMOUNT = 0;
// where the midtones sit between the shadows and the highlights, out of a hundred
const TINT_MID_POS = 50;
// how many brightness steps the bands are split into; the highest value, 32, blends them smoothly
const TINT_STEPS = 32;
// how strongly the difference from the neighbours changes the luminance, zero being no edge contrast
const TINT_EDGE = 0;
// how far away, in game pixels, the neighbours for the edge contrast are
const TINT_EDGE_WIDTH = 1;
// brightness added to the tinted colour, from minus one to one
const TINT_BRIGHTNESS = 0;
// how much of the tinted colour shows against the original colour, out of a hundred
const TINT_MIX = 100;
// whether the tints multiply the colour as drawn instead of colouring its luminance, so the
// original colours stay and white tints leave the picture unchanged
const TINT_KEEP_COLORS = false;
// whether the scanlines are on
const SCANLINE_ON = true;
// how tall the wave's flat top is, out of a hundred: zero is no flat part and a hundred fills the row
const CRT_SCAN_RATIO = 50;
// how long the wave's fall from full to black is, out of a hundred, a hundred being a whole row;
// zero drops straight to black, fifty with no flat top just reaches black at the row's edges, and
// at a hundred with no flat top the row's edges are still half lit
const CRT_SCAN_DEPTH = 50;
// whether the scanline wave also runs sideways to make dots, with vertical bleed turned on with it
const CRT_SCAN_DOTS = false;
// how wide the sideways wave's flat top is, out of a hundred, and how long its fall is
const CRT_SCAN_RATIO_X = 50;
const CRT_SCAN_DEPTH_X = 50;
// how far along a row the colour blend with the left and right neighbours reaches, out of a
// hundred, zero being no bleed and two hundred reaching all the way across a pixel
const CRT_SCAN_BLEED = 50;
// how far, as a share of a game pixel, the blend with the left and right neighbours reaches from
// their shared edge when the bleed is a hundred
const CRT_SCAN_BLEED_REACH = 0.5;
// how strongly brighter shaped colours nearby bleed into this spot, out of a hundred; at a
// hundred they get half the colour, and at two hundred all of it
const CRT_SCAN_BLEED_LIGHT = 100;
// how strongly darker shaped colours nearby bleed into this spot, out of a hundred, which
// rounds the edges of bright shapes
const CRT_SCAN_BLEED_DARK = 50;
// how many places along each direction the bleed looks at, spread out to the reach
const CRT_SCAN_BLEED_SAMPLES = 4;
// how many game pixels to each side the streak samples along the row, zero being no streak
const CRT_SCAN_STREAK_LENGTH = 0;
// the longest streak the length can be set to, in game pixels
const CRT_SCAN_STREAK_LENGTH_MAX = 40;
// how strongly the streak smears toward the sampled neighbours, out of a hundred: zero has no
// effect and a hundred fully copies them
const CRT_SCAN_STREAK_BRIGHTNESS = 100;
// whether the colour columns are on; they only line up cleanly when a game pixel is a whole
// number of screen pixels wide, so they start off
const CRT_PHOSPHOR_ON = false;
// how many red, green and blue groups fit across one game pixel
const CRT_PHOSPHOR_GPP = 1;
// how bright a colour stays outside its own column, out of a hundred
const CRT_PHOSPHOR_LOW = 30;
// how much of the light the columns take away is given back, out of a hundred, a hundred giving
// it all back
const CRT_PHOSPHOR_BOOST = 100;

const PRESENT_VERTEX_SHADER = [
	"#version 300 es",
	"void main() {",
	"	gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);",
	"}"
].join("\n");
// The tint and colouring pass, run at the whole multiple the room was drawn at, one pixel of that
// picture per pixel here. Each pixel is read as drawn, so the part pixel moves of smooth layers
// stay, and the edge contrast looks at neighbours a number of those pixels away.
const TINT_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uScene;",
	"uniform vec3 uTintLum;",
	"uniform vec3 uTintColor;",
	"uniform float uTintGain;",
	"uniform vec3 uTintShadow;",
	"uniform float uTintShadowGain;",
	"uniform float uTintShadowAmount;",
	"uniform vec3 uTintMid;",
	"uniform float uTintMidGain;",
	"uniform float uTintMidAmount;",
	"uniform vec3 uTintHigh;",
	"uniform float uTintHighGain;",
	"uniform float uTintHighAmount;",
	"uniform float uTintMidPos;",
	"uniform float uTintSteps;",
	"uniform float uTintEdge;",
	"uniform float uTintEdgeWidth;",
	"uniform float uTintBrightness;",
	"uniform float uTintMix;",
	"uniform float uTintKeep;",
	"out vec4 outColor;",
	// a pixel of the picture a given number of pixels away from this one, held at the edge
	"vec3 nearPixel(ivec2 at, int dx, int dy, ivec2 size) {",
	"	ivec2 p = clamp(at + ivec2(dx, dy), ivec2(0), size - 1);",
	"	return texelFetch(uScene, p, 0).rgb;",
	"}",
	// the luminance of a colour from the chosen weights
	"float tintLuma(vec3 col) {",
	"	return dot(col, uTintLum);",
	"}",
	// The tint filter on one pixel. The edge contrast adds the difference between the pixel's
	// luminance and the average of its eight neighbours, the corners counting half. The luminance
	// is split into steps when steps are set, then coloured by the overall tint and the bands.
	// When the original colours are kept, the tints multiply the colour as drawn instead, scaled
	// by the edge contrast and the steps, so a white tint leaves it as it is.
	// Brightness is added, and the dry/wet amount blends with the colour as drawn.
	"vec3 tintPixel(vec3 src, ivec2 at, ivec2 size) {",
	"	float lum = tintLuma(src);",
	"	if (uTintEdge > 0.0) {",
	"		int w = int(uTintEdgeWidth + 0.5);",
	"		float around = 0.0;",
	"		around += tintLuma(nearPixel(at, -w, 0, size));",
	"		around += tintLuma(nearPixel(at, w, 0, size));",
	"		around += tintLuma(nearPixel(at, 0, -w, size));",
	"		around += tintLuma(nearPixel(at, 0, w, size));",
	"		around += tintLuma(nearPixel(at, -w, -w, size)) * 0.5;",
	"		around += tintLuma(nearPixel(at, -w, w, size)) * 0.5;",
	"		around += tintLuma(nearPixel(at, w, -w, size)) * 0.5;",
	"		around += tintLuma(nearPixel(at, w, w, size)) * 0.5;",
	"		around /= 6.0;",
	"		lum += uTintEdge * (lum - around);",
	"	}",
	"	lum = clamp(lum, 0.0, 1.0);",
	"	if (uTintSteps < 32.0) lum = floor(lum * (uTintSteps - 1.0) + 0.5) / (uTintSteps - 1.0);",
	"	vec3 base = vec3(lum);",
	"	if (uTintKeep > 0.5) {",
	"		float srcLum = tintLuma(src);",
	"		base = srcLum > 0.0 ? src * (lum / srcLum) : src;",
	"	}",
	"	vec3 overall = base * uTintColor * uTintGain;",
	"	vec3 shadow = mix(overall, base * uTintShadow * uTintShadowGain, uTintShadowAmount);",
	"	vec3 mid = mix(overall, base * uTintMid * uTintMidGain, uTintMidAmount);",
	"	vec3 high = mix(overall, base * uTintHigh * uTintHighGain, uTintHighAmount);",
	"	vec3 tinted;",
	"	if (lum < uTintMidPos) tinted = mix(shadow, mid, lum / uTintMidPos);",
	"	else tinted = mix(mid, high, (lum - uTintMidPos) / (1.0 - uTintMidPos));",
	"	tinted = clamp(tinted + uTintBrightness, 0.0, 1.0);",
	"	return mix(src, tinted, uTintMix);",
	"}",
	"void main() {",
	"	ivec2 size = textureSize(uScene, 0);",
	"	ivec2 at = ivec2(gl_FragCoord.xy);",
	"	vec4 c = texelFetch(uScene, at, 0);",
	// the see through amount comes along, so what is drawn over the room can be laid on top
	"	outColor = vec4(tintPixel(c.rgb, at, size), c.a);",
	"}"
].join("\n");

// The old screen look, run at the whole multiple the room was drawn at, after the tint and
// colouring when that ran. The picture holds a whole number of its pixels per game pixel, so a
// game pixel row is a whole number of pixels tall here and the scanlines sit on the game pixel
// rows exactly. Rows are counted from the top, and each pixel is measured at its middle. Columns
// are counted from the left edge of the game pixel they fall in, so each group of colour columns
// starts on a game pixel edge. Colours are read from the picture where they lie, not from the
// middle of each game pixel, so the part pixel moves of smooth layers stay.
const CRT_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uScene;",
	"uniform float uRow;",
	"uniform float uCol;",
	"uniform float uSceneScale;",
	"uniform float uWidth;",
	"uniform float uHeight;",
	"uniform float uRatio;",
	"uniform float uDepth;",
	"uniform float uDots;",
	"uniform float uRatioX;",
	"uniform float uDepthX;",
	"uniform float uBleed;",
	"uniform float uBleedLight;",
	"uniform float uBleedDark;",
	"uniform float uStreakLength;",
	"uniform float uStreakBrightness;",
	"uniform vec3 uGapColor;",
	"uniform float uPhosphor;",
	"uniform float uGpp;",
	"uniform float uPhosphorLow;",
	"uniform float uBoost;",
	"out vec4 outColor;",
	"const vec3 lumaW = vec3(0.299, 0.587, 0.114);",
	// the wave's height a given distance from its cell's middle: full on the flat top, then half a
	// cosine down to nothing over the fall's length
	"float waveAt(float d, float ratio, float depth) {",
	"	float h = ratio * 0.5;",
	"	if (d <= h) return 1.0;",
	"	if (depth <= 0.0) return 0.0;",
	"	float v = d - h;",
	"	if (v >= depth) return 0.0;",
	"	return 0.5 + 0.5 * cos(3.14159265 * v / depth);",
	"}",
	// the area under the wave from its cell's middle out to a given distance
	"float waveArea(float d, float ratio, float depth) {",
	"	float h = ratio * 0.5;",
	"	if (d <= h) return d;",
	"	if (depth <= 0.0) return h;",
	"	float v = min(d - h, depth);",
	"	return h + 0.5 * v + 0.5 * depth / 3.14159265 * sin(3.14159265 * v / depth);",
	"}",
	// the area under the wave between two places measured from its cell's middle
	"float waveSpan(float a, float b, float ratio, float depth) {",
	"	return sign(b) * waveArea(abs(b), ratio, depth) - sign(a) * waveArea(abs(a), ratio, depth);",
	"}",
	// the colour of the picture at a spot given in pixels of the picture, held at the edge
	"vec3 sceneAt(vec2 at, ivec2 size) {",
	"	ivec2 p = clamp(ivec2(floor(at)), ivec2(0), size - 1);",
	"	return texelFetch(uScene, p, 0).rgb;",
	"}",
	// the wave-shaped colour at a spot given in game pixels, across from the left and down from the top,
	// read from the picture at that very spot, so the part pixel moves of smooth layers stay
	"vec3 shapedAt(float gx, float gy, ivec2 size) {",
	"	int cr = int(floor(gy));",
	"	float fx = gx - floor(gx);",
	"	float fy = gy - float(cr);",
	"	float wx = 1.0;",
	"	if (uDots > 0.5) wx = waveAt(abs(fx - 0.5), uRatioX, uDepthX);",
	"	float wy = waveAt(abs(fy - 0.5), uRatio, uDepth);",
	"	return mix(uGapColor, sceneAt(vec2(gx * uSceneScale, float(size.y) - gy * uSceneScale), size), wx * wy);",
	"}",
	// the wave-shaped colour at a spot, read from the picture smoothly between its pixels, so a
	// sampled place between pixels changes smoothly
	"vec3 smoothShapedAt(float gx, float gy, ivec2 size) {",
	"	int cr = int(floor(gy));",
	"	float fx = gx - floor(gx);",
	"	float fy = gy - float(cr);",
	"	float wx = 1.0;",
	"	if (uDots > 0.5) wx = waveAt(abs(fx - 0.5), uRatioX, uDepthX);",
	"	float wy = waveAt(abs(fy - 0.5), uRatio, uDepth);",
	"	vec2 uv = vec2(gx * uSceneScale / float(size.x), 1.0 - gy * uSceneScale / float(size.y));",
	"	return mix(uGapColor, texture(uScene, uv).rgb, wx * wy);",
	"}",
	// Blends the shaped colour here toward the shaped colours found along one direction, out to the
	// reach, with nearer places counting more. Brighter colours found there count by the light
	// setting and darker ones by the dark setting, and the share is held to full.
	"vec3 bleedFrom(vec3 own, float gx, float gy, float dx, float dy, float reach, ivec2 size) {",
	"	vec3 sum = vec3(0.0);",
	"	float wsum = 0.0;",
	"	for (int i = 0; i < " + CRT_SCAN_BLEED_SAMPLES + "; i++) {",
	"		float t = (float(i) + 0.5) / " + CRT_SCAN_BLEED_SAMPLES.toFixed(1) + ";",
	"		float fall = 1.0 - t;",
	"		sum += shapedAt(gx + dx * t * reach, gy + dy * t * reach, size) * fall;",
	"		wsum += fall;",
	"	}",
	"	vec3 other = sum / wsum;",
	"	float lo = dot(own, lumaW);",
	"	float ln = dot(other, lumaW);",
	"	float w = 0.5;",
	"	if (ln > lo) w = min(0.5 * uBleedLight, 1.0);",
	"	else if (ln < lo) w = min(0.5 * uBleedDark, 1.0);",
	"	return mix(own, other, w);",
	"}",
	"void main() {",
	"	vec4 c = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0);",
	// rows counted from the top and columns from the left, with one pixel of this picture's size in each
	"	float fromTop = uHeight - gl_FragCoord.y;",
	"	int rowIdx = int(floor(fromTop / uRow));",
	"	float inRow = mod(fromTop, uRow) / uRow;",
	"	float py = 1.0 / uRow;",
	"	int colIdx = int(floor(gl_FragCoord.x / uCol));",
	"	float inPix = (gl_FragCoord.x - float(colIdx) * uCol) / uCol;",
	"	float px = 1.0 / uCol;",
	"	ivec2 size = textureSize(uScene, 0);",
	// how far, in game pixels, the bleed looks at the shaped colours around this spot
	"	float reach = uBleed * " + CRT_SCAN_BLEED_REACH.toFixed(2) + ";",
	// Each row (and column, in dot mode) the page pixel touches darkens its pixel by the wave
	// averaged over the overlap.
	"	vec3 beam = vec3(0.0);",
	"	int reachRows = int(ceil(0.5 * py + 0.5));",
	"	int reachCols = uDots > 0.5 ? int(ceil(0.5 * px + 0.5)) : 0;",
	"	for (int k = -reachRows; k <= reachRows; k++) {",
	"		float ay = clamp(inRow - 0.5 * py - 0.5 - float(k), -0.5, 0.5);",
	"		float by = clamp(inRow + 0.5 * py - 0.5 - float(k), -0.5, 0.5);",
	"		if (by <= ay) continue;",
	"		float covY = (by - ay) / py;",
	"		float avgWaveY = waveSpan(ay, by, uRatio, uDepth) / (by - ay);",
	"		for (int j = -reachCols; j <= reachCols; j++) {",
	"			float covX = 1.0;",
	"			float avgWaveX = 1.0;",
	"			if (uDots > 0.5) {",
	"				float ax = clamp(inPix - 0.5 * px - 0.5 - float(j), -0.5, 0.5);",
	"				float bx = clamp(inPix + 0.5 * px - 0.5 - float(j), -0.5, 0.5);",
	"				if (bx <= ax) continue;",
	"				covX = (bx - ax) / px;",
	"				avgWaveX = waveSpan(ax, bx, uRatioX, uDepthX) / (bx - ax);",
	"			}",
	"			vec3 mid = sceneAt(gl_FragCoord.xy + vec2(float(j), -float(k)) * uSceneScale, size);",
	"			vec3 lit = mix(uGapColor, mid, avgWaveX * avgWaveY);",
	"			beam += lit * (covX * covY);",
	"		}",
	"	}",
	// the bleed starts from the wave-shaped colour and looks at the wave-shaped colours around it
	"	if (reach > 0.0) {",
	"		float gx = float(colIdx) + inPix;",
	"		float gy = float(rowIdx) + inRow;",
	"		beam = bleedFrom(beam, gx, gy, -1.0, 0.0, reach, size);",
	"		beam = bleedFrom(beam, gx, gy, 1.0, 0.0, reach, size);",
	"		if (uDots > 0.5) {",
	"			beam = bleedFrom(beam, gx, gy, 0.0, -1.0, reach, size);",
	"			beam = bleedFrom(beam, gx, gy, 0.0, 1.0, reach, size);",
	"		}",
	"	}",
	// The streak smears toward the wave-shaped colours along the row on both sides, from the
	// farthest place to the nearest. Each place blends toward its colour by the streak strength
	// times its share of the length, which is full one pixel away and one step at the farthest
	// place. A sampled place counts only when it is brighter than the colour here. When both
	// sides at the same distance are brighter, the blend goes toward their average.
	"	if (uStreakLength > 0.0 && uStreakBrightness > 0.0) {",
	"		float gx = float(colIdx) + inPix;",
	"		float gy = float(rowIdx) + inRow;",
	"		for (int i = " + CRT_SCAN_STREAK_LENGTH_MAX + "; i >= 1; i--) {",
	"			if (float(i) > uStreakLength) continue;",
	"			float ownLuma = dot(beam, lumaW);",
	"			float weight = uStreakBrightness * (uStreakLength + 1.0 - float(i)) / uStreakLength;",
	"			vec3 left = smoothShapedAt(gx - float(i), gy, size);",
	"			vec3 right = smoothShapedAt(gx + float(i), gy, size);",
	"			bool leftBrighter = dot(left, lumaW) > ownLuma;",
	"			bool rightBrighter = dot(right, lumaW) > ownLuma;",
	"			if (leftBrighter && rightBrighter) beam = mix(beam, (left + right) * 0.5, weight);",
	"			else if (leftBrighter) beam = mix(beam, left, weight);",
	"			else if (rightBrighter) beam = mix(beam, right, weight);",
	"		}",
	"	}",
	"	vec3 lit = beam;",
	// the scanline light is already in the lit colour, so the row factor is one
	"	vec3 row = vec3(1.0);",
	"	vec3 glow = vec3(1.0);",
	"	if (uPhosphor > 0.5) {",
	"		float inGame = mod(gl_FragCoord.x, uCol) / uCol;",
	"		float column = floor(mod(inGame * uGpp, 1.0) * 3.0);",
	"		glow = uPhosphorLow + vec3(equal(vec3(column), vec3(0.0, 1.0, 2.0))) * (1.0 - uPhosphorLow);",
	"		glow *= 1.0 + uBoost * (3.0 / (1.0 + 2.0 * uPhosphorLow) - 1.0);",
	"	}",
	// the see through amount comes along, so what is drawn over the room can be laid on top
	"	outColor = vec4(lit * glow * row, c.a);",
	"}"
].join("\n");

// The last pass: one triangle over the whole page shrinks a picture at the whole multiple down
// onto the page, at the page's real screen pixels, reading it smoothly between its pixels.
const BLIT_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uScene;",
	"uniform float uWidth;",
	"uniform float uHeight;",
	"out vec4 outColor;",
	"void main() {",
	"	outColor = texture(uScene, gl_FragCoord.xy / vec2(uWidth, uHeight));",
	"}"
].join("\n");

// ---------------------------------------------------------------- shader settings

// The shader settings: one flat set of values with plain names. A room's setup can give its own
// set, by name from the preset file or as values, laid over the defaults. What was changed in the
// popup is the lab's own set, kept in the browser under this name and laid over the defaults at
// start.
const SHADER_SETTINGS_KEY = "lunch_money_shaders";
// where the lab's override of the room is kept in the browser, and whether it is on the first time
const SHADER_OVERRIDE_KEY = "lunch_money_shader_override";
const SHADER_OVERRIDE_AT_START = false;
// where presets saved from the lab are kept in the browser
const SHADER_PRESETS_KEY = "lunch_money_shader_presets";
// where the browser keeps which sections of the shader popup are collapsed
const SHADER_COLLAPSED_KEY = "lunch_money_shader_collapsed";
// where the lab's fade slots and fade duration are kept in the browser
const SHADER_SLOTS_KEY = "lunch_money_shader_slots";
const SHADER_SLOT_COUNT = 5;
// slot index used when the room shader itself is active (slot 0)
const SHADER_SLOT_ROOM = -1;
const SHADER_SLOT_DEFAULT_TIME = 60;
// whether the screen effects are on, for the lab's set and for a room that gives a set; a room that
// gives none has them off
const SCREEN_ON = true;
let SHADER_DEFAULTS;
// the in game set before any room has given one: the defaults with the screen effects off
let SHADER_ROOM_NONE;

// Quick settings for the tint filter. Each one sets the tint filter's values, like a synth patch,
// and turns the tint filter on.
const TINT_PATCH_BASE = {
	tint_on: true,
	tint_keep_colors: false,
	tint_lum_r: 0.299, tint_lum_g: 0.587, tint_lum_b: 0.114,
	tint_color: "#ffffff", tint_gain: 1,
	tint_shadow_color: "#ffffff", tint_shadow_gain: 1, tint_shadow_amount: 0,
	tint_mid_color: "#ffffff", tint_mid_gain: 1, tint_mid_amount: 0,
	tint_high_color: "#ffffff", tint_high_gain: 1, tint_high_amount: 0,
	tint_mid_pos: 50,
	tint_steps: 32,
	tint_edge: 0, tint_edge_width: 1,
	tint_brightness: 0,
	tint_mix: 100
};
const TINT_PATCH_BW = Object.assign({}, TINT_PATCH_BASE);
const TINT_PATCH_NIGHT = Object.assign({}, TINT_PATCH_BASE, {
	tint_keep_colors: true,
	tint_shadow_color: "#0a1a4d", tint_shadow_amount: 100,
	tint_mid_color: "#2a4fa8", tint_mid_amount: 100,
	tint_high_color: "#fff2b0", tint_high_amount: 100
});
const TINT_PATCH_NIGHT_VISION = Object.assign({}, TINT_PATCH_BASE, {
	tint_color: "#33ff33",
	tint_edge: 90,
	tint_brightness: 0.1
});
// The neutral quick setting puts every tint colour back to white and the other tint settings back
// to their middle values, and keeps the original colours, so the picture is left unchanged. It
// leaves the tint filter's own switch as it is.
const TINT_PATCH_NEUTRAL = Object.assign({}, TINT_PATCH_BASE, {
	tint_on: undefined,
	tint_keep_colors: true
});

// The rows of the popup, in order: a heading starts a group, and every other row edits one setting.
// A slider row has its ends and step, a tick row is on or off, and a colour row picks a colour.
// The constant beside each is the one the copy button writes it out as.
const SHADER_ROWS = [
	{ heading: "screen effects", tick: "screen_on" },
	{ heading: "tint", tick: "tint_on", constant: "TINT_ON" },
	{ kind: "buttons", label: "quick settings", buttons: [
		{ label: "black & white", values: TINT_PATCH_BW },
		{ label: "night", values: TINT_PATCH_NIGHT },
		{ label: "night vision", values: TINT_PATCH_NIGHT_VISION },
		{ label: "neutral", values: TINT_PATCH_NEUTRAL }
	] },
	{ key: "tint_keep_colors", label: "keep colours", kind: "tick", constant: "TINT_KEEP_COLORS" },
	{ key: "tint_lum_r", label: "luminance red", kind: "slider", min: 0, max: 1, step: 0.001, constant: "TINT_LUM_R" },
	{ key: "tint_lum_g", label: "luminance green", kind: "slider", min: 0, max: 1, step: 0.001, constant: "TINT_LUM_G" },
	{ key: "tint_lum_b", label: "luminance blue", kind: "slider", min: 0, max: 1, step: 0.001, constant: "TINT_LUM_B" },
	{ kind: "buttons", label: "luminance", buttons: [
		{ label: "flat", values: { tint_lum_r: 0.333, tint_lum_g: 0.333, tint_lum_b: 0.333 } },
		{ label: "BT.601", values: { tint_lum_r: 0.299, tint_lum_g: 0.587, tint_lum_b: 0.114 } },
		{ label: "BT.709", values: { tint_lum_r: 0.2126, tint_lum_g: 0.7152, tint_lum_b: 0.0722 } },
		{ label: "BT.2020", values: { tint_lum_r: 0.2627, tint_lum_g: 0.678, tint_lum_b: 0.0593 } }
	] },
	{ key: "tint_color", label: "overall tint", kind: "color", constant: "TINT_COLOR" },
	{ key: "tint_gain", label: "overall gain", kind: "slider", min: 0, max: 2, step: 0.01, constant: "TINT_GAIN" },
	{ key: "tint_shadow_color", label: "shadow tint", kind: "color", constant: "TINT_SHADOW_COLOR" },
	{ key: "tint_shadow_gain", label: "shadow gain", kind: "slider", min: 0, max: 2, step: 0.01, constant: "TINT_SHADOW_GAIN" },
	{ key: "tint_shadow_amount", label: "shadow amount", kind: "slider", min: 0, max: 100, step: 1, constant: "TINT_SHADOW_AMOUNT" },
	{ key: "tint_mid_color", label: "midtone tint", kind: "color", constant: "TINT_MID_COLOR" },
	{ key: "tint_mid_gain", label: "midtone gain", kind: "slider", min: 0, max: 2, step: 0.01, constant: "TINT_MID_GAIN" },
	{ key: "tint_mid_amount", label: "midtone amount", kind: "slider", min: 0, max: 100, step: 1, constant: "TINT_MID_AMOUNT" },
	{ key: "tint_high_color", label: "highlight tint", kind: "color", constant: "TINT_HIGH_COLOR" },
	{ key: "tint_high_gain", label: "highlight gain", kind: "slider", min: 0, max: 2, step: 0.01, constant: "TINT_HIGH_GAIN" },
	{ key: "tint_high_amount", label: "highlight amount", kind: "slider", min: 0, max: 100, step: 1, constant: "TINT_HIGH_AMOUNT" },
	{ key: "tint_mid_pos", label: "midtone position", kind: "slider", min: 5, max: 95, step: 1, constant: "TINT_MID_POS" },
	{ key: "tint_steps", label: "band steps", kind: "slider", min: 2, max: 32, step: 1, constant: "TINT_STEPS" },
	{ key: "tint_edge", label: "edge strength", kind: "slider", min: 0, max: 200, step: 1, constant: "TINT_EDGE" },
	{ key: "tint_edge_width", label: "edge width", kind: "slider", min: 1, max: 8, step: 1, constant: "TINT_EDGE_WIDTH" },
	{ key: "tint_brightness", label: "brightness", kind: "slider", min: -1, max: 1, step: 0.01, constant: "TINT_BRIGHTNESS" },
	{ key: "tint_mix", label: "dry/wet", kind: "slider", min: 0, max: 100, step: 1, constant: "TINT_MIX" },
	{ heading: "scanlines", tick: "scanline_on", constant: "SCANLINE_ON" },
	{ key: "scan_gap_color", label: "gap colour", kind: "color", constant: "CRT_SCAN_GAP_COLOR" },
	{ key: "scan_ratio", label: "thickness", kind: "slider", min: 0, max: 100, step: 1, constant: "CRT_SCAN_RATIO" },
	{ key: "scan_depth", label: "depth", kind: "slider", min: 0, max: 200, step: 1, constant: "CRT_SCAN_DEPTH" },
	{ key: "scan_dots", label: "dots", kind: "tick", constant: "CRT_SCAN_DOTS" },
	{ key: "scan_ratio_x", label: "thickness x", kind: "slider", min: 0, max: 100, step: 1, constant: "CRT_SCAN_RATIO_X", dots: true },
	{ key: "scan_depth_x", label: "depth x", kind: "slider", min: 0, max: 200, step: 1, constant: "CRT_SCAN_DEPTH_X", dots: true },
	{ key: "scan_bleed", label: "bleed", kind: "slider", min: 0, max: 200, step: 1, constant: "CRT_SCAN_BLEED" },
	{ key: "scan_bleed_light", label: "bleed light", kind: "slider", min: 0, max: 200, step: 1, constant: "CRT_SCAN_BLEED_LIGHT" },
	{ key: "scan_bleed_dark", label: "bleed dark", kind: "slider", min: 0, max: 200, step: 1, constant: "CRT_SCAN_BLEED_DARK" },
	{ key: "scan_streak_length", label: "streak length", kind: "slider", min: 0, max: CRT_SCAN_STREAK_LENGTH_MAX, step: 1, constant: "CRT_SCAN_STREAK_LENGTH" },
	{ key: "scan_streak_brightness", label: "streak brightness", kind: "slider", min: 0, max: 100, step: 1, constant: "CRT_SCAN_STREAK_BRIGHTNESS" },
	{ heading: "phosphor", tick: "phosphor_on", constant: "CRT_PHOSPHOR_ON" },
	{ key: "phosphor_gpp", label: "groups per pixel", kind: "slider", min: 0.5, max: 4, step: 0.5, constant: "CRT_PHOSPHOR_GPP", phosphor: true },
	{ key: "phosphor_low", label: "low", kind: "slider", min: 0, max: 100, step: 1, constant: "CRT_PHOSPHOR_LOW", phosphor: true },
	{ key: "phosphor_boost", label: "boost", kind: "slider", min: 0, max: 200, step: 5, constant: "CRT_PHOSPHOR_BOOST", phosphor: true },
	{ heading: "object effects", group: true },
	{ heading: "outline" },
	{ key: "outline_width", label: "width", kind: "slider", min: 0, max: 4, step: 0.25, constant: "OUTLINE_WIDTH" },
	{ key: "outline_solid", label: "solid", kind: "slider", min: 0, max: 1, step: 0.05, constant: "OUTLINE_SOLID" },
	{ heading: "interact pulse" },
	{ key: "inview_speed", label: "speed", kind: "slider", min: 0, max: 8, step: 0.1, constant: "INVIEW_PULSE_SPEED" },
	{ key: "inview_alpha", label: "alpha", kind: "slider", min: 0, max: 1, step: 0.05, constant: "INVIEW_ALPHA" },
	{ key: "inview_pulse", label: "pulse", kind: "slider", min: 0, max: 1, step: 0.05, constant: "INVIEW_PULSE" },
	{ key: "inview_pickup_color", label: "pickup", kind: "color", constant: "INVIEW_PICKUP_COLOR" },
	{ key: "inview_acton_color", label: "act on", kind: "color", constant: "INVIEW_ACTON_COLOR" }
];

// the popup's font, the editor panels' pixel font at its own size
const SHADER_POPUP_FONT_FILE = "assets/fonts/m5x7.ttf";
const SHADER_POPUP_FONT_NAME = "m5x7";
const SHADER_POPUP_FONT_PX = 16;
// the popup's colours: a dark tube back, a glowing green edge and text, amber headings and values,
// and a darker edge under it for a chunky retro shadow
const SHADER_POPUP_BACK_COLOR = "#10141c";
const SHADER_POPUP_EDGE_COLOR = "#5cff9a";
const SHADER_POPUP_SHADOW_COLOR = "#1d6b3c";
const SHADER_POPUP_TEXT_COLOR = "#d8ffe6";
const SHADER_POPUP_HEADING_COLOR = "#ffcc33";
const SHADER_POPUP_VALUE_COLOR = "#ff9933";
const SHADER_POPUP_BUTTON_BACK_COLOR = "#1d2a3a";
const SHADER_POPUP_TITLE = "* SHADER LAB *";
// how long a copy or paste button shows its confirmation label, in milliseconds
const SHADER_POPUP_COPIED_MS = 1200;
const SHADER_POPUP_PASTED_MS = 1200;
// what is put after the name of a preset kept in the browser, to tell it from one in the file
const SHADER_PRESET_BROWSER_MARK = " (browser)";
// the first choice in the preset list, which loads nothing
const SHADER_PRESET_NONE_TEXT = "-";
// the dropdown values of file and browser presets start with these, so the same name in both is
// told apart
const SHADER_PRESET_FILE_PREFIX = "f:";
const SHADER_PRESET_BROWSER_PREFIX = "b:";

// The defaults with the given values laid over them, taking only known settings of the right kind,
// so a value from a room or from what was kept can never put a setting of another kind in.
function shaderSettingsOver(base, over) {
	const out = Object.assign({}, base);
	if (over === null || typeof over !== "object") return out;
	for (const key of Object.keys(SHADER_DEFAULTS)) {
		if (typeof over[key] === typeof SHADER_DEFAULTS[key]) out[key] = over[key];
	}
	return out;
}

// Looks up a named preset from the preset file first, then from presets kept in the browser.
function shaderPresetByName(name) {
	if (typeof name !== "string") return null;
	if (Draw.shaderPresets[name] !== undefined) return Draw.shaderPresets[name];
	if (Draw.shaderPresetsBrowser[name] !== undefined) return Draw.shaderPresetsBrowser[name];
	return null;
}

// The set a room's setup or a preset choice gives: the defaults, then the named preset if there
// is one, then the values listed. A name alone means that preset.
function shaderSetFrom(spec) {
	let out = Object.assign({}, SHADER_DEFAULTS);
	if (typeof spec === "string") return shaderSettingsOver(out, shaderPresetByName(spec));
	if (spec === null || typeof spec !== "object") return out;
	if (typeof spec.preset === "string") out = shaderSettingsOver(out, shaderPresetByName(spec.preset));
	return shaderSettingsOver(out, spec);
}

// Reads clipboard text produced by the lab's Copy button (constant lines) or Copy room button
// (a JSON object) into a partial shader settings object, or null if nothing valid was found.
function shaderParseCopiedText(text) {
	if (typeof text !== "string" || text.trim() === "") return null;
	const byConst = { SCREEN_ON: "screen_on" };
	for (const row of SHADER_ROWS) {
		if (row.constant !== undefined) byConst[row.constant] = row.heading !== undefined ? row.tick : row.key;
	}
	const out = {};
	let count = 0;
	const lines = text.split(/\r?\n/);
	for (const raw of lines) {
		const m = raw.trim().match(/^const\s+([A-Z0-9_]+)\s*=\s*(.+?)\s*;?$/);
		if (!m) continue;
		const key = byConst[m[1]];
		if (key === undefined) continue;
		const want = typeof SHADER_DEFAULTS[key];
		const rhs = m[2].trim();
		if (want === "boolean") {
			if (rhs === "true" || rhs === "false") { out[key] = rhs === "true"; count++; }
		} else if (want === "number") {
			const n = Number(rhs);
			if (!isNaN(n) && isFinite(n)) { out[key] = n; count++; }
		} else if (want === "string") {
			const sm = rhs.match(/^["']([^"']+)["']$/);
			if (sm) { out[key] = sm[1]; count++; }
		}
	}
	if (count > 0) return out;
	// fallback for JSON or a room setup line
	const stripped = text.trim().replace(/^"shaders"\s*:\s*/, "");
	try {
		const obj = JSON.parse(stripped);
		if (obj !== null && typeof obj === "object" && !Array.isArray(obj)) {
			for (const key of Object.keys(SHADER_DEFAULTS)) {
				if (typeof obj[key] === typeof SHADER_DEFAULTS[key]) { out[key] = obj[key]; count++; }
			}
		}
	} catch (e) { /* not JSON */ }
	return count > 0 ? out : null;
}

// The values of a set that differ from the defaults, as the text of an object, for pasting.
function shaderDiffText(set) {
	const parts = [];
	for (const key of Object.keys(SHADER_DEFAULTS)) {
		if (set[key] === SHADER_DEFAULTS[key]) continue;
		parts.push(JSON.stringify(key) + ": " + JSON.stringify(set[key]));
	}
	return "{ " + parts.join(", ") + " }";
}

// Rounds a slider's shown value to the number of decimal places its step uses, so a fade does not
// show a long run of decimals. Only the shown text changes; the setting keeps its precise value.
function shaderDisplayValue(v, step) {
	if (typeof v !== "number" || !isFinite(v)) return String(v);
	const text = String(step);
	const dot = text.indexOf(".");
	const places = dot < 0 ? 0 : text.length - dot - 1;
	return String(Number(v.toFixed(places)));
}

// Puts the set in use to work: the outline's solidness is kept on the card, so it goes there
// again whenever the set changes.
function shaderApply() {
	Draw.shader = Draw.shaderOverride ? Draw.shaderLab : Draw.shaderRoom;
	if (Draw.card === CARD_LIVE) {
		Draw.gl.useProgram(Draw.batchProgram);
		Draw.gl.uniform1f(Draw.batchSolid, Draw.shader.outline_solid);
	}
	if (ShaderPopup.open) ShaderPopup.refresh();
}

// The popup that edits the lab's shader set, an HTML panel over the game. It is built the first
// time it opens. While it is up the game hears no keys, so moving its sliders never moves the
// player, and play keeps running so the changes show live. The lab's set only shows while the
// override is on; otherwise the room's set shows, and the lab's waits for the override.

let ShaderPopup;

// Only the WebGL renderer has a graphics card to run the shaders on, so the lab and the shader
// settings are only set up for it; the keys and scripts that look for them find nothing in the 2D fallback.
if (Draw.gl !== undefined) {
	SHADER_DEFAULTS = {
		screen_on: SCREEN_ON,
		tint_on: TINT_ON,
		tint_lum_r: TINT_LUM_R,
		tint_lum_g: TINT_LUM_G,
		tint_lum_b: TINT_LUM_B,
		tint_color: TINT_COLOR,
		tint_gain: TINT_GAIN,
		tint_shadow_color: TINT_SHADOW_COLOR,
		tint_shadow_gain: TINT_SHADOW_GAIN,
		tint_shadow_amount: TINT_SHADOW_AMOUNT,
		tint_mid_color: TINT_MID_COLOR,
		tint_mid_gain: TINT_MID_GAIN,
		tint_mid_amount: TINT_MID_AMOUNT,
		tint_high_color: TINT_HIGH_COLOR,
		tint_high_gain: TINT_HIGH_GAIN,
		tint_high_amount: TINT_HIGH_AMOUNT,
		tint_mid_pos: TINT_MID_POS,
		tint_steps: TINT_STEPS,
		tint_edge: TINT_EDGE,
		tint_edge_width: TINT_EDGE_WIDTH,
		tint_brightness: TINT_BRIGHTNESS,
		tint_mix: TINT_MIX,
		tint_keep_colors: TINT_KEEP_COLORS,
		scanline_on: SCANLINE_ON,
		scan_gap_color: CRT_SCAN_GAP_COLOR,
		scan_ratio: CRT_SCAN_RATIO,
		scan_depth: CRT_SCAN_DEPTH,
		scan_dots: CRT_SCAN_DOTS,
		scan_ratio_x: CRT_SCAN_RATIO_X,
		scan_depth_x: CRT_SCAN_DEPTH_X,
		scan_bleed: CRT_SCAN_BLEED,
		scan_bleed_light: CRT_SCAN_BLEED_LIGHT,
		scan_bleed_dark: CRT_SCAN_BLEED_DARK,
		scan_streak_length: CRT_SCAN_STREAK_LENGTH,
		scan_streak_brightness: CRT_SCAN_STREAK_BRIGHTNESS,
		phosphor_on: CRT_PHOSPHOR_ON,
		phosphor_gpp: CRT_PHOSPHOR_GPP,
		phosphor_low: CRT_PHOSPHOR_LOW,
		phosphor_boost: CRT_PHOSPHOR_BOOST,
		outline_width: OUTLINE_WIDTH,
		outline_solid: OUTLINE_SOLID,
		inview_speed: INVIEW_PULSE_SPEED,
		inview_alpha: INVIEW_ALPHA,
		inview_pulse: INVIEW_PULSE,
		inview_pickup_color: INVIEW_PICKUP_COLOR,
		inview_acton_color: INVIEW_ACTON_COLOR
	};
	// the in game set before any room has given one: the defaults with the screen effects off
	SHADER_ROOM_NONE = Object.assign({}, SHADER_DEFAULTS, { screen_on: false });
	ShaderPopup = {
		open: false,
		el: null,
		controls: {},
		// each section heading with the rows under it, and which sections are collapsed
		sections: [],
		collapsed: {},
		overrideInput: null,
		presetSelect: null,
		deleteButton: null,
		// five stored fade slots, the chosen slot index, and the fade duration in updates
		slots: [],
		// hidden slot 0 snapshot of the room shader settings captured when leaving the room for a lab slot
		roomSlot: null,
		slotIndex: 0,
		slotTime: SHADER_SLOT_DEFAULT_TIME,
		slotRadios: [],
		slotLabels: [],
		slotTimeInput: null,
		fadingToRoom: false,
		// the player's and the menus' controls as they were before the popup went up
		conwasoff: false,
		uiconwasoff: false,

		toggle() {
			if (this.open) this.close();
			else this.show();
		},

		show() {
			if (this.el === null) this.build();
			this.open = true;
			this.el.style.display = "block";
			this.refresh();
			Input.deaf = true;
			Input.down = {};
			this.conwasoff = game.controller.conOff;
			game.controller.conOff = true;
			this.uiconwasoff = game.uiController.conOff;
			game.uiController.conOff = true;
			Debug.showCursor();
		},

		close() {
			this.open = false;
			this.el.style.display = "none";
			if (document.activeElement && this.el.contains(document.activeElement)) document.activeElement.blur();
			Input.deaf = false;
			game.controller.conOff = this.conwasoff;
			game.uiController.conOff = this.uiconwasoff;
			Debug.showCursor();
		},

		// Keeps the lab's set in the browser.
		keepLab() {
			try { localStorage.setItem(SHADER_SETTINGS_KEY, JSON.stringify(Draw.shaderLab)); } catch (e) { /* nothing kept */ }
		},

		// Saves the lab's settings into the slot that is selected, since that slot is the one being edited.
		keepSlotFromLab() {
			if (this.slots.length !== SHADER_SLOT_COUNT) this.loadSlots();
			if (this.slotIndex < 0 || this.slotIndex >= SHADER_SLOT_COUNT) return;
			this.slots[this.slotIndex] = Object.assign({}, Draw.shaderLab);
			this.keepSlots();
		},

		stopLabFade() {
			this.fadingToRoom = false;
			if (typeof game !== "undefined" && game.shaders !== undefined) game.shaders.stopLabFades();
		},

		// Current room shader settings, falling back to the defaults when no room has set any.
		roomSnapshot() {
			return Object.assign({}, Draw.shaderRoomHas ? Draw.shaderRoom : SHADER_DEFAULTS);
		},

		// Reads the five fade slots and fade time kept in the browser.
		loadSlots() {
			this.slots = [];
			for (let i = 0; i < SHADER_SLOT_COUNT; i++) this.slots.push(null);
			this.slotIndex = 0;
			this.slotTime = SHADER_SLOT_DEFAULT_TIME;
			let kept = null;
			try { kept = JSON.parse(localStorage.getItem(SHADER_SLOTS_KEY)); } catch (e) { /* nothing kept */ }
			if (kept !== null && typeof kept === "object") {
				if (typeof kept.active === "number" && kept.active >= 0 && kept.active < SHADER_SLOT_COUNT) this.slotIndex = Math.floor(kept.active);
				if (typeof kept.time === "number" && kept.time >= 0) this.slotTime = Math.floor(kept.time);
				if (Array.isArray(kept.slots)) {
					for (let i = 0; i < SHADER_SLOT_COUNT && i < kept.slots.length; i++) {
						const s = kept.slots[i];
						if (s !== null && typeof s === "object") this.slots[i] = shaderSettingsOver(SHADER_DEFAULTS, s);
					}
				}
			}
			// the selected slot is the one being edited, so it starts with the lab's settings if it has none
			if (this.slotIndex >= 0 && this.slots[this.slotIndex] === null) this.slots[this.slotIndex] = Object.assign({}, Draw.shaderLab);
		},

		// Keeps the five fade slots, active slot, and fade duration in the browser.
		keepSlots() {
			try {
				localStorage.setItem(SHADER_SLOTS_KEY, JSON.stringify({
					active: this.slotIndex,
					time: this.slotTime,
					slots: this.slots
				}));
			} catch (e) { /* nothing kept */ }
		},

		// Handles keys 0 to 5: 0 fades back to the room shader, 1 to 5 pick lab slots 1 to 5.
		pickSlotKey(slotNum) {
			if (slotNum === 0) {
				this.selectRoomSlot();
				return;
			}
			const idx = slotNum - 1;
			if (idx >= 0 && idx < SHADER_SLOT_COUNT) this.selectSlot(idx);
		},

		// Chooses slot 0 (Room): fades from the current lab settings back to the room shader and turns
		// the lab override off once the fade finishes.
		selectRoomSlot() {
			if (this.slots.length !== SHADER_SLOT_COUNT) this.loadSlots();
			this.slotIndex = SHADER_SLOT_ROOM;
			if (!Draw.shaderOverride) {
				this.fadingToRoom = false;
				this.refreshSlots();
				return;
			}
			const target = this.roomSnapshot();
			this.roomSlot = Object.assign({}, target);
			this.stopLabFade();
			if (this.slotTime <= 0 || typeof game === "undefined" || game.shaders === undefined) {
				this.setOverride(false);
				this.refreshSlots();
				return;
			}
			this.fadingToRoom = true;
			game.shaders.fadeLab(target, this.slotTime, undefined, () => {
				if (!this.fadingToRoom) return;
				this.fadingToRoom = false;
				this.setOverride(false);
			});
			this.refreshSlots();
		},

		// Chooses a slot radio button (1 to 5). If the lab override is off, snapshots the room shader
		// into the hidden slot 0, turns override on, and fades from that room snapshot to the slot.
		// A slot that has not been used takes a copy of the current lab settings so the picture stays.
		selectSlot(index) {
			if (this.slots.length !== SHADER_SLOT_COUNT) this.loadSlots();
			this.fadingToRoom = false;
			if (!Draw.shaderOverride) {
				const snap = this.roomSnapshot();
				this.roomSlot = Object.assign({}, snap);
				Draw.shaderLab = Object.assign({}, snap);
				this.setOverride(true);
			}
			this.slotIndex = index;
			const target = this.slots[index];
			if (target === null) {
				this.stopLabFade();
				this.slots[index] = Object.assign({}, Draw.shaderLab);
			} else if (typeof game !== "undefined" && game.shaders !== undefined) {
				game.shaders.fadeLab(target, this.slotTime);
			}
			this.keepSlots();
			this.refreshSlots();
		},

		// Reads the clipboard in the same constant-line format Copy writes, and puts those values into
		// the lab and the selected slot right away.
		pasteSlot(button) {
			if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") return;
			navigator.clipboard.readText().then((text) => {
				const parsed = shaderParseCopiedText(text);
				if (parsed === null) return;
				this.stopLabFade();
				Draw.shaderLab = shaderSettingsOver(Draw.shaderLab, parsed);
				this.keepLab();
				this.keepSlotFromLab();
				shaderApply();
				this.refresh();
				button.textContent = "Pasted!";
				setTimeout(() => { button.textContent = "Paste"; }, SHADER_POPUP_PASTED_MS);
			}, () => { /* clipboard read refused */ });
		},

		refreshSlots() {
			const onRoom = !Draw.shaderOverride || this.slotIndex === SHADER_SLOT_ROOM;
			for (let i = 0; i < this.slotRadios.length; i++) {
				this.slotRadios[i].checked = !onRoom && i === this.slotIndex;
				this.slotLabels[i].className = this.slots[i] !== null ? "slotlabel filled" : "slotlabel";
			}
			if (this.slotTimeInput !== null && document.activeElement !== this.slotTimeInput) {
				this.slotTimeInput.value = String(this.slotTime);
			}
		},

		// A quick setting: the lab's set takes all of its values, which are kept, and they show if the
		// override is on.
		patch(values) {
			this.stopLabFade();
			for (const key of Object.keys(values)) {
				if (values[key] !== undefined) Draw.shaderLab[key] = values[key];
			}
			this.keepLab();
			this.keepSlotFromLab();
			shaderApply();
			this.refresh();
		},

		// A change from a control: the lab's set takes it and is kept, and shows if the override is on.
		change(row, value) {
			this.stopLabFade();
			Draw.shaderLab[row.key] = value;
			this.keepLab();
			this.keepSlotFromLab();
			shaderApply();
			this.refresh();
		},

		setOverride(on) {
			if (!on) this.stopLabFade();
			Draw.shaderOverride = on;
			try { localStorage.setItem(SHADER_OVERRIDE_KEY, on ? "1" : "0"); } catch (e) { /* nothing kept */ }
			shaderApply();
			if (this.open) this.refresh();
		},

		// Puts the lab's set back to the in game set, or the defaults if no room has given one yet.
		reset() {
			this.stopLabFade();
			Draw.shaderLab = Object.assign({}, Draw.shaderRoomHas ? Draw.shaderRoom : SHADER_DEFAULTS);
			this.keepLab();
			this.keepSlotFromLab();
			this.presetSelect.value = "";
			shaderApply();
			this.refresh();
		},

		// Loads the chosen preset into the lab's set, the defaults with the preset's values over them.
		pickPreset() {
			const v = this.presetSelect.value;
			if (v === "") return;
			this.stopLabFade();
			const fromBrowser = v.startsWith(SHADER_PRESET_BROWSER_PREFIX);
			const name = v.slice(2);
			const preset = fromBrowser ? Draw.shaderPresetsBrowser[name] : Draw.shaderPresets[name];
			Draw.shaderLab = shaderSettingsOver(SHADER_DEFAULTS, preset);
			this.keepLab();
			this.keepSlotFromLab();
			shaderApply();
			this.refresh();
		},

		// Asks for a name, keeps the lab's set under it in the browser, and puts its file entry on the
		// clipboard, ready to paste into the preset file.
		saveAs(button) {
			const asked = window.prompt("Preset name");
			if (asked === null || asked.trim() === "") return;
			const name = asked.trim();
			const diff = {};
			for (const key of Object.keys(SHADER_DEFAULTS)) {
				if (Draw.shaderLab[key] !== SHADER_DEFAULTS[key]) diff[key] = Draw.shaderLab[key];
			}
			Draw.shaderPresetsBrowser[name] = diff;
			try { localStorage.setItem(SHADER_PRESETS_KEY, JSON.stringify(Draw.shaderPresetsBrowser)); } catch (e) { /* nothing kept */ }
			this.fillPresets();
			this.presetSelect.value = SHADER_PRESET_BROWSER_PREFIX + name;
			this.refresh();
			this.toClipboard(JSON.stringify(name) + ": " + shaderDiffText(Draw.shaderLab), button, "Save as");
		},

		// Removes the chosen preset if it is one kept in the browser.
		deletePreset() {
			const v = this.presetSelect.value;
			if (!v.startsWith(SHADER_PRESET_BROWSER_PREFIX)) return;
			delete Draw.shaderPresetsBrowser[v.slice(2)];
			try { localStorage.setItem(SHADER_PRESETS_KEY, JSON.stringify(Draw.shaderPresetsBrowser)); } catch (e) { /* nothing kept */ }
			this.fillPresets();
			this.refresh();
		},

		toClipboard(text, button, label) {
			navigator.clipboard.writeText(text + "\n").then(() => {
				button.textContent = "Copied!";
				setTimeout(() => { button.textContent = label; }, SHADER_POPUP_COPIED_MS);
			}, () => { /* the clipboard was refused */ });
		},

		// Puts the lab's set on the clipboard as the constant lines at the top of this file, ready to
		// paste over them.
		copy(button) {
			const lines = [];
			for (const row of SHADER_ROWS) {
				if (row.constant === undefined) continue;
				const v = Draw.shaderLab[row.heading !== undefined ? row.tick : row.key];
				lines.push("const " + row.constant + " = " + (typeof v === "string" ? "\"" + v + "\"" : String(v)) + ";");
			}
			this.toClipboard(lines.join("\n"), button, "Copy");
		},

		// Puts the lab's set on the clipboard as a room setup line, with only the values that differ
		// from the defaults.
		copyRoom(button) {
			this.toClipboard("\"shaders\": " + shaderDiffText(Draw.shaderLab), button, "Copy room");
		},

		// Fills the preset list with the file's presets, then the browser's, marked.
		fillPresets() {
			const sel = this.presetSelect;
			sel.textContent = "";
			const none = document.createElement("option");
			none.value = "";
			none.textContent = SHADER_PRESET_NONE_TEXT;
			sel.appendChild(none);
			for (const name of Object.keys(Draw.shaderPresets)) {
				const o = document.createElement("option");
				o.value = SHADER_PRESET_FILE_PREFIX + name;
				o.textContent = name;
				sel.appendChild(o);
			}
			for (const name of Object.keys(Draw.shaderPresetsBrowser)) {
				const o = document.createElement("option");
				o.value = SHADER_PRESET_BROWSER_PREFIX + name;
				o.textContent = name + SHADER_PRESET_BROWSER_MARK;
				sel.appendChild(o);
			}
		},

		// Shows the lab's set as it is now, the override as it is, and the phosphor sliders only while
		// phosphor is on. Delete only works on a chosen browser preset.
		refresh() {
			this.overrideInput.checked = Draw.shaderOverride;
			this.deleteButton.disabled = !this.presetSelect.value.startsWith(SHADER_PRESET_BROWSER_PREFIX);
			for (const row of SHADER_ROWS) {
				if (row.heading !== undefined) {
					if (row.tick !== undefined) this.controls[row.tick].input.checked = Draw.shaderLab[row.tick];
					continue;
				}
				if (row.kind === "buttons") continue;
				const c = this.controls[row.key];
				const v = Draw.shaderLab[row.key];
				if (row.kind === "tick") c.input.checked = v;
				else c.input.value = v;
				if (row.kind === "slider") c.value.textContent = shaderDisplayValue(v, row.step);
				if (row.dots) c.line.style.display = Draw.shaderLab.scan_dots ? "grid" : "none";
				if (row.phosphor) c.line.style.display = Draw.shaderLab.phosphor_on ? "grid" : "none";
			}
			this.refreshSlots();
			this.showSections();
		},

		// Opens or collapses a section, and keeps which sections are collapsed in the browser.
		collapse(name) {
			this.collapsed[name] = !this.collapsed[name];
			try { localStorage.setItem(SHADER_COLLAPSED_KEY, JSON.stringify(this.collapsed)); } catch (e) { /* nothing kept */ }
			this.showSections();
		},

		// Hides the rows of collapsed sections, and the sections inside a collapsed group. The arrow
		// points down while a section is open and to the right while it is collapsed.
		showSections() {
			for (const sec of this.sections) {
				const shut = !!this.collapsed[sec.name];
				const inShutGroup = sec.group !== null && !!this.collapsed[sec.group];
				sec.heading.style.display = inShutGroup ? "none" : "";
				sec.arrow.textContent = (shut ? "> " : "v ") + sec.name;
				for (const item of sec.rows) {
					let shown = !shut && !inShutGroup;
					if (item.row.dots && !Draw.shaderLab.scan_dots) shown = false;
					if (item.row.phosphor && !Draw.shaderLab.phosphor_on) shown = false;
					item.el.style.display = shown ? "grid" : "none";
				}
			}
		},

		build() {
			const style = document.createElement("style");
			style.textContent = "@font-face { font-family: \"" + SHADER_POPUP_FONT_NAME + "\"; src: url(\"" + SHADER_POPUP_FONT_FILE + "\"); }\n"
				+ "#shader_popup { position: fixed; display: none; top: 12px; right: 12px; z-index: 10; box-sizing: border-box;"
				+ " min-width: 300px; max-height: calc(100vh - 24px); overflow: auto; padding: 8px 10px 10px;"
				+ " background: " + SHADER_POPUP_BACK_COLOR + "; color: " + SHADER_POPUP_TEXT_COLOR + ";"
				+ " border: 3px solid " + SHADER_POPUP_EDGE_COLOR + "; box-shadow: 0 0 0 3px " + SHADER_POPUP_SHADOW_COLOR + ", 6px 6px 0 3px " + SHADER_POPUP_SHADOW_COLOR + ";"
				+ " font-family: \"" + SHADER_POPUP_FONT_NAME + "\", monospace; font-size: " + SHADER_POPUP_FONT_PX + "px; line-height: 18px;"
				+ " -webkit-font-smoothing: none; -moz-osx-font-smoothing: grayscale; text-rendering: optimizeSpeed; cursor: default; -webkit-user-select: none; user-select: none; }\n"
				+ "#shader_popup .title { text-align: center; color: " + SHADER_POPUP_HEADING_COLOR + "; letter-spacing: 2px; margin-bottom: 4px; }\n"
				+ "#shader_popup .heading { color: " + SHADER_POPUP_HEADING_COLOR + "; margin-top: 6px; border-bottom: 2px dashed " + SHADER_POPUP_SHADOW_COLOR + "; cursor: pointer; }\n"
				+ "#shader_popup .headtick { margin: 0 0 0 6px; vertical-align: middle; }\n"
				+ "#shader_popup .line { display: grid; grid-template-columns: 120px 130px 40px; align-items: center; column-gap: 6px; }\n"
				+ "#shader_popup .value { color: " + SHADER_POPUP_VALUE_COLOR + "; text-align: right; }\n"
				+ "#shader_popup input[type=range] { width: 130px; margin: 0; accent-color: " + SHADER_POPUP_EDGE_COLOR + "; }\n"
				+ "#shader_popup input[type=checkbox] { accent-color: " + SHADER_POPUP_EDGE_COLOR + "; justify-self: start; }\n"
				+ "#shader_popup input[type=color] { width: 40px; height: 18px; padding: 0; border: 2px solid " + SHADER_POPUP_EDGE_COLOR + ";"
				+ " background: " + SHADER_POPUP_BACK_COLOR + "; }\n"
				+ "#shader_popup .line button { padding: 0 2px; }\n"
				+ "#shader_popup .buttonline { grid-template-columns: 120px auto; }\n"
				+ "#shader_popup .buttonline button { margin-right: 3px; }\n"
				+ "#shader_popup .slotrow { display: flex; align-items: center; column-gap: 4px; }\n"
				+ "#shader_popup .slotlabel { display: inline-flex; align-items: center; column-gap: 2px; cursor: pointer; color: " + SHADER_POPUP_SHADOW_COLOR + "; }\n"
				+ "#shader_popup .slotlabel.filled { color: " + SHADER_POPUP_EDGE_COLOR + "; }\n"
				+ "#shader_popup input[type=radio] { margin: 0; accent-color: " + SHADER_POPUP_EDGE_COLOR + "; }\n"
				+ "#shader_popup input[type=number] { width: 56px; font: inherit; color: " + SHADER_POPUP_VALUE_COLOR + "; background: " + SHADER_POPUP_BUTTON_BACK_COLOR + "; border: 2px solid " + SHADER_POPUP_EDGE_COLOR + "; padding: 0 3px; }\n"
				+ "#shader_popup select { font: inherit; color: " + SHADER_POPUP_TEXT_COLOR + "; background: " + SHADER_POPUP_BUTTON_BACK_COLOR + ";"
				+ " border: 2px solid " + SHADER_POPUP_EDGE_COLOR + "; width: 176px; }\n"
				+ "#shader_popup .buttons { display: flex; justify-content: space-between; margin-top: 10px; column-gap: 4px; }\n"
				+ "#shader_popup button { font: inherit; color: " + SHADER_POPUP_TEXT_COLOR + "; background: " + SHADER_POPUP_BUTTON_BACK_COLOR + ";"
				+ " border: 2px solid " + SHADER_POPUP_EDGE_COLOR + "; padding: 0 8px; cursor: pointer; }\n"
				+ "#shader_popup button:hover { color: " + SHADER_POPUP_BACK_COLOR + "; background: " + SHADER_POPUP_EDGE_COLOR + "; }\n"
				+ "#shader_popup button:disabled { color: " + SHADER_POPUP_SHADOW_COLOR + "; border-color: " + SHADER_POPUP_SHADOW_COLOR + ";"
				+ " background: " + SHADER_POPUP_BUTTON_BACK_COLOR + "; cursor: default; }\n";
			document.head.appendChild(style);

			const el = document.createElement("div");
			el.id = "shader_popup";
			// a press that starts a native drag of selected text would take the mouse from a slider, so
			// no drag ever starts inside the panel
			el.addEventListener("dragstart", (e) => e.preventDefault());
			const title = document.createElement("div");
			title.className = "title";
			title.textContent = SHADER_POPUP_TITLE;
			el.appendChild(title);

			// the override, at the very top
			const overLine = document.createElement("div");
			overLine.className = "line";
			const overLabel = document.createElement("span");
			overLabel.textContent = "override room";
			const overInput = document.createElement("input");
			overInput.type = "checkbox";
			overInput.addEventListener("change", () => this.setOverride(overInput.checked));
			overLine.appendChild(overLabel);
			overLine.appendChild(overInput);
			el.appendChild(overLine);
			this.overrideInput = overInput;

			// the preset list and its delete button
			const presetLine = document.createElement("div");
			presetLine.className = "line";
			const presetLabel = document.createElement("span");
			presetLabel.textContent = "preset";
			const sel = document.createElement("select");
			sel.addEventListener("change", () => this.pickPreset());
			const del = document.createElement("button");
			del.textContent = "Delete";
			del.addEventListener("click", () => this.deletePreset());
			presetLine.appendChild(presetLabel);
			presetLine.appendChild(sel);
			presetLine.appendChild(del);
			el.appendChild(presetLine);
			this.presetSelect = sel;
			this.deleteButton = del;
			this.fillPresets();

			// five fade slots with radio buttons, a Paste button, and the fade duration in updates
			this.loadSlots();
			const slotLine = document.createElement("div");
			slotLine.className = "line";
			const slotTitle = document.createElement("span");
			slotTitle.textContent = "fade slots";
			const slotGroup = document.createElement("span");
			slotGroup.className = "slotrow";
			this.slotRadios = [];
			this.slotLabels = [];
			for (let i = 0; i < SHADER_SLOT_COUNT; i++) {
				const lbl = document.createElement("label");
				lbl.className = "slotlabel";
				const radio = document.createElement("input");
				radio.type = "radio";
				radio.name = "shader_fade_slot";
				radio.value = String(i);
				radio.addEventListener("change", () => {
					if (radio.checked) this.selectSlot(i);
				});
				lbl.appendChild(radio);
				lbl.appendChild(document.createTextNode(String(i + 1)));
				slotGroup.appendChild(lbl);
				this.slotRadios.push(radio);
				this.slotLabels.push(lbl);
			}
			const pasteBtn = document.createElement("button");
			pasteBtn.textContent = "Paste";
			pasteBtn.addEventListener("click", () => this.pasteSlot(pasteBtn));
			slotLine.appendChild(slotTitle);
			slotLine.appendChild(slotGroup);
			slotLine.appendChild(pasteBtn);
			el.appendChild(slotLine);

			const timeLine = document.createElement("div");
			timeLine.className = "line";
			const timeLabel = document.createElement("span");
			timeLabel.textContent = "fade updates";
			const timeInput = document.createElement("input");
			timeInput.type = "number";
			timeInput.min = "0";
			timeInput.max = "600";
			timeInput.step = "1";
			timeInput.value = String(this.slotTime);
			timeInput.addEventListener("input", () => {
				const n = parseInt(timeInput.value, 10);
				if (!isNaN(n) && n >= 0) {
					this.slotTime = n;
					this.keepSlots();
				}
			});
			timeLine.appendChild(timeLabel);
			timeLine.appendChild(timeInput);
			el.appendChild(timeLine);
			this.slotTimeInput = timeInput;
			this.refreshSlots();

			let keptCollapsed = null;
			try { keptCollapsed = JSON.parse(localStorage.getItem(SHADER_COLLAPSED_KEY)); } catch (e) { /* nothing kept */ }
			this.collapsed = keptCollapsed !== null && typeof keptCollapsed === "object" ? keptCollapsed : {};
			this.sections = [];
			let section = null;
			let group = null;
			for (const row of SHADER_ROWS) {
				if (row.heading !== undefined) {
					const h = document.createElement("div");
					h.className = "heading";
					const arrow = document.createElement("span");
					h.appendChild(arrow);
					const name = row.heading;
					// a heading that starts a group holds the sections that follow it
					if (row.group) group = name;
					else if (group !== null && name !== "outline" && name !== "interact pulse") group = null;
					section = { name: name, heading: h, arrow: arrow, rows: [], group: row.group ? null : group };
					this.sections.push(section);
					h.addEventListener("click", () => this.collapse(name));
					if (row.tick !== undefined) {
						const tick = document.createElement("input");
						tick.type = "checkbox";
						tick.className = "headtick";
						tick.addEventListener("click", (e) => e.stopPropagation());
						tick.addEventListener("change", () => this.change({ key: row.tick }, tick.checked));
						h.appendChild(tick);
						this.controls[row.tick] = { line: h, input: tick, value: null };
					}
					el.appendChild(h);
					continue;
				}
				if (row.kind === "buttons") {
					const line = document.createElement("div");
					line.className = "line buttonline";
					const label = document.createElement("span");
					label.textContent = row.label;
					const group = document.createElement("span");
					for (const b of row.buttons) {
						const btn = document.createElement("button");
						btn.textContent = b.label;
						btn.addEventListener("click", () => this.patch(b.values));
						group.appendChild(btn);
					}
					line.appendChild(label);
					line.appendChild(group);
					el.appendChild(line);
					if (section !== null) section.rows.push({ el: line, row: row });
					continue;
				}
				const line = document.createElement("div");
				line.className = "line";
				const label = document.createElement("span");
				label.textContent = row.label;
				const input = document.createElement("input");
				const value = document.createElement("span");
				value.className = "value";
				if (row.kind === "slider") {
					input.type = "range";
					input.min = row.min;
					input.max = row.max;
					input.step = row.step;
					input.addEventListener("input", () => this.change(row, parseFloat(input.value)));
				} else if (row.kind === "tick") {
					input.type = "checkbox";
					input.addEventListener("change", () => this.change(row, input.checked));
				} else {
					input.type = "color";
					input.addEventListener("input", () => this.change(row, input.value));
				}
				line.appendChild(label);
				line.appendChild(input);
				line.appendChild(value);
				el.appendChild(line);
				this.controls[row.key] = { line: line, input: input, value: value };
				if (section !== null) section.rows.push({ el: line, row: row });
			}

			// Esc closes the lab while it is open, and the game does not hear that press
			window.addEventListener("keydown", (e) => {
				if (!this.open || e.key !== "Escape") return;
				e.preventDefault();
				e.stopPropagation();
				this.close();
			}, true);

			const buttons = document.createElement("div");
			buttons.className = "buttons";
			const reset = document.createElement("button");
			reset.textContent = "Reset";
			reset.addEventListener("click", () => this.reset());
			const copy = document.createElement("button");
			copy.textContent = "Copy";
			copy.addEventListener("click", () => this.copy(copy));
			const copyRoom = document.createElement("button");
			copyRoom.textContent = "Copy room";
			copyRoom.addEventListener("click", () => this.copyRoom(copyRoom));
			const saveAs = document.createElement("button");
			saveAs.textContent = "Save as";
			saveAs.addEventListener("click", () => this.saveAs(saveAs));
			const close = document.createElement("button");
			close.textContent = "Close";
			close.addEventListener("click", () => this.close());
			buttons.appendChild(reset);
			buttons.appendChild(copy);
			buttons.appendChild(copyRoom);
			buttons.appendChild(saveAs);
			buttons.appendChild(close);
			el.appendChild(buttons);
			document.body.appendChild(el);
			this.el = el;
		}
	};

	// the debug key that opens the shader popup calls this; the 2D renderer has no such call
	Draw.toggleShaderPopup = function () {
		ShaderPopup.toggle();
	};

	// the debug key that switches scanlines calls this to flip the override, and to bring it back as
	// it was kept; the 2D renderer has no such call and keeps its own scanline switch
	Draw.setShaderOverride = function (on) {
		ShaderPopup.setOverride(on);
	};
	Draw.getShaderOverride = function () {
		return Draw.shaderOverride;
	};

	// Steps the debug key through its three states: the room's own effects with the override off,
	// then the override with the lab's screen effects off, then the override with the lab's screen
	// effects on, and then back to the room's own effects. The lab's screen effects setting is kept
	// with the rest of the lab's set.
	Draw.cycleShaderOverride = function () {
		if (!Draw.shaderOverride) {
			Draw.shaderLab.screen_on = false;
			ShaderPopup.keepLab();
			ShaderPopup.keepSlotFromLab();
			ShaderPopup.setOverride(true);
		} else if (!Draw.shaderLab.screen_on) {
			Draw.shaderLab.screen_on = true;
			ShaderPopup.keepLab();
			ShaderPopup.keepSlotFromLab();
			shaderApply();
		} else {
			ShaderPopup.setOverride(false);
		}
	};
	Draw.shaderOverrideStart = SHADER_OVERRIDE_AT_START;

	// the preset file's text, read by the world at start, or nothing when the file is missing
	Draw.loadShaderPresets = function (text) {
		if (text === null) return;
		const presets = game.parseHandWritten(text, SHADER_PRESETS_FILE);
		if (presets !== null && typeof presets === "object") Draw.shaderPresets = presets;
	};

	// Called when a room is entered: a room that gives a set makes it the in game set, the defaults
	// with its preset and values. A room that gives none keeps the set of the room it was entered
	// from, so only a room that asks for the screen effects off turns them off; before any room
	// gave a set they are off.
	Draw.useRoomShaders = function (spec) {
		// with the debug keys off there is no lab to override from, so the rooms always decide
		if (!DEBUG_INPUT_ON) Draw.shaderOverride = false;
		const has = typeof spec === "string" || (spec !== null && typeof spec === "object");
		if (has) {
			Draw.shaderRoomHas = true;
			Draw.shaderRoom = shaderSetFrom(spec);
		}
		shaderApply();
	};

	// the sets at start: the lab's set is the defaults with what the popup kept laid over them, the
	// override as it was kept, and the room set waits for the first room
	(function () {
		let kept = null;
		try { kept = JSON.parse(localStorage.getItem(SHADER_SETTINGS_KEY)); } catch (e) { /* nothing kept */ }
		Draw.shaderLab = shaderSettingsOver(SHADER_DEFAULTS, kept);
		let over = null;
		try { over = localStorage.getItem(SHADER_OVERRIDE_KEY); } catch (e) { /* nothing kept */ }
		Draw.shaderOverride = over === null ? SHADER_OVERRIDE_AT_START : over === "1";
		let browser = null;
		try { browser = JSON.parse(localStorage.getItem(SHADER_PRESETS_KEY)); } catch (e) { /* nothing kept */ }
		Draw.shaderPresetsBrowser = browser !== null && typeof browser === "object" ? browser : {};
		Draw.shaderPresets = {};
		Draw.shaderDefaults = SHADER_DEFAULTS;
		Draw.shaderRoomNone = SHADER_ROOM_NONE;
		Draw.shaderApply = shaderApply;
		Draw.shaderSettingsOver = shaderSettingsOver;
		Draw.shaderSetFrom = shaderSetFrom;
		Draw.shaderResolvePreset = shaderPresetByName;
		Draw.shaderRoom = Object.assign({}, SHADER_ROOM_NONE);
		Draw.shaderRoomHas = false;
		Draw.shader = Draw.shaderOverride ? Draw.shaderLab : Draw.shaderRoom;
	})();
}

class Shaders {
	constructor() {
		this.name = SHADERS_OBJECT_NAME;
		// used only when the 2D fallback renderer is running without WebGL shader tables
		this.fallback = {};
		// whether the room currently being played remembers its shader settings when left
		this.rememberRoom = false;
		// expose every known setting as a live property so single-value faders and script checks work
		if (Draw.shaderDefaults !== undefined) {
			for (const key of Object.keys(Draw.shaderDefaults)) {
				Object.defineProperty(this, key, {
					enumerable: true,
					get() { return this.get(key); },
					set(v) { this.set(key, v); }
				});
			}
		}
	}

	// Whether the active renderer supports WebGL shader settings.
	hasWebgl() {
		return Draw.shaderDefaults !== undefined && Draw.shaderRoom !== undefined;
	}

	// Reads one setting from the room's current shader set.
	get(name) {
		if (!this.hasWebgl()) return this.fallback[name];
		if (Draw.shaderDefaults[name] === undefined) return undefined;
		return Draw.shaderRoom[name];
	}

	// Changes one setting on the room's shader set and pushes it to the renderer.
	set(name, value) {
		if (!this.hasWebgl()) {
			this.fallback[name] = value;
			return;
		}
		if (Draw.shaderDefaults[name] === undefined) return;
		if (typeof value !== typeof Draw.shaderDefaults[name]) return;
		Draw.shaderRoom[name] = value;
		Draw.shaderRoomHas = true;
		Draw.shaderApply();
	}

	// Changes several settings at once on the room's shader set. Accepts a plain set of values,
	// a preset name, or an object that names a preset with overrides laid on top.
	apply(values) {
		if (typeof values === "string") {
			this.preset(values);
			return;
		}
		if (values === null || typeof values !== "object") return;
		if (!this.hasWebgl()) {
			Object.assign(this.fallback, values);
			return;
		}
		if (typeof values.preset === "string") {
			Draw.shaderRoom = Draw.shaderSetFrom(values);
		} else {
			Draw.shaderRoom = Draw.shaderSettingsOver(Draw.shaderRoom, values);
		}
		Draw.shaderRoomHas = true;
		Draw.shaderApply();
	}

	// Looks up a named preset from the preset file first, then from browser presets.
	resolvePreset(name) {
		if (!this.hasWebgl() || typeof name !== "string") return null;
		if (Draw.shaderResolvePreset !== undefined) return Draw.shaderResolvePreset(name);
		if (Draw.shaderPresets && Draw.shaderPresets[name] !== undefined) return Draw.shaderPresets[name];
		if (Draw.shaderPresetsBrowser && Draw.shaderPresetsBrowser[name] !== undefined) return Draw.shaderPresetsBrowser[name];
		return null;
	}

	// Switches the room's shader set to a named preset laid over the defaults.
	preset(name) {
		if (!this.hasWebgl()) return false;
		const p = this.resolvePreset(name);
		if (p === null) {
			console.log("shaders: preset not found: " + name);
			return false;
		}
		Draw.shaderRoom = Draw.shaderSettingsOver(Draw.shaderDefaults, p);
		Draw.shaderRoomHas = true;
		Draw.shaderApply();
		return true;
	}

	// Turns a preset name or a values object into the target settings for a fade.
	// A preset name fades every setting toward that preset over the defaults; a plain values
	// object fades only the settings listed in it.
	resolveGoals(target) {
		if (!this.hasWebgl()) return null;
		if (typeof target === "string") {
			const p = this.resolvePreset(target);
			if (p === null) {
				console.log("shaders: preset not found: " + target);
				return null;
			}
			return Draw.shaderSettingsOver(Draw.shaderDefaults, p);
		}
		if (target === null || typeof target !== "object") return null;
		if (typeof target.preset === "string") return Draw.shaderSetFrom(target);
		const out = {};
		let count = 0;
		for (const key of Object.keys(target)) {
			if (Draw.shaderDefaults[key] !== undefined && typeof target[key] === typeof Draw.shaderDefaults[key]) {
				out[key] = target[key];
				count++;
			}
		}
		return count > 0 ? out : null;
	}

	// Eases one setting on the room's shader set to a new value over a number of updates.
	fade(name, value, time, ease, onDone) {
		if (typeof name !== "string") {
			if (typeof onDone === "function") onDone();
			return null;
		}
		const goals = {};
		goals[name] = value;
		return this.fadeTo(goals, time, ease, onDone);
	}

	// Eases several settings or a whole preset together on the room's shader set.
	fadeTo(target, time, ease, onDone) {
		if (!this.hasWebgl()) {
			if (typeof target === "object" && target !== null) Object.assign(this.fallback, target);
			if (typeof onDone === "function") onDone();
			return null;
		}
		const goals = this.resolveGoals(target);
		if (goals === null) {
			if (typeof onDone === "function") onDone();
			return null;
		}
		return this.startFader(SHADER_TARGET_ROOM, goals, time, ease, onDone);
	}

	// Eases the shader lab's own set toward a stored slot's values over a number of updates.
	fadeLab(values, time, ease, onDone) {
		if (!this.hasWebgl()) {
			if (typeof onDone === "function") onDone();
			return null;
		}
		const goals = this.resolveGoals(values);
		if (goals === null) {
			if (typeof onDone === "function") onDone();
			return null;
		}
		return this.startFader(SHADER_TARGET_LAB, goals, time, ease, onDone);
	}

	// Starts a shader fader object, dropping any overlapping keys from older faders on the same
	// target so two fades never fight over the same setting.
	startFader(targetMode, goals, time, ease, onDone) {
		const faderCls = objectType("oShaderFader");
		if (faderCls === undefined) {
			// fallback if the object folder has not loaded yet
			if (targetMode === SHADER_TARGET_LAB) {
				Draw.shaderLab = Draw.shaderSettingsOver(Draw.shaderLab, goals);
				if (typeof ShaderPopup !== "undefined") ShaderPopup.keepLab();
				Draw.shaderApply();
			} else {
				Draw.shaderRoom = Draw.shaderSettingsOver(Draw.shaderRoom, goals);
				Draw.shaderRoomHas = true;
				Draw.shaderApply();
			}
			if (typeof onDone === "function") onDone();
			return null;
		}
		const keys = Object.keys(goals);
		for (const inst of game.instances.slice()) {
			if (inst.destroyed || !(inst instanceof faderCls)) continue;
			if (inst.targetMode !== targetMode) continue;
			inst.dropKeys(keys);
		}
		const lyr = game.etcLayer !== null ? game.etcLayer : undefined;
		return game.createObject(faderCls, {
			targetMode: targetMode,
			goals: goals,
			time: typeof time === "number" ? time : 0,
			ease: ease !== undefined ? ease : EASE_DEFAULT,
			onDone: typeof onDone === "function" ? onDone : null
		}, lyr);
	}

	// Stops every running room shader fade, including single-value faders aimed at this controller.
	stopFades() {
		const faderCls = objectType("oShaderFader");
		for (const inst of game.instances.slice()) {
			if (inst.destroyed) continue;
			if (faderCls !== undefined && inst instanceof faderCls && inst.targetMode === SHADER_TARGET_ROOM) {
				inst.cancel();
			} else if (inst instanceof oFader && inst.obj === this) {
				inst.destroy();
			}
		}
	}

	// Stops any running lab fade, called when the user edits a lab control by hand.
	stopLabFades() {
		const faderCls = objectType("oShaderFader");
		if (faderCls === undefined) return;
		for (const inst of game.instances.slice()) {
			if (inst.destroyed || !(inst instanceof faderCls)) continue;
			if (inst.targetMode === SHADER_TARGET_LAB) inst.cancel();
		}
	}

	// Turns the current room's remember flag on or off. While on, the room's current shader
	// settings are saved with the room in the world save and restored whenever it is entered again.
	remember(on) {
		const flag = on === undefined ? true : !!on;
		this.rememberRoom = flag;
		if (game.curroom === null) return;
		if (flag) this.captureCurrentRoom();
		else WorldState.clearRoomShader(game.curroom.name);
	}

	// Writes the current room's shader settings into the world save if its remember flag is on.
	captureCurrentRoom() {
		if (!this.rememberRoom || game.curroom === null || !this.hasWebgl()) return;
		WorldState.setRoomShader(game.curroom.name, Object.assign({}, Draw.shaderRoom));
	}

	// Called just before leaving a room: saves remembered settings if flagged and stops room fades.
	onRoomLeave() {
		this.captureCurrentRoom();
		this.stopFades();
	}

	// Called when entering a room: restores remembered settings if flagged, otherwise hands off
	// to the room's own shader setup as before.
	onRoomEnter(room) {
		const saved = room ? WorldState.getRoomShader(room.name) : undefined;
		if (saved !== undefined && saved.remember) {
			this.rememberRoom = true;
			if (this.hasWebgl()) {
				if (!DEBUG_INPUT_ON) Draw.shaderOverride = false;
				Draw.shaderRoomHas = true;
				Draw.shaderRoom = Draw.shaderSettingsOver(Draw.shaderDefaults, saved.settings);
				Draw.shaderApply();
			}
			return;
		}
		this.rememberRoom = false;
		if (Draw.useRoomShaders !== undefined) Draw.useRoomShaders(room ? room.shaders : undefined);
	}
}
