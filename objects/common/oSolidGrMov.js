// Solid ground that can be pushed top down, at a share of the pusher's speed. Each update it
// checks the top down walls, bounces its sideways speed back off a wall while losing a little,
// and moves. It only bounces sideways, never up and down the map, as in the original.

// Share of the pusher's speed this ground takes on.
const SOLID_GR_MOV_PUSH_ADJ = 0.8;
// Sideways speed lost on each bounce off a wall.
const SOLID_GR_MOV_WALL_BOUNCE_LOSS = 0.1;

class oSolidGrMov extends oSolidGr {
	constructor() {
		super();
		this.initMoveable();
		this.pushable = true;
		this.pushAdj = SOLID_GR_MOV_PUSH_ADJ;
	}

	update() {
		this.calcOnFloorAtWallTopd();
		if (this.atWall) {
			this.xspd = -sign(this.xspd) * Math.max(Math.abs(this.xspd) - SOLID_GR_MOV_WALL_BOUNCE_LOSS, 0);
		}
		this.moveThroughObjectsTopd(this.xspd, this.yspd, 0);
	}
}
oSolidGrMov.defaultSprite = "sSolidWhRotate";
