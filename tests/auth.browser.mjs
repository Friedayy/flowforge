import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';
import { isolated } from '../packages/database/tests/isolated.mjs';

const url = 'http://127.0.0.1:3000';
const backend = 'http://127.0.0.1:4000';
const screenshots = '.tools/screenshots/phase-03/';
test(
  'browser registration, session restoration, logout, and responsive screens',
  { timeout: 95000 },
  async (t) => {
    const db = await isolated();
    t.after(() => db.close());
    const api = spawn(process.execPath, ['apps/api/src/index.ts'], {
      stdio: 'ignore',
      env: {
        PATH: process.env.PATH,
        NODE_ENV: 'test',
        API_PORT: '4000',
        WEB_ORIGIN: url,
        BETTER_AUTH_URL: backend,
        BETTER_AUTH_SECRET: randomBytes(48).toString('hex'),
        DATABASE_URL: db.url,
      },
    });
    const web = spawn(
      process.execPath,
      [
        'node_modules/next/dist/bin/next',
        'start',
        '--hostname',
        '127.0.0.1',
        '--port',
        '3000',
      ],
      {
        cwd: 'apps/web',
        stdio: 'ignore',
        env: { PATH: process.env.PATH, NEXT_TELEMETRY_DISABLED: '1' },
      },
    );
    t.after(() => {
      api.kill();
      web.kill();
    });
    for (let i = 0; i < 100; i++) {
      if (api.exitCode !== null || web.exitCode !== null)
        throw Error('Free local ports 3000 and 4000 before testing');
      try {
        if (
          (await fetch(backend + '/ready')).ok &&
          (await fetch(url + '/login')).ok
        )
          break;
      } catch {
        /* startup */
      }
      await wait(100);
    }
    assert.ok(api.exitCode === null && web.exitCode === null);
    const brave = '/opt/brave-bin/brave';
    const browser = await chromium.launch({
      executablePath:
        process.env.BROWSER_EXECUTABLE ||
        (existsSync(brave) ? brave : undefined),
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(7000);
    await page.route('**/*', (route) =>
      [url, backend].includes(new URL(route.request().url()).origin)
        ? route.continue()
        : route.abort(),
    );
    const sizes = [
      [1440, 900],
      [1280, 800],
      [390, 844],
    ];
    async function capture(label) {
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(160);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await page.screenshot({
          path: screenshots + label + '-' + width + '.png',
          animations: 'disabled',
        });
      }
    }
    const button = (name) => page.getByRole('button', { name, exact: true });
    const password = randomUUID();
    const email = 'avery@example.invalid';
    await page.goto(url + '/dashboard');
    await page.waitForURL(url + '/login');
    await button('Sign in').waitFor();
    assert.equal(await button('Continue with Google').count(), 0);
    await capture('login');
    await page.getByRole('link', { name: 'Sign up' }).click();
    await button('Create account').waitFor();
    await capture('signup');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.equal(
      await page
        .locator('.bob')
        .first()
        .evaluate((el) => getComputedStyle(el).animationName),
      'none',
    );
    await button('Create account').click();
    await page.locator('form').getByRole('alert').waitFor();
    await page.getByLabel('Full name').fill('Avery Chen');
    await page.getByLabel('Email address').fill(email);
    const field = page.locator('input[name=password]');
    await field.fill(password);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.equal(await field.getAttribute('type'), 'text');
    await button('Hide password').click();
    await button('Create account').click();
    await page.waitForURL(/login\?registered/);
    await page.getByLabel('Email address').fill(email);
    await field.fill(randomUUID());
    await button('Sign in').click();
    await page.getByText('Email or password is incorrect.').waitFor();
    await field.fill(password);
    await page.route(backend + '/api/v1/me', async (route) => {
      await wait(350);
      await route.continue();
    });
    await button('Sign in').click();
    await page.getByText('Loading workspace…').waitFor();
    await page.getByText('Welcome, Avery').waitFor();
    await capture('dashboard');
    const cookie = (await page.context().cookies()).find((c) =>
      c.name.includes('session_token'),
    );
    assert.ok(cookie?.httpOnly && cookie.sameSite === 'Lax');
    assert.ok(
      await page.evaluate(
        () =>
          !document.cookie.includes('session_token') &&
          !JSON.stringify([localStorage, sessionStorage]).includes(
            'session_token',
          ),
      ),
    );
    await page.reload();
    await page.getByText('Welcome, Avery').waitFor();
    await button('Account').click();
    await page.getByText(email).waitFor();
    await button('Profile menu').click();
    await button('Sign out').click();
    await page.waitForURL(url + '/login');
    await page.goto(url + '/dashboard');
    await page.waitForURL(url + '/login');
    await page.goto(url + '/login?oauth=error');
    await page.getByText(/Google sign-in was cancelled/).waitFor();
    await page.getByLabel('Email address').fill(email);
    await field.fill(password);
    await button('Sign in').click();
    await page.getByText('Welcome, Avery').waitFor();
    await button('Profile menu').click();
    await button('Sign out all devices').click();
    await page.waitForURL(url + '/login');
    assert.equal(await db.client.session.count(), 0);
  },
);
