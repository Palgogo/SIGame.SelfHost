// Browsers on iOS (Brave, Firefox, Chrome) inject their own scripts into every page.
// Errors of these scripts reach window.onerror but do not affect the game.
const injectedGlobals = ['__firefox__', '__gCrWeb'];

export default function isInjectedScriptError(message: string): boolean {
	return injectedGlobals.some(name => message.includes(name));
}
