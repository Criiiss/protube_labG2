import { expect, type Locator } from '@playwright/test';

/** Reads a property of the <video> element (currentTime, paused, duration...). */
export const videoState = (video: Locator) =>
    video.evaluate((element: HTMLVideoElement) => ({
        readyState: element.readyState,
        duration: element.duration,
        currentTime: element.currentTime,
        paused: element.paused,
        ended: element.ended,
        error: element.error?.code ?? null,
        src: element.currentSrc,
    }));

/**
 * What a user does with the player: the file loads, it plays and the time moves on, it pauses and stays still,
 * and jumping to another point works. The buttons are the browser's own controls (<video controls>), so the test
 * drives the element the same way they do instead of clicking on pixels.
 */
export async function expectVideoPlays(video: Locator) {
    await expect.poll(async () => (await videoState(video)).readyState, { message: 'video metadata loaded' }).toBeGreaterThanOrEqual(1);
    const loaded = await videoState(video);
    expect(loaded.error, 'no media error').toBeNull();
    expect(loaded.duration).toBeGreaterThan(1);

    // Play (muted, as browsers only autoplay muted media without a real click)
    await video.evaluate((element: HTMLVideoElement) => {
        element.muted = true;
        return element.play();
    });
    await expect.poll(async () => (await videoState(video)).currentTime, { message: 'time moves on while playing' }).toBeGreaterThan(0.3);

    // Pause: it stops and the time does not move any more
    await video.evaluate((element: HTMLVideoElement) => element.pause());
    const paused = await videoState(video);
    expect(paused.paused).toBe(true);
    await video.page().waitForTimeout(500);
    expect((await videoState(video)).currentTime).toBeCloseTo(paused.currentTime, 1);

    // Seek: jump near the end, like dragging the progress bar
    const target = Math.max(0, loaded.duration - 1);
    await video.evaluate((element: HTMLVideoElement, time: number) => {
        element.currentTime = time;
    }, target);
    await expect.poll(async () => (await videoState(video)).currentTime, { message: 'seek' }).toBeGreaterThanOrEqual(target - 0.2);

    // Play until the end
    await video.evaluate((element: HTMLVideoElement) => element.play());
    await expect.poll(async () => (await videoState(video)).ended, { message: 'plays to the end', timeout: 10_000 }).toBe(true);
}