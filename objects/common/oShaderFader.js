// Eases the room's or the shader lab's shader list toward a target setup over a number of updates,
// using the shared easer. Numbers ease smoothly, hex colors blend through hue, saturation and
// lightness, and switches flip at the start of the fade. A shader that is added or turned on enters
// dry and fades its wet amount up to its target; a shader that is removed or turned off stays in
// while its wet amount fades down to dry, then drops or turns off at the end.

class oShaderFader extends oBaseObject {
	constructor() {
		super();
		this.visible = false;
		this.targetMode = SHADER_TARGET_ROOM;
		this.goal = null;
		this.time = 0;
		this.ease = EASE_DEFAULT;
		this.onDone = null;
		this.easer = null;
		this.live = null;
		// top-level numeric and color values to animate: { key, kind, start, end }
		this.topEntries = [];
		// per-shader animations into the live shader list: { entry, mix, params }
		this.shaderAnims = [];
		this.finished = false;
	}

	// The live shader setup this fader reads from.
	targetSet() {
		if (Draw.shaderDefaults === undefined) return null;
		return this.targetMode === SHADER_TARGET_LAB ? Draw.shaderLab : Draw.shaderRoom;
	}

	// Replaces the live shader setup this fader owns.
	writeTarget(cfg) {
		if (this.targetMode === SHADER_TARGET_LAB) Draw.shaderLab = cfg;
		else Draw.shaderRoom = cfg;
	}

	init() {
		super.init();
		const set = this.targetSet();
		if (set === null || this.goal === null || typeof this.goal !== "object") {
			this.finish(false);
			return;
		}

		// zero or negative updates applies the whole target immediately
		if (this.time <= 0) {
			this.writeTarget(shaderCloneConfig(this.goal));
			this.pushToRenderer(true);
			this.finish(false);
			return;
		}

		const start = shaderCloneConfig(set);
		const goal = shaderCloneConfig(this.goal);
		const live = shaderCloneConfig(start);
		live.shaders = [];

		// top-level non-stack settings (outline and interact pulse)
		for (const key of Object.keys(Draw.shaderDefaults)) {
			if (key === "screen_on" || key === "shaders") continue;
			const sVal = start[key];
			const gVal = goal[key];
			if (sVal === gVal) continue;
			if (typeof gVal === "boolean") {
				live[key] = gVal;
			} else if (typeof gVal === "number") {
				this.topEntries.push({ key: key, kind: "number", start: sVal, end: gVal });
			} else if (typeof gVal === "string") {
				this.topEntries.push({ key: key, kind: "color", start: sVal, end: gVal });
			}
		}

		const startOn = !!start.screen_on;
		const goalOn = !!goal.screen_on;
		live.screen_on = startOn || goalOn;

		// map start and goal shaders by id
		const startById = {};
		for (let i = 0; i < start.shaders.length; i++) {
			startById[start.shaders[i].id] = { entry: start.shaders[i], index: i };
		}
		const goalById = {};
		for (let i = 0; i < goal.shaders.length; i++) {
			goalById[goal.shaders[i].id] = goal.shaders[i];
		}

		// active start-only shaders that will fade to dry and drop at the end
		const startOnly = [];
		for (let i = 0; i < start.shaders.length; i++) {
			const s = start.shaders[i];
			if (goalById[s.id] !== undefined) continue;
			if (startOn && s.on && s.mix > 0) startOnly.push({ entry: s, index: i, emitted: false });
		}

		const emitPair = (s, g) => {
			const sActive = !!(startOn && s && s.on && s.mix > 0);
			const gActive = !!(goalOn && g && g.on && g.mix > 0);

			if (sActive && gActive && s.type === g.type) {
				const liveEntry = shaderCloneEntry(s);
				// which side of the layer a shader runs on is a switch, so it changes at the start
				liveEntry.stack = g.stack === true;
				const def = SHADER_TYPES[g.type];
				const paramAnims = [];
				if (def !== undefined) {
					for (const k of Object.keys(def.defaults)) {
						const sv = s.params[k];
						const gv = g.params[k];
						if (sv === gv) continue;
						if (typeof gv === "boolean") {
							// switches change at the start of the fade
							liveEntry.params[k] = gv;
						} else if (typeof gv === "number") {
							paramAnims.push({ key: k, kind: "number", start: sv, end: gv });
						} else if (typeof gv === "string") {
							paramAnims.push({ key: k, kind: "color", start: sv, end: gv });
						}
					}
				}
				const mixAnim = s.mix !== g.mix ? { start: s.mix, end: g.mix } : null;
				live.shaders.push(liveEntry);
				if (mixAnim !== null || paramAnims.length > 0) {
					this.shaderAnims.push({ entry: liveEntry, mix: mixAnim, params: paramAnims });
				}
				return;
			}

			if (sActive && gActive && s.type !== g.type) {
				// same id replaced with another shader kind: fade the old one dry and the new one wet
				const outEntry = shaderCloneEntry(s);
				outEntry.on = true;
				live.shaders.push(outEntry);
				this.shaderAnims.push({ entry: outEntry, mix: { start: s.mix, end: 0 }, params: [] });

				const inEntry = shaderCloneEntry(g);
				inEntry.on = true;
				inEntry.mix = 0;
				live.shaders.push(inEntry);
				this.shaderAnims.push({ entry: inEntry, mix: { start: 0, end: g.mix }, params: [] });
				return;
			}

			if (!sActive && gActive) {
				const inEntry = shaderCloneEntry(g);
				inEntry.on = true;
				inEntry.mix = 0;
				live.shaders.push(inEntry);
				this.shaderAnims.push({ entry: inEntry, mix: { start: 0, end: g.mix }, params: [] });
				return;
			}

			if (sActive && !gActive) {
				const outEntry = shaderCloneEntry(s);
				outEntry.on = true;
				live.shaders.push(outEntry);
				this.shaderAnims.push({ entry: outEntry, mix: { start: s.mix, end: 0 }, params: [] });
				return;
			}

			if (g !== null) live.shaders.push(shaderCloneEntry(g));
		};

		// preserve goal order and insert fading-out start-only shaders before the next shared shader
		for (const g of goal.shaders) {
			const shared = startById[g.id];
			if (shared !== undefined) {
				for (const item of startOnly) {
					if (!item.emitted && item.index < shared.index) {
						item.emitted = true;
						emitPair(item.entry, null);
					}
				}
				emitPair(shared.entry, g);
			} else {
				emitPair(null, g);
			}
		}
		for (const item of startOnly) {
			if (!item.emitted) {
				item.emitted = true;
				emitPair(item.entry, null);
			}
		}

		if (this.topEntries.length === 0 && this.shaderAnims.length === 0) {
			this.writeTarget(goal);
			this.pushToRenderer(true);
			this.finish(false);
			return;
		}

		this.live = live;
		this.writeTarget(live);
		this.pushToRenderer(false);
		this.easer = new Easer(this.time, this.ease);
	}

	// Stops the fade where it is, still unblocking any script that was waiting on it.
	cancel() {
		if (this.destroyed || this.finished) return;
		this.finish(false);
	}

	pushToRenderer(keepLab) {
		if (this.targetMode === SHADER_TARGET_LAB) {
			if (keepLab && typeof ShaderPopup !== "undefined") ShaderPopup.keepLab();
		} else {
			Draw.shaderRoomHas = true;
		}
		if (Draw.shaderApply !== undefined) Draw.shaderApply();
	}

	finish(keepLab) {
		if (this.finished) return;
		this.finished = true;
		if (keepLab && this.targetMode === SHADER_TARGET_LAB && typeof ShaderPopup !== "undefined") {
			ShaderPopup.keepLab();
		}
		const cb = this.onDone;
		this.onDone = null;
		this.destroy();
		if (typeof cb === "function") cb();
	}

	update() {
		if (this.finished || this.easer === null) return;
		if (this.targetSet() === null) {
			this.finish(false);
			return;
		}

		const p = this.easer.step();
		const done = this.easer.done;
		if (done) {
			this.writeTarget(shaderCloneConfig(this.goal));
			this.pushToRenderer(true);
			this.finish(true);
			return;
		}

		const live = this.live;
		for (const item of this.topEntries) {
			if (item.kind === "number") live[item.key] = item.start + (item.end - item.start) * p;
			else live[item.key] = Easer.color(item.start, item.end, p);
		}
		for (const anim of this.shaderAnims) {
			if (anim.mix !== null) {
				anim.entry.mix = anim.mix.start + (anim.mix.end - anim.mix.start) * p;
			}
			for (const param of anim.params) {
				if (param.kind === "number") {
					anim.entry.params[param.key] = param.start + (param.end - param.start) * p;
				} else {
					anim.entry.params[param.key] = Easer.color(param.start, param.end, p);
				}
			}
		}
		this.pushToRenderer(false);
	}
}
