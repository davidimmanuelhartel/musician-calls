import { test, expect, type Page } from '@playwright/test';

const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const pdf = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF',
);
async function signIn(page: Page, email: string, next = '/en/ensembles') {
  let messageId = '';
  await expect
    .poll(async () => {
      const result = await page.request.get('http://127.0.0.1:55324/api/v1/messages');
      const data = await result.json();
      messageId =
        data.messages.find((message: { ID: string; To: { Address: string }[] }) =>
          message.To.some((to) => to.Address === email),
        )?.ID || '';
      return messageId;
    })
    .not.toBe('');
  const message = await (
    await page.request.get(`http://127.0.0.1:55324/api/v1/message/${messageId}`)
  ).json();
  const link = message.HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&');
  expect(link).toContain('/auth/confirm');
  await page.goto(link);
  await page.waitForURL(`**${next}`);
}

test('mobile: bilingual draft, PDF, verified publish, anonymous response, selection', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 844 });
  const suffix = crypto.randomUUID().slice(0, 8);
  const organizer = `organizer-${suffix}@example.com`;
  await page.goto('/en/calls/new');
  await expect(page).toHaveURL(/\/en\/login/);
  await page.getByLabel('Email').fill(organizer);
  await page.getByRole('button', { name: 'Send sign-in link' }).click();
  await expect(page.getByText('Check your inbox')).toBeVisible();
  await signIn(page, organizer);
  await page.getByRole('link', { name: 'Create an ensemble', exact: true }).click();
  await page.getByLabel('Ensemble name').fill(`Test Orchestra ${suffix}`);
  await page.getByLabel('Venue / location').fill('Frederiksberg Musikhus');
  await page.getByLabel('Your name').fill('Test Organizer');
  await page.locator('.weekdays label').first().click();
  await page.locator('[name=rehearsal_start]').fill('16:30');
  await page.locator('[name=rehearsal_end]').fill('21:00');
  await page.getByRole('button', { name: 'Create an ensemble', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: `Test Orchestra ${suffix}`, exact: true }),
  ).toBeVisible();
  const ensembleUrl = page.url();
  await expect(page.locator('#substitutes')).toBeVisible();
  await expect(page.locator('a[href*="calls/new"]')).toHaveCount(0);
  await expect(page.locator('#substitutes select')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add substitute', exact: true }).click();
  const directoryForm = page.locator('.substitute-form');
  await expect(page.getByRole('dialog')).toBeVisible();
  await directoryForm.getByLabel('Name').fill('David Musician');
  await directoryForm.getByLabel('Instrument').selectOption('trombone');
  await directoryForm.getByRole('textbox', { name: 'Phone', exact: true }).fill('+4512345678');
  await directoryForm.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('.substitute-row').getByText('David Musician')).toBeVisible();
  await page.getByRole('button', { name: 'Edit · David Musician' }).click();
  await directoryForm.getByLabel('Name').fill('Discard this');
  await page.keyboard.press('Escape');
  await expect(directoryForm).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  const search = page.getByRole('searchbox');
  await search.fill('David');
  await page.getByRole('button', { name: 'Edit · David Musician' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(directoryForm.getByLabel('Name')).toHaveValue('David Musician');
  await directoryForm.getByLabel('Name').press('Enter');
  await expect(directoryForm).toHaveCount(0);
  await expect(search).toHaveValue('David');
  await search.clear();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#substitutes').screenshot({ path: 'test-results/substitutes-mobile.png' });
  await page.getByRole('button', { name: 'Ask to play' }).click();
  const dialog = page.locator('dialog[open]');
  const parts = dialog.getByLabel('Instrument and part');
  await expect(parts.locator('option')).toHaveText([
    'Trombone',
    'Trombone 1',
    'Trombone 2',
    'Trombone 3',
    'Trombone 4',
    'Trombone …',
  ]);
  await dialog.getByLabel('Change instrument').selectOption('trumpet');
  await expect(parts.locator('option:checked')).toHaveText('Trumpet');
  await dialog.getByLabel('Change instrument').selectOption('trombone');
  await parts.selectOption('custom');
  await dialog.getByLabel('Part no.').fill('7');
  await expect(dialog.locator('.date-choices button')).toHaveCount(3);
  await expect(dialog.locator('.date-choices button').first()).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await dialog.getByRole('button', { name: 'Other date' }).click();
  await dialog.locator('input[type=date]').fill(tomorrow);
  await dialog.getByText('16:30–21:00').click();
  await dialog.getByRole('button', { name: 'Start +15 min' }).click();
  await expect(dialog.locator('[name=call_time]')).toHaveValue('16:45');
  await dialog.locator('[name=end_time]').fill('1630');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByRole('button', { name: 'Use regular time' }).click();
  await expect(dialog.getByText('16:30–21:00')).toBeVisible();
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  const directSms = await dialog.getByRole('link', { name: 'SMS' }).getAttribute('href');
  expect(decodeURIComponent(directSms!)).toContain('Test Organizer');
  expect(decodeURIComponent(directSms!)).toContain('Trombone 7');
  await expect(dialog.getByRole('link', { name: 'Email' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('link', { name: 'Requests', exact: true }).click();
  await expect(page.locator('.dashboard-row h3')).toHaveText('David Musician');
  // Exercise the legacy call editor by URL only.
  await page.goto('/en/calls/new?ensemble=' + new URL(ensembleUrl).pathname.split('/').pop());
  await expect(page).toHaveURL(/\/en\/calls\/new\?ensemble=/);
  await expect(page.getByLabel('Ensemble name')).toHaveCount(0);
  await expect(page.getByLabel('Your name')).toHaveCount(0);
  await page.getByLabel('Instrument', { exact: false }).selectOption('trombone');
  await page.getByLabel('Position / chair').fill('2nd Trombone');
  await page.getByLabel('Date', { exact: false }).fill(tomorrow);
  await page.getByRole('button', { name: 'Change time' }).click();
  await expect(page.locator('[name=end_time]')).toHaveValue('21:00');
  await page.locator('[name=call_time]').fill('18:00');
  await page.getByRole('button', { name: /Use regular time/ }).click();
  await page.locator('summary').filter({ hasText: 'Performance time' }).click();
  await page.getByLabel('Performance time').fill('19:30');
  await expect(page.getByLabel('Repertoire')).toHaveCount(0);
  await page
    .locator('.form-panel')
    .first()
    .screenshot({ path: 'test-results/call-essentials.png' });
  await page.getByRole('combobox', { name: 'Compensation', exact: true }).selectOption('paid');
  await page.getByLabel('Amount').fill('800');

  await page
    .getByLabel('Add PDFs')
    .setInputFiles({ name: 'Beethoven5.pdf', mimeType: 'application/pdf', buffer: pdf });
  await expect(page.getByText('Your draft is saved on this device.')).toBeVisible();
  await page.getByRole('link', { name: 'DA', exact: true }).click();
  await expect(page.getByLabel('Stemme / plads')).toHaveValue('2nd Trombone');
  await expect(page.getByText('Beethoven5.pdf', { exact: false }).first()).toBeVisible();
  await page.getByRole('link', { name: 'EN', exact: true }).click();
  await expect(page.getByLabel('Position / chair')).toHaveValue('2nd Trombone');
  await expect(page.getByRole('combobox', { name: 'Instrument *', exact: true })).toHaveValue(
    'trombone',
  );
  await page.route('**/storage/v1/object/call-pdfs/**', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Simulated upload failure' }),
    }),
  );
  await page.getByRole('button', { name: 'Create private call', exact: true }).click();
  await expect(page.locator('main [role="alert"]')).toContainText('A PDF could not be uploaded.');
  await expect(page).toHaveURL(/\/en\/calls\/new\?ensemble=/);
  await expect(page.getByText('Beethoven5.pdf', { exact: false }).first()).toBeVisible();
  await page.unroute('**/storage/v1/object/call-pdfs/**');
  await page.getByRole('button', { name: 'Create private call', exact: true }).click();
  await expect(page.getByText('Private call created', { exact: false }).first()).toBeVisible();
  const callId = new URL(page.url()).pathname.split('/').pop()!;
  await expect(page.getByText('800 DKK', { exact: true })).toBeVisible();
  const musician = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mp = await musician.newPage();
  expect((await mp.goto(`${process.env.APP_URL}/da/calls/${callId}`))!.status()).toBe(404);
  await page.getByRole('button', { name: 'Invite', exact: true }).click();
  const sms = page.getByRole('link', { name: 'SMS', exact: true });
  await expect(sms).toHaveAttribute('href', /^sms:\+4512345678\?body=/);
  const draft = new URL((await sms.getAttribute('href'))!).searchParams.get('body')!;
  expect(draft).toContain('2nd Trombone');
  expect(draft).toContain('16:30–21:00');
  await page.locator('.invitation-link').screenshot({ path: 'test-results/invitation-mobile.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  const ticket = page.locator('.ticket');
  await expect(ticket.getByRole('heading', { name: '2nd Trombone' })).toBeVisible();
  await expect(ticket.locator('time')).toContainText('16:30–21:00');
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const card = (await ticket.boundingBox())!;
    const actions = (await page.locator('#invite').boundingBox())!;
    if (width === 390) expect(actions.y).toBeGreaterThanOrEqual(card.y + card.height);
    else expect(actions.x).toBeGreaterThanOrEqual(card.x + card.width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const invitationUrl = draft.trim().split('\n').at(-1)!.replace('/en/calls/', '/da/calls/');
  await mp.goto(invitationUrl);
  await expect(mp.locator('html')).toHaveAttribute('lang', 'da');
  const link = mp.getByRole('link', { name: 'Beethoven5.pdf' });
  const pdfUrl = (await link.getAttribute('href'))!;
  expect((await mp.request.get(pdfUrl.split('?')[0])).status()).toBe(404);
  const pdfResult = await mp.request.get(pdfUrl);
  expect(pdfResult.status()).toBe(200);
  expect((await pdfResult.body()).subarray(0, 5).toString()).toBe('%PDF-');
  await expect(mp.locator('.respond-box input, .respond-box textarea')).toHaveCount(0);
  await mp.getByRole('button', { name: 'Nej', exact: true }).click();
  const reply = mp.locator('.respond-box [role=status]');
  await expect(reply).toContainText('Dit svar · Nej');
  await page.goto(`/en/dashboard/${callId}`);
  await expect(page.getByText('Unavailable', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Select musician' })).toHaveCount(0);
  await mp.reload();
  await expect(reply).toContainText('Dit svar · Nej');
  for (const choice of ['Måske', 'Ja']) {
    await mp.getByRole('button', { name: 'Ret svar' }).click();
    await mp.getByRole('button', { name: choice, exact: true }).click();
    await expect(reply).toContainText('Dit svar · ' + choice);
  }
  const stale = await musician.newPage();
  await stale.goto(invitationUrl);
  await stale.getByRole('button', { name: 'Ret svar' }).click();
  await page.goto(`/en/dashboard/${callId}`);
  await expect(page.getByRole('heading', { name: 'David Musician', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Select musician', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm selection', exact: true }).click();
  await expect(page.getByText('Position filled', { exact: true })).toBeVisible();
  await stale.getByRole('button', { name: 'Nej', exact: true }).click();
  await expect(stale.locator('main [role="alert"]')).toContainText(
    'Dette opslag modtager ikke længere svar.',
  );
  await mp.reload();
  await expect(mp.getByText('Pladsen er besat', { exact: true })).toBeVisible();
  await expect(mp.getByRole('button', { name: 'Ja', exact: true })).toHaveCount(0);
  await mp.goto(`${process.env.APP_URL}/en`);
  await expect(mp.getByText(`Test Orchestra ${suffix}`, { exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/dashboard-mobile.png', fullPage: true });
  await page.goto(ensembleUrl);
  await expect(page.locator('.directory details')).toHaveCount(0);
  await expect(page.locator('.player-part')).toHaveText('Trombone');
  await expect(page.locator('.player-tools a')).toHaveAttribute('href', 'tel:+4512345678');
  await page.getByRole('button', { name: 'Edit · David Musician' }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page
    .locator('.substitute-form')
    .getByRole('button', { name: 'Remove', exact: true })
    .click();
  await expect(page.locator('.substitute-row')).toHaveCount(0);
  expect((await mp.request.get(pdfUrl)).status()).toBe(404);
  expect((await mp.goto(invitationUrl))!.status()).toBe(404);
  await musician.close();
});

test('language detection, remembered choice, desktop and mobile layouts', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'da-DK' });
  const page = await context.newPage();
  await page.goto(`${process.env.APP_URL}/`);
  await expect(page).toHaveURL(/\/da$/);
  await page.getByRole('link', { name: 'EN', exact: true }).click();
  await page.goto(`${process.env.APP_URL}/`);
  await expect(page).toHaveURL(/\/en$/);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: 'test-results/home-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/home-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await context.close();
});
