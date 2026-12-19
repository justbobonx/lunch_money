// Eases one or many shader settings together toward target values over a number of updates,
// using the shared easer. Numbers ease smoothly, hex colours blend through hue, saturation and lightness, and
// on/off switches turn on at the start of the fade and off at the end so effects fade in and
// out instead of popping. Runs on either the room's shader set or the shader lab's own set.

class oShaderFader extends oBaseObject {
	constructor() {
		super();
		this.visible = false;
		this.targetMode = SHADER_TARGET_ROOM;
		this.goals = null;
		this.time = 0;
		this.ease = EASE_DEFAULT;
		this.onDone = null;
		this.easer = null;
		// entries to animate: { key, kind, start, end }
		this.entries = [];
		// boolean keys that turn off only once the fade finishes
		this.endOffKeys = [];
		this.finished = false;
	}

	// The live shader set this fader writes to.
	targetSet() {
		if (Draw.shaderDefaults === undefined) return null;
		return this.targetMode === SHADER_TARGET_LAB ? Draw.shaderLab : Draw.shaderRoom;
	}

	init() {
		super.init();
		const set = this.targetSet();
		if (set === null || this.goals === null || typeof this.goals !== "object") {
			this.finish(false);
			return;
		}

		// zero or negative updates applies the whole target immediately
		if (this.time <= 0) {
			for (const key of Object.keys(this.goals)) {
				if (Draw.shaderDefaults[key] === undefined) continue;
				if (typeof this.goals[key] !== typeof Draw.shaderDefaults[key]) continue;
				set[key] = this.goals[key];
			}
			this.pushToRenderer(true);
			this.finish(false);
			return;
		}

		let changedNow = false;
		for (const key of Object.keys(this.goals)) {
			if (Draw.shaderDefaults[key] === undefined) continue;
			const end = this.goals[key];
			const start = set[key];
			if (typeof end !== typeof Draw.shaderDefaults[key]) continue;
			if (start === end) continue;
			if (typeof end === "boolean") {
				// turning on switches right away so the effect is visible as it fades in;
				// turning off waits for the end so the effect fades out first
				if (end) {
					set[key] = true;
					changedNow = true;
				} else {
					this.endOffKeys.push(key);
				}
			} else if (typeof end === "number") {
				this.entries.push({ key: key, kind: "number", start: start, end: end });
			} else if (typeof end === "string") {
				this.entries.push({ key: key, kind: "color", start: start, end: end });
			}
		}

		if (changedNow) this.pushToRenderer(false);
		if (this.entries.length === 0 && this.endOffKeys.length === 0) {
			this.finish(false);
			return;
		}
		this.easer = new Easer(this.time, this.ease);
	}

	// Removes keys that a newer fade has taken over, ending early if nothing is left to fade.
	dropKeys(keys) {
		if (this.destroyed || this.finished) return;
		this.entries = this.entries.filter((e) => !keys.includes(e.key));
		this.endOffKeys = this.endOffKeys.filter((k) => !keys.includes(k));
		if (this.entries.length === 0 && this.endOffKeys.length === 0) this.finish(false);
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
		const set = this.targetSet();
		if (set === null) {
			this.finish(false);
			return;
		}

		const p = this.easer.step();
		const done = this.easer.done;
		for (const entry of this.entries) {
			if (done) {
				set[entry.key] = entry.end;
			} else if (entry.kind === "number") {
				set[entry.key] = entry.start + (entry.end - entry.start) * p;
			} else {
				set[entry.key] = Easer.color(entry.start, entry.end, p);
			}
		}
		if (done) {
			for (const key of this.endOffKeys) set[key] = false;
		}
		this.pushToRenderer(done);
		if (done) this.finish(true);
	}
}
