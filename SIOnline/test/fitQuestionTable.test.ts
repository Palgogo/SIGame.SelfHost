import fitQuestionTable from '../src/utils/fitQuestionTable';

describe('fitQuestionTable', () => {
	it('keeps a usual 5x5 round in one line per theme', () => {
		expect(fitQuestionTable([5, 5, 5, 5, 5], 408, 740).columns).toBe(5);
	});

	it('splits long rows when there are few themes', () => {
		expect(fitQuestionTable([3, 7, 6], 408, 740).columns).toBeLessThan(5);
	});

	it('uses fewer columns as questions are played', () => {
		const start = fitQuestionTable([5, 5, 5, 5, 5], 408, 740).columns;
		const end = fitQuestionTable([2, 1], 408, 740).columns;

		expect(end).toBeLessThan(start);
	});

	it('keeps theme names readable with many themes', () => {
		expect(fitQuestionTable(Array(9).fill(5), 360, 560).captionHeight).toBeGreaterThanOrEqual(34);
	});

	it('does not fail before the table is measured', () => {
		expect(fitQuestionTable([5, 5], 0, 0).columns).toBe(5);
		expect(fitQuestionTable([], 400, 700).columns).toBe(1);
	});
});
