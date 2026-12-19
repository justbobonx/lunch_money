// The engine's shader controller. Holds the room's shader settings and exposes them to scripts
// and game objects under one registered name, so scripts can change settings, switch presets,
// fade one or many settings smoothly, and ask a room to remember its current look across visits.
// In the 2D fallback renderer, changes are kept quietly without touching the screen so scripts
// never break.

const SHADERS_OBJECT_NAME = "shaders";
const SHADER_TARGET_ROOM = "room";
const SHADER_TARGET_LAB = "lab";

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
