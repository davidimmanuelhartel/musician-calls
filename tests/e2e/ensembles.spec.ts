import { test, expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, options);
const anon = createClient(url, key, options);
async function account() {
  const email = `ensemble-test-${crypto.randomUUID()}@example.com`;
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) throw error;
  const db = createClient(url, key, options);
  const auth = await db.auth.verifyOtp({ type: 'email', token_hash: data.properties.hashed_token });
  if (auth.error) throw auth.error;
  return { db, id: auth.data.user!.id, email };
}
function ensemblePayload(name = `Private Ensemble ${crypto.randomUUID()}`) {
  return {
    id: crypto.randomUUID(),
    name,
    venue: 'Private rehearsal hall',
    address: 'Private address',
    description: 'Wear black. Bring a stand.',
    compensation_type: 'paid',
    compensation_amount: 800,
    currency: 'DKK',
    organizer_name: 'Ensemble Owner',
  };
}
async function createEnsemble(
  owner: Awaited<ReturnType<typeof account>>,
  payload = ensemblePayload(),
) {
  const { data, error } = await owner.db.rpc('save_ensemble', { payload });
  if (error) throw error;
  return { id: data as string, payload };
}
async function signIn(page: Page, email: string, next: string) {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) throw error;
  await page.goto(
    `${process.env.APP_URL}/auth/confirm?locale=en&next=${encodeURIComponent(next)}&token_hash=${data.properties.hashed_token}`,
  );
  await page.waitForURL(`**${next}`);
}
function callPayload(ensemble_id?: string) {
  return {
    id: crypto.randomUUID(),
    ensemble_id,
    instrument: 'trombone',
    call_at: new Date(Date.now() + 86400000).toISOString(),
    performance_at: null,
  };
}

test('private ensemble membership gates calls, responses, defaults, edits, and removal', async () => {
  const owner = await account();
  const member = await account();
  const outsider = await account();
  const { id, payload } = await createEnsemble(owner);
  expect((await anon.from('ensembles').select('*')).error).not.toBeNull();
  expect((await outsider.db.from('ensembles').select('*').eq('id', id)).data).toEqual([]);
  expect(
    (await outsider.db.from('ensemble_members').select('*').eq('ensemble_id', id)).data,
  ).toEqual([]);
  expect((await outsider.db.rpc('ensemble_roster', { ensemble: id })).data).toEqual([]);
  expect((await owner.db.rpc('publish_call', { payload: callPayload() })).error?.message).toContain(
    'unauthorized',
  );
  expect(
    (await outsider.db.rpc('publish_call', { payload: callPayload(id) })).error?.message,
  ).toContain('unauthorized');
  expect(
    (await outsider.db.from('ensemble_members').insert({ ensemble_id: id, user_id: outsider.id }))
      .error,
  ).not.toBeNull();
  const invite = await owner.db.rpc('create_ensemble_invite', { ensemble: id });
  expect(invite.error).toBeNull();
  expect(
    (await member.db.rpc('join_ensemble', { token: invite.data, member_name: 'Member One' })).data,
  ).toBe(id);
  expect(
    (await member.db.rpc('join_ensemble', { token: invite.data, member_name: 'Member One' })).data,
  ).toBe(id);
  expect((await owner.db.rpc('ensemble_roster', { ensemble: id })).data).toHaveLength(2);
  const part = {
    ensemble: id,
    member_name: 'Member One',
    member_phone: '',
    player_instrument: 'trombone',
    player_part: 2,
  };
  expect((await outsider.db.rpc('save_member_profile', part)).error).not.toBeNull();
  expect((await member.db.rpc('save_member_profile', part)).error).toBeNull();
  expect((await owner.db.rpc('member_roster', { ensemble: id })).data).toContainEqual(
    expect.objectContaining({ user_id: member.id, instrument: 'trombone', part_number: 2 }),
  );
  expect((await outsider.db.rpc('member_roster', { ensemble: id })).data).toEqual([]);
  expect((await member.db.from('ensemble_invites').select('*')).error).not.toBeNull();
  expect(
    (await member.db.rpc('create_ensemble_invite', { ensemble: id })).error?.message,
  ).toContain('unauthorized');
  expect(
    (
      await member.db.rpc('save_ensemble', {
        ensemble: id,
        payload: { ...payload, name: 'Attempted change' },
      })
    ).error?.message,
  ).toContain('unauthorized');
  const input = {
    ...callPayload(id),
    ensemble_name: 'Forged name',
    organizer_name: 'Forged person',
  };
  const published = await member.db.rpc('publish_call', { payload: input });
  expect(published.error).toBeNull();
  const callId = published.data;
  const call = (await admin.from('calls').select('*').eq('id', callId).single()).data!;
  expect(call.ensemble_name).toBe(payload.name);
  expect(call.venue).toBe(payload.venue);
  expect(call.compensation_amount).toBeNull();
  expect(call.compensation_type).toBe('negotiable');
  expect(call.description).toBe('');
  expect(call.organizer_id).toBe(member.id);
  const contact = (await owner.db.from('call_contacts').select('*').eq('call_id', callId).single())
    .data!;
  expect(contact.name).toBe('Member One');
  expect(contact.email).toBe(member.email);
  expect(
    (
      await owner.db.rpc('save_ensemble', {
        ensemble: id,
        payload: { ...payload, name: 'Updated ensemble', venue: 'New hall' },
      })
    ).error,
  ).toBeNull();
  const snapshot = (await admin.from('calls').select('*').eq('id', callId).single()).data!;
  expect(snapshot.ensemble_name).toBe(payload.name);
  expect(snapshot.venue).toBe(payload.venue);
  const sub = await owner.db.rpc('save_substitute', {
    ensemble: id,
    payload: {
      id: crypto.randomUUID(),
      name: 'Musician',
      instrument: call.instrument,
      phone: '+4512345678',
    },
  });
  expect(sub.error).toBeNull();
  const invitation = await owner.db.rpc('invite_substitute', {
    call_id: callId,
    substitute: sub.data,
  });
  expect(invitation.error).toBeNull();
  expect(
    (
      await admin.rpc('submit_response', {
        payload: {
          call_id: callId,
          invite_token: invitation.data,
          availability: 'available',
        },
        ip_hash: crypto.randomUUID(),
      })
    ).error,
  ).toBeNull();
  const response = (await owner.db.from('responses').select('*').eq('call_id', callId).single())
    .data!;
  expect(response.name).toBe('Musician');
  expect(response.email).toBeNull();
  expect((await outsider.db.from('responses').select('*').eq('call_id', callId)).data).toEqual([]);
  expect(
    (await owner.db.rpc('select_musician', { call_id: callId, response_id: response.id })).error,
  ).toBeNull();
  expect(
    (await owner.db.rpc('remove_ensemble_member', { ensemble: id, member: owner.id })).error
      ?.message,
  ).toContain('unauthorized');
  expect(
    (await owner.db.rpc('remove_ensemble_member', { ensemble: id, member: member.id })).error,
  ).toBeNull();
  expect((await member.db.from('ensembles').select('*').eq('id', id)).data).toEqual([]);
  expect((await member.db.from('responses').select('*').eq('call_id', callId)).data).toEqual([]);
  expect(
    (await member.db.rpc('publish_call', { payload: callPayload(id) })).error?.message,
  ).toContain('unauthorized');
  expect(
    (await member.db.rpc('select_musician', { call_id: callId, response_id: response.id })).error
      ?.message,
  ).toContain('unauthorized');
  expect(
    (await member.db.rpc('join_ensemble', { token: invite.data, member_name: 'Member One' })).error
      ?.message,
  ).toContain('invalid_invite');
});

test('rotated and expired invitations cannot join; nonmembers cannot edit or delete members', async () => {
  const owner = await account();
  const member = await account();
  const { id, payload } = await createEnsemble(owner);
  const first = (await owner.db.rpc('create_ensemble_invite', { ensemble: id })).data;
  const second = (await owner.db.rpc('create_ensemble_invite', { ensemble: id })).data;
  expect(
    (await member.db.rpc('join_ensemble', { token: first, member_name: 'Musician' })).error
      ?.message,
  ).toContain('invalid_invite');
  expect(
    (await member.db.rpc('save_ensemble', { ensemble: id, payload })).error?.message,
  ).toContain('unauthorized');
  expect(
    (await member.db.rpc('remove_ensemble_member', { ensemble: id, member: owner.id })).error
      ?.message,
  ).toContain('unauthorized');
  expect(
    (
      await admin
        .from('ensemble_invites')
        .update({ expires_at: new Date(0).toISOString() })
        .eq('ensemble_id', id)
    ).error,
  ).toBeNull();
  expect(
    (await member.db.rpc('join_ensemble', { token: second, member_name: 'Musician' })).error
      ?.message,
  ).toContain('invalid_invite');
});

test('members join the existing private page and create simpler calls; drafts stay with their ensemble', async ({
  page,
  browser,
  request,
}) => {
  const owner = await account();
  const { id, payload } = await createEnsemble(owner);
  const second = await createEnsemble(owner, {
    ...ensemblePayload(),
    name: `Second ${crypto.randomUUID()}`,
    venue: 'Second venue',
  });
  await signIn(page, owner.email, `/en/ensembles/${id}`);
  await page.getByRole('link', { name: 'Members', exact: true }).click();
  await page.getByRole('button', { name: 'Create invite link', exact: true }).click();
  const invite = page.getByRole('textbox', { name: 'Create invite link', exact: true });
  await expect(invite).toHaveValue(/\/en\/join\//);
  const invitation = await invite.inputValue();
  const member = await account();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mp = await context.newPage();
  await mp.goto(`${process.env.APP_URL}/en/ensembles/${id}`);
  await expect(mp).toHaveURL(/\/en\/login/);
  await expect(mp.getByText(payload.venue, { exact: true })).toHaveCount(0);
  await mp.goto(invitation);
  await expect(mp.getByRole('heading', { name: 'Join ensemble', exact: true })).toBeVisible();
  await expect(mp.getByText(payload.name, { exact: true })).toHaveCount(0);
  await signIn(mp, member.email, new URL(invitation).pathname);
  await mp.getByLabel('Your name').fill('Orchestra Member');
  await mp.getByRole('button', { name: 'Join ensemble', exact: true }).click();
  await expect(mp.getByRole('heading', { name: payload.name, exact: true })).toBeVisible();
  await mp.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(mp.getByRole('link', { name: 'Edit ensemble', exact: true })).toHaveCount(0);
  await mp.getByRole('link', { name: 'Members', exact: true }).click();
  await expect(mp.getByRole('button', { name: 'Create invite link', exact: true })).toHaveCount(0);
  await mp.goto(`/en/calls/new?ensemble=${id}`);
  await expect(mp).toHaveURL(new RegExp(`ensemble=${id}`));
  await expect(mp.getByLabel('Your name')).toHaveCount(0);
  await expect(mp.getByLabel('Ensemble name')).toHaveCount(0);
  await expect(mp.getByText(payload.venue, { exact: true })).toBeVisible();
  await mp.getByRole('combobox', { name: 'Instrument *', exact: true }).selectOption('violin');
  await mp
    .getByLabel('Date', { exact: false })
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  await mp.getByRole('textbox', { name: 'Time *', exact: true }).fill('18:00');
  await mp.getByRole('button', { name: 'Create private call', exact: true }).click();
  await expect(mp.getByText('Private call created', { exact: false }).first()).toBeVisible();
  const callId = new URL(mp.url()).pathname.split('/').pop()!;
  const panel = mp.locator('#invite');
  await panel.getByLabel('Name').fill('Ella');
  await panel.getByLabel('Email').fill('ella@example.org');
  await panel.getByRole('button', { name: 'Save and invite' }).click();
  const email = panel.getByRole('link', { name: 'Email invite', exact: true });
  await expect(email).toHaveAttribute('href', /^mailto:ella@example.org\?/);
  const draft = new URL((await email.getAttribute('href'))!).searchParams.get('body')!;
  expect(draft).toContain(`/en/calls/${callId}?invite=`);
  await expect(panel.getByRole('link', { name: 'SMS' })).toHaveCount(0);
  await mp.reload();
  const confirmation = mp.waitForEvent('dialog').then(async (dialog) => {
    const message = dialog.message();
    await dialog.dismiss();
    return message;
  });
  await panel.getByRole('button', { name: 'Invite', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Invite', exact: true })).toBeEnabled();
  expect(await confirmation).toContain('previous link');
  expect((await request.get(draft.trim().split('\n').at(-1)!)).status()).toBe(200);
  await page.goto(`/en/ensembles/${id}?view=requests`);
  await expect(page.getByRole('heading', { name: 'Violin', exact: true })).toBeVisible();
  await page.goto(`/en/dashboard/${callId}`);
  await expect(page.getByRole('heading', { name: 'Responses (0)', exact: true })).toBeVisible();
  await page.goto(`/en/calls/new?ensemble=${id}`);
  await page.getByLabel('Position / chair').fill('First ensemble draft');
  await expect(page.getByText('Your draft is saved on this device.')).toBeVisible();
  await page.goto(`/en/calls/new?ensemble=${second.id}`);
  await expect(page.getByLabel('Position / chair')).toHaveValue('');
  await expect(
    page.locator('.saved-defaults').getByText('Second venue', { exact: true }),
  ).toBeVisible();
  await page.getByLabel('Position / chair').fill('Second ensemble draft');
  await expect(page.getByText('Your draft is saved on this device.')).toBeVisible();
  await page.goto(`/en/calls/new?ensemble=${id}`);
  await expect(page.getByLabel('Position / chair')).toHaveValue('First ensemble draft');
  await mp.goto(`${process.env.APP_URL}/en/calls/new?ensemble=${second.id}`);
  await expect(mp.getByRole('button', { name: 'Create private call', exact: true })).toHaveCount(0);
  await page.goto(`/en/ensembles/${id}`);
  await page.screenshot({ path: 'test-results/ensemble-desktop.png', fullPage: true });
  await mp.goto(`${process.env.APP_URL}/da/ensembles/${id}`);
  await mp.screenshot({ path: 'test-results/ensemble-mobile.png', fullPage: true });
  expect(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await context.close();
});

test('seating templates can be customized and reused for bilingual calls', async ({ page }) => {
  const owner = await account();
  await signIn(page, owner.email, '/en/ensembles/new');
  await page.getByLabel('Ensemble name').fill(`Seating ${crypto.randomUUID()}`);
  await page.getByLabel('Venue / location').fill('Seating test hall');
  await page.getByLabel('Your name').fill('Seating owner');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('combobox', { name: 'Ensemble type', exact: true }).selectOption('big_band');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByLabel('Instrument / chair', { exact: true })).toHaveCount(17);
  await page.getByLabel('Instrument / chair', { exact: true }).first().fill('Lead alto');
  await expect(page.getByRole('combobox', { name: 'Instrument', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove chair 17', exact: true }).click();
  await page.getByRole('button', { name: 'Create an ensemble', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/ensembles\/[a-f0-9-]+$/);
  const id = new URL(page.url()).pathname.split('/').pop()!;
  const ensemble = (await owner.db.from('ensembles').select('*').eq('id', id).single()).data!;
  expect(ensemble.ensemble_type).toBe('big_band');
  expect(ensemble.seating).toHaveLength(16);
  const invalid = await owner.db.rpc('save_ensemble', {
    ensemble: id,
    payload: { ...ensemble, seating: [{ instrument: 'invented', en: 'Bad', da: 'Bad' }] },
  });
  expect(invalid.error).not.toBeNull();
  await page.goto(`/da/calls/new?ensemble=${id}`);
  await page.getByRole('combobox', { name: 'Stemme i ensemblet *', exact: true }).selectOption('0');
  await page.getByRole('link', { name: 'EN', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Ensemble chair *', exact: true })).toHaveValue(
    '0',
  );
  await expect(page.getByRole('combobox', { name: 'Instrument *', exact: true })).toHaveCount(0);
  await page
    .getByLabel('Date', { exact: false })
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  await page.getByRole('textbox', { name: 'Time *', exact: true }).fill('18:00');
  await page.getByRole('button', { name: 'Create private call', exact: true }).click();
  await expect(page.getByText('Private call created', { exact: false }).first()).toBeVisible();
  const callId = new URL(page.url()).pathname.split('/').pop()!;
  const call = (await admin.from('calls').select('*').eq('id', callId).single()).data!;
  expect(call.instrument).toBe('saxophone');
  expect(call.position).toBe('Lead alto');
  await page.goto(`/en/ensembles/${id}/edit`);
  await expect(page.getByLabel('Instrument / chair', { exact: true }).first()).toHaveValue(
    'Lead alto',
  );
  await page.getByLabel('Instrument / chair', { exact: true }).first().fill('New chair name');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/en/ensembles/${id}$`));
  expect(
    (await admin.from('calls').select('position').eq('id', callId).single()).data!.position,
  ).toBe('Lead alto');
});

test('browser review: all seating templates in English and Danish on desktop and mobile', async ({
  page,
}) => {
  const owner = await account();
  await signIn(page, owner.email, '/en/ensembles/new');
  page.on('dialog', (dialog) => dialog.accept());
  for (const locale of ['en', 'da']) {
    await page.goto(`/${locale}/ensembles/new`);
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const contact = page.locator('.form-panel').last();
      await contact.scrollIntoViewIfNeeded();
      if (width === 1280) {
        const name = await contact.locator('input[name="organizer_name"]').boundingBox();
        const phone = await contact.locator('input[name="organizer_phone"]').boundingBox();
        expect(Math.abs(name!.y - phone!.y)).toBeLessThan(1);
      }
      await page.screenshot({ path: `test-results/contact-${locale}-${width}.png` });
    }

    for (const type of ['symphony', 'chamber', 'strings', 'wind', 'brass', 'big_band', 'custom']) {
      await page
        .getByRole('combobox', {
          name: locale === 'en' ? 'Ensemble type' : 'Ensembletype',
          exact: true,
        })
        .selectOption(type);
      const inputs = page.locator('.chair-editor-row input');
      const values = await inputs.evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLInputElement).value),
      );
      expect(values.length > 0).toBe(type !== 'custom');
      for (const label of values) {
        if (label.endsWith(' 1')) expect(values).toContain(label.slice(0, -1) + '2');
      }
      expect(await page.locator('.chair-editor-row select').count()).toBe(0);
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
      }
      if (type === 'big_band') {
        await inputs.last().scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/seating-${locale}-mobile.png` });
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.screenshot({ path: `test-results/seating-${locale}-desktop.png` });
      }
    }
  }
});

test('slim ensemble form links a real address result to its venue and keeps fees on calls', async ({
  page,
}) => {
  const owner = await account();
  await signIn(page, owner.email, '/en/ensembles/new');
  await expect(page.getByRole('combobox', { name: 'Compensation', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Additional information')).toHaveCount(0);
  await page.getByLabel('Ensemble name').fill(`Address ${crypto.randomUUID()}`);
  await page.getByLabel('Your name').fill('Address tester');
  const venue = page.getByRole('combobox', { name: 'Venue / location *', exact: true });
  await venue.fill('Falkoner Alle 9');
  await expect(page.locator('.venue-results').getByRole('option').first()).toContainText(
    '2000 Frederiksberg',
    {
      timeout: 20000,
    },
  );
  await venue.press('ArrowDown');
  await venue.press('Enter');
  await expect(venue).toHaveValue('Falkoner Alle 9, 2000 Frederiksberg, Denmark');
  await venue.fill('DR Koncerthuset');
  await expect(page.locator('.venue-address')).toHaveCount(0);
  await expect(page.locator('.venue-results').getByRole('option').first()).toContainText(
    'DR Koncerthuset',
    {
      timeout: 20000,
    },
  );
  await page.locator('.venue-results').getByRole('option').first().click();
  await expect(
    page.getByRole('combobox', { name: /Venue \/ location|Spillested \/ sted/ }),
  ).toHaveValue(/DR Koncerthuset, Emil Holms Kanal/);
  await page.screenshot({ path: 'test-results/venue-en-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Create an ensemble', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/ensembles\/[a-f0-9-]+$/);
  const id = new URL(page.url()).pathname.split('/').pop()!;
  await page.goto(`/da/ensembles/${id}/edit`);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole('combobox', { name: /Venue \/ location|Spillested \/ sted/ }),
  ).toHaveValue(/DR Koncerthuset, Emil Holms Kanal/);
  await page
    .getByRole('combobox', { name: 'Spillested / sted *', exact: true })
    .fill('DR Koncerthuset, Emil Holms Kanal, 1421 København, Danmark');
  await page.screenshot({ path: 'test-results/venue-da-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Gem ændringer', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/da/ensembles/${id}$`));
  await page.goto(`/en/calls/new?ensemble=${id}`);
  await expect(
    page
      .locator('.saved-defaults')
      .getByText('Emil Holms Kanal, 1421 København, Danmark', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Compensation', exact: true })).toHaveValue(
    'negotiable',
  );
  await expect(page.getByLabel('Additional information')).toBeVisible();
});

test('removing a member revokes access to their committed PDFs without permitting deletion', async () => {
  const owner = await account(),
    member = await account();
  const { id } = await createEnsemble(owner);
  const invite = await owner.db.rpc('create_ensemble_invite', { ensemble: id });
  expect(invite.error).toBeNull();
  expect(
    (await member.db.rpc('join_ensemble', { token: invite.data, member_name: 'Uploader' })).error,
  ).toBeNull();
  const payload = callPayload(id);
  const path = `${member.id}/${payload.id}/score.pdf`;
  const pdf = Buffer.from('%PDF-1.4\n%%EOF');
  expect(
    (
      await member.db.storage
        .from('call-pdfs')
        .upload(path, pdf, { contentType: 'application/pdf' })
    ).error,
  ).toBeNull();
  expect(
    (
      await member.db.rpc('publish_call', {
        payload,
        files: [{ filename: 'score.pdf', storage_path: path, size: pdf.length }],
      })
    ).error,
  ).toBeNull();
  expect((await member.db.storage.from('call-pdfs').download(path)).error).toBeNull();
  expect((await anon.storage.from('call-pdfs').download(path)).error).not.toBeNull();
  expect(
    (await owner.db.rpc('remove_ensemble_member', { ensemble: id, member: member.id })).error,
  ).toBeNull();
  expect((await member.db.storage.from('call-pdfs').download(path)).error).not.toBeNull();
  await member.db.storage.from('call-pdfs').remove([path]);
  expect((await owner.db.storage.from('call-pdfs').download(path)).error).toBeNull();
});

test('an expired sign-in retains the invitation and rejects external destinations', async ({
  request,
}) => {
  for (const locale of ['en', 'da']) {
    const join = `/${locale}/join/${'b'.repeat(64)}`;
    for (const next of [join, 'https://example.org']) {
      const query = new URLSearchParams({ locale, next, error: 'access_denied' });
      const response = await request.get(`/auth/confirm?${query}`, { maxRedirects: 0 });
      const location = new URL(response.headers().location);
      expect(location.pathname).toBe(`/${locale}/login`);
      expect(location.searchParams.get('error')).toBe('linkError');
      expect(location.searchParams.get('next')).toBe(next === join ? join : `/${locale}/ensembles`);
    }
  }
});

test('canceling Google sign-in keeps the private invitation for retry', async ({ request }) => {
  for (const locale of ['en', 'da']) {
    const next = `/${locale}/join/${'b'.repeat(64)}`;
    const query = new URLSearchParams({ locale, next, provider: 'google', error: 'access_denied' });
    const response = await request.get(`/auth/confirm?${query}`, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    const location = new URL(response.headers().location);
    expect(location.pathname).toBe(`/${locale}/login`);
    expect(location.searchParams.get('error')).toBe('googleError');
    expect(location.searchParams.get('next')).toBe(next);
  }
});

test('direct requests are restricted to one listed musician and roll back stale contacts', async () => {
  const owner = await account(),
    outsider = await account();
  const { id } = await createEnsemble(owner);
  const player = {
    name: 'Ella',
    email: 'ella@example.org',
    phone: '',
    instrument: 'violin',
    id: crypto.randomUUID(),
  };
  const second = { ...player, name: 'Sam', id: crypto.randomUUID() };
  for (const payload of [player, second])
    expect((await owner.db.rpc('save_substitute', { ensemble: id, payload })).error).toBeNull();
  const args = {
    ensemble: id,
    recipient: player.id,
    starts: new Date(Date.now() + 86400000).toISOString(),
    ends: null,
    expected: { ...player, requested_instrument: 'trombone', part_number: 3 },
  };
  expect((await outsider.db.rpc('request_substitute', args)).error).not.toBeNull();
  expect(
    (
      await owner.db.rpc('request_substitute', {
        ...args,
        expected: { ...player, email: 'changed@example.org' },
      })
    ).error,
  ).not.toBeNull();
  expect((await owner.db.from('calls').select('id').eq('ensemble_id', id)).data).toEqual([]);
  const { data, error } = await owner.db.rpc('request_substitute', args);
  expect(data).toMatchObject({ instrument: 'trombone', position: '3' });
  expect(error).toBeNull();
  const request = data as { id: string; token: string };
  expect(request.token).toMatch(/^[a-f0-9]{64}$/);
  expect(
    (await owner.db.rpc('invite_substitute', { call_id: request.id, substitute: second.id })).error,
  ).not.toBeNull();
});
