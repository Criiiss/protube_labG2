import { expect, type Page } from '@playwright/test';

export const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';
export const PASSWORD = 'E2ePassword1';
export const USER_FILE = '.auth/user.json';
export const ACCOUNT_FILE = '.auth/account.json';

/** A new username/email for every run, so tests can be repeated against the same database. */
export function newAccount() {
    const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
    return { name: 'E2E Tester', username: `e2e_${id}`.slice(0, 20), email: `e2e_${id}@protube.test` };
}

/** Waits for the email sent to `to` in Mailpit and returns the protube link inside it. */
export async function linkFromEmail(page: Page, to: string, subject: string): Promise<string> {
    let link = '';
    await expect
        .poll(
            async () => {
                const search = await page.request.get(`${MAILPIT_URL}/api/v1/search`, {
                    params: { query: `to:"${to}" subject:"${subject}"` },
                });
                const messages = (await search.json()).messages ?? [];
                if (messages.length === 0) return '';
                const message = await page.request.get(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`);
                link = (await message.json()).Text.match(/https?:\/\/\S+/)?.[0] ?? '';
                return link;
            },
            { message: `email "${subject}" to ${to}`, timeout: 20_000 }
        )
        .not.toBe('');
    return link;
}

/** The registration captcha is a sum ("¿Cuánto es 3 + 4?"): read it and solve it. */
export async function solveCaptcha(page: Page) {
    const label = page.locator('.captcha-block .form-field span');
    await expect(label).toHaveText(/¿Cuánto es \d+ \+ \d+\?/);
    const [, a, b] = (await label.textContent())!.match(/(\d+) \+ (\d+)/)!;
    await page.locator('input[name="captcha"]').fill(String(Number(a) + Number(b)));
}

export async function login(page: Page, identifier: string, password = PASSWORD) {
    await page.goto('/#/login');
    await page.getByLabel('Email o nombre de usuario').fill(identifier);
    await page.getByLabel('Contraseña', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Entrar' }).click();
}

/** Opens the first video of the home page and returns its title. */
export async function openFirstVideo(page: Page): Promise<string> {
    await page.goto('/#/');
    const cover = page.getByRole('button', { name: /^Ver / }).first();
    await expect(cover).toBeVisible();
    const title = (await cover.getAttribute('aria-label'))!.replace(/^Ver /, '');
    await cover.click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    return title;
}