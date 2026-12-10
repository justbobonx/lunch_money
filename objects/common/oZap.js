// A zap from the original: it keeps a list of whatever it hits, which nothing reads yet, and does
// nothing when its animation ends. Its picture has not been brought over yet, so it shows nothing
// for now.

class oZap extends oBaseObject {
	constructor() {
		super();
		// whatever it hits, kept as the original kept it
		this.holist = [];
	}
}
