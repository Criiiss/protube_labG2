import { expect, test } from '@playwright/test';

test.describe('Search (US-05)', () => {
    test('finds a video of the catalogue by a word of its title', async ({ page }) => {
        await page.goto('/#/');
        await expect(page.getByRole('button', { name: /^Ver / }).first()).toBeVisible();
        const titles = await page
            .getByRole('button', { name: /^Ver / })
            .evaluateAll((covers) => covers.map((cover) => cover.getAttribute('aria-label')!.replace(/^Ver /, '')));
        const title = titles.find((candidate) => !candidate.includes('E2E'));
        test.skip(!title, 'The catalogue only has videos uploaded by the E2E tests');
        const word = title!
            .split(/\s+/)
            .filter((part) => /^[\p{L}\d]{4,}$/u.test(part))
            .sort((a, b) => b.length - a.length)[0] ?? title!;
        await page.getByRole('search').hover();
        const box = page.getByRole('combobox', { name: 'Buscar vídeos y canales' });
        await box.click();
        await box.fill(word);
        await box.press('Enter');
        await expect(page).toHaveURL(/#\/search\?/);
        await expect(page.getByRole('heading', { name: `Resultados para «${word}»` })).toBeVisible();
        await expect(page.getByRole('button', { name: `Ver ${title}` }).first()).toBeVisible();
    });

    test('shows a friendly message when nothing matches', async ({ page }) => {
        await page.goto('/#/search?q=zzqxwv_sin_resultados');
        await expect(page.getByRole('heading', { name: /Sin resultados/ })).toBeVisible();
    });
});