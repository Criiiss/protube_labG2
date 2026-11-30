import { expect, test } from '@playwright/test';
import { openFirstVideo } from './helpers';

test.describe('Comments (US-09)', () => {
    test('comment, like and reply on a video', async ({ page }) => {
        await openFirstVideo(page);
        const text = `Comentario E2E ${Date.now()}`;
        await page.getByLabel('Escribe un comentario').fill(text);
        await page.getByRole('button', { name: 'Comentar' }).click();
        const comment = page.locator('.comment-thread', { hasText: text }).first();
        await expect(comment).toBeVisible();
        await comment.getByRole('button', { name: 'Dar me gusta' }).click();
        await expect(comment.getByRole('button', { name: 'Quitar me gusta' })).toContainText('1');
        await comment.getByRole('button', { name: 'Responder', exact: true }).click();
        const reply = `Respuesta E2E ${Date.now()}`;
        await comment.getByPlaceholder('Escribe una respuesta...').fill(reply);
        await comment.getByRole('button', { name: 'Responder', exact: true }).click();
        await expect(page.getByText(reply)).toBeVisible();
        await page.reload();
        await expect(page.getByText(text)).toBeVisible();
        await expect(page.getByText(reply)).toBeVisible();
    });
});