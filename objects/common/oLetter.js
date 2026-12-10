// A letter that can be changed. While it is in view, up moves it on through the alphabet and down
// moves it back, wrapping round at both ends. It draws its letter in the middle of its area, and
// two yellow lines above and below it while in view. Its area is its placed size, so the room
// can make it as big as it likes.

// The first letter's code, how many letters there are, and the code it shows to begin with.
const LETTER_FIRST = 65;
const LETTER_COUNT = 26;
const LETTER_START = 65;

// How it is drawn: the font and the colour and opacity of the letter.
const LETTER_FONT = "ftTiny";
const LETTER_COLOR = "#ffffff";
const LETTER_ALPHA = 1;
// The letter sits a pixel right of the middle of its area.
const LETTER_OFFSET_X = 1;

// The lines drawn while in view, a pixel wide: their colour and opacity.
const LETTER_LINE_COLOR = "#ffff00";
const LETTER_LINE_ALPHA = 0.6;

class oLetter extends oIaBgObject {
	constructor() {
		super();
		this.step = 0;
		this.curLetter = LETTER_START;
	}

	update() {
		if (!this.inview) return;

		let adj = 0;
		const con = game.guy.con;
		if (con.iUpP) adj = 1;
		if (con.iDownP) adj = -1;
		this.curLetter = LETTER_FIRST + ((this.curLetter - LETTER_FIRST + LETTER_COUNT + adj) % LETTER_COUNT);
	}

	draw() {
		const w = this.sprite_width;
		const h = this.sprite_height;

		Draw.setFont(LETTER_FONT);
		Draw.alpha = LETTER_ALPHA;
		Draw.color = LETTER_COLOR;
		Draw.halign = "center";
		Draw.valign = "middle";
		Draw.textTransformed(this.x + LETTER_OFFSET_X + Math.ceil(w / 2), this.y + Math.ceil(h / 2),
			String.fromCharCode(this.curLetter), -1, -1, 1, 1, this.ang);

		if (this.inview) {
			Draw.alpha = LETTER_LINE_ALPHA;
			Draw.color = LETTER_LINE_COLOR;
			Draw.rectangle(this.x, this.y, this.x + w, this.y, 0);
			Draw.rectangle(this.x, this.y + h, this.x + w, this.y + h, 0);
		}

		Draw.alpha = 1;
		Draw.halign = "left";
		Draw.valign = "top";
	}
}
oLetter.defaultSprite = "sBlankOr";
