// The script runner, a port of the original's scripty. A script is a list of actions, each a name
// and its values. Each update the runner works through actions until one holds, such as a wait or
// a message waiting on a button, and that one runs again next update. Branches, loops and picked
// choices run as sub scripts, returning to the script that entered them when they run out.
// An action whose name starts with a dot is skipped, which is how scripts comment lines out.

// What an actor's method gives back when it is not done yet and will call back once it is.
const SCRIPT_WAIT = "wait";
// How many updates a walk may go without getting closer before it gives up, unless the step says.
const SCRIPT_WALK_TO_TIMEOUT = 300;

// The engine calls a script may make by name, given the action's remaining values.
const SCRIPT_CALLS = {
	lp_move_obj_to_layer: (obj, lyr, idx) => game.moveObjToLayer(obj, lyr, idx),
	restore_last_layers_state: () => game.restoreLastLayersState(),
	lp_add_onefx: (sprite, sx, sy, lyr) => game.addOneFx(sprite, sx, sy, lyr),
	killGuy: (amount, time, xminmax, yminmax, leavevis, soundfx) =>
		game.guy.kill(amount, time, xminmax, yminmax, leavevis, soundfx),
	killGuyDD: (amount, time, dirminmax, dirspdminmax, dir2minmax, dir2spdminmax, leavevis, soundfx) =>
		game.guy.killTwoBursts(amount, time, dirminmax, dirspdminmax, dir2minmax, dir2spdminmax, leavevis, soundfx)
};

// Actions the data uses whose systems are a later stage: copying groups.
// Each logs once and is passed over.
const SCRIPT_OPS_NOT_YET = ["copyGroup"];

// A value against another by a comparison's name. On and off count as one and zero.
function scriptValIs(a, comp, b) {
	if (typeof a === "boolean") a = a ? 1 : 0;
	if (typeof b === "boolean") b = b ? 1 : 0;
	if (comp === "equ") return a === b;
	if (comp === "notequ") return a !== b;
	if (comp === "grth") return a > b;
	if (comp === "grthequ") return a >= b;
	if (comp === "lsth") return a < b;
	if (comp === "lstheq") return a <= b;
	return false;
}

// A name in an action: the player, the script's actor, its caller, or any object by name.
function scriptLookup(v, actor, caller) {
	if (v === "main") return game.guy;
	if (v === "actor") return actor;
	if (v === "self") return caller;
	return game.lookupInst(v, caller);
}

// Whether a check holds for whoever checks: the spot distances are measured from, the actor and
// the caller names in it stand for. A bare number is the odds it does. The others check values of
// objects, their state or the game's, chance, distance, or the time since something, or combine
// checks. Script runners and characters choosing what to do both ask.
function scriptCheck(check, x, y, actor, caller) {
	if (typeof check === "number" || typeof check === "boolean") return rng.random(1) < check;
	if (!Array.isArray(check)) return false;

	const type = check[0];
	if (type === "true") return true;
	if (type === "and" || type === "or") {
		if (!Array.isArray(check[1])) return false;
		for (const c of check[1]) {
			if (scriptCheck(c, x, y, actor, caller) !== (type === "and")) return type === "or";
		}
		return type === "and";
	}
	if (type === "rando") return rng.random(check[2]) <= check[1];
	if (type === "instVarIs") {
		const obj = scriptLookup(check[1], actor, caller);
		const v = obj ? obj[check[2]] : undefined;
		return scriptValIs(v !== undefined ? v : false, check[3], check[4]);
	}
	if (type === "instStateIs") {
		const v = game.objStateOf(check[1])[check[2]];
		return scriptValIs(v !== undefined ? v : 0, check[3], check[4]);
	}
	if (type === "gameStateIs") {
		const v = game.gameState[String(check[1])];
		return scriptValIs(v !== undefined ? v : false, check[2], check[3]);
	}
	if (type === "instExists") {
		const obj = scriptLookup(check[1], actor, caller);
		return (!!obj && !obj.destroyed) === !!check[2];
	}
	// how far from here to the nearest of a kind of object, or to a named one, edge to edge
	if (type === "objDist") {
		const cls = objectType(check[1]);
		const target = cls !== undefined ? cls : scriptLookup(check[1], actor, caller);
		const dist = game.distanceToObj(target, x, y);
		return scriptValIs(dist, check[2], check[3]);
	}
	// Whether the item being given is of a kind. The giver is whoever last acted on the actor,
	// as a character being given something remembers, else the actor.
	if (type === "isGive") {
		const giver = (actor && actor.actwho) || actor;
		return !!giver && !!giver.carrying && giver.carrying.constructor === objectType(check[1]);
	}
	// The original read the time from the runner itself, where nothing writes it. Here it is
	// the actor's, where remembering the last time puts it.
	if (type === "timeSince") {
		const last = actor ? actor[check[1]] : undefined;
		return scriptValIs(game.frames - (last !== undefined ? last : 0), check[2], check[3]);
	}
	return false;
}

// A slot in a say action: the value if one was given, otherwise the usual one.
function scriptSaySlot(ca, i, fallback) {
	if (ca.length <= i || ca[i] === undefined || ca[i] === null) return fallback;
	return ca[i];
}

// One function per action name, run with the runner as this and the action as its value.
// An action that is done sets nexta so the next one runs in the same update, one that holds
// leaves it off and is run again next update.
const ScriptOps = {
	// ------------------------------------------------------------ flow

	if(ca) {
		if (scriptCheck(ca[1], this.x, this.y, this.actor, this.trigger)) this.enter_subscript(ca[2]);
		else if (ca.length > 3) this.enter_subscript(ca[3]);
		this.nexta = true;
	},

	// checks in order, the first that holds runs its actions and the rest are passed over
	choose(ca) {
		for (let i = 1; i < ca.length; i++) {
			if (scriptCheck(ca[i][0], this.x, this.y, this.actor, this.trigger)) {
				this.enter_subscript(ca[i][1]);
				break;
			}
		}
		this.nexta = true;
	},

	// runs its actions a number of times, coming back here after each
	loop(ca) {
		if (++this.step < ca[1]) this.curai--;
		else this.step = 0;
		this.enter_subscript(ca[2]);
		this.nexta = true;
	},

	randomOne(ca) {
		this.enter_subscript(ca[1][rng.irandom(ca[1].length - 1)]);
		this.nexta = true;
	},

	// a script from the world's script file, run here as part of this one
	exec_script(ca) {
		if (game.script_defs[ca[1]] !== undefined) this.enter_subscript(game.script_defs[ca[1]]);
		this.nexta = true;
	},

	// another script started alongside this one
	runScript(ca) {
		game.runScript(ca[1], scriptLookup(ca[2], this.actor, this.trigger), undefined, undefined, undefined, this.trigger);
		this.nexta = true;
	},

	exec(ca) {
		if (SCRIPT_CALLS[ca[1]] !== undefined) SCRIPT_CALLS[ca[1]](...ca.slice(2));
		else Debug.todo("script call " + ca[1]);
		this.nexta = true;
	},

	// a method of a named object, given the action's remaining values
	exec_obj(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if (obj) {
			if (typeof obj[ca[2]] === "function") obj[ca[2]](...ca.slice(3));
			else Debug.todo("script call " + ca[2] + " on " + obj.constructor.name);
		}
		this.nexta = true;
	},

	// ------------------------------------------------------------ waiting and controls

	wait(ca) {
		const time = Array.isArray(ca[1]) ? rng.irandomRange(ca[1][0], ca[1][1]) : ca[1];
		this.curAction = ["waiting", time];
	},

	// set by a wait, counts its updates
	// Guess: the original only finishes on hitting the count exactly, so a wait of nothing never
	// ends there. Here it ends once the count is reached.
	waiting(ca) {
		if (++this.step >= ca[1]) {
			this.nexta = true;
			this.step = 0;
		}
	},

	// set by pause, holds until someone unpauses
	paused(ca) {
		if (this.pausedone) {
			this.nexta = true;
			this.pausedone = 0;
		}
	},

	conOff(ca) {
		game.controller.conOff = true;
		this.nexta = true;
	},

	conOn(ca) {
		game.controller.conOff = false;
		this.nexta = true;
	},

	// ------------------------------------------------------------ messages

	// Shown above the sayer, the actor when none is named, for a while and fading, not waited on.
	// A value left out uses the usual fade and no drift. The last value, if given, is a sideways drift.
	say(ca) {
		game.say(scriptLookup(scriptSaySlot(ca, 2, this.actor), this.actor, this.trigger), ca[1],
			scriptSaySlot(ca, 3, undefined), scriptSaySlot(ca, 4, undefined), scriptSaySlot(ca, 5, undefined),
			scriptSaySlot(ca, 6, undefined), scriptSaySlot(ca, 7, undefined), true);
		this.nexta = true;
	},

	// Shown until a button moves it on, with the player's controls off meanwhile, and waited on.
	// Picked choices run as part of this script. Offsets left out use the usual spot above the sayer.
	sayWfB(ca) {
		const msg = game.sayWait(scriptLookup(ca.length > 2 ? ca[2] : this.actor, this.actor, this.trigger), ca[1],
			scriptSaySlot(ca, 3, undefined), scriptSaySlot(ca, 4, undefined),
			ca.length > 5 ? ca[5] : undefined, this, () => this.unpause());
		if (msg === undefined) {
			this.nexta = true;
			return;
		}
		this.pause();
	},

	// the same, with no box, sitting a little lower
	sayNB(ca) {
		game.say(scriptLookup(scriptSaySlot(ca, 2, this.actor), this.actor, this.trigger), ca[1],
			scriptSaySlot(ca, 3, undefined), scriptSaySlot(ca, 4, undefined), scriptSaySlot(ca, 5, undefined),
			scriptSaySlot(ca, 6, undefined), scriptSaySlot(ca, 7, undefined), false);
		this.nexta = true;
	},

	// big text over the camera's spot, all at once
	sayScr(ca) {
		game.sayScreen(ca[1]);
		this.nexta = true;
	},

	// ------------------------------------------------------------ remembered values

	// a value by name for the whole game, nothing given forgets it
	setGameState(ca) {
		if (ca[2] === undefined) delete game.gameState[String(ca[1])];
		else game.gameState[String(ca[1])] = ca[2];
		this.nexta = true;
	},

	// The original sets the value on the runner itself, where nothing reads it. Here it goes with
	// the script's other named values, so the at sign can read it.
	tempVar(ca) {
		this.temps[ca[1]] = ca[2];
		this.nexta = true;
	},

	// a game value copied into the script's own named values
	set_var_fr_st(ca) {
		this.temps[ca[1]] = game.gameState[String(ca[2])];
		this.nexta = true;
	},

	setInstState(ca) {
		game.objStateOf(ca[1])[ca[2]] = ca[3];
		this.nexta = true;
	},

	// added to, with nothing yet counting as nothing
	adjInstState(ca) {
		const st = game.objStateOf(ca[1]);
		st[ca[2]] = (st[ca[2]] !== undefined ? st[ca[2]] : 0) + ca[3];
		this.nexta = true;
	},

	// ------------------------------------------------------------ objects

	setInstVar(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if (obj) obj[ca[2]] = ca[3];
		this.nexta = true;
	},

	// Added to. The original fails on a value the object lacks, here that counts as nothing.
	adjInstVar(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if (obj) obj[ca[2]] = (obj[ca[2]] !== undefined ? obj[ca[2]] : 0) + ca[3];
		this.nexta = true;
	},

	// A sound heard from where the caller is, when that is an object still there: the sound, how far
	// its pitch may wander, how far it carries, none meaning everywhere, the updates it takes to
	// come up, none by default, and a name to keep the play under so any script can stop it later.
	// With no such caller it is heard flat. With no name given, the caller keeps the play under the
	// sound's name. Either way, a play already kept there is stopped first.
	playBgSound(ca) {
		Sound.playBg(ca[1], this.trigger, ca[2], ca[3], ca.length > 4 ? ca[4] : 0, ca.length > 5 ? ca[5] : "");
		this.nexta = true;
	},

	// Stops a sound a script started: the name it was kept under, or else the sound's name on the
	// caller, and the updates it takes to fade out, none by default.
	stopBgSound(ca) {
		Sound.stopBg(ca[1], this.trigger, ca.length > 2 ? ca[2] : 0);
		this.nexta = true;
	},

	// the actor remembers the update it last did something, under a name
	set_last(ca) {
		if (this.actor) this.actor[ca[1]] = game.frames;
		this.nexta = true;
	},

	// shown, hidden, or the other way round
	setVis(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if (obj) obj.visible = ca[2] === "toggle" ? !obj.visible : ca[2];
		this.nexta = true;
	},

	// switched on or off, or the other way round, which neither runs nor collides while off
	setActive(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if (obj) game.setObjEnabled(obj, ca[2] === "toggle" ? !obj.active : ca[2]);
		this.nexta = true;
	},

	// one update for an object, even one switched off
	objStep(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if (obj) {
			game.stepObj(obj);
		}
		this.nexta = true;
	},

	obj_set_sprite(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if (obj) {
			obj.setSprite(ca[2]);
		}
		this.nexta = true;
	},

	// An object made at a spot, named when a name is given, with settings laid on, into a layer
	// by name, the actor's layer, or the pop up layer when none is given. Anything that is not a
	// layer name, like the minus one some old scripts pass to mean none, also gets the pop up layer.
	// A script given after the settings, a list of actions or a world script's name, becomes the
	// object's win script, which a puzzle box runs when it is won and closed.
	createObj(ca) {
		let lyr = ca[5];
		if (lyr === "actor") lyr = this.actor.mylayer;
		else if (typeof lyr === "string") lyr = game.findLayer(lyr);
		if (!(lyr instanceof Layer)) lyr = game.popupLayer;
		if (objectType(ca[1]) === undefined) {
			Debug.todo("script making an unknown object " + ca[1]);
		} else {
			const cfg = { x: ca.length > 2 ? ca[2] : 0, y: ca.length > 3 ? ca[3] : 0 };
			if (ca[4] !== undefined && ca[4] !== 0) cfg.name = ca[4];
			Object.assign(cfg, ca[6]);
			if (ca[7] !== undefined) cfg.winScript = ca[7];
			game.createObject(ca[1], cfg, lyr);
		}
		this.nexta = true;
	},

	destroy(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if (obj instanceof oBaseObject) obj.destroy();
		else if (obj) game.forgetObject(obj);
		this.nexta = true;
	},

	// by name, or the caller when it is itself
	remObj(ca) {
		const obj = ca[1] === "self" ? this.trigger : game.allObjects[ca[1]];
		if (obj instanceof oBaseObject) obj.destroy();
		else if (obj) game.forgetObject(obj);
		this.nexta = true;
	},

	// The script ends here unless the object's being there is as asked.
	// The original asked about the name itself, here the name is looked up.
	checkExists(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if ((!!obj && !obj.destroyed) !== !!ca[2]) this.scrExit = true;
		else this.nexta = true;
	},

	// the trigger that started this never fires again
	trigOff(ca) {
		if (this.trigger) this.trigger.trigOnce = true;
		this.nexta = true;
	},

	// a value of an object eased to a new one over a number of updates
	obj_fade(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if (obj) {
			game.fadeObj(obj, ca[2], ca[3], ca[4]);
		}
		this.nexta = true;
	},

	// A one time animation of a sprite, at a spot and layer, or at an object's own spot and layer when
	// an object's name is given in place of the spot. With no layer it goes in the pop up layer.
	add_onefx(ca) {
		let sx = ca[2];
		let sy = ca.length > 3 ? ca[3] : undefined;
		let lyr = ca.length > 4 ? ca[4] : undefined;
		if (typeof sx === "string") {
			const obj = scriptLookup(sx, this.actor, this.trigger);
			if (obj) {
				sx = obj.x;
				sy = obj.y;
				lyr = obj.mylayer;
			}
		}
		if (typeof lyr === "string") lyr = game.findLayer(lyr);
		if (!(lyr instanceof Layer)) lyr = game.popupLayer;
		if (typeof sx === "number") game.addOneFx(ca[1], sx, sy, lyr);
		this.nexta = true;
	},

	// ------------------------------------------------------------ the player

	// a knock from the middle of whoever hits
	hit(ca) {
		const by = scriptLookup(ca[1], this.actor, this.trigger);
		if (by) game.guy.takeHitFrom(by, ca[2]);
		this.nexta = true;
	},

	// alive again, at the last checkpoint, where they last stood still, or at a spot
	reviveGuy(ca) {
		game.reviveGuy(ca[1], ca[2], ca.length > 2);
		this.nexta = true;
	},

	// a sprite drawn over the player, by name
	set_overspr(ca) {
		game.guy.over_sprite = ca[1];
		this.nexta = true;
	},

	set_weather(ca) {
		game.weather.set_weather(ca[1]);
		this.nexta = true;
	},

	// the spotlight as a circle easing to a radius over a number of updates, or any other shape to turn it off
	setSpotlight(ca) {
		game.setSpotlight(ca[1], ca[2], ca[3]);
		this.nexta = true;
	},

	// ------------------------------------------------------------ shaders

	// changes one room shader setting by name
	shader_set(ca) {
		game.shaders.set(ca[1], ca[2]);
		this.nexta = true;
	},

	// changes several room shader settings at once from a set of values or a preset name
	shader_apply(ca) {
		game.shaders.apply(ca[1]);
		this.nexta = true;
	},

	// switches the room's shaders to a named preset
	shader_preset(ca) {
		game.shaders.preset(ca[1]);
		this.nexta = true;
	},

	// eases one room shader setting to a new value over a number of updates, with optional easing
	// name and optional wait flag so the script holds until the fade finishes
	shader_fade(ca) {
		let ease = undefined;
		let wait = false;
		if (ca.length > 4) {
			if (typeof ca[4] === "boolean") wait = ca[4];
			else if (typeof ca[4] === "string") ease = ca[4];
		}
		if (ca.length > 5) wait = !!ca[5];
		let done = false;
		const fader = game.shaders.fade(ca[1], ca[2], ca[3], ease, wait ? () => {
			done = true;
			if (!this.destroyed) this.unpause();
		} : undefined);
		if (wait && fader !== null && !done && !fader.destroyed) this.pause();
		else this.nexta = true;
	},

	// eases the room's shaders toward a preset name or a set of values over a number of updates,
	// with optional easing name and optional wait flag
	shader_fade_to(ca) {
		let ease = undefined;
		let wait = false;
		if (ca.length > 3) {
			if (typeof ca[3] === "boolean") wait = ca[3];
			else if (typeof ca[3] === "string") ease = ca[3];
		}
		if (ca.length > 4) wait = !!ca[4];
		let done = false;
		const fader = game.shaders.fadeTo(ca[1], ca[2], ease, wait ? () => {
			done = true;
			if (!this.destroyed) this.unpause();
		} : undefined);
		if (wait && fader !== null && !done && !fader.destroyed) this.pause();
		else this.nexta = true;
	},

	// turns the current room's remember flag on or off so returning to it restores its current look
	shader_remember(ca) {
		game.shaders.remember(ca.length > 1 ? !!ca[1] : true);
		this.nexta = true;
	},

	// ------------------------------------------------------------ camera

	// follows someone over a time, pans to a spot over a time, or stays where it is
	lockCamTo(ca) {
		if (ca.length > 1 && typeof ca[1] === "string") game.cam.pan(scriptLookup(ca[1], this.actor, this.trigger), ca[2]);
		else if (ca.length > 2) game.cam.lockToStatic(ca[1], ca[2], ca[3]);
		else game.cam.lockToCurrent(ca[1]);
		this.nexta = true;
	},

	zoomCamTo(ca) {
		game.cam.switchZoom(ca.length > 1 ? ca[1] : 1, ca.length > 2 ? ca[2] : 1);
		this.nexta = true;
	},

	updateCam(ca) {
		game.cam.update();
		this.nexta = true;
	},

	// ------------------------------------------------------------ the inventory

	// The actor picks up a named thing, and with one more value the player shows it off.
	pickup(ca) {
		const obj = scriptLookup(ca[1], this.actor, this.trigger);
		if (obj && this.actor && this.actor.inv) this.actor.inv.pickup(obj);
		if (ca.length > 2) game.guy.presentHeld();
		this.nexta = true;
	},

	// Puts an object of a kind into someone's hands, and with one more value the player shows it off.
	// A last value says where the item comes from: "new" (the default) makes a fresh one, gone again
	// if they cannot take it; "inv" moves one of that kind out of the actor's own inventory. If the
	// actor has none of that kind, nothing is given and a note is logged.
	give_obj(ca) {
		const towho = scriptLookup(ca[2], this.actor, this.trigger);
		let source = "new";
		let present = false;
		if (ca.length > 4) {
			present = true;
			source = ca[4];
		} else if (ca.length > 3) {
			if (ca[3] === "inv" || ca[3] === "new") source = ca[3];
			else present = true;
		}

		oChar.giveItem(this.actor, ca[1], towho, source, present);
		this.nexta = true;
	},

	// Takes the item that was given away. The one who gave it is whoever last acted on the actor,
	// as a character being given something remembers, else the actor. The item is the one named
	// when the give happened, so it is still found after the giver's hand and inventory list were
	// cleared, even after a wait. With no such item, the item in the giver's hand.
	// A second value "keep" puts the item in the taker's own inventory; "trash", the default,
	// destroys it. If the taker has no inventory, a warning is logged and the item is trashed.
	take_obj(ca) {
		oChar.takeGivenItem(this.actor, ca.length > 1 && ca[1] === "keep");
		this.nexta = true;
	},

	// ------------------------------------------------------------ the actor's own doings

	// Each of these calls one of the actor's own methods by name, with the places it names worked
	// out first.

	// The actor walks to a spot, to an object by name, or back to the spot it last remembered.
	// A map at the end can say how many updates it may go without getting closer before it gives
	// up, and whether giving up carries on with the next action or ends the script.
	walkTo(ca) {
		const last = ca[ca.length - 1];
		const opts = (ca.length > 1 && last !== null && typeof last === "object" && !Array.isArray(last)) ? last : {};
		let x = ca[1];
		let y = ca[2];
		if (x === "saveLoc") {
			x = this.actor ? this.actor.savedLocX : undefined;
			y = this.actor ? this.actor.savedLocY : undefined;
		} else if (typeof x === "string") {
			const obj = scriptLookup(x, this.actor, this.trigger);
			x = obj ? obj.x : undefined;
			y = obj ? obj.y : undefined;
		}
		if (typeof x !== "number" || typeof y !== "number") {
			console.log("scripty: " + JSON.stringify(ca) + " has nowhere to walk to.");
			this.nexta = true;
			return;
		}
		this.actorDo(ca, "walkTo", [x, y, opts.timeout !== undefined ? opts.timeout : SCRIPT_WALK_TO_TIMEOUT],
			opts.fail === "stop");
	},

	// The actor remembers where it stands, for walking back later.
	saveCurLoc(ca) {
		this.actorDo(ca, "saveCurLoc", [], false);
	},

	// The actor faces the nearest object of a kind, or one by name, or faces the ways given.
	face(ca) {
		let fx = ca[1];
		let fy = ca[2];
		if (typeof fx === "string") {
			const cls = objectType(fx);
			let obj = cls === undefined ? scriptLookup(fx, this.actor, this.trigger) : null;
			if (cls !== undefined && this.actor) {
				const near = game.nearestInstance(cls, this.actor.x, this.actor.y, this.actor);
				if (near !== undefined) obj = near;
			}
			if (!obj || !this.actor) {
				console.log("scripty: " + JSON.stringify(ca) + " has nothing to face.");
				this.nexta = true;
				return;
			}
			fx = sign(obj.sprite_cx() - this.actor.x);
			fy = this.actor.facingy;
		}
		this.actorDo(ca, "faceTo", [fx, fy], false);
	},

	// The actor uses what it carries: held down with one, let go with nothing, or a single press
	// and release without a value. The second value names what is used and is only read as that.
	use(ca) {
		this.actorDo(ca, "useCarried", [ca.length > 2 ? (ca[2] ? "hold" : "release") : "tap"], false);
	},

	// ------------------------------------------------------------ rooms, layers and areas

	layerViz(ca) {
		game.layerViz(ca[1], ca[2]);
		this.nexta = true;
	},

	// Kept from the original: only the first two values count, so a group that cannot be found
	// does nothing.
	groupViz(ca) {
		if (game.obj_groups[ca[1]] !== undefined) game.groupSetEnabled(game.obj_groups[ca[1]], ca[2]);
		this.nexta = true;
	},

	// Shows one level of the player's area. The level can come from the script's named values
	// with an at sign, or the game's with a dollar sign. A missing value is logged and skipped.
	enter_area_level(ca) {
		let lvl = ca[1];
		if (typeof lvl === "string" && lvl.charAt(0) === "@") lvl = this.temps[lvl.substring(1)];
		else if (typeof lvl === "string" && lvl.charAt(0) === "$") lvl = game.gameState[lvl.substring(1)];
		if (lvl === undefined) {
			console.log("scripty: " + JSON.stringify(ca) + " has no level " + ca[1] + ".");
			this.nexta = true;
			return;
		}
		game.areaSetLevel(lvl);
		this.nexta = true;
	},

	// Another room, entering at a named object, then a wait of one update while it is built.
	goto_room(ca) {
		game.gotoRoom(ca[1], this.trigger, ca[2], ca[3], ca[4]);
		this.curAction = ["waiting", 1];
	},

	// The actor jumps to a named object, by default keeping their offset from the caller, as from
	// one door to another, with an optional extra shift in pixels. The camera can keep its offset
	// from the actor, or from whoever it last followed, so the view does not jump.
	goto_obj(ca) {
		const to = game.allObjects[ca[1]];
		this.nexta = true;
		if (!this.actor || !to || !this.trigger) {
			console.log("scripty: goto_obj needs an actor, a caller and the object " + ca[1]);
			return;
		}
		game.gotoObj(this.actor, this.trigger, to, ca.length > 2 ? ca[2] : 1, ca.length > 3 ? ca[3] : 0,
			ca.length > 4 ? ca[4] : 0, ca.length > 5 ? ca[5] : 0);
	}
};

for (const name of SCRIPT_OPS_NOT_YET) {
	ScriptOps[name] = function () {
		Debug.todo("script action " + name);
		this.nexta = true;
	};
}

// Runs one script. Started by the world, which takes its first step at once, then steps every
// update in the order scripts started, until it runs out, ends early, or is destroyed.
class oScripty extends oBaseObject {
	constructor() {
		super();
		this.visible = false;
		this.script = [];
		// whoever started it, which the script calls itself
		this.trigger = null;
		this.actor = null;
		// the next action's place, and the action running
		this.curai = 0;
		this.curAction = undefined;
		// a count for the action running, such as a wait's updates or a loop's rounds
		this.step = 0;
		// the script's own named values
		this.temps = {};
		// a button can cut the script short, running the skip script instead
		this.skippable = false;
		this.skipScript = null;
		this.nexta = false;
		this.scrExit = false;
		// called once it finishes
		this.onDone = null;
		// the scripts this one is inside, each with its place and count to go back to
		this.upScripts = [];
		this.pausedone = 0;
	}

	// holds the script until unpaused
	pause() {
		this.pausedone = 0;
		this.curAction = ["paused"];
	}

	unpause() {
		this.pausedone = 1;
	}

	// Runs actions as part of this script, coming back to where it was once they run out.
	enter_subscript(subscr) {
		if (subscr.length > 0 && !Array.isArray(subscr[0])) subscr = [subscr];
		this.upScripts.push({ script: this.script, curai: this.curai, step: this.step });
		this.script = subscr;
		this.curai = 0;
		this.step = 0;
	}

	// Calls the actor's method by name with the values given and a callback last. Without the
	// method it says so and the action is passed over. A method that is not done at once says so
	// and calls back when it is, true if it managed. The script holds until then, and when it did
	// not manage and should stop there, the script ends instead, still calling its own callback.
	actorDo(ca, method, vals, stopOnFail) {
		const actor = this.actor;
		if (!actor || typeof actor[method] !== "function") {
			const from = this.trigger && this.trigger.name !== undefined ? this.trigger.name : "a script";
			console.log("scripty: " + from + " step " + JSON.stringify(ca) + " passed over, "
				+ (actor ? actor.constructor.name : "no actor") + " has no " + method + ".");
			this.nexta = true;
			return;
		}
		const done = (ok) => {
			if (this.destroyed) return;
			if (!ok && stopOnFail) this.scrExit = true;
			this.unpause();
		};
		if (actor[method](...vals, done) === SCRIPT_WAIT) this.pause();
		else this.nexta = true;
	}

	update() {
		// Cut short by a button: the skip script runs from its start instead, with nothing to
		// return to. The original ran its first action twice and could return into what it left.
		if (this.skippable && (game.uiController.iBtnX || game.uiController.iBtnB)) {
			this.script = Array.isArray(this.skipScript) ? this.skipScript : [];
			this.upScripts.length = 0;
			this.curai = 0;
			this.step = 0;
			this.curAction = undefined;
		}

		// ended early by an action, the rest is passed over
		this.nexta = true;
		while (this.nexta && !this.scrExit) {
			this.nexta = false;

			if (this.curAction === undefined) {
				// out of actions, back into the script this one was entered from, or done
				while (this.curai >= this.script.length) {
					if (this.upScripts.length === 0) {
						this.scrExit = true;
						break;
					}
					const up = this.upScripts.pop();
					this.script = up.script;
					this.curai = up.curai;
					this.step = up.step;
				}
				if (this.scrExit) break;
				this.curAction = this.script[this.curai++];
			}

			const ca = this.curAction;
			const type = Array.isArray(ca) ? ca[0] : undefined;
			if (type === "goto") {
				// to a place by number, or to a label by name here or in the scripts this one is inside
				let to = ca[1];
				if (typeof to === "string" && to.trim() !== "" && !isNaN(Number(to))) to = Number(to);
				if (typeof to === "string") {
					const label = to;
					to = this.script.findIndex((a) => a[0] === ".>" && a[1] === label);
					for (let ui = this.upScripts.length - 1; to < 0 && ui >= 0; ui--) {
						to = this.upScripts[ui].script.findIndex((a) => a[0] === ".>" && a[1] === label);
						if (to >= 0) {
							this.script = this.upScripts[ui].script;
							this.step = 0;
							this.upScripts.length = ui;
						}
					}
					// not found, carry on from here
					if (to < 0) to = this.curai;
				}
				this.curai = to;
				this.nexta = true;
			} else if (typeof type === "string" && type.charAt(0) === ".") {
				this.nexta = true;
			} else if (ScriptOps[type] === undefined) {
				console.log("scripty: " + type + " not known.");
				this.nexta = true;
			} else {
				ScriptOps[type].call(this, ca);
			}

			if (this.nexta) this.curAction = undefined;
		}

		if (this.scrExit) {
			if (this.onDone !== null) this.onDone();
			this.destroy();
		}
	}
}
