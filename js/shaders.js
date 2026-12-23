// The engine's shader controller. Holds the room's shader list and exposes it to scripts and game
// objects under one registered name, so scripts can change settings, add or reorder shaders,
// switch presets, fade smoothly using each shader's wet/dry mix, and ask a room to remember its
// current look across visits. In the 2D fallback renderer, changes are kept quietly without
// touching the screen so scripts never break.

const SHADERS_OBJECT_NAME = "shaders";
const SHADER_TARGET_ROOM = "room";
const SHADER_TARGET_LAB = "lab";
// how much of a shader's effect shows against its input by default, out of a hundred
const SHADER_DEFAULT_MIX = 100;

// The color the scanlines and dots mix toward where the wave falls away from full.
const CRT_SCAN_GAP_COLOR = "#000000";

// The tint filter turns each pixel into a luminance from the red, green and blue weights, changes
// that luminance by how it differs from its neighbours when the edge strength is above zero, and
// colors it with the overall tint. When band tinting is on, shadows, midtones and highlights each
// multiply that overall tint by their own tint, by their amount. Each tint has a gain that multiplies its
// luminance. Then brightness is added, and the dry/wet mix blends the result with the input.
const TINT_LUM_R = 0.299;
const TINT_LUM_G = 0.587;
const TINT_LUM_B = 0.114;
const TINT_COLOR = "#ffffff";
const TINT_GAIN = 1;
// whether the three brightness bands are active; off bypasses band tinting completely
const TINT_BANDS = false;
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
// how many brightness steps the bands are split into; 32 blends them smoothly
const TINT_STEPS = 32;
// how strongly the difference from the neighbours changes the luminance, zero being no edge contrast
const TINT_EDGE = 0;
// how far away, in game pixels, the neighbours for the edge contrast are
const TINT_EDGE_WIDTH = 1;
// brightness added to the tinted color, from minus one to one
const TINT_BRIGHTNESS = 0;
// whether the tints multiply the color as drawn instead of coloring its luminance
const TINT_KEEP_COLORS = false;

// The smoothing looks at a grid of twenty five places around each pixel, spread by the radius,
// and each place votes for its own color with a weight that falls off with its distance from the
// middle. Places whose colors are within the tolerance pool their votes, and the color with the
// most votes is written out as it was sampled, so no new colors are made.
const SMOOTH_RADIUS = 1;
const SMOOTH_SHARPNESS = 1.5;
const SMOOTH_TOLERANCE = 0;

// The wavy effect moves each game pixel row left and right by a sine wave, and the wave moves on
// over time. Wave size is how far a row moves sideways, in game pixels. Wave length is the
// distance down the screen from one wave to the next, in game pixels. Wave speed is how many
// full waves pass each second.
const WAVY_SIZE = 1;
const WAVY_LENGTH = 16;
const WAVY_SPEED = 0.5;
const WAVY_FOLLOW_CAM = false;

// Old screen scanline, dot, bleed, streak and phosphor defaults.
const CRT_SCAN_RATIO = 50;
const CRT_SCAN_DEPTH = 50;
const CRT_SCAN_DOTS = false;
const CRT_SCAN_RATIO_X = 50;
const CRT_SCAN_DEPTH_X = 50;
const CRT_SCAN_BLEED = 50;
const CRT_SCAN_BLEED_REACH = 0.5;
const CRT_SCAN_BLEED_LIGHT = 100;
const CRT_SCAN_BLEED_DARK = 50;
const CRT_SCAN_BLEED_SAMPLES = 4;
const CRT_SCAN_STREAK_LENGTH = 0;
const CRT_SCAN_STREAK_LENGTH_MAX = 40;
const CRT_SCAN_STREAK_BRIGHTNESS = 100;
const CRT_PHOSPHOR_ON = false;
const CRT_PHOSPHOR_GPP = 1;
const CRT_PHOSPHOR_LOW = 30;
const CRT_PHOSPHOR_BOOST = 100;

// Pixelate defaults: each block's side in game pixels, and how many places across and down each
// block are averaged. The most places across or down the averaging ever takes.
const PIXELATE_SIZE = 1;
const PIXELATE_SAMPLING = 8;
const PIXELATE_MAX_SAMPLES = 16;

// Slats scanline defaults: the lit share of each pixel's height, out of a hundred, the same
// as the old screen thickness; the gap color; and the color distance, out of a hundred of the
// distance from black to white, above which two neighboring pixels count as different.
const SLATS_THICKNESS = 50;
const SLATS_GAP_COLOR = "#000000";
const SLATS_CUTOFF = 50;
// The shape of the end curve, out of a hundred: 0 is a diamond and 100 is a circle.
const SLATS_ARC = 100;
// How many screen pixels sideways the slats look looks for a change of color.
const SLATS_SEARCH_MAX = 128;
// The color distance from black to white, the largest distance between two colors.
const SLATS_DISTANCE_MAX = Math.sqrt(3);

// Static noise defaults: extra gray bands from 0 (pure black and white) to 100 (full grayscale),
// how many times per second the pattern changes, and each noise square width in view pixels.
const STATIC_SHADES = 0;
const STATIC_SPEED = 30;
const STATIC_SIZE = 1;
const STATIC_FOLLOW_CAM = false;
// When lightness or saturation is on, the noise replaces that part of each pixel's color instead
// of laying a gray shade over it. With both off, the plain gray overlay is used.
const STATIC_USE_L = false;
const STATIC_USE_S = false;
// Optional flicker on top of dry/wet: max random boost out of a hundred (0 is off), average game
// frames between hits, and how many game frames each hit lasts.
const STATIC_FLICKER = 0;
const STATIC_FLICKER_RATE = 30;
const STATIC_FLICKER_MIN_FRAMES = 1;
const STATIC_FLICKER_MAX_FRAMES = 3;
// The tick wraps well inside whole floating point numbers so the noise seed never loses precision.
const STATIC_TICK_WRAP = 1000000;

const PRESENT_VERTEX_SHADER = [
	"#version 300 es",
	"void main() {",
	"	gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);",
	"}"
].join("\n");

// The tint and coloring pass, run at the whole multiple the room was drawn at.
const TINT_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uScene;",
	"uniform vec3 uTintLum;",
	"uniform vec3 uTintColor;",
	"uniform float uTintGain;",
	"uniform float uTintBands;",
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
	"uniform float uTintKeep;",
	"uniform float uMix;",
	// one when the pass runs on one layer alone, whose see through parts must stay see through
	"uniform float uLayerPass;",
	"out vec4 outColor;",
	"vec3 nearPixel(ivec2 at, int dx, int dy, ivec2 size) {",
	"	ivec2 p = clamp(at + ivec2(dx, dy), ivec2(0), size - 1);",
	"	return texelFetch(uScene, p, 0).rgb;",
	"}",
	"float tintLuma(vec3 col) {",
	"	return dot(col, uTintLum);",
	"}",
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
	"	// split the brightness range into equal bands so the darkest and lightest bands are as wide as the middle ones",
	"	if (uTintSteps < 32.0) lum = min(floor(lum * uTintSteps), uTintSteps - 1.0) / (uTintSteps - 1.0);",
	"	vec3 base = vec3(lum);",
	"	if (uTintKeep > 0.5) {",
	"		float srcLum = tintLuma(src);",
	"		base = srcLum > 0.0 ? src * (lum / srcLum) : src;",
	"	}",
	"	vec3 overall = base * uTintColor * uTintGain;",
	"	vec3 tinted = overall;",
	"	if (uTintBands > 0.5) {",
	"		// each band multiplies the overall tint, so the overall tint stays the base the bands work from",
	"		vec3 shadow = overall * mix(vec3(1.0), uTintShadow * uTintShadowGain, uTintShadowAmount);",
	"		vec3 mid = overall * mix(vec3(1.0), uTintMid * uTintMidGain, uTintMidAmount);",
	"		vec3 high = overall * mix(vec3(1.0), uTintHigh * uTintHighGain, uTintHighAmount);",
	"		if (lum < uTintMidPos) tinted = mix(shadow, mid, lum / uTintMidPos);",
	"		else tinted = mix(mid, high, (lum - uTintMidPos) / (1.0 - uTintMidPos));",
	"	}",
	"	tinted = clamp(tinted + uTintBrightness, 0.0, 1.0);",
	"	return mix(src, tinted, uMix);",
	"}",
	"void main() {",
	"	ivec2 size = textureSize(uScene, 0);",
	"	ivec2 at = ivec2(gl_FragCoord.xy);",
	"	vec4 c = texelFetch(uScene, at, 0);",
	// on one layer alone the colors are stored multiplied by their see through amount, so tint the
	// plain color and multiply it back, and leave fully see through pixels as they are
	"	if (uLayerPass > 0.5) {",
	"		if (c.a <= 0.0) {",
	"			outColor = vec4(0.0);",
	"			return;",
	"		}",
	"		outColor = vec4(tintPixel(c.rgb / c.a, at, size) * c.a, c.a);",
	"		return;",
	"	}",
	"	outColor = vec4(tintPixel(c.rgb, at, size), c.a);",
	"}",
].join("\n");

// The smoothing pass, run at the whole multiple the room was drawn at.
const SMOOTH_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uScene;",
	"uniform float uSceneScale;",
	"uniform float uSmoothRadius;",
	"uniform float uSmoothSharpness;",
	"uniform float uSmoothTolerance;",
	"uniform float uMix;",
	"out vec4 outColor;",
	"void main() {",
	"	ivec2 size = textureSize(uScene, 0);",
	"	float stepPx = uSmoothRadius * uSceneScale * 0.5;",
	"	vec3 cols[25];",
	"	float weights[25];",
	"	for (int dy = -2; dy <= 2; dy++) {",
	"		for (int dx = -2; dx <= 2; dx++) {",
	"			int idx = (dy + 2) * 5 + dx + 2;",
	"			ivec2 p = clamp(ivec2(floor(gl_FragCoord.xy + vec2(float(dx), float(dy)) * stepPx)), ivec2(0), size - 1);",
	"			cols[idx] = texelFetch(uScene, p, 0).rgb;",
	"			weights[idx] = exp(-float(dx * dx + dy * dy) * 0.25 * uSmoothSharpness);",
	"		}",
	"	}",
	"	float tol = uSmoothTolerance / 255.0 + 0.002;",
	"	vec3 bestCol = cols[12];",
	"	float bestVotes = -1.0;",
	"	for (int i = 0; i < 25; i++) {",
	"		float votes = 0.0;",
	"		for (int j = 0; j < 25; j++) {",
	"			vec3 d = abs(cols[i] - cols[j]);",
	"			if (max(d.r, max(d.g, d.b)) <= tol) votes += weights[j];",
	"		}",
	"		votes += 0.0001 * weights[i];",
	"		if (votes > bestVotes) {",
	"			bestVotes = votes;",
	"			bestCol = cols[i];",
	"		}",
	"	}",
	"	vec4 center = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0);",
	"	outColor = vec4(mix(center.rgb, bestCol, uMix), center.a);",
	"}"
].join("\n");

// The wavy underwater effect, run at the whole multiple the room was drawn at.
const WAVY_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uScene;",
	"uniform float uSceneScale;",
	"uniform float uWavySize;",
	"uniform float uWavyLength;",
	"uniform float uWavySpeed;",
	"uniform float uWavyTime;",
	"uniform float uWavyCameraY;",
	"uniform float uMix;",
	"out vec4 outColor;",
	// the color at a whole pixel, held at the edge of the picture
	"vec4 wavyPixel(ivec2 p, ivec2 size) {",
	"	return texelFetch(uScene, clamp(p, ivec2(0), size - 1), 0);",
	"}",
	"void main() {",
	"	ivec2 size = textureSize(uScene, 0);",
	"	ivec2 at = ivec2(gl_FragCoord.xy);",
	"	// one offset for each game pixel row, so every upscaled pixel in that row moves together",
	"	float row = floor(gl_FragCoord.y / uSceneScale);",
	"	// rows count up from the bottom and the camera's vertical position counts down, so take the",
	"	// camera position away from the row to keep the waves fixed to the room as the camera moves",
	"	float phase = 6.2831853 * ((row - uWavyCameraY) / uWavyLength + uWavyTime * uWavySpeed);",
	"	float offset = uWavySize * sin(phase) * uSceneScale;",
	"	// the sideways offset stays a fraction of a pixel, so blend the two pixels it falls between",
	"	float sx = gl_FragCoord.x - 0.5 + offset;",
	"	int x0 = int(floor(sx));",
	"	float fx = sx - float(x0);",
	"	vec4 left = wavyPixel(ivec2(x0, at.y), size);",
	"	vec4 right = wavyPixel(ivec2(x0 + 1, at.y), size);",
	"	vec4 waved = mix(left, right, fx);",
	"	vec4 src = texelFetch(uScene, at, 0);",
	"	outColor = mix(src, waved, uMix);",
	"}"
].join("\n");

// The old screen look, run at the whole multiple the room was drawn at.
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
	"uniform float uMix;",
	// one when the pass runs on one layer alone, whose see through parts must stay see through
	"uniform float uLayerPass;",
	// the color of the gaps: the chosen gap color, or nothing on one layer alone, where the gaps
	// turn see through instead
	"vec3 gapColor() {",
	"	return uLayerPass > 0.5 ? vec3(0.0) : uGapColor;",
	"}",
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
	// the color of the picture at a spot given in pixels of the picture, held at the edge
	"vec3 sceneAt(vec2 at, ivec2 size) {",
	"	ivec2 p = clamp(ivec2(floor(at)), ivec2(0), size - 1);",
	"	return texelFetch(uScene, p, 0).rgb;",
	"}",
	// the wave-shaped color at a spot given in game pixels, across from the left and down from the top,
	// read from the picture at that very spot, so the part pixel moves of smooth layers stay
	"vec3 shapedAt(float gx, float gy, ivec2 size) {",
	"	int cr = int(floor(gy));",
	"	float fx = gx - floor(gx);",
	"	float fy = gy - float(cr);",
	"	float wx = 1.0;",
	"	if (uDots > 0.5) wx = waveAt(abs(fx - 0.5), uRatioX, uDepthX);",
	"	float wy = waveAt(abs(fy - 0.5), uRatio, uDepth);",
	"	return mix(gapColor(), sceneAt(vec2(gx * uSceneScale, float(size.y) - gy * uSceneScale), size), wx * wy);",
	"}",
	// the wave-shaped color at a spot, read from the picture smoothly between its pixels, so a
	// sampled place between pixels changes smoothly
	"vec3 smoothShapedAt(float gx, float gy, ivec2 size) {",
	"	int cr = int(floor(gy));",
	"	float fx = gx - floor(gx);",
	"	float fy = gy - float(cr);",
	"	float wx = 1.0;",
	"	if (uDots > 0.5) wx = waveAt(abs(fx - 0.5), uRatioX, uDepthX);",
	"	float wy = waveAt(abs(fy - 0.5), uRatio, uDepth);",
	"	vec2 uv = vec2(gx * uSceneScale / float(size.x), 1.0 - gy * uSceneScale / float(size.y));",
	"	return mix(gapColor(), texture(uScene, uv).rgb, wx * wy);",
	"}",
	// Blends the shaped color here toward the shaped colors found along one direction, out to the
	// reach, with nearer places counting more. Brighter colors found there count by the light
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
	// how far, in game pixels, the bleed looks at the shaped colors around this spot
	"	float reach = uBleed * " + CRT_SCAN_BLEED_REACH.toFixed(2) + ";",
	// Each row (and column, in dot mode) the page pixel touches darkens its pixel by the wave
	// averaged over the overlap.
	"	vec3 beam = vec3(0.0);",
	// how much of this pixel the scanline waves light, for turning the gaps see through on one layer
	"	float cover = 0.0;",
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
	"			vec3 lit = mix(gapColor(), mid, avgWaveX * avgWaveY);",
	"			beam += lit * (covX * covY);",
	"			cover += avgWaveX * avgWaveY * covX * covY;",
	"		}",
	"	}",
	// the bleed starts from the wave-shaped color and looks at the wave-shaped colors around it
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
	// The streak smears toward the wave-shaped colors along the row on both sides, from the
	// farthest place to the nearest. Each place blends toward its color by the streak strength
	// times its share of the length, which is full one pixel away and one step at the farthest
	// place. A sampled place counts only when it is brighter than the color here. When both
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
	// the scanline light is already in the lit color, so the row factor is one
	"	vec3 row = vec3(1.0);",
	"	vec3 glow = vec3(1.0);",
	"	if (uPhosphor > 0.5) {",
	"		float inGame = mod(gl_FragCoord.x, uCol) / uCol;",
	"		float column = floor(mod(inGame * uGpp, 1.0) * 3.0);",
	"		glow = uPhosphorLow + vec3(equal(vec3(column), vec3(0.0, 1.0, 2.0))) * (1.0 - uPhosphorLow);",
	"		glow *= 1.0 + uBoost * (3.0 / (1.0 + 2.0 * uPhosphorLow) - 1.0);",
	"	}",
	// on one layer alone the dark bands between scanlines fade both color and see through amount
	// toward nothing, so what is behind the layer shows there
	"	if (uLayerPass > 0.5) {",
	"		if (c.a <= 0.0) {",
	"			outColor = vec4(0.0);",
	"			return;",
	"		}",
	"		outColor = vec4(mix(c.rgb, lit * glow * row, uMix), mix(c.a, c.a * cover, uMix));",
	"		return;",
	"	}",
	// the see through amount comes along, so what is drawn over the room can be laid on top
	"	outColor = vec4(mix(c.rgb, lit * glow * row, uMix), c.a);",
	"}"
].join("\n");

// The slats look, run at the whole multiple the room was drawn at, with the other shaders and
// before the last pass shrinks the picture onto the page. Each view pixel row has one crisp lit band across its middle, the same placement as the
// old screen lines, and the band runs on across neighboring pixels with no gap between columns.
// Everything above and below the band is the gap color. Along each row, a screen pixel is compared
// with the screen pixels to its left and right, out to half a view pixel away, by the distance between
// their colors in red, green and blue. Where that distance is over the cutoff, the scanline ends
// on both sides of that change with a curve whose center sits half a view pixel from the change and
// whose radius is half the band height, so the sideways gap between facing ends matches the gap
// between rows. Arc sets the exponent of the curve, from 1 at 0, which is a diamond with straight
// slanted sides, to 2 at 100, which is a circle.
// Screen pixel coordinates are used to find the scanline height and the
// neighbors for the side rounding, and the rounded end itself is worked out at the subpixel
// position, so it follows the change wherever it falls, including partway through a view pixel.
const SLATS_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uScene;",
	"uniform float uWidth;",
	"uniform float uHeight;",
	"uniform float uViewW;",
	"uniform float uViewH;",
	"uniform float uThickness;",
	"uniform vec3 uGapColor;",
	"uniform float uCutoff;",
	"uniform float uArc;",
	"uniform float uMix;",
	// one when the pass runs on one layer alone, whose see through parts must stay see through
	"uniform float uLayerPass;",
	"out vec4 outColor;",
	"const int searchMax = " + SLATS_SEARCH_MAX + ";",
	// the distance between two colors in red, green and blue
	"float colorDistance(vec3 a, vec3 b) {",
	"	vec3 d = a - b;",
	"	return sqrt(dot(d, d));",
	"}",
	// whether a point a distance from a change of color, and a distance up or down from the middle
	// of the band, falls outside the curve of the rounded end
	"bool outsideEnd(float b, float dy, float h) {",
	"	if (b >= 0.5) return false;",
	"	if (h <= 0.0) return true;",
	"	float off = 0.5 - b;",
	"	float n = 1.0 + uArc;",
	"	return pow(off / h, n) + pow(abs(dy) / h, n) > 1.0;",
	"}",
	"void main() {",
	"	vec4 c = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0);",
	"	ivec2 size = textureSize(uScene, 0);",
	"	int px = int(floor(gl_FragCoord.x));",
	"	int py = int(floor(gl_FragCoord.y));",
	// screen pixels across and down one view pixel
	"	float perX = uWidth / uViewW;",
	"	float perY = uHeight / uViewH;",
	// rows counted from the top, in view pixels
	"	float gy = (uHeight - gl_FragCoord.y) / perY;",
	// place inside the view pixel row, measured from its middle
	"	float dy = gy - floor(gy) - 0.5;",
	"	float h = uThickness * 0.5;",
	"	bool gap = abs(dy) > h;",
	"	float reach = perX * 0.5 + 1.0;",
	"	if (!gap) {",
	// the nearest change of color to the left, and how far it is from here in view pixels
	"	for (int k = 1; k <= searchMax; k++) {",
	"		if (float(k) > reach || px - k < 0) break;",
	"		vec3 other = texelFetch(uScene, ivec2(px - k, py), 0).rgb;",
	"		if (colorDistance(other, c.rgb) > uCutoff) {",
	"			float b = (gl_FragCoord.x - float(px - k + 1)) / perX;",
	"			if (outsideEnd(b, dy, h)) gap = true;",
	"			break;",
	"		}",
	"	}",
	// the nearest change of color to the right
	"	for (int k = 1; k <= searchMax; k++) {",
	"		if (float(k) > reach || px + k >= size.x) break;",
	"		vec3 other = texelFetch(uScene, ivec2(px + k, py), 0).rgb;",
	"		if (colorDistance(other, c.rgb) > uCutoff) {",
	"			float b = (float(px + k) - gl_FragCoord.x) / perX;",
	"			if (outsideEnd(b, dy, h)) gap = true;",
	"			break;",
	"		}",
	"	}",
	"	}",
	// on one layer alone the gaps fade toward fully see through, so what is behind the layer shows
	"	if (uLayerPass > 0.5) {",
	"		if (c.a <= 0.0) {",
	"			outColor = vec4(0.0);",
	"			return;",
	"		}",
	"		outColor = gap ? c * (1.0 - uMix) : c;",
	"		return;",
	"	}",
	"	vec3 lit = gap ? uGapColor : c.rgb;",
	// the see through amount comes along, so what is drawn over the room can be laid on top
	"	outColor = vec4(mix(c.rgb, lit, uMix), c.a);",
	"}"
].join("\n");

// The static look, run at the whole multiple the room was drawn at. Each square of view pixels
// gets a random shade of gray that changes at the chosen rate per second. Shades at 0 gives pure
// black and white, each step above 0 adds another band, and 100 gives the full gray range.
const STATIC_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uScene;",
	"uniform float uWidth;",
	"uniform float uHeight;",
	"uniform float uViewW;",
	"uniform float uViewH;",
	"uniform float uShades;",
	"uniform float uSize;",
	"uniform float uTick;",
	"uniform float uCamX;",
	"uniform float uCamY;",
	"uniform float uBoost;",
	"uniform float uMix;",
	// one when the pass runs on one layer alone, whose see through parts must stay see through
	"uniform float uLayerPass;",
	"uniform float uUseL;",
	"uniform float uUseS;",
	"out vec4 outColor;",
	// splits a color into hue, saturation and lightness, each from zero to one
	"vec3 rgbToHsl(vec3 c) {",
	"	float hi = max(max(c.r, c.g), c.b);",
	"	float lo = min(min(c.r, c.g), c.b);",
	"	float l = (hi + lo) * 0.5;",
	"	float d = hi - lo;",
	"	if (d <= 0.0) return vec3(0.0, 0.0, l);",
	"	float sat = l > 0.5 ? d / (2.0 - hi - lo) : d / (hi + lo);",
	"	float h;",
	"	if (hi == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);",
	"	else if (hi == c.g) h = (c.b - c.r) / d + 2.0;",
	"	else h = (c.r - c.g) / d + 4.0;",
	"	return vec3(h / 6.0, sat, l);",
	"}",
	// gives one channel's share from a hue and the two lightness bounds
	"float hueChannel(float p, float q, float t) {",
	"	if (t < 0.0) t += 1.0;",
	"	if (t > 1.0) t -= 1.0;",
	"	if (t < 1.0 / 6.0) return p + (q - p) * 6.0 * t;",
	"	if (t < 0.5) return q;",
	"	if (t < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - t) * 6.0;",
	"	return p;",
	"}",
	// turns hue, saturation and lightness back into red, green and blue
	"vec3 hslToRgb(vec3 hsl) {",
	"	if (hsl.y <= 0.0) return vec3(hsl.z);",
	"	float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;",
	"	float p = 2.0 * hsl.z - q;",
	"	return vec3(hueChannel(p, q, hsl.x + 1.0 / 3.0), hueChannel(p, q, hsl.x), hueChannel(p, q, hsl.x - 1.0 / 3.0));",
	"}",
	// an integer hash so every cell and tick is evenly spread without floating point striping
	"float hashCell(uvec3 p) {",
	"	uint h = p.x * 374761393u + p.y * 668265263u + p.z * 2147483647u;",
	"	h = (h ^ (h >> 13u)) * 1274126177u;",
	"	h = h ^ (h >> 16u);",
	"	return float(h) / 4294967295.0;",
	"}",
	"void main() {",
	"	vec4 c = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0);",
	// on one layer alone fully see through pixels stay so, and the static works on the plain color,
	// multiplied back by the see through amount, so it only shows on the layer's own pictures
	"	bool alone = uLayerPass > 0.5;",
	"	if (alone) {",
	"		if (c.a <= 0.0) {",
	"			outColor = vec4(0.0);",
	"			return;",
	"		}",
	"		c.rgb /= c.a;",
	"	}",
	"	float perX = uWidth / uViewW;",
	"	float perY = uHeight / uViewH;",
	"	uint cx = uint(int(floor((gl_FragCoord.x / perX + uCamX) / uSize)));",
	"	uint cy = uint(int(floor(((uHeight - gl_FragCoord.y) / perY + uCamY) / uSize)));",
	"	float amt = clamp(uMix + uBoost, 0.0, 1.0);",
	"	float v = hashCell(uvec3(cx, cy, uint(uTick)));",
	"	if (uShades < 100.0) {",
	"		float levels = 2.0 + uShades;",
	"		v = min(floor(v * levels), levels - 1.0) / (levels - 1.0);",
	"	}",
	// the see through amount comes along, so what is drawn over the room can be laid on top
	"	if (uUseL < 0.5 && uUseS < 0.5) {",
	"		outColor = vec4(mix(c.rgb, vec3(v), amt) * (alone ? c.a : 1.0), c.a);",
	"		return;",
	"	}",
	// with lightness or saturation on, a second roll salted away from the first gives saturation
	// its own noise, and both rolls are banded the same way
	"	float vS = hashCell(uvec3(cx ^ 0x9E3779B9u, cy ^ 0x85EBCA6Bu, uint(uTick) ^ 0xC2B2AE35u));",
	"	if (uShades < 100.0) {",
	"		float levels = 2.0 + uShades;",
	"		vS = min(floor(vS * levels), levels - 1.0) / (levels - 1.0);",
	"	}",
	"	vec3 hsl = rgbToHsl(c.rgb);",
	"	if (uUseL > 0.5) hsl.z = mix(hsl.z, mix(0.0, 0.5 + 0.5 * hsl.z, v), amt);",
	// a pixel with no color has no hue, so it keeps no saturation and stays gray
	"	if (uUseS > 0.5 && hsl.y > 0.0) hsl.y = mix(hsl.y, mix(hsl.y * 0.5, 1.0, vS), amt);",
	"	outColor = vec4(hslToRgb(hsl) * (alone ? c.a : 1.0), c.a);",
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

// ---------------------------------------------------------------- shader type registry

// Quick settings for a tint shader instance.
const TINT_PATCH_BASE = {
	keep_colors: false,
	lum_r: 0.299, lum_g: 0.587, lum_b: 0.114,
	color: "#ffffff", gain: 1,
	bands: false,
	shadow_color: "#ffffff", shadow_gain: 1, shadow_amount: 0,
	mid_color: "#ffffff", mid_gain: 1, mid_amount: 0,
	high_color: "#ffffff", high_gain: 1, high_amount: 0,
	mid_pos: 50,
	steps: 32,
	edge: 0, edge_width: 1,
	brightness: 0
};
const TINT_PATCH_BW = Object.assign({}, TINT_PATCH_BASE);
const TINT_PATCH_NIGHT = Object.assign({}, TINT_PATCH_BASE, {
	keep_colors: true,
	bands: true,
	shadow_color: "#0a1a4d", shadow_amount: 100,
	mid_color: "#2a4fa8", mid_amount: 100,
	high_color: "#fff2b0", high_amount: 100
});
const TINT_PATCH_NIGHT_VISION = Object.assign({}, TINT_PATCH_BASE, {
	color: "#33ff33",
	edge: 90,
	brightness: 0.1
});
const TINT_PATCH_NEUTRAL = Object.assign({}, TINT_PATCH_BASE);

// Registered post-process shader kinds, keyed by type name, and their listing order for the lab.
const SHADER_TYPES = {};
const SHADER_TYPE_ORDER = [];

function registerShaderType(def) {
	if (!def || typeof def.type !== "string") return;
	if (SHADER_TYPES[def.type] === undefined) SHADER_TYPE_ORDER.push(def.type);
	SHADER_TYPES[def.type] = def;
}

registerShaderType({
	type: "tint",
	label: "tint",
	fragment: TINT_FRAGMENT_SHADER,
	uniforms: [
		"uTintLum", "uTintColor", "uTintGain", "uTintBands",
		"uTintShadow", "uTintShadowGain", "uTintShadowAmount",
		"uTintMid", "uTintMidGain", "uTintMidAmount",
		"uTintHigh", "uTintHighGain", "uTintHighAmount",
		"uTintMidPos", "uTintSteps", "uTintEdge", "uTintEdgeWidth",
		"uTintBrightness", "uTintKeep"
	],
	defaults: {
		keep_colors: TINT_KEEP_COLORS,
		lum_r: TINT_LUM_R,
		lum_g: TINT_LUM_G,
		lum_b: TINT_LUM_B,
		color: TINT_COLOR,
		gain: TINT_GAIN,
		bands: TINT_BANDS,
		shadow_color: TINT_SHADOW_COLOR,
		shadow_gain: TINT_SHADOW_GAIN,
		shadow_amount: TINT_SHADOW_AMOUNT,
		mid_color: TINT_MID_COLOR,
		mid_gain: TINT_MID_GAIN,
		mid_amount: TINT_MID_AMOUNT,
		high_color: TINT_HIGH_COLOR,
		high_gain: TINT_HIGH_GAIN,
		high_amount: TINT_HIGH_AMOUNT,
		mid_pos: TINT_MID_POS,
		steps: TINT_STEPS,
		edge: TINT_EDGE,
		edge_width: TINT_EDGE_WIDTH,
		brightness: TINT_BRIGHTNESS
	},
	rows: [
		{ kind: "buttons", label: "quick settings", buttons: [
			{ label: "B&W", values: TINT_PATCH_BW },
			{ label: "Night", values: TINT_PATCH_NIGHT },
			{ label: "IR", values: TINT_PATCH_NIGHT_VISION },
			{ label: "Def", values: TINT_PATCH_NEUTRAL }
		] },
		{ key: "lum_r", label: "luminance red", kind: "slider", min: 0, max: 1, step: 0.001 },
		{ key: "lum_g", label: "luminance green", kind: "slider", min: 0, max: 1, step: 0.001 },
		{ key: "lum_b", label: "luminance blue", kind: "slider", min: 0, max: 1, step: 0.001 },
		{ kind: "buttons", label: "luminance", buttons: [
			{ label: "flat", values: { lum_r: 0.333, lum_g: 0.333, lum_b: 0.333 } },
			{ label: "BT.601", values: { lum_r: 0.299, lum_g: 0.587, lum_b: 0.114 } },
			{ label: "BT.709", values: { lum_r: 0.2126, lum_g: 0.7152, lum_b: 0.0722 } },
			{ label: "BT.2020", values: { lum_r: 0.2627, lum_g: 0.678, lum_b: 0.0593 } }
		] },
		{ key: "edge", label: "edge strength", kind: "slider", min: 0, max: 200, step: 1 },
		{ key: "edge_width", label: "edge width", kind: "slider", min: 1, max: 8, step: 1 },
		{ key: "steps", label: "band steps", kind: "slider", min: 2, max: 32, step: 1, offAtMax: "off" },
		{ key: "keep_colors", label: "keep colors", kind: "tick" },
		{ key: "color", label: "overall tint", kind: "color" },
		{ key: "gain", label: "overall gain", kind: "slider", min: 0, max: 2, step: 0.01 },
		{ key: "brightness", label: "brightness", kind: "slider", min: -1, max: 1, step: 0.01 },
		{ kind: "sub", key: "bands", label: "band tinting", rows: [
			{ key: "shadow_color", label: "shadow tint", kind: "color" },
			{ key: "shadow_gain", label: "shadow gain", kind: "slider", min: 0, max: 2, step: 0.01 },
			{ key: "shadow_amount", label: "shadow amount", kind: "slider", min: 0, max: 100, step: 1 },
			{ key: "mid_color", label: "midtone tint", kind: "color" },
			{ key: "mid_gain", label: "midtone gain", kind: "slider", min: 0, max: 2, step: 0.01 },
			{ key: "mid_amount", label: "midtone amount", kind: "slider", min: 0, max: 100, step: 1 },
			{ key: "high_color", label: "highlight tint", kind: "color" },
			{ key: "high_gain", label: "highlight gain", kind: "slider", min: 0, max: 2, step: 0.01 },
			{ key: "high_amount", label: "highlight amount", kind: "slider", min: 0, max: 100, step: 1 },
			{ key: "mid_pos", label: "midtone position", kind: "slider", min: 5, max: 95, step: 1 }
		] },
	],
	bind(gl, at, entry, draw) {
		const p = entry.params;
		gl.uniform3f(at.uTintLum, p.lum_r, p.lum_g, p.lum_b);
		const setCol = (hex, loc) => {
			const rgb = draw.colorOf(hex);
			gl.uniform3f(loc, rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
		};
		setCol(p.color, at.uTintColor);
		setCol(p.shadow_color, at.uTintShadow);
		setCol(p.mid_color, at.uTintMid);
		setCol(p.high_color, at.uTintHigh);
		gl.uniform1f(at.uTintGain, p.gain);
		gl.uniform1f(at.uTintBands, p.bands ? 1 : 0);
		gl.uniform1f(at.uTintShadowGain, p.shadow_gain);
		gl.uniform1f(at.uTintShadowAmount, p.shadow_amount / 100);
		gl.uniform1f(at.uTintMidGain, p.mid_gain);
		gl.uniform1f(at.uTintMidAmount, p.mid_amount / 100);
		gl.uniform1f(at.uTintHighGain, p.high_gain);
		gl.uniform1f(at.uTintHighAmount, p.high_amount / 100);
		gl.uniform1f(at.uTintMidPos, p.mid_pos / 100);
		gl.uniform1f(at.uTintSteps, p.steps);
		gl.uniform1f(at.uTintEdge, p.edge / 100);
		gl.uniform1f(at.uTintEdgeWidth, p.edge_width);
		gl.uniform1f(at.uTintBrightness, p.brightness);
		gl.uniform1f(at.uTintKeep, p.keep_colors ? 1 : 0);
	}
});

registerShaderType({
	type: "smooth",
	label: "smooth",
	fragment: SMOOTH_FRAGMENT_SHADER,
	uniforms: ["uSmoothRadius", "uSmoothSharpness", "uSmoothTolerance"],
	defaults: {
		radius: SMOOTH_RADIUS,
		sharpness: SMOOTH_SHARPNESS,
		tolerance: SMOOTH_TOLERANCE
	},
	rows: [
		{ key: "radius", label: "radius", kind: "slider", min: 0.25, max: 2.5, step: 0.05 },
		{ key: "sharpness", label: "sharpness", kind: "slider", min: 0, max: 6, step: 0.1 },
		{ key: "tolerance", label: "tolerance", kind: "slider", min: 0, max: 50, step: 1 }
	],
	bind(gl, at, entry) {
		const p = entry.params;
		gl.uniform1f(at.uSmoothRadius, p.radius);
		gl.uniform1f(at.uSmoothSharpness, p.sharpness);
		gl.uniform1f(at.uSmoothTolerance, p.tolerance);
	}
});

registerShaderType({
	type: "wavy",
	label: "wavy",
	fragment: WAVY_FRAGMENT_SHADER,
	uniforms: ["uWavySize", "uWavyLength", "uWavySpeed", "uWavyTime", "uWavyCameraY"],
	defaults: {
		size: WAVY_SIZE,
		length: WAVY_LENGTH,
		speed: WAVY_SPEED,
		follow_cam: WAVY_FOLLOW_CAM
	},
	rows: [
		{ key: "size", label: "wave size", kind: "slider", min: 0, max: 8, step: 0.1 },
		{ key: "length", label: "wave length", kind: "slider", min: 1, max: 64, step: 1 },
		{ key: "speed", label: "wave speed", kind: "slider", min: 0, max: 4, step: 0.05 },
		{ key: "follow_cam", label: "follow cam", kind: "tick" }
	],
	bind(gl, at, entry) {
		const p = entry.params;
		gl.uniform1f(at.uWavySize, p.size);
		gl.uniform1f(at.uWavyLength, p.length);
		gl.uniform1f(at.uWavySpeed, p.speed);
		gl.uniform1f(at.uWavyTime, game.frames / GAME_FPS);
		// the whole pixel vertical position the room layers are drawn from, when following the camera
		gl.uniform1f(at.uWavyCameraY, p.follow_cam ? game.cam.scroy : 0);
	}
});

// The pixelate look, run at the whole multiple the room was drawn at. The picture is split into
// square blocks whose side is the pixel size in game pixels, and every upscaled pixel in a block
// takes the same color, worked out from the block. With one place, that color is the upscaled
// pixel at the block's middle. With more places, a grid of evenly spread places inside the block
// is averaged, and the grid never has more places than the block has upscaled pixels across, so
// no upscaled pixel is counted twice. A block of one game pixel with enough places averages every
// upscaled pixel in it, which blends part pixel moves smoothly within each game pixel.
const PIXELATE_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uTex;",
	"uniform float uSceneScale;",
	"uniform float uSize;",
	"uniform float uSampling;",
	"uniform float uMix;",
	// one when the pass runs on one layer alone, whose see through parts must blend along with the color
	"uniform float uLayerPass;",
	"out vec4 outColor;",
	"void main() {",
	"	ivec2 sz = textureSize(uTex, 0);",
	"	ivec2 pos = clamp(ivec2(gl_FragCoord.xy), ivec2(0), sz - ivec2(1));",
	"	vec4 src = texelFetch(uTex, pos, 0);",
	"	int blockPx = max(1, int(floor(uSize * max(1.0, uSceneScale) + 0.5)));",
	"	ivec2 base = (pos / blockPx) * blockPx;",
	"	int n = clamp(int(floor(uSampling + 0.5)), 1, min(blockPx, " + PIXELATE_MAX_SAMPLES + "));",
	"	vec4 pix;",
	"	if (n <= 1) {",
	"		pix = texelFetch(uTex, clamp(base + ivec2(blockPx / 2), ivec2(0), sz - ivec2(1)), 0);",
	"	} else {",
	"		vec4 sum = vec4(0.0);",
	"		for (int iy = 0; iy < " + PIXELATE_MAX_SAMPLES + "; iy++) {",
	"			if (iy >= n) break;",
	"			int oy = ((iy * 2 + 1) * blockPx) / (n * 2);",
	"			for (int ix = 0; ix < " + PIXELATE_MAX_SAMPLES + "; ix++) {",
	"				if (ix >= n) break;",
	"				int ox = ((ix * 2 + 1) * blockPx) / (n * 2);",
	"				sum += texelFetch(uTex, clamp(base + ivec2(ox, oy), ivec2(0), sz - ivec2(1)), 0);",
	"			}",
	"		}",
	"		pix = sum / float(n * n);",
	"	}",
	"	if (uLayerPass > 0.5) {",
	"		outColor = mix(src, pix, uMix);",
	"		return;",
	"	}",
	"	outColor = vec4(mix(src.rgb, pix.rgb, uMix), src.a);",
	"}"
].join("\n");

registerShaderType({
	type: "pixelate",
	label: "pixelate",
	fragment: PIXELATE_FRAGMENT_SHADER,
	uniforms: ["uSize", "uSampling"],
	defaults: {
		size: PIXELATE_SIZE,
		sampling: PIXELATE_SAMPLING
	},
	rows: [
		{ key: "size", label: "pixel size", kind: "slider", min: 1, max: 64, step: 1 },
		{ key: "sampling", label: "sampling", kind: "slider", min: 1, max: 16, step: 1 }
	],
	bind(gl, at, entry) {
		const p = entry.params;
		gl.uniform1f(at.uSize, p.size);
		gl.uniform1f(at.uSampling, p.sampling);
	}
});

registerShaderType({
	type: "crt",
	label: "crt",
	fragment: CRT_FRAGMENT_SHADER,
	uniforms: [
		"uRow", "uCol", "uRatio", "uDepth", "uDots", "uRatioX", "uDepthX",
		"uBleed", "uBleedLight", "uBleedDark", "uStreakLength", "uStreakBrightness",
		"uGapColor", "uPhosphor", "uGpp", "uPhosphorLow", "uBoost"
	],
	defaults: {
		gap_color: CRT_SCAN_GAP_COLOR,
		ratio: CRT_SCAN_RATIO,
		depth: CRT_SCAN_DEPTH,
		dots: CRT_SCAN_DOTS,
		ratio_x: CRT_SCAN_RATIO_X,
		depth_x: CRT_SCAN_DEPTH_X,
		bleed: CRT_SCAN_BLEED,
		bleed_light: CRT_SCAN_BLEED_LIGHT,
		bleed_dark: CRT_SCAN_BLEED_DARK,
		streak_length: CRT_SCAN_STREAK_LENGTH,
		streak_brightness: CRT_SCAN_STREAK_BRIGHTNESS,
		phosphor_on: CRT_PHOSPHOR_ON,
		phosphor_gpp: CRT_PHOSPHOR_GPP,
		phosphor_low: CRT_PHOSPHOR_LOW,
		phosphor_boost: CRT_PHOSPHOR_BOOST
	},
	rows: [
		{ key: "gap_color", label: "gap color", kind: "color" },
		{ key: "ratio", label: "thickness", kind: "slider", min: 0, max: 100, step: 1 },
		{ key: "depth", label: "depth", kind: "slider", min: 0, max: 200, step: 1 },
		{ key: "dots", label: "dots", kind: "tick" },
		{ key: "ratio_x", label: "thickness x", kind: "slider", min: 0, max: 100, step: 1, when: "dots" },
		{ key: "depth_x", label: "depth x", kind: "slider", min: 0, max: 200, step: 1, when: "dots" },
		{ key: "bleed", label: "bleed", kind: "slider", min: 0, max: 200, step: 1 },
		{ key: "bleed_light", label: "bleed light", kind: "slider", min: 0, max: 200, step: 1 },
		{ key: "bleed_dark", label: "bleed dark", kind: "slider", min: 0, max: 200, step: 1 },
		{ key: "streak_length", label: "streak length", kind: "slider", min: 0, max: CRT_SCAN_STREAK_LENGTH_MAX, step: 1 },
		{ key: "streak_brightness", label: "streak brightness", kind: "slider", min: 0, max: 100, step: 1 },
		{ key: "phosphor_on", label: "phosphor", kind: "tick" },
		{ key: "phosphor_gpp", label: "groups per pixel", kind: "slider", min: 0.5, max: 4, step: 0.5, when: "phosphor_on" },
		{ key: "phosphor_low", label: "low", kind: "slider", min: 0, max: 100, step: 1, when: "phosphor_on" },
		{ key: "phosphor_boost", label: "boost", kind: "slider", min: 0, max: 200, step: 5, when: "phosphor_on" }
	],
	bind(gl, at, entry, draw) {
		const p = entry.params;
		gl.uniform1f(at.uRow, draw.screenScale);
		gl.uniform1f(at.uCol, draw.screenScale);
		gl.uniform1f(at.uRatio, p.ratio / 100);
		gl.uniform1f(at.uDepth, p.depth / 100);
		gl.uniform1f(at.uDots, p.dots ? 1 : 0);
		gl.uniform1f(at.uRatioX, p.ratio_x / 100);
		gl.uniform1f(at.uDepthX, p.depth_x / 100);
		gl.uniform1f(at.uBleed, p.bleed / 100);
		gl.uniform1f(at.uBleedLight, p.bleed_light / 100);
		gl.uniform1f(at.uBleedDark, p.bleed_dark / 100);
		gl.uniform1f(at.uStreakLength, p.streak_length);
		gl.uniform1f(at.uStreakBrightness, p.streak_brightness / 100);
		const gap = draw.colorOf(p.gap_color);
		gl.uniform3f(at.uGapColor, gap[0] / 255, gap[1] / 255, gap[2] / 255);
		gl.uniform1f(at.uPhosphor, p.phosphor_on ? 1 : 0);
		gl.uniform1f(at.uGpp, p.phosphor_gpp);
		gl.uniform1f(at.uPhosphorLow, p.phosphor_low / 100);
		gl.uniform1f(at.uBoost, p.phosphor_boost / 100);
	}
});

registerShaderType({
	type: "slats",
	label: "slats",
	fragment: SLATS_FRAGMENT_SHADER,
	uniforms: ["uThickness", "uGapColor", "uCutoff", "uArc", "uViewW", "uViewH"],
	defaults: {
		thickness: SLATS_THICKNESS,
		gap_color: SLATS_GAP_COLOR,
		cutoff: SLATS_CUTOFF,
		arc: SLATS_ARC
	},
	rows: [
		{ key: "thickness", label: "thickness", kind: "slider", min: 0, max: 100, step: 1 },
		{ key: "gap_color", label: "gap color", kind: "color" },
		{ key: "cutoff", label: "cutoff", kind: "slider", min: 0, max: 100, step: 1 },
		{ key: "arc", label: "arc", kind: "slider", min: 0, max: 100, step: 1 }
	],
	bind(gl, at, entry, draw) {
		const p = entry.params;
		gl.uniform1f(at.uThickness, p.thickness / 100);
		const gap = draw.colorOf(p.gap_color);
		gl.uniform3f(at.uGapColor, gap[0] / 255, gap[1] / 255, gap[2] / 255);
		gl.uniform1f(at.uCutoff, p.cutoff / 100 * SLATS_DISTANCE_MAX);
		gl.uniform1f(at.uArc, p.arc / 100);
		gl.uniform1f(at.uViewW, draw.viewW());
		gl.uniform1f(at.uViewH, draw.viewH());
	}
});

// Per-shader flicker schedule kept outside the saved settings so it never ends up in presets.
const staticFlickerState = new Map();
function staticFlickerBoost(entry) {
	const p = entry.params;
	if (p.flicker <= 0) {
		staticFlickerState.delete(entry.id);
		return 0;
	}
	const f = game.frames;
	let st = staticFlickerState.get(entry.id);
	const maxWait = Math.max(1, Math.round(p.flicker_rate * 1.5));
	if (st === undefined || f < st.lastFrame || st.nextAt - f > maxWait) {
		const wait = Math.max(1, Math.round(p.flicker_rate * (0.5 + Math.random())));
		st = { lastFrame: f, nextAt: f + wait, endAt: -1, boost: 0 };
		staticFlickerState.set(entry.id, st);
	}
	st.lastFrame = f;
	if (f >= st.nextAt) {
		const dur = STATIC_FLICKER_MIN_FRAMES
			+ Math.floor(Math.random() * (STATIC_FLICKER_MAX_FRAMES - STATIC_FLICKER_MIN_FRAMES + 1));
		st.boost = Math.random() * (p.flicker / 100);
		st.endAt = f + dur;
		const wait = Math.max(1, Math.round(p.flicker_rate * (0.5 + Math.random())));
		st.nextAt = st.endAt + wait;
	}
	return f < st.endAt ? st.boost : 0;
}

registerShaderType({
	type: "static",
	label: "static",
	fragment: STATIC_FRAGMENT_SHADER,
	uniforms: ["uShades", "uSize", "uTick", "uCamX", "uCamY", "uBoost", "uViewW", "uViewH", "uUseL", "uUseS"],
	defaults: {
		shades: STATIC_SHADES,
		speed: STATIC_SPEED,
		size: STATIC_SIZE,
		flicker: STATIC_FLICKER,
		flicker_rate: STATIC_FLICKER_RATE,
		use_l: STATIC_USE_L,
		use_s: STATIC_USE_S,
		follow_cam: STATIC_FOLLOW_CAM
	},
	rows: [
		{ key: "shades", label: "shades", kind: "slider", min: 0, max: 100, step: 1 },
		{ key: "speed", label: "speed", kind: "slider", min: 1, max: 60, step: 1 },
		{ key: "size", label: "size", kind: "slider", min: 1, max: 8, step: 1 },
		{ key: "flicker", label: "flicker", kind: "slider", min: 0, max: 100, step: 1 },
		{ key: "flicker_rate", label: "flicker rate", kind: "slider", min: 2, max: 120, step: 1 },
		{ kind: "ticks", ticks: [
			{ key: "use_l", label: "L" },
			{ key: "use_s", label: "S" }
		] },
		{ key: "follow_cam", label: "follow cam", kind: "tick" }
	],
	bind(gl, at, entry, draw) {
		const p = entry.params;
		gl.uniform1f(at.uUseL, p.use_l ? 1 : 0);
		gl.uniform1f(at.uUseS, p.use_s ? 1 : 0);
		gl.uniform1f(at.uShades, p.shades);
		gl.uniform1f(at.uSize, p.size);
		gl.uniform1f(at.uTick, Math.floor(game.frames * p.speed / GAME_FPS) % STATIC_TICK_WRAP);
		gl.uniform1f(at.uCamX, p.follow_cam ? game.cam.scrox : 0);
		gl.uniform1f(at.uCamY, p.follow_cam ? game.cam.scroy : 0);
		gl.uniform1f(at.uBoost, staticFlickerBoost(entry));
		gl.uniform1f(at.uViewW, draw.viewW());
		gl.uniform1f(at.uViewH, draw.viewH());
	}
});

// ---------------------------------------------------------------- shader settings

// ---------------------------------------------------------------- mask

// where the direction slider starts: fully normal, where the layer's solid parts let everything through
const MASK_DIRECTION = 1;

// The mask pass, for a layer only: the layer drawn alone is read for its see through amount only,
// and darkens what the room drew up to that layer. Fully solid lets everything through and fully
// see through blocks it; the direction turned to minus one swaps those, and zero halves everything.
const MASK_FRAGMENT_SHADER = [
	"#version 300 es",
	"precision highp float;",
	"uniform sampler2D uTex;",
	"uniform sampler2D uLayer;",
	"uniform float uMix;",
	"uniform float uDirection;",
	"out vec4 outColor;",
	"void main() {",
	"	ivec2 at = ivec2(gl_FragCoord.xy);",
	"	vec4 src = texelFetch(uTex, at, 0);",
	"	float a = texelFetch(uLayer, at, 0).a;",
	"	float k = 0.5 + uDirection * (a - 0.5);",
	"	outColor = vec4(mix(src.rgb, src.rgb * k, uMix), src.a);",
	"}"
].join("\n");

registerShaderType({
	type: "mask",
	label: "mask",
	usesLayer: true,
	fragment: MASK_FRAGMENT_SHADER,
	uniforms: ["uDirection"],
	defaults: {
		direction: MASK_DIRECTION
	},
	rows: [
		{ key: "direction", label: "direction", kind: "slider", min: -1, max: 1, step: 0.05 }
	],
	bind(gl, at, entry, draw) {
		gl.uniform1f(at.uDirection, entry.params.direction);
	}
});

const SHADER_SETTINGS_KEY = "lunch_money_shaders";
const SHADER_OVERRIDE_KEY = "lunch_money_shader_override";
const SHADER_OVERRIDE_AT_START = false;
const SHADER_PRESETS_KEY = "lunch_money_shader_presets";
const SHADER_COLLAPSED_KEY = "lunch_money_shader_collapsed";
const SHADER_SLOTS_KEY = "lunch_money_shader_slots";
const SHADER_SLOT_COUNT = 4;
// where the Shader Lab window was left: its spot, whether it was open, and whether it was minimized
const SHADER_WINDOW_KEY = "lunch_money_shader_window";
// pointer travel before a press on the header turns into a window drag instead of a click
const SHADER_WINDOW_DRAG_THRESHOLD_PX = 4;
// the gap from the window edge the Shader Lab starts at before it has been moved
const SHADER_WINDOW_START_GAP_PX = 12;
// slot index of the current slot, the selected target's own live shaders
const SHADER_SLOT_CURRENT = -1;
// the Shader Lab target that is the room's final shaders; any other target is a layer's name
const SHADER_TARGET_FINAL = "";
const SHADER_TARGET_FINAL_LABEL = "Final";
// grey for a layer with no shaders in the target picker
// light grey for patch slots that hold nothing yet
const SHADER_POPUP_SLOT_EMPTY_COLOR = "#9fb3a8";
const SHADER_POPUP_EMPTY_COLOR = "#6f8a7a";
const SHADER_SLOT_DEFAULT_TIME = 60;
const SCREEN_ON = true;

// Top-level sprite-draw rows shown below the draggable shader list in the lab.
const SHADER_OBJECT_ROWS = [
	{ heading: "object effects", group: true },
	{ heading: "outline" },
	{ key: "outline_width", label: "width", kind: "slider", min: 0, max: 4, step: 0.25 },
	{ key: "outline_solid", label: "solid", kind: "slider", min: 0, max: 1, step: 0.05 },
	{ heading: "interact pulse" },
	{ key: "inview_speed", label: "speed", kind: "slider", min: 0, max: 8, step: 0.1 },
	{ key: "inview_alpha", label: "alpha", kind: "slider", min: 0, max: 1, step: 0.05 },
	{ key: "inview_pulse", label: "pulse", kind: "slider", min: 0, max: 1, step: 0.05 },
	{ key: "inview_pickup_color", label: "pickup", kind: "color" },
	{ key: "inview_acton_color", label: "act on", kind: "color" }
];

// the popup's font, the editor panels' pixel font at its own size
const SHADER_POPUP_FONT_FILE = "assets/fonts/m5x7.ttf";
const SHADER_POPUP_FONT_NAME = "m5x7";
const SHADER_POPUP_FONT_PX = 16;
const SHADER_POPUP_BACK_COLOR = "#10141c";
const SHADER_POPUP_EDGE_COLOR = "#5cff9a";
const SHADER_POPUP_SHADOW_COLOR = "#1d6b3c";
const SHADER_POPUP_TEXT_COLOR = "#d8ffe6";
const SHADER_POPUP_HEADING_COLOR = "#ffcc33";
const SHADER_POPUP_ARROW_COLOR = "#ffffff";
const SHADER_POPUP_VALUE_COLOR = "#ff9933";
const SHADER_POPUP_BUTTON_BACK_COLOR = "#1d2a3a";
const SHADER_POPUP_DRAG_BACK_COLOR = "#1b2b3e";
const SHADER_POPUP_TITLE = "* SHADER LAB *";
// the editor link shown in the header: green when an editor has this room open and saved, yellow
// when an editor is open on another room or with unsaved changes, red when no editor is open
const SHADER_LINK_READY_COLOR = "#55ee55";
const SHADER_LINK_BLOCKED_COLOR = "#ffcc33";
const SHADER_LINK_NONE_COLOR = "#ff5555";
const SHADER_LINK_READY_TEXT = "linked";
const SHADER_LINK_BLOCKED_TEXT = "linked";
const SHADER_LINK_NONE_TEXT = "no editor";
const SHADER_LINK_READY_TITLE = "An editor has this room open and saved, so Save room can save here";
const SHADER_LINK_OTHER_ROOM_TITLE = "The editor has another room open, so saving is off";
const SHADER_LINK_DIRTY_TITLE = "The editor has unsaved changes, so saving is off until it is saved";
const SHADER_LINK_NONE_TITLE = "No editor is open, so saving is off";
// how long Save room waits for the editor's answer, and how long its result stays on the button, in ms
const SHADER_SAVE_WAIT_MS = 1500;
const SHADER_SAVE_RESULT_MS = 1500;
const SHADER_SAVE_ROOM_TEXT = "Save room";
const SHADER_SAVE_ROOM_DONE_TEXT = "Saved!";
const SHADER_POPUP_COPIED_MS = 1200;
const SHADER_POPUP_PASTED_MS = 1200;
const SHADER_PRESET_BROWSER_MARK = " (browser)";
const SHADER_PRESET_NONE_TEXT = "-";
const SHADER_PRESET_FILE_PREFIX = "f:";
const SHADER_PRESET_BROWSER_PREFIX = "b:";
// pointer travel before a press on a shader title turns into a reorder drag
const SHADER_DRAG_THRESHOLD_PX = 5;

let SHADER_DEFAULTS;
let SHADER_ROOM_NONE;

// Picks the lowest unused default name for a shader kind, such as "tint 1" or "tint 2".
function shaderNextId(type, used) {
	let n = 1;
	while (used.has(type + " " + n)) n++;
	return type + " " + n;
}

// Builds one clean shader instance from a raw entry, filling omitted values from its type defaults.
function shaderNormalizeEntry(raw, used) {
	if (!raw || typeof raw !== "object" || typeof raw.type !== "string") return null;
	const def = SHADER_TYPES[raw.type];
	if (def === undefined) return null;
	let id = typeof raw.id === "string" ? raw.id.trim() : "";
	if (id === "" || used.has(id)) id = shaderNextId(raw.type, used);
	used.add(id);
	const on = typeof raw.on === "boolean" ? raw.on : true;
	const mix = typeof raw.mix === "number" && isFinite(raw.mix)
		? Math.max(0, Math.min(100, raw.mix))
		: SHADER_DEFAULT_MIX;
	// on a layer, whether the shader runs on everything drawn up to that layer instead of the layer alone
	const stack = raw.stack === true;
	const params = Object.assign({}, def.defaults);
	if (raw.params && typeof raw.params === "object") {
		for (const key of Object.keys(def.defaults)) {
			if (typeof raw.params[key] === typeof def.defaults[key]) params[key] = raw.params[key];
		}
		// if a tint setup specifies any band amount without explicitly turning bands off, turn them on
		if (raw.type === "tint" && raw.params.bands === undefined) {
			if (params.shadow_amount > 0 || params.mid_amount > 0 || params.high_amount > 0) params.bands = true;
		}
	}
	return { id: id, type: raw.type, on: on, mix: mix, stack: stack, params: params };
}

function shaderCloneEntry(entry) {
	return {
		id: entry.id,
		type: entry.type,
		on: entry.on,
		mix: entry.mix,
		stack: entry.stack === true,
		params: Object.assign({}, entry.params)
	};
}

function shaderCloneConfig(cfg) {
	const out = {};
	for (const key of Object.keys(SHADER_DEFAULTS)) {
		if (key === "shaders") continue;
		out[key] = cfg[key] !== undefined ? cfg[key] : SHADER_DEFAULTS[key];
	}
	out.shaders = Array.isArray(cfg.shaders) ? cfg.shaders.map(shaderCloneEntry) : [];
	return out;
}

function shaderDefaultConfig() {
	const used = new Set();
	const out = {};
	for (const key of Object.keys(SHADER_DEFAULTS)) {
		if (key === "shaders") continue;
		out[key] = SHADER_DEFAULTS[key];
	}
	out.shaders = [shaderNormalizeEntry({ id: "crt 1", type: "crt" }, used)];
	return out;
}

function shaderRoomNoneConfig() {
	const out = shaderDefaultConfig();
	out.screen_on = false;
	out.shaders = [];
	return out;
}

// Whether an object loaded from browser storage uses the shader-list format.
function shaderIsStoredConfig(obj) {
	return obj !== null && typeof obj === "object" && !Array.isArray(obj) && Array.isArray(obj.shaders);
}

// Looks up a named preset from the preset file first, then from presets kept in the browser.
function shaderPresetByName(name) {
	if (typeof name !== "string") return null;
	if (Draw.shaderPresets[name] !== undefined) return Draw.shaderPresets[name];
	if (Draw.shaderPresetsBrowser[name] !== undefined) return Draw.shaderPresetsBrowser[name];
	return null;
}

// Builds a full shader setup from a preset name, a bare list of shaders, or a setup object.
function shaderConfigFrom(spec) {
	if (typeof spec === "string") {
		const p = shaderPresetByName(spec);
		return p !== null ? shaderConfigFrom(p) : shaderDefaultConfig();
	}
	if (Array.isArray(spec)) {
		const out = shaderDefaultConfig();
		out.screen_on = true;
		const used = new Set();
		out.shaders = [];
		for (const item of spec) {
			const entry = shaderNormalizeEntry(item, used);
			if (entry !== null) out.shaders.push(entry);
		}
		return out;
	}
	if (spec === null || typeof spec !== "object") return shaderDefaultConfig();
	let out = typeof spec.preset === "string" ? shaderConfigFrom(spec.preset) : shaderDefaultConfig();
	for (const key of Object.keys(SHADER_DEFAULTS)) {
		if (key === "shaders") continue;
		if (typeof spec[key] === typeof SHADER_DEFAULTS[key]) out[key] = spec[key];
	}
	if (Array.isArray(spec.shaders)) {
		const used = new Set();
		out.shaders = [];
		for (const item of spec.shaders) {
			const entry = shaderNormalizeEntry(item, used);
			if (entry !== null) out.shaders.push(entry);
		}
	}
	return out;
}

// Compact JSON object containing only values that differ from defaults.
function shaderCompactEntry(entry) {
	const def = SHADER_TYPES[entry.type];
	const out = { id: entry.id, type: entry.type };
	if (!entry.on) out.on = false;
	if (entry.mix !== SHADER_DEFAULT_MIX) out.mix = Number(entry.mix.toFixed(2));
	if (entry.stack) out.stack = true;
	if (def !== undefined) {
		const params = {};
		let count = 0;
		for (const key of Object.keys(def.defaults)) {
			if (entry.params[key] !== def.defaults[key]) {
				params[key] = entry.params[key];
				count++;
			}
		}
		if (count > 0) out.params = params;
	}
	return out;
}

function shaderCompactConfig(cfg, forRoom) {
	const out = {};
	for (const key of Object.keys(SHADER_DEFAULTS)) {
		if (key === "shaders") continue;
		// a room keeps its shaders when they are turned off, so a copy for a room says so when off
		if (forRoom && key === "screen_on" && (cfg.screen_on || !Array.isArray(cfg.shaders) || cfg.shaders.length === 0)) continue;
		if (cfg[key] !== SHADER_DEFAULTS[key]) out[key] = cfg[key];
	}
	out.shaders = Array.isArray(cfg.shaders) ? cfg.shaders.map(shaderCompactEntry) : [];
	return out;
}

// A layer's shader setup from its parsed setup block: its shader list, off when the block turns
// it off. A layer with no shader list in its block starts off with an empty list.
function layerShaderConfig(init) {
	if (init === null || typeof init !== "object" || init.shaders === undefined) return shaderRoomNoneConfig();
	const spec = init.shaders;
	let out = null;
	if (Array.isArray(spec)) out = shaderConfigFrom(spec);
	else if (spec !== null && typeof spec === "object") out = shaderConfigFrom(spec);
	if (out === null) return shaderRoomNoneConfig();
	if (typeof init.screen_on === "boolean") out.screen_on = init.screen_on;
	return out;
}

// Parses clipboard JSON produced by Copy, Copy room, or a preset entry.
function shaderParseCopiedText(text) {
	if (typeof text !== "string" || text.trim() === "") return null;
	const stripped = text.trim().replace(/^"shaders"\s*:\s*/, "").replace(/,\s*$/, "");
	let parsed = null;
	try { parsed = JSON.parse(stripped); } catch (e) { return null; }
	if (Array.isArray(parsed)) return shaderConfigFrom(parsed);
	if (parsed !== null && typeof parsed === "object" && Array.isArray(parsed.shaders)) {
		return shaderConfigFrom(parsed);
	}
	return null;
}

// Rounds a slider's shown value to the number of decimal places its step uses.
function shaderDisplayValue(v, step) {
	if (typeof v !== "number" || !isFinite(v)) return String(v);
	const text = String(step);
	const dot = text.indexOf(".");
	const places = dot < 0 ? 0 : text.length - dot - 1;
	return String(Number(v.toFixed(places)));
}

// The final shaders drawn on the finished room: the room's own unless the lab overrides it, then
// the lab's shown set while the lab edits the final shaders, or the lab's copy of them otherwise.
Draw.shaderFinalLive = function () {
	if (!Draw.shaderOverride) return Draw.shaderRoom;
	if (Draw.shaderLabTarget === SHADER_TARGET_FINAL || Draw.shaderLabTarget === undefined) return Draw.shaderLab;
	return Draw.shaderLabFinal !== null && Draw.shaderLabFinal !== undefined ? Draw.shaderLabFinal : Draw.shaderRoom;
};

// The shaders a layer draws with, chosen the same way as the final shaders.
Draw.shaderLayerLive = function (lyr) {
	if (!Draw.shaderOverride || Draw.shaderLabLayers === undefined) return lyr.shaderCfg;
	if (Draw.shaderLabTarget === lyr.name) return Draw.shaderLab;
	const own = Draw.shaderLabLayers[lyr.name];
	return own !== undefined ? own : lyr.shaderCfg;
};

// Puts the active shader setup to work on the card and refreshes the lab when it is open.
function shaderApply() {
	Draw.shader = Draw.shaderFinalLive();
	if (Draw.card === CARD_LIVE) {
		Draw.gl.useProgram(Draw.batchProgram);
		Draw.gl.uniform1f(Draw.batchSolid, Draw.shader.outline_solid);
	}
	if (ShaderPopup.open) ShaderPopup.refresh();
}

let ShaderPopup;

// Only the WebGL renderer has a graphics card to run the shaders on, so the lab and the shader
// settings are only set up for it; the keys and scripts that look for them find nothing in the 2D fallback.
if (Draw.gl !== undefined) {
	SHADER_DEFAULTS = {
		screen_on: SCREEN_ON,
		outline_width: OUTLINE_WIDTH,
		outline_solid: OUTLINE_SOLID,
		inview_speed: INVIEW_PULSE_SPEED,
		inview_alpha: INVIEW_ALPHA,
		inview_pulse: INVIEW_PULSE,
		inview_pickup_color: INVIEW_PICKUP_COLOR,
		inview_acton_color: INVIEW_ACTON_COLOR,
		shaders: []
	};
	SHADER_ROOM_NONE = shaderRoomNoneConfig();

	ShaderPopup = {
		open: false,
		el: null,
		screenInput: null,
		overrideInput: null,
		presetSelect: null,
		deleteButton: null,
		saveButton: null,
		addSelect: null,
		stackEl: null,
		stackSig: "",
		// per-instance control handles in render order
		stackCards: [],
		// fixed object-effect controls and sections
		controls: {},
		sections: [],
		collapsed: {},
		// four stored patch slots, the chosen slot index, and the fade duration in updates
		slots: [],
		slotIndex: 0,
		slotTime: SHADER_SLOT_DEFAULT_TIME,
		slotRadios: [],
		slotLabels: [],
		slotTimeInput: null,
		targetSelect: null,
		targetSig: "",
		linkEl: null,
		saveRoomButton: null,
		saveRoomBusy: false,
		saveRoomTimer: 0,
		renaming: false,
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
			this.minimized = false;
			this.el.classList.remove("minimized");
			this.loadCurrent();
			if (typeof PlayerLink !== "undefined") PlayerLink.askEditor();
			this.refresh();
			this.clampWindow();
			this.keepWindow();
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
			this.keepWindow();
			if (document.activeElement && this.el.contains(document.activeElement)) document.activeElement.blur();
			Input.deaf = false;
			game.controller.conOff = this.conwasoff;
			game.uiController.conOff = this.uiconwasoff;
			Debug.showCursor();
		},

		// Shrinks the lab to its header bar, giving the game its controls back, or brings the whole
		// panel back and takes the controls again.
		setMinimized(on) {
			this.minimized = on;
			this.el.classList.toggle("minimized", on);
			if (on) {
				if (document.activeElement && this.el.contains(document.activeElement)) document.activeElement.blur();
				Input.deaf = false;
				game.controller.conOff = this.conwasoff;
				game.uiController.conOff = this.uiconwasoff;
			} else {
				this.refresh();
				Input.deaf = true;
				Input.down = {};
				this.conwasoff = game.controller.conOff;
				game.controller.conOff = true;
				this.uiconwasoff = game.uiController.conOff;
				game.uiController.conOff = true;
			}
			Debug.showCursor();
			this.clampWindow();
			this.keepWindow();
		},

		// Keeps the header inside the window, so it can always be reached.
		clampWindow() {
			if (this.spot === null || !this.open) return;
			const left = Math.max(0, Math.min(this.spot.left, window.innerWidth - this.el.offsetWidth));
			const top = Math.max(0, Math.min(this.spot.top, window.innerHeight - this.titleEl.offsetHeight));
			this.spot = { left: left, top: top };
			this.el.style.left = left + "px";
			this.el.style.top = top + "px";
			this.el.style.right = "auto";
		},

		keepWindow() {
			try {
				localStorage.setItem(SHADER_WINDOW_KEY, JSON.stringify({
					left: this.spot !== null ? this.spot.left : null,
					top: this.spot !== null ? this.spot.top : null,
					open: this.open,
					minimized: this.minimized
				}));
			} catch (e) { /* nothing kept */ }
		},

		// Makes the header drag the lab, restores it from minimized when clicked without a drag, and
		// minimizes the lab when a press lands outside it. Also brings back the spot and state kept
		// from before a reload.
		makeWindowControls(el, title) {
			this.titleEl = title;
			this.spot = null;
			this.minimized = false;
			this.headerDrag = null;
			title.style.cursor = "move";
			title.addEventListener("pointerdown", (e) => {
				if (e.button !== 0) return;
				const r = el.getBoundingClientRect();
				this.headerDrag = { x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
				title.setPointerCapture(e.pointerId);
				e.preventDefault();
			});
			title.addEventListener("pointermove", (e) => {
				const d = this.headerDrag;
				if (d === null) return;
				if (!d.moved && Math.abs(e.clientX - d.x) < SHADER_WINDOW_DRAG_THRESHOLD_PX
					&& Math.abs(e.clientY - d.y) < SHADER_WINDOW_DRAG_THRESHOLD_PX) return;
				d.moved = true;
				this.spot = { left: e.clientX - d.dx, top: e.clientY - d.dy };
				this.clampWindow();
			});
			const endDrag = (e) => {
				const d = this.headerDrag;
				if (d === null) return;
				this.headerDrag = null;
				if (title.hasPointerCapture(e.pointerId)) title.releasePointerCapture(e.pointerId);
				if (d.moved) this.keepWindow();
				else if (this.minimized) this.setMinimized(false);
			};
			title.addEventListener("pointerup", endDrag);
			title.addEventListener("pointercancel", endDrag);
			window.addEventListener("pointerdown", (e) => {
				if (!this.open || this.minimized || el.contains(e.target)) return;
				this.setMinimized(true);
			}, true);
			window.addEventListener("resize", () => {
				if (this.spot !== null) {
					this.clampWindow();
					this.keepWindow();
				}
			});

			let kept = null;
			try { kept = JSON.parse(localStorage.getItem(SHADER_WINDOW_KEY)); } catch (e) { /* nothing kept */ }
			if (kept === null || typeof kept !== "object") return;
			if (typeof kept.left === "number" && typeof kept.top === "number") this.spot = { left: kept.left, top: kept.top };
			if (kept.open === true) {
				this.show();
				if (kept.minimized === true) this.setMinimized(true);
			}
			this.clampWindow();
		},

		// Builds the lab at startup when it was left open, once the page and the game are ready.
		restoreWindow() {
			if (this.el === null) this.build();
		},

		keepLab() {
			try { localStorage.setItem(SHADER_SETTINGS_KEY, JSON.stringify(Draw.shaderLab)); } catch (e) { /* nothing kept */ }
		},

		// Keeps the shown set where the chosen slot says: in the selected target's own shaders while
		// the current slot is chosen, or in the chosen numbered slot.
		keepSlotFromLab() {
			if (this.slots.length !== SHADER_SLOT_COUNT) this.loadSlots();
			if (this.slotIndex === SHADER_SLOT_CURRENT) {
				this.setTargetOwn(shaderCloneConfig(Draw.shaderLab));
				return;
			}
			if (this.slotIndex < 0 || this.slotIndex >= SHADER_SLOT_COUNT) return;
			this.slots[this.slotIndex] = shaderCloneConfig(Draw.shaderLab);
			this.keepSlots();
		},

		stopLabFade() {
			if (typeof game !== "undefined" && game.shaders !== undefined) game.shaders.stopLabFades();
		},

		// The room's layers in the order the room file lists them, without the shared system layers.
		roomLayers() {
			if (typeof game === "undefined" || game.curroom === null || !Array.isArray(game.curroom.layerOrder)) return [];
			return game.curroom.layerOrder;
		},

		// The selected target's layer, or nothing for the final shaders or a layer no longer in the room.
		targetLayer() {
			if (Draw.shaderLabTarget === SHADER_TARGET_FINAL) return null;
			return this.roomLayers().find((lyr) => lyr.name === Draw.shaderLabTarget) || null;
		},

		// The selected target's own shaders, from the lab's copy when it has one, otherwise from the room.
		targetOwn() {
			if (Draw.shaderLabTarget === SHADER_TARGET_FINAL) {
				if (Draw.shaderLabFinal !== null) return Draw.shaderLabFinal;
				return Draw.shaderRoomHas ? Draw.shaderRoom : shaderRoomNoneConfig();
			}
			const own = Draw.shaderLabLayers[Draw.shaderLabTarget];
			if (own !== undefined) return own;
			const lyr = this.targetLayer();
			return lyr !== null && lyr.shaderCfg !== undefined ? lyr.shaderCfg : shaderRoomNoneConfig();
		},

		setTargetOwn(cfg) {
			if (Draw.shaderLabTarget === SHADER_TARGET_FINAL) Draw.shaderLabFinal = cfg;
			else Draw.shaderLabLayers[Draw.shaderLabTarget] = cfg;
		},

		// While the current slot is chosen, loads the selected target's own shaders into the shown set,
		// so the lab shows and edits what that target has now.
		loadCurrent() {
			if (this.slotIndex !== SHADER_SLOT_CURRENT) return;
			Draw.shaderLab = shaderCloneConfig(this.targetOwn());
		},

		// A new room starts the lab on the final shaders with the current slot chosen, and drops the
		// lab's copies of the last room's targets.
		roomChanged() {
			this.stopLabFade();
			Draw.shaderLabTarget = SHADER_TARGET_FINAL;
			Draw.shaderLabLayers = {};
			Draw.shaderLabFinal = null;
			this.slotIndex = SHADER_SLOT_CURRENT;
			Draw.shaderLab = shaderCloneConfig(this.targetOwn());
			this.targetSig = "";
			shaderApply();
			if (this.el !== null) this.refresh();
		},

		loadSlots() {
			this.slots = [];
			for (let i = 0; i < SHADER_SLOT_COUNT; i++) this.slots.push(null);
			this.slotIndex = SHADER_SLOT_CURRENT;
			this.slotTime = SHADER_SLOT_DEFAULT_TIME;
			let kept = null;
			try { kept = JSON.parse(localStorage.getItem(SHADER_SLOTS_KEY)); } catch (e) { /* nothing kept */ }
			if (kept !== null && typeof kept === "object") {
				if (typeof kept.time === "number" && kept.time >= 0) this.slotTime = Math.floor(kept.time);
				if (Array.isArray(kept.slots)) {
					for (let i = 0; i < SHADER_SLOT_COUNT && i < kept.slots.length; i++) {
						if (shaderIsStoredConfig(kept.slots[i])) this.slots[i] = shaderConfigFrom(kept.slots[i]);
					}
				}
			}
		},

		keepSlots() {
			try {
				localStorage.setItem(SHADER_SLOTS_KEY, JSON.stringify({
					time: this.slotTime,
					slots: this.slots
				}));
			} catch (e) { /* nothing kept */ }
		},

		// the number keys: 0 picks the current slot, 1 to 5 the numbered slots
		pickSlotKey(slotNum) {
			this.clickSlot(slotNum - 1, false);
		},

		// What a slot holds: the current slot holds the selected target's own shaders.
		slotConfig(index) {
			return index === SHADER_SLOT_CURRENT ? this.targetOwn() : this.slots[index];
		},

		// A click picks a slot and fades the selected target to what it holds. A click on an empty
		// numbered slot copies the chosen slot into it instead. A shift click copies the chosen slot
		// into the clicked one, and into the target's own shaders when that is the current slot.
		clickSlot(index, shift) {
			if (this.slots.length !== SHADER_SLOT_COUNT) this.loadSlots();
			if (shift) {
				const from = this.slotConfig(this.slotIndex);
				if (from === null || index === this.slotIndex) return;
				this.stopLabFade();
				if (index === SHADER_SLOT_CURRENT) {
					this.setTargetOwn(shaderCloneConfig(from));
					Draw.shaderLab = shaderCloneConfig(from);
					this.keepLab();
					shaderApply();
				} else {
					this.slots[index] = shaderCloneConfig(from);
					this.keepSlots();
				}
				// the clicked slot becomes the chosen one, showing what was copied into it
				this.slotIndex = index;
				this.refresh();
				return;
			}
			if (index === this.slotIndex) return;
			if (index !== SHADER_SLOT_CURRENT && this.slots[index] === null) {
				this.slots[index] = shaderCloneConfig(Draw.shaderLab);
				this.slotIndex = index;
				this.keepSlots();
				this.refreshSlots();
				return;
			}
			const target = shaderCloneConfig(this.slotConfig(index));
			this.stopLabFade();
			this.slotIndex = index;
			if (!Draw.shaderOverride) {
				Draw.shaderLab = shaderCloneConfig(Draw.shaderFinalLive());
				if (Draw.shaderLabTarget !== SHADER_TARGET_FINAL) Draw.shaderLab = shaderCloneConfig(this.targetOwn());
				Draw.shaderOverride = true;
				try { localStorage.setItem(SHADER_OVERRIDE_KEY, "1"); } catch (e) { /* nothing kept */ }
			}
			if (this.slotTime <= 0 || typeof game === "undefined" || game.shaders === undefined) {
				Draw.shaderLab = target;
				this.keepLab();
				shaderApply();
			} else {
				game.shaders.fadeLab(target, this.slotTime);
			}
			this.keepSlots();
			this.refresh();
		},

		clearSlot(index) {
			if (index === SHADER_SLOT_CURRENT || this.slots[index] === null) return;
			this.slots[index] = null;
			if (this.slotIndex === index) this.slotIndex = SHADER_SLOT_CURRENT;
			this.keepSlots();
			this.refreshSlots();
		},

		// Picks the target the lab edits, loading its own shaders into the current slot.
		pickTarget(name) {
			if (name === Draw.shaderLabTarget) return;
			this.stopLabFade();
			Draw.shaderLabTarget = name;
			this.slotIndex = SHADER_SLOT_CURRENT;
			Draw.shaderLab = shaderCloneConfig(this.targetOwn());
			this.keepLab();
			shaderApply();
			this.refresh();
		},

		// Fills the target picker with the final shaders first, then the room's layers in file order,
		// greying layers whose shader list is empty.
		refreshTargets() {
			const sel = this.targetSelect;
			if (sel === null) return;
			const layers = this.roomLayers();
			if (Draw.shaderLabTarget !== SHADER_TARGET_FINAL && !layers.some((lyr) => lyr.name === Draw.shaderLabTarget)) {
				this.pickTarget(SHADER_TARGET_FINAL);
			}
			const finalOwn = Draw.shaderLabFinal !== null ? Draw.shaderLabFinal
				: (Draw.shaderRoomHas ? Draw.shaderRoom : shaderRoomNoneConfig());
			const finalEmpty = finalOwn.shaders.length === 0;
			const sig = Draw.shaderLabTarget + "|" + (finalEmpty ? "0" : "1") + "|" + layers.map((lyr) => {
				const own = Draw.shaderLabLayers[lyr.name] !== undefined ? Draw.shaderLabLayers[lyr.name] : lyr.shaderCfg;
				return lyr.name + ":" + (own !== undefined && own.shaders.length > 0 ? 1 : 0);
			}).join("|");
			if (sig === this.targetSig) return;
			this.targetSig = sig;
			sel.textContent = "";
			const fin = document.createElement("option");
			fin.value = SHADER_TARGET_FINAL;
			fin.textContent = SHADER_TARGET_FINAL_LABEL;
			fin.style.color = finalEmpty ? SHADER_POPUP_EMPTY_COLOR : SHADER_POPUP_TEXT_COLOR;
			sel.appendChild(fin);
			for (const lyr of layers) {
				const own = Draw.shaderLabLayers[lyr.name] !== undefined ? Draw.shaderLabLayers[lyr.name] : lyr.shaderCfg;
				const o = document.createElement("option");
				o.value = lyr.name;
				o.textContent = lyr.name;
				// each option sets its own color, since options take the closed picker's color otherwise
				o.style.color = own === undefined || own.shaders.length === 0 ? SHADER_POPUP_EMPTY_COLOR : SHADER_POPUP_TEXT_COLOR;
				sel.appendChild(o);
			}
			sel.value = Draw.shaderLabTarget;
			// the closed picker takes the grey of its chosen option when that target has no shaders
			const chosen = sel.options[sel.selectedIndex];
			sel.style.color = chosen !== undefined && chosen.style.color !== "" ? chosen.style.color : "";
		},

		// Whether the editor link lets Save room save: an editor has this room open and saved.
		linkReady() {
			if (typeof PlayerLink === "undefined" || PlayerLink.editor === null || game.curroom === null) return false;
			const ed = PlayerLink.editor;
			return ed.room === game.curroom.name && !ed.dirty;
		},

		// Colors the header's link text for the editor's state, and turns Save room on only when ready.
		refreshLink() {
			if (this.linkEl === null) return;
			const ed = typeof PlayerLink !== "undefined" ? PlayerLink.editor : null;
			if (ed === null) {
				this.linkEl.style.color = SHADER_LINK_NONE_COLOR;
				this.linkEl.textContent = SHADER_LINK_NONE_TEXT;
				this.linkEl.title = SHADER_LINK_NONE_TITLE;
			} else if (this.linkReady()) {
				this.linkEl.style.color = SHADER_LINK_READY_COLOR;
				this.linkEl.textContent = SHADER_LINK_READY_TEXT;
				this.linkEl.title = SHADER_LINK_READY_TITLE;
			} else {
				this.linkEl.style.color = SHADER_LINK_BLOCKED_COLOR;
				this.linkEl.textContent = SHADER_LINK_BLOCKED_TEXT;
				this.linkEl.title = game.curroom === null || ed.room !== game.curroom.name ? SHADER_LINK_OTHER_ROOM_TITLE : SHADER_LINK_DIRTY_TITLE;
			}
			if (this.saveRoomButton !== null && !this.saveRoomBusy) this.saveRoomButton.disabled = !this.linkReady();
		},

		// A shader setup as Copy room writes it: the list alone, or the setup with its other settings
		// when any differ from the defaults, saying when it is turned off.
		roomPayload(cfg) {
			const compact = shaderCompactConfig(cfg, true);
			const keys = Object.keys(compact);
			return keys.length === 1 && keys[0] === "shaders" ? compact.shaders : compact;
		},

		// The final shaders and every layer's shaders as the lab holds them now, each nothing when its
		// list is empty.
		roomShaders() {
			const payloadOf = (cfg) => (cfg.shaders.length === 0 ? null : this.roomPayload(cfg));
			const finalOwn = Draw.shaderLabFinal !== null ? Draw.shaderLabFinal
				: (Draw.shaderRoomHas ? Draw.shaderRoom : shaderRoomNoneConfig());
			const layers = {};
			for (const lyr of this.roomLayers()) {
				const own = Draw.shaderLabLayers[lyr.name] !== undefined ? Draw.shaderLabLayers[lyr.name] : lyr.shaderCfg;
				layers[lyr.name] = payloadOf(own !== undefined ? own : shaderRoomNoneConfig());
			}
			return { final: payloadOf(finalOwn), layers: layers };
		},

		// Sends the room's shaders to the editor to save to its file, and shows the result on the button.
		saveRoom(button) {
			if (this.saveRoomBusy || !this.linkReady() || typeof PlayerLink === "undefined") return;
			this.saveRoomBusy = true;
			button.disabled = true;
			PlayerLink.saveShaders(game.curroom.name, this.roomShaders(), SHADER_SAVE_WAIT_MS, (ok, reason) => {
				button.textContent = ok ? SHADER_SAVE_ROOM_DONE_TEXT : (reason !== "" ? reason : "not saved");
				clearTimeout(this.saveRoomTimer);
				this.saveRoomTimer = setTimeout(() => {
					this.saveRoomBusy = false;
					button.textContent = SHADER_SAVE_ROOM_TEXT;
					this.refreshLink();
				}, SHADER_SAVE_RESULT_MS);
			});
		},

		pasteSlot(button) {
			if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") return;
			navigator.clipboard.readText().then((text) => {
				const parsed = shaderParseCopiedText(text);
				if (parsed === null) return;
				this.stopLabFade();
				Draw.shaderLab = parsed;
				this.keepLab();
				this.keepSlotFromLab();
				shaderApply();
				this.refresh();
				button.textContent = "Pasted!";
				setTimeout(() => { button.textContent = "Paste"; }, SHADER_POPUP_PASTED_MS);
			}, () => { /* clipboard read refused */ });
		},

		refreshSlots() {
			for (let i = 0; i < this.slotRadios.length; i++) {
				const index = i - 1;
				this.slotRadios[i].checked = index === this.slotIndex;
				const filled = index === SHADER_SLOT_CURRENT || this.slots[index] !== null;
				this.slotLabels[i].className = filled ? "slotlabel filled" : "slotlabel";
			}
			if (this.slotTimeInput !== null && document.activeElement !== this.slotTimeInput) {
				this.slotTimeInput.value = String(this.slotTime);
			}
		},

		// Adds a new shader instance of the chosen kind to the bottom of the lab's list.
		addShader() {
			const type = this.addSelect.value;
			if (SHADER_TYPES[type] === undefined) return;
			this.stopLabFade();
			const used = new Set(Draw.shaderLab.shaders.map((s) => s.id));
			const entry = shaderNormalizeEntry({ type: type, on: true, mix: SHADER_DEFAULT_MIX }, used);
			if (entry === null) return;
			Draw.shaderLab.shaders.push(entry);
			this.collapsed["shader:" + entry.id] = false;
			this.keepCollapsed();
			this.keepLab();
			this.keepSlotFromLab();
			shaderApply();
			this.refresh();
		},

		removeShader(id) {
			this.stopLabFade();
			Draw.shaderLab.shaders = Draw.shaderLab.shaders.filter((s) => s.id !== id);
			this.keepLab();
			this.keepSlotFromLab();
			shaderApply();
			this.refresh();
		},

		renameShader(oldId, newId) {
			const trimmed = typeof newId === "string" ? newId.trim() : "";
			if (trimmed === "" || trimmed === oldId) return false;
			if (Draw.shaderLab.shaders.some((s) => s.id === trimmed)) return false;
			const entry = Draw.shaderLab.shaders.find((s) => s.id === oldId);
			if (!entry) return false;
			this.stopLabFade();
			entry.id = trimmed;
			if (this.collapsed["shader:" + oldId] !== undefined) {
				this.collapsed["shader:" + trimmed] = this.collapsed["shader:" + oldId];
				delete this.collapsed["shader:" + oldId];
				this.keepCollapsed();
			}
			this.keepLab();
			this.keepSlotFromLab();
			shaderApply();
			this.refresh();
			return true;
		},

		changeShaderField(id, field, value) {
			const entry = Draw.shaderLab.shaders.find((s) => s.id === id);
			if (!entry) return;
			this.stopLabFade();
			if (field === "on" || field === "mix" || field === "stack") entry[field] = value;
			else entry.params[field] = value;
			this.keepLab();
			this.keepSlotFromLab();
			shaderApply();
			this.refresh();
		},

		patchShader(id, values) {
			const entry = Draw.shaderLab.shaders.find((s) => s.id === id);
			if (!entry) return;
			this.stopLabFade();
			for (const key of Object.keys(values)) {
				if (values[key] === undefined) continue;
				if (key === "on" || key === "mix" || key === "stack") entry[key] = values[key];
				else entry.params[key] = values[key];
			}
			this.keepLab();
			this.keepSlotFromLab();
			shaderApply();
			this.refresh();
		},

		changeTop(key, value) {
			this.stopLabFade();
			Draw.shaderLab[key] = value;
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

		reset() {
			this.stopLabFade();
			// the selected target goes back to what the room gives it
			if (Draw.shaderLabTarget === SHADER_TARGET_FINAL) {
				Draw.shaderLabFinal = null;
				Draw.shaderLab = shaderCloneConfig(Draw.shaderRoomHas ? Draw.shaderRoom : shaderDefaultConfig());
			} else {
				delete Draw.shaderLabLayers[Draw.shaderLabTarget];
				Draw.shaderLab = shaderCloneConfig(this.targetOwn());
			}
			this.slotIndex = SHADER_SLOT_CURRENT;
			this.keepLab();
			this.presetSelect.value = "";
			shaderApply();
			this.refresh();
		},

		pickPreset() {
			const v = this.presetSelect.value;
			if (v === "") return;
			this.stopLabFade();
			const fromBrowser = v.startsWith(SHADER_PRESET_BROWSER_PREFIX);
			const name = v.slice(2);
			const preset = fromBrowser ? Draw.shaderPresetsBrowser[name] : Draw.shaderPresets[name];
			if (!preset) return;
			Draw.shaderLab = shaderConfigFrom(preset);
			this.keepLab();
			this.keepSlotFromLab();
			shaderApply();
			this.refresh();
		},

		saveAs(button) {
			const asked = window.prompt("Preset name");
			if (asked === null || asked.trim() === "") return;
			const name = asked.trim();
			const compact = shaderCompactConfig(Draw.shaderLab, false);
			Draw.shaderPresetsBrowser[name] = compact;
			try { localStorage.setItem(SHADER_PRESETS_KEY, JSON.stringify(Draw.shaderPresetsBrowser)); } catch (e) { /* nothing kept */ }
			this.fillPresets();
			this.presetSelect.value = SHADER_PRESET_BROWSER_PREFIX + name;
			this.refresh();
			this.toClipboard(JSON.stringify(name) + ": " + JSON.stringify(compact, null, "\t"), button, "Save as");
		},

		// Overwrites the selected browser preset with the lab's current settings.
		savePreset() {
			const v = this.presetSelect.value;
			if (!v.startsWith(SHADER_PRESET_BROWSER_PREFIX)) return;
			const name = v.slice(SHADER_PRESET_BROWSER_PREFIX.length);
			Draw.shaderPresetsBrowser[name] = shaderCompactConfig(Draw.shaderLab, false);
			try { localStorage.setItem(SHADER_PRESETS_KEY, JSON.stringify(Draw.shaderPresetsBrowser)); } catch (e) { /* nothing kept */ }
		},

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

		copy(button) {
			const compact = shaderCompactConfig(Draw.shaderLab, false);
			this.toClipboard(JSON.stringify(compact, null, "\t"), button, "Copy");
		},

		copyRoom(button) {
			const compact = shaderCompactConfig(Draw.shaderLab, true);
			const keys = Object.keys(compact);
			const payload = keys.length === 1 && keys[0] === "shaders" ? compact.shaders : compact;
			this.toClipboard('"shaders": ' + JSON.stringify(payload), button, "Copy room");
		},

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

		fillAddTypes() {
			if (!this.addSelect) return;
			const cur = this.addSelect.value;
			this.addSelect.textContent = "";
			for (const type of SHADER_TYPE_ORDER) {
				const def = SHADER_TYPES[type];
				// kinds that only work on a layer are left out while the final picture is picked
				if (def.usesLayer === true && Draw.shaderLabTarget === SHADER_TARGET_FINAL) continue;
				const o = document.createElement("option");
				o.value = type;
				o.textContent = def.label || type;
				this.addSelect.appendChild(o);
			}
			if (cur && SHADER_TYPES[cur] !== undefined) this.addSelect.value = cur;
		},

		keepCollapsed() {
			try { localStorage.setItem(SHADER_COLLAPSED_KEY, JSON.stringify(this.collapsed)); } catch (e) { /* nothing kept */ }
		},

		collapse(name, solo) {
			if (solo) {
				for (const entry of Draw.shaderLab.shaders) this.collapsed["shader:" + entry.id] = true;
				let parentGroup = null;
				for (const sec of this.sections) {
					this.collapsed[sec.name] = true;
					if (sec.name === name) parentGroup = sec.group;
				}
				if (parentGroup !== null) this.collapsed[parentGroup] = false;
				this.collapsed[name] = false;
			} else {
				this.collapsed[name] = !this.collapsed[name];
			}
			this.keepCollapsed();
			this.showSections();
			this.refreshStack();
		},

		// Signature of the active shader list structure so DOM cards only rebuild when the list changes.
		computeStackSig() {
			return Draw.shaderLab.shaders.map((s) => s.id + ":" + s.type).join("|");
		},

		// Builds one control row for a shader instance or top-level setting.
		makeControlRow(row, onChange, onReset) {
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
				input.addEventListener("input", () => onChange(parseFloat(input.value)));
				input.addEventListener("dblclick", (e) => {
					e.preventDefault();
					e.stopPropagation();
					onReset();
				});
				// the wheel over the slider bar moves it by one step, up adding and down taking away,
				// and does not scroll the lab
				input.addEventListener("wheel", (e) => {
					e.preventDefault();
					e.stopPropagation();
					const dir = -Math.sign(e.deltaY !== 0 ? e.deltaY : e.deltaX);
					if (dir === 0) return;
					const step = row.step;
					const min = row.min;
					const max = row.max;
					const cur = parseFloat(input.value);
					// land on the slider's own steps, counted from its minimum
					const stepsFromMin = Math.round((cur - min) / step) + dir;
					let next = min + stepsFromMin * step;
					next = Math.min(max, Math.max(min, next));
					next = parseFloat(shaderDisplayValue(next, step));
					if (next === cur) return;
					input.value = String(next);
					onChange(next);
				}, { passive: false });
			} else if (row.kind === "tick") {
				input.type = "checkbox";
				input.addEventListener("change", () => onChange(input.checked));
			} else {
				input.type = "color";
				input.addEventListener("input", () => onChange(input.value));
			}
			line.appendChild(label);
			line.appendChild(input);
			line.appendChild(value);
			return { line: line, input: input, value: value, row: row };
		},

		// Starts an inline rename of a shader instance title.
		startRename(entry, titleSpan) {
			if (this.renaming) return;
			this.renaming = true;
			const inp = document.createElement("input");
			inp.type = "text";
			inp.className = "rename-input";
			inp.value = entry.id;
			titleSpan.style.display = "none";
			titleSpan.parentNode.insertBefore(inp, titleSpan.nextSibling);
			inp.focus();
			inp.select();
			let finished = false;
			const finish = (commit) => {
				if (finished) return;
				finished = true;
				this.renaming = false;
				const next = inp.value;
				if (inp.parentNode) inp.parentNode.removeChild(inp);
				titleSpan.style.display = "";
				if (commit) this.renameShader(entry.id, next);
			};
			inp.addEventListener("keydown", (e) => {
				e.stopPropagation();
				if (e.key === "Enter") { e.preventDefault(); finish(true); }
				else if (e.key === "Escape") { e.preventDefault(); finish(false); }
			});
			inp.addEventListener("mousedown", (e) => e.stopPropagation());
			inp.addEventListener("click", (e) => e.stopPropagation());
			inp.addEventListener("blur", () => finish(true));
		},

		// Mouse-down drag on a shader card header to reorder the shader list live.
		attachHeaderDrag(cardEl, headEl, entry) {
			headEl.addEventListener("mousedown", (e) => {
				if (e.button !== 0 || this.renaming) return;
				const tag = e.target.tagName;
				if (tag === "INPUT" || tag === "BUTTON") return;
				const startY = e.clientY;
				let dragging = false;
				let moved = false;

				const onMove = (ev) => {
					if (!dragging) {
						if (Math.abs(ev.clientY - startY) < SHADER_DRAG_THRESHOLD_PX) return;
						dragging = true;
						this.stopLabFade();
						cardEl.classList.add("dragging");
					}
					const list = Draw.shaderLab.shaders;
					const curIdx = list.indexOf(entry);
					if (curIdx < 0) return;
					const children = Array.from(this.stackEl.children);
					let targetIdx = curIdx;
					for (let i = 0; i < children.length; i++) {
						if (i === curIdx) continue;
						const rect = children[i].getBoundingClientRect();
						const mid = rect.top + rect.height * 0.5;
						if (i < curIdx && ev.clientY < mid) { targetIdx = i; break; }
						if (i > curIdx && ev.clientY > mid) targetIdx = i;
					}
					if (targetIdx !== curIdx) {
						list.splice(curIdx, 1);
						list.splice(targetIdx, 0, entry);
						const refNode = this.stackEl.children[targetIdx > curIdx ? targetIdx + 1 : targetIdx] || null;
						this.stackEl.insertBefore(cardEl, refNode);
						// keep stackCards array in sync with DOM order
						const cardRec = this.stackCards.splice(curIdx, 1)[0];
						this.stackCards.splice(targetIdx, 0, cardRec);
						this.stackSig = this.computeStackSig();
						moved = true;
						shaderApply();
					}
				};

				const onUp = () => {
					window.removeEventListener("mousemove", onMove);
					window.removeEventListener("mouseup", onUp);
					if (dragging) {
						cardEl.classList.remove("dragging");
						if (moved) {
							this.keepLab();
							this.keepSlotFromLab();
						}
						// suppress the click that follows a drag so the section does not toggle
						const swallow = (ce) => { ce.stopPropagation(); ce.preventDefault(); };
						headEl.addEventListener("click", swallow, { capture: true, once: true });
						setTimeout(() => headEl.removeEventListener("click", swallow, true), 0);
					}
				};

				window.addEventListener("mousemove", onMove);
				window.addEventListener("mouseup", onUp);
			});
		},

		rebuildStack() {
			this.stackEl.textContent = "";
			this.stackCards = [];
			this.stackSig = this.computeStackSig();

			for (const entry of Draw.shaderLab.shaders) {
				const def = SHADER_TYPES[entry.type];
				if (def === undefined) continue;
				const cardEl = document.createElement("div");
				cardEl.className = "shader-card";

				const headEl = document.createElement("div");
				headEl.className = "heading shader-head";
				const arrow = document.createElement("span");
				arrow.className = "shader-arrow collapse-arrow";
				const titleSpan = document.createElement("span");
				titleSpan.className = "shader-title";
				titleSpan.textContent = entry.id;
				titleSpan.title = "Double-click to rename; drag to reorder";
				titleSpan.addEventListener("dblclick", (e) => {
					e.stopPropagation();
					e.preventDefault();
					this.startRename(entry, titleSpan);
				});

				const tick = document.createElement("input");
				tick.type = "checkbox";
				tick.className = "headtick";
				tick.addEventListener("click", (e) => e.stopPropagation());
				tick.addEventListener("change", () => this.changeShaderField(entry.id, "on", tick.checked));

				const stackTick = document.createElement("input");
				stackTick.type = "checkbox";
				stackTick.className = "headtick";
				stackTick.title = "stack: run on everything drawn up to this layer";
				stackTick.addEventListener("click", (e) => e.stopPropagation());
				stackTick.addEventListener("change", () => this.changeShaderField(entry.id, "stack", stackTick.checked));
				const stackLabel = document.createElement("span");
				stackLabel.className = "stacklabel";
				stackLabel.textContent = "stack";

				const delBtn = document.createElement("button");
				delBtn.className = "delbtn";
				delBtn.textContent = "x";
				delBtn.title = "Remove shader";
				delBtn.addEventListener("click", (e) => {
					e.stopPropagation();
					this.removeShader(entry.id);
				});

				const headLeft = document.createElement("span");
				headLeft.className = "head-left";
				headLeft.appendChild(arrow);
				headLeft.appendChild(titleSpan);
				headLeft.appendChild(tick);
				headLeft.appendChild(stackLabel);
				headLeft.appendChild(stackTick);

				headEl.appendChild(headLeft);
				headEl.appendChild(delBtn);
				headEl.addEventListener("click", (e) => this.collapse("shader:" + entry.id, e.shiftKey));
				this.attachHeaderDrag(cardEl, headEl, entry);
				cardEl.appendChild(headEl);

				const bodyEl = document.createElement("div");
				bodyEl.className = "shader-body";

				const ctrls = {};
				const subs = [];
				const addRows = (rows, container) => {
					for (const row of rows) {
						if (row.kind === "buttons") {
							const line = document.createElement("div");
							line.className = "line buttonline";
							const label = document.createElement("span");
							label.textContent = row.label;
							const grp = document.createElement("span");
							for (const b of row.buttons) {
								const btn = document.createElement("button");
								btn.textContent = b.label;
								btn.addEventListener("click", () => this.patchShader(entry.id, b.values));
								grp.appendChild(btn);
							}
							line.appendChild(label);
							line.appendChild(grp);
							container.appendChild(line);
							continue;
						}
						// several checkboxes side by side on one line, each with its own short label
						if (row.kind === "ticks") {
							const line = document.createElement("div");
							line.className = "line tickline";
							for (const t of row.ticks) {
								const label = document.createElement("span");
								label.textContent = t.label;
								const input = document.createElement("input");
								input.type = "checkbox";
								input.addEventListener("change", () => this.changeShaderField(entry.id, t.key, input.checked));
								line.appendChild(label);
								line.appendChild(input);
								ctrls[t.key] = { line: line, input: input, value: null, row: { kind: "tick", key: t.key } };
							}
							container.appendChild(line);
							continue;
						}
						if (row.kind === "sub") {
							const subHead = document.createElement("div");
							subHead.className = "sub-heading";
							const subArrow = document.createElement("span");
							subArrow.className = "collapse-arrow";
							subHead.appendChild(subArrow);
							subHead.appendChild(document.createTextNode(row.label));
							subHead.addEventListener("click", () => {
								const cur = Draw.shaderLab.shaders.find((s) => s.id === entry.id);
								if (cur) this.changeShaderField(entry.id, row.key, !cur.params[row.key]);
							});
							container.appendChild(subHead);
							const subBody = document.createElement("div");
							subBody.className = "sub-body";
							addRows(row.rows, subBody);
							container.appendChild(subBody);
							subs.push({ key: row.key, label: row.label, arrow: subArrow, body: subBody });
							continue;
						}
						const ctrl = this.makeControlRow(
							row,
							(val) => this.changeShaderField(entry.id, row.key, val),
							() => this.changeShaderField(entry.id, row.key, def.defaults[row.key])
						);
						container.appendChild(ctrl.line);
						ctrls[row.key] = ctrl;
					}
				};
				addRows(def.rows, bodyEl);
				// universal wet/dry mix slider
				const mixRow = { key: "mix", label: "dry/wet", kind: "slider", min: 0, max: 100, step: 1 };
				const mixCtrl = this.makeControlRow(
					mixRow,
					(val) => this.changeShaderField(entry.id, "mix", val),
					() => this.changeShaderField(entry.id, "mix", SHADER_DEFAULT_MIX)
				);
				bodyEl.appendChild(mixCtrl.line);

				cardEl.appendChild(bodyEl);
				this.stackEl.appendChild(cardEl);
				this.stackCards.push({
					id: entry.id,
					type: entry.type,
					arrow: arrow,
					tick: tick,
					stackTick: stackTick,
					stackLabel: stackLabel,
					body: bodyEl,
					mixCtrl: mixCtrl,
					ctrls: ctrls,
					subs: subs
				});
			}
		},

		refreshStack() {
			if (!this.stackEl) return;
			const sig = this.computeStackSig();
			if (sig !== this.stackSig) this.rebuildStack();
			const list = Draw.shaderLab.shaders;
			for (let i = 0; i < this.stackCards.length && i < list.length; i++) {
				const card = this.stackCards[i];
				const entry = list[i];
				const shut = !!this.collapsed["shader:" + entry.id];
				card.arrow.textContent = shut ? ">  " : "v  ";
				card.tick.checked = entry.on;
				// the final picture and kinds that always work on what is drawn up to their layer keep
				// the stack tick checked and locked
				const locked = Draw.shaderLabTarget === SHADER_TARGET_FINAL || SHADER_TYPES[entry.type].usesLayer === true;
				card.stackTick.checked = locked || entry.stack === true;
				card.stackTick.disabled = locked;
				card.stackLabel.style.color = locked ? SHADER_POPUP_EMPTY_COLOR : "";
				card.body.style.display = shut ? "none" : "block";
				card.mixCtrl.input.value = entry.mix;
				card.mixCtrl.value.textContent = shaderDisplayValue(entry.mix, 1);
				for (const sub of card.subs) {
					const active = !!entry.params[sub.key];
					sub.arrow.textContent = active ? "v  " : ">  ";
					sub.body.style.display = active ? "block" : "none";
				}
				for (const key of Object.keys(card.ctrls)) {
					const c = card.ctrls[key];
					const v = entry.params[key];
					if (c.row.kind === "tick") c.input.checked = v;
					else c.input.value = v;
					if (c.row.kind === "slider") c.value.textContent = (c.row.offAtMax !== undefined && v >= c.row.max) ? c.row.offAtMax : shaderDisplayValue(v, c.row.step);
					if (c.row.when !== undefined) {
						c.line.style.display = entry.params[c.row.when] ? "grid" : "none";
					}
				}
			}
		},

		refresh() {
			this.refreshTargets();
			this.refreshLink();
			this.overrideInput.checked = Draw.shaderOverride;
			this.screenInput.checked = Draw.shaderLab.screen_on;
			this.deleteButton.disabled = !this.presetSelect.value.startsWith(SHADER_PRESET_BROWSER_PREFIX);
			if (this.saveButton) this.saveButton.disabled = this.deleteButton.disabled;
			this.fillAddTypes();
			this.refreshStack();
			for (const row of SHADER_OBJECT_ROWS) {
				if (row.heading !== undefined) continue;
				const c = this.controls[row.key];
				const v = Draw.shaderLab[row.key];
				if (row.kind === "tick") c.input.checked = v;
				else c.input.value = v;
				if (row.kind === "slider") c.value.textContent = shaderDisplayValue(v, row.step);
			}
			this.refreshSlots();
			this.showSections();
		},

		showSections() {
			for (const sec of this.sections) {
				const shut = !!this.collapsed[sec.name];
				const inShutGroup = sec.group !== null && !!this.collapsed[sec.group];
				sec.heading.style.display = inShutGroup ? "none" : "";
				sec.arrow.textContent = shut ? ">  " : "v  ";
				for (const item of sec.rows) {
					const shown = !shut && !inShutGroup;
					item.el.style.display = shown ? "grid" : "none";
				}
			}
		},

		build() {
			const style = document.createElement("style");
			style.textContent = '@font-face { font-family: "' + SHADER_POPUP_FONT_NAME + '"; src: url("' + SHADER_POPUP_FONT_FILE + '"); }\n'
				+ "#shader_popup { position: fixed; display: none; top: 12px; right: 12px; z-index: 10; box-sizing: border-box;"
				+ " min-width: 310px; max-height: calc(100vh - 24px); overflow: auto; padding: 8px 10px 10px;"
				+ " background: " + SHADER_POPUP_BACK_COLOR + "; color: " + SHADER_POPUP_TEXT_COLOR + ";"
				+ " border: 3px solid " + SHADER_POPUP_EDGE_COLOR + "; box-shadow: 0 0 0 3px " + SHADER_POPUP_SHADOW_COLOR + ", 6px 6px 0 3px " + SHADER_POPUP_SHADOW_COLOR + ";"
				+ ' font-family: "' + SHADER_POPUP_FONT_NAME + '", monospace; font-size: ' + SHADER_POPUP_FONT_PX + "px; line-height: 18px;"
				+ " -webkit-font-smoothing: none; -moz-osx-font-smoothing: grayscale; text-rendering: optimizeSpeed; cursor: default; -webkit-user-select: none; user-select: none; }\n"
				+ "#shader_popup .title { position: relative; text-align: center; color: " + SHADER_POPUP_HEADING_COLOR + "; letter-spacing: 2px; margin-bottom: 4px; }\n"
				+ "#shader_popup .title .link { position: absolute; right: 0; top: 0; letter-spacing: 0; font-size: " + (SHADER_POPUP_FONT_PX - 2) + "px; }\n"
				+ "#shader_popup.minimized > :not(.title) { display: none !important; }\n"
				+ "#shader_popup .heading { color: " + SHADER_POPUP_HEADING_COLOR + "; margin-top: 6px; border-bottom: 2px dashed " + SHADER_POPUP_SHADOW_COLOR + "; cursor: pointer; }\n"
				+ "#shader_popup .shader-head { display: flex; align-items: center; justify-content: space-between; }\n"
				+ "#shader_popup .head-left { display: inline-flex; align-items: center; }\n"
				+ "#shader_popup .collapse-arrow { color: " + SHADER_POPUP_ARROW_COLOR + "; white-space: pre; }\n"
				+ "#shader_popup .shader-card.dragging { background: " + SHADER_POPUP_DRAG_BACK_COLOR + "; outline: 2px solid " + SHADER_POPUP_HEADING_COLOR + "; }\n"
				+ "#shader_popup .rename-input { font: inherit; width: 120px; color: " + SHADER_POPUP_HEADING_COLOR + "; background: " + SHADER_POPUP_BUTTON_BACK_COLOR + "; border: 1px solid " + SHADER_POPUP_EDGE_COLOR + "; padding: 0 3px; }\n"
				+ "#shader_popup .delbtn { padding: 0 5px; line-height: 14px; font-size: 14px; margin-left: 6px; }\n"
				+ "#shader_popup .sub-heading { color: " + SHADER_POPUP_EDGE_COLOR + "; margin-top: 4px; cursor: pointer; padding-left: 4px; }\n"
				+ "#shader_popup .sub-body { padding-left: 6px; border-left: 2px solid " + SHADER_POPUP_SHADOW_COLOR + "; margin-bottom: 2px; }\n"
				+ "#shader_popup .headtick { margin: 0 0 0 6px; vertical-align: middle; }\n"
				+ "#shader_popup .stacklabel { margin-left: 8px; }\n"
				+ "#shader_popup .line { display: grid; grid-template-columns: 120px 130px 44px; align-items: center; column-gap: 6px; }\n"
				+ "#shader_popup .addline { margin-top: 6px; }\n"
				+ "#shader_popup .value { color: " + SHADER_POPUP_VALUE_COLOR + "; text-align: right; }\n"
				+ "#shader_popup input[type=range] { width: 130px; margin: 0; accent-color: " + SHADER_POPUP_EDGE_COLOR + "; }\n"
				+ "#shader_popup input[type=checkbox] { accent-color: " + SHADER_POPUP_EDGE_COLOR + "; justify-self: start; }\n"
				+ "#shader_popup input[type=color] { width: 40px; height: 18px; padding: 0; border: 2px solid " + SHADER_POPUP_EDGE_COLOR + ";"
				+ " background: " + SHADER_POPUP_BACK_COLOR + "; }\n"
				+ "#shader_popup .line button { padding: 0 4px; }\n"
				+ "#shader_popup .buttonline { grid-template-columns: 120px auto; }\n"
				+ "#shader_popup .tickline { display: flex; }\n"
				+ "#shader_popup .tickline input { margin: 0 18px 0 6px; }\n"
				+ "#shader_popup .buttonline button { margin-right: 3px; }\n"
				+ "#shader_popup .slotrow { display: flex; align-items: center; column-gap: 4px; }\n"
				+ "#shader_popup .slotlabel { display: inline-flex; align-items: center; column-gap: 2px; cursor: pointer; color: " + SHADER_POPUP_SLOT_EMPTY_COLOR + "; }\n"
				+ "#shader_popup .slotlabel.filled { color: " + SHADER_POPUP_EDGE_COLOR + "; }\n"
				+ "#shader_popup input[type=radio] { margin: 0; accent-color: " + SHADER_POPUP_EDGE_COLOR + "; }\n"
				+ "#shader_popup input[type=number] { width: 56px; font: inherit; color: " + SHADER_POPUP_VALUE_COLOR + "; background: " + SHADER_POPUP_BUTTON_BACK_COLOR + "; border: 2px solid " + SHADER_POPUP_EDGE_COLOR + "; padding: 0 3px; }\n"
				+ "#shader_popup select { font: inherit; color: " + SHADER_POPUP_TEXT_COLOR + "; background: " + SHADER_POPUP_BUTTON_BACK_COLOR + ";"
				+ " border: 2px solid " + SHADER_POPUP_EDGE_COLOR + "; width: 130px; }\n"
				+ "#shader_popup .buttons { display: flex; justify-content: flex-start; margin-top: 10px; column-gap: 4px; }\n"
				+ "#shader_popup button { font: inherit; color: " + SHADER_POPUP_TEXT_COLOR + "; background: " + SHADER_POPUP_BUTTON_BACK_COLOR + ";"
				+ " border: 2px solid " + SHADER_POPUP_EDGE_COLOR + "; padding: 0 5px; cursor: pointer; }\n"
				+ "#shader_popup button:hover { color: " + SHADER_POPUP_BACK_COLOR + "; background: " + SHADER_POPUP_EDGE_COLOR + "; }\n"
				+ "#shader_popup button:disabled { color: " + SHADER_POPUP_SHADOW_COLOR + "; border-color: " + SHADER_POPUP_SHADOW_COLOR + ";"
				+ " background: " + SHADER_POPUP_BUTTON_BACK_COLOR + "; cursor: default; }\n";
			document.head.appendChild(style);

			const el = document.createElement("div");
			el.id = "shader_popup";
			el.addEventListener("dragstart", (e) => e.preventDefault());
			// a right click in the lab must not reach the page, where it opens the room picker
			el.addEventListener("contextmenu", (e) => {
				e.preventDefault();
				e.stopPropagation();
			});
			const title = document.createElement("div");
			title.className = "title";
			title.textContent = SHADER_POPUP_TITLE;
			const link = document.createElement("span");
			link.className = "link";
			title.appendChild(link);
			this.linkEl = link;
			el.appendChild(title);

			// which shaders the lab edits: the final ones or one layer's
			const targetLine = document.createElement("div");
			targetLine.className = "line";
			const targetLabel = document.createElement("span");
			targetLabel.textContent = "target";
			const targetSel = document.createElement("select");
			targetSel.addEventListener("change", () => this.pickTarget(targetSel.value));
			targetLine.appendChild(targetLabel);
			targetLine.appendChild(targetSel);
			el.appendChild(targetLine);
			this.targetSelect = targetSel;

			// override room switch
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

			// preset picker and delete button
			const presetLine = document.createElement("div");
			presetLine.className = "line";
			const presetLabel = document.createElement("span");
			presetLabel.textContent = "preset";
			const sel = document.createElement("select");
			sel.addEventListener("change", () => this.pickPreset());
			const del = document.createElement("button");
			del.textContent = "Del";
			del.addEventListener("click", () => this.deletePreset());
			presetLine.appendChild(presetLabel);
			presetLine.appendChild(sel);
			presetLine.appendChild(del);
			el.appendChild(presetLine);
			this.presetSelect = sel;
			this.deleteButton = del;
			this.fillPresets();

			// the current slot and five fade slots, Paste button, and fade updates
			this.loadSlots();
			const slotLine = document.createElement("div");
			slotLine.className = "line";
			const slotTitle = document.createElement("span");
			slotTitle.textContent = "patch slots";
			const slotGroup = document.createElement("span");
			slotGroup.className = "slotrow";
			this.slotRadios = [];
			this.slotLabels = [];
			for (let i = -1; i < SHADER_SLOT_COUNT; i++) {
				const index = i;
				const lbl = document.createElement("label");
				lbl.className = "slotlabel";
				const radio = document.createElement("input");
				radio.type = "radio";
				radio.name = "shader_fade_slot";
				radio.value = String(index);
				// clicks are handled on release, on the radio and on the text alike. The click's default
				// is stopped, so the browser neither passes a click on the text on to the radio, which
				// would handle the slot twice, nor switches the radio on its own ahead of a shift click
				lbl.addEventListener("click", (e) => {
					e.preventDefault();
					this.clickSlot(index, e.shiftKey);
				});
				lbl.addEventListener("contextmenu", (e) => {
					e.preventDefault();
					this.clearSlot(index);
				});
				lbl.appendChild(radio);
				lbl.appendChild(document.createTextNode(index === SHADER_SLOT_CURRENT ? "C" : String(index + 1)));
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

			// master screen effects toggle
			const screenLine = document.createElement("div");
			screenLine.className = "line";
			const screenLabel = document.createElement("span");
			screenLabel.textContent = "Enabled";
			const screenInput = document.createElement("input");
			screenInput.type = "checkbox";
			screenInput.addEventListener("change", () => this.changeTop("screen_on", screenInput.checked));
			screenLine.appendChild(screenLabel);
			screenLine.appendChild(screenInput);
			el.appendChild(screenLine);
			this.screenInput = screenInput;

			// add-shader picker
			const addLine = document.createElement("div");
			addLine.className = "line addline";
			const addLabel = document.createElement("span");
			addLabel.textContent = "add shader";
			const addSel = document.createElement("select");
			const addBtn = document.createElement("button");
			addBtn.textContent = "+ Add";
			addBtn.addEventListener("click", () => this.addShader());
			addLine.appendChild(addLabel);
			addLine.appendChild(addSel);
			addLine.appendChild(addBtn);
			el.appendChild(addLine);
			this.addSelect = addSel;
			this.fillAddTypes();

			let keptCollapsed = null;
			try { keptCollapsed = JSON.parse(localStorage.getItem(SHADER_COLLAPSED_KEY)); } catch (e) { /* nothing kept */ }
			this.collapsed = keptCollapsed !== null && typeof keptCollapsed === "object" ? keptCollapsed : {};

			// draggable shader stack container
			const stackEl = document.createElement("div");
			stackEl.className = "shader-stack";
			el.appendChild(stackEl);
			this.stackEl = stackEl;

			// fixed sprite-draw sections below the shader stack
			this.sections = [];
			let section = null;
			let group = null;
			for (const row of SHADER_OBJECT_ROWS) {
				if (row.heading !== undefined) {
					const h = document.createElement("div");
					h.className = "heading";
					const arrow = document.createElement("span");
					arrow.className = "collapse-arrow";
					h.appendChild(arrow);
					const name = row.heading;
					h.appendChild(document.createTextNode(name));
					if (row.group) group = name;
					section = { name: name, heading: h, arrow: arrow, rows: [], group: row.group ? null : group };
					this.sections.push(section);
					h.addEventListener("click", (e) => this.collapse(name, e.shiftKey));
					el.appendChild(h);
					continue;
				}
				const ctrl = this.makeControlRow(
					row,
					(val) => this.changeTop(row.key, val),
					() => this.changeTop(row.key, SHADER_DEFAULTS[row.key])
				);
				el.appendChild(ctrl.line);
				this.controls[row.key] = ctrl;
				if (section !== null) section.rows.push({ el: ctrl.line, row: row });
			}

			// Esc closes the lab while it is open (unless an inline rename field is active)
			window.addEventListener("keydown", (e) => {
				if (!this.open || e.key !== "Escape" || this.renaming) return;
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
			const save = document.createElement("button");
			save.textContent = "Save";
			save.title = "Update the selected browser preset";
			save.addEventListener("click", () => this.savePreset());
			this.saveButton = save;
			const saveAs = document.createElement("button");
			saveAs.textContent = "Save as";
			saveAs.addEventListener("click", () => this.saveAs(saveAs));
			buttons.appendChild(reset);
			buttons.appendChild(copy);
			buttons.appendChild(copyRoom);
			buttons.appendChild(save);
			buttons.appendChild(saveAs);
			const saveRoom = document.createElement("button");
			saveRoom.textContent = SHADER_SAVE_ROOM_TEXT;
			saveRoom.title = "Save this room's final and layer shaders to its file through the editor";
			saveRoom.addEventListener("click", () => this.saveRoom(saveRoom));
			this.saveRoomButton = saveRoom;
			buttons.appendChild(saveRoom);
			el.appendChild(buttons);
			document.body.appendChild(el);
			this.el = el;
			// last, once the panel is whole and on the page, so bringing back a lab left open can show it
			this.makeWindowControls(el, title);
		}
	};

	Draw.toggleShaderPopup = function () {
		ShaderPopup.toggle();
	};
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => ShaderPopup.restoreWindow());
	else ShaderPopup.restoreWindow();
	Draw.setShaderOverride = function (on) {
		ShaderPopup.setOverride(on);
	};
	Draw.getShaderOverride = function () {
		return Draw.shaderOverride;
	};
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

	Draw.loadShaderPresets = function (text) {
		if (text === null) return;
		const presets = game.parseHandWritten(text, SHADER_PRESETS_FILE);
		if (presets !== null && typeof presets === "object") Draw.shaderPresets = presets;
	};

	Draw.useRoomShaders = function (spec) {
		if (!DEBUG_INPUT_ON) Draw.shaderOverride = false;
		const has = typeof spec === "string" || (spec !== null && typeof spec === "object");
		if (has) {
			Draw.shaderRoomHas = true;
			Draw.shaderRoom = shaderConfigFrom(spec);
		}
		shaderApply();
	};

	// Initialise lab, override, presets and room shader state; ignore old flat-key browser storage.
	(function () {
		let kept = null;
		try { kept = JSON.parse(localStorage.getItem(SHADER_SETTINGS_KEY)); } catch (e) { /* nothing kept */ }
		Draw.shaderLab = shaderIsStoredConfig(kept) ? shaderConfigFrom(kept) : shaderDefaultConfig();
		let over = null;
		try { over = localStorage.getItem(SHADER_OVERRIDE_KEY); } catch (e) { /* nothing kept */ }
		Draw.shaderOverride = over === null ? SHADER_OVERRIDE_AT_START : over === "1";
		let browser = null;
		try { browser = JSON.parse(localStorage.getItem(SHADER_PRESETS_KEY)); } catch (e) { /* nothing kept */ }
		const cleanBrowser = {};
		if (browser !== null && typeof browser === "object" && !Array.isArray(browser)) {
			for (const name of Object.keys(browser)) {
				const p = browser[name];
				if (Array.isArray(p) || shaderIsStoredConfig(p)) cleanBrowser[name] = p;
			}
		}
		Draw.shaderPresetsBrowser = cleanBrowser;
		Draw.shaderPresets = {};
		Draw.shaderDefaults = SHADER_DEFAULTS;
		Draw.shaderRoomNone = SHADER_ROOM_NONE;
		Draw.shaderApply = shaderApply;
		Draw.shaderConfigFrom = shaderConfigFrom;
		Draw.shaderResolvePreset = shaderPresetByName;
		Draw.shaderRoom = shaderRoomNoneConfig();
		Draw.shaderRoomHas = false;
		Draw.layerShaderConfig = layerShaderConfig;
		Draw.shaderLabTarget = SHADER_TARGET_FINAL;
		// the lab's own copy of each target's shaders, by layer name, made when the lab first edits it
		Draw.shaderLabLayers = {};
		Draw.shaderLabFinal = null;
		Draw.shader = Draw.shaderFinalLive();
	})();
}

class Shaders {
	constructor() {
		this.name = SHADERS_OBJECT_NAME;
		this.fallback = {};
		this.rememberRoom = false;
	}

	hasWebgl() {
		return Draw.shaderDefaults !== undefined && Draw.shaderRoom !== undefined;
	}

	// Finds one shader instance by its id in the room's active shader list.
	getShader(id) {
		if (!this.hasWebgl() || typeof id !== "string") return null;
		return Draw.shaderRoom.shaders.find((s) => s.id === id) || null;
	}

	pass(id) {
		return this.getShader(id);
	}

	// Reads either a top-level setting (1 argument) or a parameter on one named shader (2 arguments).
	get(idOrKey, param) {
		if (!this.hasWebgl()) return param === undefined ? this.fallback[idOrKey] : undefined;
		if (param === undefined) {
			if (idOrKey !== "shaders" && Draw.shaderDefaults[idOrKey] !== undefined) return Draw.shaderRoom[idOrKey];
			return this.getShader(idOrKey);
		}
		const entry = this.getShader(idOrKey);
		if (entry === null) return undefined;
		if (param === "on" || param === "mix") return entry[param];
		return entry.params[param];
	}

	// Changes either a top-level setting (2 arguments) or one parameter on a named shader (3 arguments).
	set(idOrKey, paramOrVal, value) {
		if (!this.hasWebgl()) {
			if (value === undefined) this.fallback[idOrKey] = paramOrVal;
			return;
		}
		if (value === undefined) {
			if (idOrKey === "shaders" || Draw.shaderDefaults[idOrKey] === undefined) return;
			if (typeof paramOrVal !== typeof Draw.shaderDefaults[idOrKey]) return;
			Draw.shaderRoom[idOrKey] = paramOrVal;
			Draw.shaderRoomHas = true;
			Draw.shaderApply();
			return;
		}
		const entry = this.getShader(idOrKey);
		if (entry === null) return;
		if (paramOrVal === "on" && typeof value === "boolean") {
			entry.on = value;
		} else if (paramOrVal === "mix" && typeof value === "number" && isFinite(value)) {
			entry.mix = Math.max(0, Math.min(100, value));
		} else {
			const def = SHADER_TYPES[entry.type];
			if (def === undefined || def.defaults[paramOrVal] === undefined) return;
			if (typeof value !== typeof def.defaults[paramOrVal]) return;
			entry.params[paramOrVal] = value;
		}
		Draw.shaderRoomHas = true;
		Draw.shaderApply();
	}

	setOn(id, on) {
		this.set(id, "on", !!on);
	}

	// Adds a shader instance to the room's shader list and returns its id.
	add(type, opts) {
		if (!this.hasWebgl() || SHADER_TYPES[type] === undefined) return null;
		const used = new Set(Draw.shaderRoom.shaders.map((s) => s.id));
		const raw = Object.assign({ type: type }, opts && typeof opts === "object" ? opts : {});
		const entry = shaderNormalizeEntry(raw, used);
		if (entry === null) return null;
		const list = Draw.shaderRoom.shaders;
		if (opts && typeof opts.before === "string") {
			const idx = list.findIndex((s) => s.id === opts.before);
			if (idx >= 0) list.splice(idx, 0, entry);
			else list.push(entry);
		} else if (opts && typeof opts.index === "number" && isFinite(opts.index)) {
			const idx = Math.max(0, Math.min(list.length, Math.floor(opts.index)));
			list.splice(idx, 0, entry);
		} else {
			list.push(entry);
		}
		Draw.shaderRoom.screen_on = true;
		Draw.shaderRoomHas = true;
		Draw.shaderApply();
		return entry.id;
	}

	remove(id) {
		if (!this.hasWebgl() || typeof id !== "string") return false;
		const list = Draw.shaderRoom.shaders;
		const idx = list.findIndex((s) => s.id === id);
		if (idx < 0) return false;
		list.splice(idx, 1);
		Draw.shaderRoomHas = true;
		Draw.shaderApply();
		return true;
	}

	// Moves a shader instance to a numeric index or before another shader's id.
	move(id, target) {
		if (!this.hasWebgl() || typeof id !== "string") return false;
		const list = Draw.shaderRoom.shaders;
		const from = list.findIndex((s) => s.id === id);
		if (from < 0) return false;
		const entry = list.splice(from, 1)[0];
		let to = list.length;
		if (typeof target === "string") {
			const idx = list.findIndex((s) => s.id === target);
			if (idx >= 0) to = idx;
		} else if (typeof target === "number" && isFinite(target)) {
			to = Math.max(0, Math.min(list.length, Math.floor(target)));
		}
		list.splice(to, 0, entry);
		Draw.shaderRoomHas = true;
		Draw.shaderApply();
		return true;
	}

	apply(spec) {
		if (typeof spec === "string") {
			this.preset(spec);
			return;
		}
		if (spec === null || typeof spec !== "object") return;
		if (!this.hasWebgl()) {
			Object.assign(this.fallback, spec);
			return;
		}
		Draw.shaderRoom = shaderConfigFrom(spec);
		Draw.shaderRoomHas = true;
		Draw.shaderApply();
	}

	resolvePreset(name) {
		if (!this.hasWebgl() || typeof name !== "string") return null;
		if (Draw.shaderResolvePreset !== undefined) return Draw.shaderResolvePreset(name);
		if (Draw.shaderPresets && Draw.shaderPresets[name] !== undefined) return Draw.shaderPresets[name];
		if (Draw.shaderPresetsBrowser && Draw.shaderPresetsBrowser[name] !== undefined) return Draw.shaderPresetsBrowser[name];
		return null;
	}

	preset(name) {
		if (!this.hasWebgl()) return false;
		const p = this.resolvePreset(name);
		if (p === null) {
			console.log("shaders: preset not found: " + name);
			return false;
		}
		Draw.shaderRoom = shaderConfigFrom(p);
		Draw.shaderRoomHas = true;
		Draw.shaderApply();
		return true;
	}

	// Turns a preset name, a full shader list/config, or an id-keyed patch object into a full goal config.
	resolveGoal(current, target) {
		if (!this.hasWebgl()) return null;
		if (typeof target === "string") {
			const p = this.resolvePreset(target);
			if (p === null) {
				console.log("shaders: preset not found: " + target);
				return null;
			}
			return shaderConfigFrom(p);
		}
		if (Array.isArray(target)) {
			const goal = shaderCloneConfig(current);
			goal.screen_on = true;
			const used = new Set();
			goal.shaders = [];
			for (const item of target) {
				const entry = shaderNormalizeEntry(item, used);
				if (entry !== null) goal.shaders.push(entry);
			}
			return goal;
		}
		if (target === null || typeof target !== "object") return null;
		if (typeof target.preset === "string" || Array.isArray(target.shaders)) {
			return shaderConfigFrom(target);
		}
		// id-keyed patch over the current list: touches only the named shaders and top-level keys
		const goal = shaderCloneConfig(current);
		let changed = false;
		for (const key of Object.keys(target)) {
			const val = target[key];
			if (key !== "shaders" && Draw.shaderDefaults[key] !== undefined) {
				if (typeof val === typeof Draw.shaderDefaults[key]) {
					goal[key] = val;
					changed = true;
				}
				continue;
			}
			if (val === null || typeof val !== "object") continue;
			let entry = goal.shaders.find((s) => s.id === key);
			if (!entry && typeof val.type === "string" && SHADER_TYPES[val.type] !== undefined) {
				const used = new Set(goal.shaders.map((s) => s.id));
				entry = shaderNormalizeEntry(Object.assign({ id: key }, val), used);
				if (entry !== null) {
					goal.shaders.push(entry);
					changed = true;
				}
				continue;
			}
			if (!entry) continue;
			const def = SHADER_TYPES[entry.type];
			if (typeof val.on === "boolean") { entry.on = val.on; changed = true; }
			if (typeof val.mix === "number" && isFinite(val.mix)) {
				entry.mix = Math.max(0, Math.min(100, val.mix));
				changed = true;
			}
			const srcParams = val.params && typeof val.params === "object" ? val.params : val;
			if (def !== undefined) {
				for (const pk of Object.keys(def.defaults)) {
					if (typeof srcParams[pk] === typeof def.defaults[pk]) {
						entry.params[pk] = srcParams[pk];
						changed = true;
					}
				}
			}
		}
		return changed ? goal : null;
	}

	// Fades the room's shader list toward a preset name, a shader list, a full config, or an id-keyed patch.
	fade(target, time, ease, onDone) {
		if (!this.hasWebgl()) {
			if (typeof onDone === "function") onDone();
			return null;
		}
		const goal = this.resolveGoal(Draw.shaderRoom, target);
		if (goal === null) {
			if (typeof onDone === "function") onDone();
			return null;
		}
		return this.startFader(SHADER_TARGET_ROOM, goal, time, ease, onDone);
	}

	fadeTo(target, time, ease, onDone) {
		return this.fade(target, time, ease, onDone);
	}

	// Convenience wrapper to fade one named shader in the room's current list.
	fadeShader(id, changes, time, ease, onDone) {
		if (typeof id !== "string" || !changes || typeof changes !== "object") {
			if (typeof onDone === "function") onDone();
			return null;
		}
		const patch = {};
		patch[id] = changes;
		return this.fade(patch, time, ease, onDone);
	}

	// Fades the shader lab's own set toward a stored slot or target setup.
	fadeLab(target, time, ease, onDone) {
		if (!this.hasWebgl()) {
			if (typeof onDone === "function") onDone();
			return null;
		}
		const goal = this.resolveGoal(Draw.shaderLab, target);
		if (goal === null) {
			if (typeof onDone === "function") onDone();
			return null;
		}
		return this.startFader(SHADER_TARGET_LAB, goal, time, ease, onDone);
	}

	startFader(targetMode, goal, time, ease, onDone) {
		const faderCls = objectType("oShaderFader");
		if (faderCls === undefined) {
			if (targetMode === SHADER_TARGET_LAB) {
				Draw.shaderLab = shaderCloneConfig(goal);
				if (typeof ShaderPopup !== "undefined") ShaderPopup.keepLab();
				Draw.shaderApply();
			} else {
				Draw.shaderRoom = shaderCloneConfig(goal);
				Draw.shaderRoomHas = true;
				Draw.shaderApply();
			}
			if (typeof onDone === "function") onDone();
			return null;
		}
		for (const inst of game.instances.slice()) {
			if (inst.destroyed || !(inst instanceof faderCls)) continue;
			if (inst.targetMode === targetMode) inst.cancel();
		}
		const lyr = game.etcLayer !== null ? game.etcLayer : undefined;
		return game.createObject(faderCls, {
			targetMode: targetMode,
			goal: goal,
			time: typeof time === "number" ? time : 0,
			ease: ease !== undefined ? ease : EASE_DEFAULT,
			onDone: typeof onDone === "function" ? onDone : null
		}, lyr);
	}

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

	stopLabFades() {
		const faderCls = objectType("oShaderFader");
		if (faderCls === undefined) return;
		for (const inst of game.instances.slice()) {
			if (inst.destroyed || !(inst instanceof faderCls)) continue;
			if (inst.targetMode === SHADER_TARGET_LAB) inst.cancel();
		}
	}

	remember(on) {
		const flag = on === undefined ? true : !!on;
		this.rememberRoom = flag;
		if (game.curroom === null) return;
		if (flag) this.captureCurrentRoom();
		else WorldState.clearRoomShader(game.curroom.name);
	}

	captureCurrentRoom() {
		if (!this.rememberRoom || game.curroom === null || !this.hasWebgl()) return;
		WorldState.setRoomShader(game.curroom.name, shaderCloneConfig(Draw.shaderRoom));
	}

	onRoomLeave() {
		this.captureCurrentRoom();
		this.stopFades();
	}

	onRoomEnter(room) {
		const saved = room ? WorldState.getRoomShader(room.name) : undefined;
		if (saved !== undefined && saved.remember && shaderIsStoredConfig(saved.settings)) {
			this.rememberRoom = true;
			if (this.hasWebgl()) {
				if (!DEBUG_INPUT_ON) Draw.shaderOverride = false;
				Draw.shaderRoomHas = true;
				Draw.shaderRoom = shaderConfigFrom(saved.settings);
				Draw.shaderApply();
			}
		} else {
			this.rememberRoom = false;
			if (Draw.useRoomShaders !== undefined) Draw.useRoomShaders(room ? room.shaders : undefined);
		}
		// after the room's shaders are in place, so the lab takes the new room's shaders
		if (typeof ShaderPopup !== "undefined" && Draw.shaderLabLayers !== undefined) ShaderPopup.roomChanged();
	}
}
