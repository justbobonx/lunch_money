// Overlap tests between object masks, the family of place and position checks the movers use.
// Masks come from the sprite record: a rectangle with an offset from the origin, or a circle.
// Bounding boxes are whole pixels and include both edges, like the original.
// Objects that are not active or are destroyed never collide, and an object never hits itself.
//
// The world's objects are filed in a grid of cells, each cell a list made when something first
// lands there and dropped when it empties. A check only looks in the cells the asked shape
// covers, plus a short list of things too large for the grid. Changing an object's spot, turn,
// scale, sprite or mask only marks it; the next check files it again if its cells changed.
// Things with no shape are filed nowhere. Positions past the room, including negative ones,
// use their own cells. A place check can name a mask for the asker without changing the
// object's own. The grid is cleared when a room is built or entered again.

// turned shapes closer than this along an axis only touch, so they do not count as overlapping
const SHAPE_TOUCH_TOLERANCE = 0.00001;

// size of each grid cell, in pixels
const GRID_CELL_SIZE = 64;
// an object whose box covers more cells than this is kept on the short list instead
const GRID_HUGE_CELL_COUNT = 16;
// packs a column and a row, including negative ones, into one number
const GRID_KEY_SPAN = 1048576;
const GRID_KEY_BIAS = 524288;

function gridKey(c, r) {
	return (c + GRID_KEY_BIAS) * GRID_KEY_SPAN + (r + GRID_KEY_BIAS);
}

// the world the grid and the changed list live on, set when the world is made
let collisionWorld = null;
// counts up for each object as it is first made, so checks can keep creation order
let collisionBornSeq = 1;

// Turns an object's mask at a given spot into a shape: a whole pixel box,
// plus a polygon when a turning mask is rotated, or a circle.
// Guess: box edges round to the nearest pixel, halves rounding up.
// Guess: a plain rectangle mask on a rotated object uses the upright box around the turned shape,
// while a mask marked to turn uses the turned rectangle itself.
function maskShape(o, x, y) {
	// shapes at an object's own spot are asked for constantly, so the last one is kept
	// until anything that changes it does
	const c = o.shapeCache;
	if (c && c.x === x && c.y === y && x === o.x && y === o.y && c.mask === o.mask && c.sprite === o.spi
		&& c.sx === o.x_sc && c.sy === o.y_sc && c.ang === o.ang) {
		return c.shape;
	}
	const shape = computeMaskShape(o, x, y);
	if (x === o.x && y === o.y) {
		o.shapeCache = { x: x, y: y, mask: o.mask, sprite: o.spi,
			sx: o.x_sc, sy: o.y_sc, ang: o.ang, shape: shape };
	}
	return shape;
}

// When a mask name is given, that sprite's mask is used at the spot, and the object's own
// mask and the kept shape are left alone. A given empty name uses the object's sprite, as
// setting the object's mask to nothing would.
function computeMaskShape(o, x, y, maskOverride) {
	let name;
	if (maskOverride !== undefined) {
		name = maskOverride !== null ? maskOverride : o.spi;
	} else {
		name = (o.mask !== null && o.mask !== undefined) ? o.mask : o.spi;
	}
	if (name === null || name === undefined) return null;
	const spr = Sprites.get(name);
	// A sprite with no mask gives no shape, so the object is skipped by every test, not tested
	// and found clear. A sprite whose mask is set to none loads with no mask, which is how an
	// object is given no collision at all.
	if (!spr || !spr.mask) return null;
	const m = spr.mask;
	const sx = o.x_sc;
	const sy = o.y_sc;
	const ang = o.ang % 360;

	if (m.kind === "circle") {
		const r = m.r * Math.abs(sx);
		let cx = m.x * sx;
		let cy = m.y * sy;
		if (ang !== 0) {
			const c = Math.cos(degToRad(ang));
			const s = Math.sin(degToRad(ang));
			const rx = cx * c + cy * s;
			cy = -cx * s + cy * c;
			cx = rx;
		}
		cx += x;
		cy += y;
		return {
			l: Math.floor(cx - r + 0.5), t: Math.floor(cy - r + 0.5),
			r: Math.floor(cx + r + 0.5) - 1, b: Math.floor(cy + r + 0.5) - 1,
			poly: null, circle: { x: cx, y: cy, r: r }
		};
	}

	const x0 = Math.min(m.x * sx, (m.x + m.w) * sx);
	const x1 = Math.max(m.x * sx, (m.x + m.w) * sx);
	const y0 = Math.min(m.y * sy, (m.y + m.h) * sy);
	const y1 = Math.max(m.y * sy, (m.y + m.h) * sy);

	if (ang === 0) {
		return {
			l: Math.floor(x + x0 + 0.5), t: Math.floor(y + y0 + 0.5),
			r: Math.floor(x + x1 + 0.5) - 1, b: Math.floor(y + y1 + 0.5) - 1,
			poly: null, circle: null
		};
	}

	// turn the four corners around the origin, counterclockwise on screen
	const c = Math.cos(degToRad(ang));
	const s = Math.sin(degToRad(ang));
	const corners = [
		{ x: x + x0 * c + y0 * s, y: y - x0 * s + y0 * c },
		{ x: x + x1 * c + y0 * s, y: y - x1 * s + y0 * c },
		{ x: x + x1 * c + y1 * s, y: y - x1 * s + y1 * c },
		{ x: x + x0 * c + y1 * s, y: y - x0 * s + y1 * c }
	];
	let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
	for (const p of corners) {
		if (p.x < minx) minx = p.x;
		if (p.x > maxx) maxx = p.x;
		if (p.y < miny) miny = p.y;
		if (p.y > maxy) maxy = p.y;
	}
	return {
		l: Math.floor(minx + 0.5), t: Math.floor(miny + 0.5),
		r: Math.floor(maxx + 0.5) - 1, b: Math.floor(maxy + 0.5) - 1,
		poly: m.rotates ? corners : null, circle: null
	};
}

// True when two shapes share any area. Touching edges do not count.
// Boxes compare whole pixel edges, turned rectangles use separating axes,
// and circles use the nearest point on the other shape.
function shapesOverlap(a, b) {
	if (a.r < b.l || a.l > b.r || a.b < b.t || a.t > b.b) return false;
	if (!a.poly && !a.circle && !b.poly && !b.circle) return true;

	if (a.circle && b.circle) {
		return pointDistance(a.circle.x, a.circle.y, b.circle.x, b.circle.y) < a.circle.r + b.circle.r;
	}

	// a box covers its pixels fully, so its polygon runs to the far side of the last pixel
	const pa = a.circle ? null : (a.poly || [
		{ x: a.l, y: a.t }, { x: a.r + 1, y: a.t }, { x: a.r + 1, y: a.b + 1 }, { x: a.l, y: a.b + 1 }
	]);
	const pb = b.circle ? null : (b.poly || [
		{ x: b.l, y: b.t }, { x: b.r + 1, y: b.t }, { x: b.r + 1, y: b.b + 1 }, { x: b.l, y: b.b + 1 }
	]);

	if (a.circle || b.circle) {
		const circ = a.circle || b.circle;
		const poly = a.circle ? pb : pa;
		// inside the polygon counts, otherwise the nearest edge point must be within the radius
		let inside = true;
		let best = Infinity;
		for (let i = 0; i < 4; i++) {
			const p = poly[i];
			const q = poly[(i + 1) % 4];
			const ex = q.x - p.x;
			const ey = q.y - p.y;
			if (ex * (circ.y - p.y) - ey * (circ.x - p.x) < 0) inside = false;
			const len2 = ex * ex + ey * ey;
			const t = len2 > 0 ? clamp(((circ.x - p.x) * ex + (circ.y - p.y) * ey) / len2, 0, 1) : 0;
			const d = pointDistance(circ.x, circ.y, p.x + ex * t, p.y + ey * t);
			if (d < best) best = d;
		}
		return inside || best < circ.r;
	}

	// separating axes, the edge normals of both rectangles
	for (const poly of [pa, pb]) {
		for (let i = 0; i < 2; i++) {
			const p = poly[i];
			const q = poly[i + 1];
			const nx = -(q.y - p.y);
			const ny = q.x - p.x;
			let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
			for (const v of pa) {
				const d = v.x * nx + v.y * ny;
				if (d < amin) amin = d;
				if (d > amax) amax = d;
			}
			for (const v of pb) {
				const d = v.x * nx + v.y * ny;
				if (d < bmin) bmin = d;
				if (d > bmax) bmax = d;
			}
			if (amax <= bmin + SHAPE_TOUCH_TOLERANCE || bmax <= amin + SHAPE_TOUCH_TOLERANCE) return false;
		}
	}
	return true;
}

// True when a point sits inside a shape, edges included.
function pointInShape(s, px, py) {
	if (px < s.l || px > s.r + 1 || py < s.t || py > s.b + 1) return false;
	if (s.circle) return pointDistance(s.circle.x, s.circle.y, px, py) <= s.circle.r;
	if (!s.poly) return px <= s.r && py <= s.b;
	for (let i = 0; i < 4; i++) {
		const p = s.poly[i];
		const q = s.poly[(i + 1) % 4];
		if ((q.x - p.x) * (py - p.y) - (q.y - p.y) * (px - p.x) < 0) return false;
	}
	return true;
}

// A type to test against is either a class, matching it and every subclass, or one object.
function matchesType(o, what) {
	if (what === null || what === undefined) return false;
	if (typeof what === "function") return o instanceof what;
	return o === what;
}

// Hidden store for the place fields, the filed cells, and the creation number.
function placeState(o) {
	let st = o._hit;
	if (st) return st;
	st = {
		x: 0,
		y: 0,
		ang: 0,
		x_sc: 1,
		y_sc: 1,
		spi: null,
		mask: null,
		dirty: false,
		tracked: false,
		c0: null,
		c1: null,
		r0: null,
		r1: null,
		huge: false,
		stamp: 0,
		born: collisionBornSeq++
	};
	Object.defineProperty(o, "_hit", {
		value: st,
		writable: true,
		enumerable: false,
		configurable: true
	});
	return st;
}

function attachCollisionWorld(world) {
	collisionWorld = world;
}

// Clears the grid and marks every live object to be filed again.
function rebuildCollisionGrid(world) {
	world.hitCells = new Map();
	world.hitHuge = [];
	world.hitChanged = [];
	world.hitCheckId = 0;
	attachCollisionWorld(world);
	const inst = world.instances;
	for (let i = 0; i < inst.length; i++) {
		const o = inst[i];
		const st = placeState(o);
		st.c0 = null;
		st.c1 = null;
		st.r0 = null;
		st.r1 = null;
		st.huge = false;
		st.dirty = true;
		st.tracked = true;
		world.hitChanged.push(o);
	}
}

// An object has joined the world's live list, so later checks will file it.
function trackCollision(o) {
	const st = placeState(o);
	st.tracked = true;
	if (!st.dirty) {
		st.dirty = true;
		if (collisionWorld) collisionWorld.hitChanged.push(o);
	}
}

// Takes an object out of the grid and the short list. Leaves pictures and other
// things that were never filed alone.
function unfileCollision(o) {
	const st = o._hit;
	if (!st || !collisionWorld) return;
	st.tracked = false;
	st.dirty = false;
	unfileObject(collisionWorld, o);
}

function unfileObject(world, o) {
	const st = o._hit;
	if (!st) return;
	if (st.huge) {
		const i = world.hitHuge.indexOf(o);
		if (i >= 0) world.hitHuge.splice(i, 1);
		st.huge = false;
	} else if (st.c0 !== null) {
		const cells = world.hitCells;
		for (let row = st.r0; row <= st.r1; row++) {
			for (let col = st.c0; col <= st.c1; col++) {
				const key = gridKey(col, row);
				const bucket = cells.get(key);
				if (!bucket) continue;
				const j = bucket.indexOf(o);
				if (j >= 0) bucket.splice(j, 1);
				if (bucket.length === 0) cells.delete(key);
			}
		}
	}
	st.c0 = null;
	st.c1 = null;
	st.r0 = null;
	st.r1 = null;
}

// Whole pixel boxes include both edges, so a box that ends on a cell's first pixel
// is filed in that cell, and a search that reaches that pixel looks there too.
// A box whose far edge has crossed its near edge, from a flip or a tiny turned
// mask, is still filed in the cells those edges span.
function cellRange(l, t, r, b) {
	const size = GRID_CELL_SIZE;
	return {
		c0: Math.floor(Math.min(l, r) / size),
		c1: Math.floor(Math.max(l, r) / size),
		r0: Math.floor(Math.min(t, b) / size),
		r1: Math.floor(Math.max(t, b) / size)
	};
}

function flushHitChanges() {
	const world = collisionWorld;
	if (!world) return;
	const list = world.hitChanged;
	for (let i = 0; i < list.length; i++) {
		const o = list[i];
		const st = placeState(o);
		st.dirty = false;
		if (!st.tracked || o.destroyed) {
			unfileObject(world, o);
			continue;
		}
		const s = maskShape(o, o.x, o.y);
		if (!s) {
			unfileObject(world, o);
			continue;
		}
		const rg = cellRange(s.l, s.t, s.r, s.b);
		const count = (rg.c1 - rg.c0 + 1) * (rg.r1 - rg.r0 + 1);
		const huge = count > GRID_HUGE_CELL_COUNT;
		if (huge === st.huge && st.c0 === rg.c0 && st.c1 === rg.c1 && st.r0 === rg.r0 && st.r1 === rg.r1) continue;
		unfileObject(world, o);
		st.c0 = rg.c0;
		st.c1 = rg.c1;
		st.r0 = rg.r0;
		st.r1 = rg.r1;
		st.huge = huge;
		if (huge) {
			world.hitHuge.push(o);
		} else {
			const cells = world.hitCells;
			for (let row = rg.r0; row <= rg.r1; row++) {
				for (let col = rg.c0; col <= rg.c1; col++) {
					const key = gridKey(col, row);
					let bucket = cells.get(key);
					if (!bucket) {
						bucket = [];
						cells.set(key, bucket);
					}
					bucket.push(o);
				}
			}
		}
	}
	list.length = 0;
}

// Walks every object filed in the cells this box covers, and the short list, once each.
function eachInRange(l, t, r, b, fn) {
	flushHitChanges();
	const world = collisionWorld;
	if (!world || !world.hitCells) return;
	const rg = cellRange(l, t, r, b);
	world.hitCheckId++;
	if (world.hitCheckId > 2000000000) {
		world.hitCheckId = 1;
		const inst = world.instances;
		for (let i = 0; i < inst.length; i++) {
			const o = inst[i];
			if (o._hit) o._hit.stamp = 0;
		}
	}
	const id = world.hitCheckId;
	const cells = world.hitCells;
	for (let row = rg.r0; row <= rg.r1; row++) {
		for (let col = rg.c0; col <= rg.c1; col++) {
			const bucket = cells.get(gridKey(col, row));
			if (!bucket) continue;
			for (let i = 0; i < bucket.length; i++) {
				const o = bucket[i];
				const st = o._hit;
				if (!st || st.stamp === id) continue;
				st.stamp = id;
				fn(o);
			}
		}
	}
	const huge = world.hitHuge;
	for (let i = 0; i < huge.length; i++) {
		const o = huge[i];
		const st = o._hit;
		if (!st || st.stamp === id) continue;
		st.stamp = id;
		fn(o);
	}
}

function askerShape(o, x, y, maskOverride) {
	if (maskOverride !== undefined) return computeMaskShape(o, x, y, maskOverride);
	return maskShape(o, x, y);
}

function bornOf(o) {
	return o._hit ? o._hit.born : 0;
}

// Puts getters on the base object for the fields that move or change a mask, with
// the values kept hidden on the object so a walk of its own keys does not see them.
// A set only stores the value and, the first time, marks the object and puts it
// on the world's changed list.
function installPlaceAccessors(proto) {
	const names = ["x", "y", "ang", "x_sc", "y_sc", "spi", "mask"];
	for (let i = 0; i < names.length; i++) {
		const name = names[i];
		Object.defineProperty(proto, name, {
			enumerable: true,
			configurable: true,
			get: function () {
				return placeState(this)[name];
			},
			set: function (v) {
				const st = placeState(this);
				st[name] = v;
				if (!st.dirty) {
					st.dirty = true;
					if (collisionWorld) collisionWorld.hitChanged.push(this);
				}
			}
		});
	}
}

// The place and position checks, mixed onto the base object so every object can ask them.
// Guess: when several objects qualify, the first one returned is the earliest created.
// Guess: ordered lists sort by distance from the tested spot to each object's origin,
// and when distances match, the earlier created one comes first.
const Collision = {
	placeMeeting(x, y, what, mask) {
		return this.instancePlace(x, y, what, mask) !== null;
	},

	instancePlace(x, y, what, mask) {
		if (what === null || what === undefined) return null;
		flushHitChanges();
		const me = askerShape(this, x, y, mask);
		if (!me) return null;
		let best = null;
		let bestBorn = Infinity;
		eachInRange(me.l, me.t, me.r, me.b, (o) => {
			if (o === this || !o.active || o.destroyed || !matchesType(o, what)) return;
			const s = maskShape(o, o.x, o.y);
			if (s && shapesOverlap(me, s)) {
				const b = bornOf(o);
				if (b < bestBorn) {
					bestBorn = b;
					best = o;
				}
			}
		});
		return best;
	},

	// Appends every hit to the list and returns how many were found.
	instancePlaceList(x, y, what, list, ordered, mask) {
		if (what === null || what === undefined) return 0;
		flushHitChanges();
		const me = askerShape(this, x, y, mask);
		if (!me) return 0;
		const found = [];
		eachInRange(me.l, me.t, me.r, me.b, (o) => {
			if (o === this || !o.active || o.destroyed || !matchesType(o, what)) return;
			const s = maskShape(o, o.x, o.y);
			if (s && shapesOverlap(me, s)) found.push(o);
		});
		if (ordered) {
			found.sort((a, b) => {
				const d = pointDistance(x, y, a.x, a.y) - pointDistance(x, y, b.x, b.y);
				if (d !== 0) return d;
				return bornOf(a) - bornOf(b);
			});
		} else {
			found.sort((a, b) => bornOf(a) - bornOf(b));
		}
		for (const o of found) list.push(o);
		return found.length;
	},

	// First object of the type covering a point, optionally skipping the asker.
	collisionPoint(px, py, what, precise, notme) {
		flushHitChanges();
		if (what === null || what === undefined) return null;
		let best = null;
		let bestBorn = Infinity;
		eachInRange(px, py, px, py, (o) => {
			if ((notme && o === this) || !o.active || o.destroyed || !matchesType(o, what)) return;
			const s = maskShape(o, o.x, o.y);
			if (s && pointInShape(s, px, py)) {
				const b = bornOf(o);
				if (b < bestBorn) {
					bestBorn = b;
					best = o;
				}
			}
		});
		return best;
	},

	// First object of the type, the earliest made, whose box meets a rectangle, both corners
	// included, so a one pixel rectangle is the same as a point. Never the asker when told so.
	// Boxes only, the precise flag is not used, as with the point check.
	collisionRectangle(x1, y1, x2, y2, what, precise, notme) {
		flushHitChanges();
		if (what === null || what === undefined) return null;
		const rect = {
			l: Math.min(x1, x2), t: Math.min(y1, y2), r: Math.max(x1, x2), b: Math.max(y1, y2),
			poly: null, circle: null
		};
		let best = null;
		let bestBorn = Infinity;
		eachInRange(rect.l, rect.t, rect.r, rect.b, (o) => {
			if ((notme && o === this) || !o.active || o.destroyed || !matchesType(o, what)) return;
			const s = maskShape(o, o.x, o.y);
			if (s && shapesOverlap(rect, s)) {
				const b = bornOf(o);
				if (b < bestBorn) {
					bestBorn = b;
					best = o;
				}
			}
		});
		return best;
	},

	positionMeeting(px, py, what) {
		return this.collisionPoint(px, py, what, false, false) !== null;
	},

	// Appends every object of the type whose box comes within a radius of a point, never the
	// asker, and returns how many were found. Boxes only, turns and circles ignored. Ordered lists
	// sort by distance from the point to each object's origin, and when distances match, the
	// earlier created one comes first.
	// The reach test treats the far box edge as the next pixel, so the search grows by one pixel
	// and does not miss a box that only meets that far edge.
	collisionCircleList(cx, cy, r, what, list, ordered) {
		flushHitChanges();
		const found = [];
		eachInRange(cx - r - 1, cy - r - 1, cx + r, cy + r, (o) => {
			if (o === this || !o.active || o.destroyed || !matchesType(o, what)) return;
			const s = maskShape(o, o.x, o.y);
			if (!s) return;
			const dx = cx - clamp(cx, s.l, s.r + 1);
			const dy = cy - clamp(cy, s.t, s.b + 1);
			if (dx * dx + dy * dy <= r * r) found.push(o);
		});
		if (ordered) {
			found.sort((a, b) => {
				const d = pointDistance(cx, cy, a.x, a.y) - pointDistance(cx, cy, b.x, b.y);
				if (d !== 0) return d;
				return bornOf(a) - bornOf(b);
			});
		} else {
			found.sort((a, b) => bornOf(a) - bornOf(b));
		}
		for (const o of found) list.push(o);
		return found.length;
	},

	// the first such object made, or nothing
	collisionCircle(cx, cy, r, what) {
		const found = [];
		this.collisionCircleList(cx, cy, r, what, found, false);
		return found.length > 0 ? found[0] : null;
	}
};
