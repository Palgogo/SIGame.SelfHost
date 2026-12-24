const CHECK_INTERVAL_MS = 200;
const KICK_DELAY_MS = 1000;
const ENOUGH_SECONDS = 6;

/** Tells whether playback from the beginning would not stop at once. */
export function isVideoReady(video: Pick<HTMLVideoElement, 'readyState' | 'duration' | 'buffered'>): boolean {
	if (video.readyState >= 4) { // HAVE_ENOUGH_DATA
		return true;
	}

	if (video.readyState < 2 || video.buffered.length === 0) {
		return false;
	}

	const end = video.buffered.end(video.buffered.length - 1);
	return end >= ENOUGH_SECONDS || (Number.isFinite(video.duration) && end >= video.duration - 0.5);
}

/**
 * Loads a paused video and calls onReady once. Returns a function that cancels the preparation.
 * iOS may load nothing for a paused video, so a silent start and pause make it begin.
 */
export default function prepareVideo(video: HTMLVideoElement, onReady: () => void): () => void {
	let waited = 0;
	let kicked = false;
	let cancelled = false;

	video.preload = 'auto';
	video.muted = true;

	const timer = setInterval(() => {
		if (isVideoReady(video)) {
			clearInterval(timer);
			onReady();
			return;
		}

		waited += CHECK_INTERVAL_MS;

		if (!kicked && waited >= KICK_DELAY_MS && video.readyState < 3) {
			kicked = true;

			video.play().then(() => {
				if (!cancelled) {
					video.pause();
					video.currentTime = 0;
				}
			}).catch(() => undefined); // The server starts without this screen after its own timeout
		}
	}, CHECK_INTERVAL_MS);

	return () => {
		cancelled = true;
		clearInterval(timer);
	};
}
