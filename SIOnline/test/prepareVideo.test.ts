import prepareVideo, { isVideoReady } from '../src/utils/prepareVideo';

const video = (readyState: number, end: number, duration = 100) => ({
	readyState, duration, buffered: { length: end > 0 ? 1 : 0, start: () => 0, end: () => end },
	play: jest.fn().mockResolvedValue(undefined), pause: jest.fn(), currentTime: 0, muted: false, preload: '',
});

describe('prepareVideo', () => {
	beforeEach(() => {
		// Jest 28 replaces it, but it is read-only in new versions of Node
		Object.defineProperty(globalThis, 'performance', { configurable: true, writable: true, value: globalThis.performance });
		jest.useFakeTimers('legacy');
	});

	afterEach(() => jest.useRealTimers());

	it('waits for several seconds of a long video and for all of a short one', () => {
		expect(isVideoReady(video(2, 2))).toBe(false);
		expect(isVideoReady(video(2, 7))).toBe(true);
		expect(isVideoReady(video(2, 3, 3))).toBe(true);
		expect(isVideoReady(video(4, 1))).toBe(true);
		expect(isVideoReady(video(1, 0))).toBe(false);
	});

	it('reports readiness once', () => {
		const onReady = jest.fn();
		prepareVideo(video(4, 10) as unknown as HTMLVideoElement, onReady);
		jest.advanceTimersByTime(2000);
		expect(onReady).toHaveBeenCalledTimes(1);
	});

	it('starts a silent video that does not load and pauses it again', async () => {
		const v = video(1, 0);
		prepareVideo(v as unknown as HTMLVideoElement, jest.fn());
		jest.advanceTimersByTime(3000);
		await Promise.resolve();
		expect(v.muted).toBe(true);
		expect(v.play).toHaveBeenCalledTimes(1);
		expect(v.pause).toHaveBeenCalledTimes(1);
	});

	it('does not pause a video that was started for everybody meanwhile', async () => {
		const v = video(1, 0);
		const cancel = prepareVideo(v as unknown as HTMLVideoElement, jest.fn());
		jest.advanceTimersByTime(1400);
		cancel();
		await Promise.resolve();
		expect(v.play).toHaveBeenCalledTimes(1);
		expect(v.pause).not.toHaveBeenCalled();
	});
});
