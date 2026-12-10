import { expect, test } from '@playwright/test';
import path from 'node:path';
import { expectVideoPlays, videoState } from './player';

test.describe('Studio (US-06, US-07)', () => {
    test('upload a video, wait until FFmpeg processes it and play it', async ({ page }) => {
        test.setTimeout(180_000);
        const title = `Vídeo E2E ${Date.now()}`;

        await page.goto('/#/studio');
        await expect(page.getByRole('heading', { name: 'Studio', level: 1 })).toBeVisible();

        const fileInput = page.locator('.studio-drop input[type="file"]');
        await expect(fileInput).toBeEnabled(); // enabled once the upload limits have loaded
        await fileInput.setInputFiles(path.join(import.meta.dirname, '../fixtures/sample.mp4'));
        const titleField = page.getByLabel('Título');
        await expect(titleField).toHaveValue('sample');
        await titleField.fill(title);
        await page.getByLabel('Descripción').fill('Subido por el test E2E de Playwright');
        await page.getByLabel('Visibilidad').selectOption('PUBLIC');
        await page.getByRole('button', { name: 'Subir vídeo' }).click();

        const item = page.locator('.studio-list-item', { hasText: title });
        await expect(item).toBeVisible();
        await expect(item).toContainText('Listo', { timeout: 150_000 });

        await item.getByRole('link', { name: 'Ver vídeo' }).click();
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

        // The uploaded file really plays
        const video = page.locator('.watch-page video');
        await expect(video).toBeVisible();
        await expect(video).toHaveAttribute('aria-label', title);

        // Changing the quality
        for (const quality of ['720', '1080', '360']) {
            await page.getByLabel('Calidad').selectOption(quality);
            await expect.poll(async () => (await videoState(video)).src).toContain(`/${quality}.mp4`);
            await expectVideoPlays(video);
        }
    });
});