import IGameServerClient from './IGameServerClient';
import PackageInfo from './contracts/PackageInfo';
import PackageType from './contracts/PackageType';
import GameCreationResultCode from './contracts/GameCreationResultCode';
import RunGameRequest from './contracts/RunGameRequest';
import RunGameResponse from './contracts/RunGameResponse';
import RunGameRequest2 from './models/RunGameRequest2';
import ServerTimeSettings from './contracts/ServerTimeSettings';
import TimeSettings from './models/TimeSettings';

/** Uploads a profile image to the same server as the game. */
export async function uploadLocalAvatar(serverUri: string, data: Blob): Promise<string> {
	const response = await fetch(`${serverUri.replace(/\/$/, '')}/api/local/avatars`, {
		method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: data,
	});
	const result = await response.json();
	if (!response.ok) throw new Error(result.error || `Avatar upload failed: ${response.status}`);
	if (typeof result.uri !== 'string' || !result.uri) throw new Error('Server returned no avatar URI');
	return result.uri;
}

/** Preserves the desktop client's timer meanings when sending the v2 contract. */
export function toContractTimeSettings(settings: ServerTimeSettings): TimeSettings {
	return {
		questionSelection: settings.timeForChoosingQuestion,
		themeSelection: settings.timeForChoosingFinalTheme,
		playerSelection: settings.timeForGivingACat,
		buttonPressing: settings.timeForThinkingOnQuestion,
		buttonsAccepting: settings.buttonsAccepting,
		answering: settings.timeForPrintingAnswer,
		soloAnswering: settings.timeForThinkingOnSpecial,
		hiddenAnswering: settings.timeForFinalThinking,
		stakeMaking: settings.timeForMakingStake,
		showmanDecision: settings.timeForShowmanDecisions,
		round: settings.timeOfRound,
		buttonBlocking: settings.timeForBlockingButton,
		reflection: settings.timeForRightAnswer,
		image: settings.imageTime,
		partialImage: settings.partialImageTime,
		appellation: settings.timeForShowmanDecisions,
	};
}

// Cloudflare refuses requests above 100 MB on its free plan
export const PACKAGE_PART_SIZE = 50 * 1024 * 1024;
const PART_ATTEMPTS = 3;

async function checkUpload(response: Response): Promise<Response> {
	if (response.ok) {
		return response;
	}

	const result = await response.json().catch(() => ({}));
	throw new Error(result.error || `Package upload failed: ${response.status}`);
}

async function uploadInParts(root: string, data: Blob, onProgress?: (progress: number) => void): Promise<Response> {
	const start = await checkUpload(await fetch(`${root}/api/local/uploads?size=${data.size}`, { method: 'POST' }));
	const { uploadId } = await start.json();

	for (let offset = 0; offset < data.size; offset += PACKAGE_PART_SIZE) {
		const body = data.slice(offset, offset + PACKAGE_PART_SIZE);

		for (let attempt = 1; ; attempt += 1) {
			try {
				// eslint-disable-next-line no-await-in-loop
				await checkUpload(await fetch(`${root}/api/local/uploads/${uploadId}?offset=${offset}`, {
					method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body,
				}));

				break;
			} catch (error) {
				if (attempt === PART_ATTEMPTS) {
					throw error;
				}
			}
		}

		onProgress?.(Math.min(1, (offset + body.size) / data.size));
	}

	return checkUpload(await fetch(`${root}/api/local/uploads/${uploadId}/finish`, { method: 'POST' }));
}

/** Uploads SIQ directly to the local server, which replaces the external SIContent service. */
export async function uploadLocalPackage(
	serverUri: string,
	data: Blob,
	onProgress?: (progress: number) => void,
): Promise<PackageInfo> {
	const root = serverUri.replace(/\/$/, '');

	const response = data.size > PACKAGE_PART_SIZE
		? await uploadInParts(root, data, onProgress)
		: await checkUpload(await fetch(`${root}/api/local/packages`, {
			method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: data,
		}));

	const result = await response.json();

	if (typeof result.packageId !== 'string' || !result.packageId) {
		throw new Error('Server returned no package ID');
	}

	return { type: PackageType.LibraryItem, uri: result.packageId, contentServiceUri: null, secret: null, source: null };
}

/** Adapts v2 creation results to the existing join flow while retaining v1 for official servers. */
export async function runConfiguredGame(
	client: Pick<IGameServerClient, 'runGameAsync' | 'runGame2Async'>,
	request2: RunGameRequest2,
	request1: RunGameRequest,
	selfHosted: boolean,
): Promise<RunGameResponse> {
	if (!selfHosted) {
		return client.runGameAsync(request1);
	}

	const result = await client.runGame2Async(request2);

	return result.isSuccess
		? { isSuccess: true, ...result.response, hostUri: result.response.hostUri || '', errorType: GameCreationResultCode.Ok }
		: { isSuccess: false, hostUri: '', gameId: -1, isHost: false, errorType: result.error.code };
}
