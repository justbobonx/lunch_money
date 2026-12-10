// A bank of fog in the tile adventure: its opacity swells and fades slowly and it creeps sideways,
// one way for a while then back, as the swing turns.

// The middle opacity and how far either way it swings.
const FOG_MID = 0.2;
const FOG_DEV = 0.15;
// Each fog swings at its own slow speed, picked between these.
const FOG_SPEED_MIN = 0.004;
const FOG_SPEED_MAX = 0.007;
// How far it creeps sideways each update.
const FOG_DRIFT = 0.01;

class eaoFog extends oFxFadeWaver {
	constructor() {
		super();
		this.mida = FOG_MID;
		this.deva = FOG_DEV;
		this.sinspd = rng.randomRange(FOG_SPEED_MIN, FOG_SPEED_MAX);
	}

	update() {
		super.update();
		this.x += FOG_DRIFT * sign(Math.sin(game.frames * this.sinspd + this.sinoff));
	}
}
eaoFog.defaultSprite = "eas_fog";
