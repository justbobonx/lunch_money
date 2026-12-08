// Tem, the side view player of the Out For Milk stages: a higher, floatier jump that falls
// faster, no sliding or crawling, and dying is just a fall away through everything. A hit knocks
// her back and she falls away dead; being eaten is left to whatever eats her.
// Each stage has a class of its own, so a stage can change how she dies there. Room settings
// still go on top of all of these.

const TEM_SIDE_SKIN = "tem";
const TEM_SIDE_MAX_JUMP = 2.7;
const TEM_SIDE_JUMP_RUN_BOOST = 0.3;
const TEM_SIDE_GRAVITY = 0.15;
// her top speed on each axis, high enough that a dead fall away gets going
const TEM_SIDE_MAX_SPEED = 8;
// how hard a hit knocks her back
const TEM_SIDE_HIT_FORCE = 4;

class oTemSide extends oCharSide {
	constructor() {
		super();
		this.skin = TEM_SIDE_SKIN;
		this.canSlide = false;
		this.crawlspd = 0;
		this.maxjumph = TEM_SIDE_MAX_JUMP;
		this.jumpRunBoost = TEM_SIDE_JUMP_RUN_BOOST;
		this.grav = TEM_SIDE_GRAVITY;
		this.deadfall = 1;
		this.maxspd = TEM_SIDE_MAX_SPEED;
	}

	acton(action, who) {
		if (action === "eat") return;
		if (action === "hit") {
			this.takeHit(who.x, who.y, TEM_SIDE_HIT_FORCE);
			this.killFall();
			return;
		}
		super.acton(action, who);
	}
}
oTemSide.defaultSprite = "tem_stand";

// The bee tree, where the bees knock her out of the tree.
class oTemSideBee extends oTemSide {}

// Under the sea.
class oTemSideSea extends oTemSide {}

// The jungle hunt.
class oTemSideJungle extends oTemSide {}
