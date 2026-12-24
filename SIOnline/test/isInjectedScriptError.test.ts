import isInjectedScriptError from '../src/utils/isInjectedScriptError';

describe('isInjectedScriptError', () => {
	it('recognizes the reader script of Brave and Firefox on iOS', () => {
		expect(isInjectedScriptError('TypeError: undefined is not an object (evaluating \'window.__firefox__.reader\')')).toBe(true);
	});

	it('keeps errors of the game', () => {
		expect(isInjectedScriptError('TypeError: undefined is not an object (evaluating \'state.room.reader\')')).toBe(false);
	});
});
