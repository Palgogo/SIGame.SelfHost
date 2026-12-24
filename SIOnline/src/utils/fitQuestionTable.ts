export interface QuestionTableLayout {
	/** Questions in one line. */
	columns: number;

	/** Height of a theme name, px. */
	captionHeight: number;
}

const GAP = 6;
const MIN_CAPTION_HEIGHT = 34;
const MAX_CAPTION_HEIGHT = 76;

/** Part of the table height given to theme names. */
const CAPTION_SHARE = 0.34;

/** Average width of a digit relative to the font size. */
const DIGIT_WIDTH = 0.65;

/**
 * Finds the number of columns that gives the largest prices on a narrow screen.
 * @param counts Number of questions left in each theme that is still shown.
 * @param width Table width, px.
 * @param height Table height, px.
 * @param digits Length of the longest price.
 */
export default function fitQuestionTable(counts: number[], width: number, height: number, digits = 3): QuestionTableLayout {
	const longest = Math.max(1, ...counts);

	if (counts.length === 0 || width <= 0 || height <= 0) {
		return { columns: longest, captionHeight: MIN_CAPTION_HEIGHT };
	}

	const captionHeight = Math.round(
		Math.min(MAX_CAPTION_HEIGHT, Math.max(MIN_CAPTION_HEIGHT, (height * CAPTION_SHARE) / counts.length))
	);

	let columns = longest;
	let bestFont = 0;

	// From the longest row down, so that equal results keep a theme in one line
	for (let candidate = longest; candidate >= 1; candidate--) {
		const lines = counts.reduce((sum, count) => sum + Math.ceil(count / candidate), 0);
		const cellWidth = width / candidate - GAP;
		const cellHeight = (height - captionHeight * counts.length) / lines - GAP;
		const font = Math.min(cellWidth / (digits * DIGIT_WIDTH), cellHeight * 0.8);

		if (font > bestFont) {
			bestFont = font;
			columns = candidate;
		}
	}

	return { columns, captionHeight };
}
