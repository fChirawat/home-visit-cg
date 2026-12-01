// §11.1 text parity + §11.2 DOM-class parity: every role x page x representative argument.
import { expect, test } from '@playwright/test';
import { covStop } from '../coverage';
import { PAGE_MATRIX, appLogin, appUrl, bodyClasses, bodyText, newApp, newRef, refGo, resetApp, stripDates } from '../helpers';


for (const [role, pg, arg] of PAGE_MATRIX) {
  const name = `${role}.${pg}${arg ? '(' + arg + ')' : ''}`;
  test(`text+class parity ${name}`, async ({ browser, baseURL }) => {
    const { ctx: rc, page: ref } = await newRef(browser, undefined, true);
    await refGo(ref, role, pg, arg);
    const refText = stripDates(await bodyText(ref));
    const refCls = await bodyClasses(ref);
    await covStop(ref, 'parity › text+class parity ' + name);

    const { ctx: ac, page: app } = await newApp(browser, baseURL!);
    await resetApp(app);
    await appLogin(app, role);
    await app.goto(appUrl(role, pg, arg));
    const appText = stripDates(await bodyText(app));
    const appCls = await bodyClasses(app);

    expect(refText.length, 'reference text must not be empty').toBeGreaterThan(40);
    expect(refCls.length, 'reference must have classed elements').toBeGreaterThan(3);
    expect(appText, `text of ${name}`).toBe(refText);
    expect(appCls, `classes of ${name}`).toEqual(refCls);
    await rc.close();
    await ac.close();
  });
}

test('text parity login screen', async ({ browser, baseURL }) => {
  const { ctx: rc, page: ref } = await newRef(browser);
  const refText = await ref.locator('#app').innerText();
  const { ctx: ac, page: app } = await newApp(browser, baseURL!);
  await app.goto('/login');
  await app.waitForLoadState('networkidle');
  const appText = await app.locator('#app').innerText();
  expect(appText.replace(/\s+/g, ' ').trim()).toBe(refText.replace(/\s+/g, ' ').trim());
  await rc.close();
  await ac.close();
});
