import { expect, test as setup } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ACCOUNT_FILE, PASSWORD, USER_FILE, linkFromEmail, login, newAccount, solveCaptcha } from './helpers';

/** US-01: register, verify the email (read from Mailpit) and log in. The session is reused by the other tests. */
setup('a new user registers, verifies the email and logs in', async ({ page }) => {
    const account = newAccount();

    await page.goto('/#/register');
    await page.getByLabel('Nombre', { exact: true }).fill(account.name);
    await page.getByLabel('Nombre de usuario').fill(account.username);
    await page.getByLabel('Email', { exact: true }).fill(account.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await page.getByLabel('Confirmar contraseña').fill(PASSWORD);
    await page.getByLabel(/Fecha de nacimiento/).fill('2000-01-15');
    await page.getByRole('checkbox', { name: /Acepto los/ }).check();
    await solveCaptcha(page);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByRole('status')).toContainText('Revisa tu correo');

    // Unverified accounts cannot log in yet
    await login(page, account.username);
    await expect(page.getByRole('status')).toContainText('Verifica tu email');
    const link = await linkFromEmail(page, account.email, 'Verifica tu cuenta de protube');
    await page.goto(link.replace(/^https?:\/\/[^/]+/, ''));
    await page.getByRole('button', { name: 'Verificar email' }).click();
    await expect(page.getByRole('status')).toContainText('Email verificado');
    await login(page, account.username);
    await expect(page.getByLabel('Menú de usuario')).toBeVisible();
    mkdirSync('.auth', { recursive: true });
    writeFileSync(ACCOUNT_FILE, JSON.stringify(account));
    await page.context().storageState({ path: USER_FILE });
});