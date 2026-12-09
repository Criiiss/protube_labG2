import { expect, test } from '@playwright/test';
import { login, openFirstVideo } from './helpers';
import { expectVideoPlays, videoState } from './player';

test.describe('Guest', () => {
    test('browses the catalogue and opens a video with its information', async ({ page }) => {
        await page.goto('/#/');
        await expect(page.getByRole('button', { name: /^Ver / }).first()).toBeVisible();

        const title = await openFirstVideo(page);
        await expect(page).toHaveURL(/#\/watch\?video=/);
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
        await expect(page.getByText(/visualizaciones/).first()).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Comentarios' })).toBeVisible();
    });

    test('plays a video imported by the videoGrabber', async ({ page }) => {
        await openFirstVideo(page);
        const video = page.locator('video.video-player');
        const unavailable = page.locator('.video-player-unavailable');

        let state = '';
        await expect
            .poll(async () => {
                if (await unavailable.isVisible()) return 'no file';
                try {
                    const media = await videoState(video);
                    if (media.error !== null) return (state = 'no file');
                    return (state = media.readyState >= 1 ? 'loaded' : '');
                } catch {
                    return '';
                }
            }, { timeout: 20_000 })
            .not.toBe('');
        test.skip(
            await unavailable.isVisible(),
            'There are no videoGrabber videos in the catalogue: start the app with ENV_PROTUBE_STORE_DIR pointing to them'
        );

        await expectVideoPlays(video);
    });

    test('a guest who tries to comment is sent to log in, keeping the way back to the video', async ({ page }) => {
        await openFirstVideo(page);
        const videoUrl = page.url();

        await page.getByLabel('Escribe un comentario').fill('Hola');
        await page.getByRole('button', { name: 'Comentar' }).click();

        await expect(page).toHaveURL(/#\/login\?redirect=/);
        expect(decodeURIComponent(page.url())).toContain(videoUrl.split('#')[1]);
    });

    test('filters the catalogue by category', async ({ page }) => {
        await page.goto('/#/');
        const bar = page.getByRole('navigation', { name: 'Categorías de vídeo' });
        await expect(bar.getByRole('button', { name: 'Todos' })).toBeVisible();
        await expect(bar.getByText('Cargando categorías…')).toHaveCount(0);
        test.skip((await bar.getByRole('button').count()) < 2, 'The catalogue has no categories');
        const category = bar.getByRole('button').nth(1);
        await category.click();
        await expect(category).toHaveAttribute('aria-pressed', 'true');
        await expect(bar.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'false');
    });

    test('wrong credentials show an error and keep the user logged out', async ({ page }) => {
        await login(page, 'nobody_e2e', 'WrongPassword1');
        await expect(page.getByRole('status')).toBeVisible();
        await expect(page.getByLabel('Menú de usuario')).toHaveCount(0);
    });

    test('Studio asks to log in first', async ({ page }) => {
        await page.goto('/#/studio');
        await expect(page).toHaveURL(/#\/login\?next=studio/);
        await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
    });
});