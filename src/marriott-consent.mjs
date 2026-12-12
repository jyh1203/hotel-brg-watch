export async function dismissMarriottConsent(page, { waitMs = 500 } = {}) {
  const banner = page.locator('#onetrust-banner-sdk').first();
  const visible = await banner.waitFor({ state: 'visible', timeout: waitMs }).then(() => true, () => false);
  if (!visible) return false;
  const reject = banner.locator('#onetrust-reject-all-handler').or(
    banner.getByRole('button', { name: /^(?:reject all(?: cookies)?|거부|모두 거부|선택 쿠키 거부)$/i })
  ).first();
  try {
    await reject.click({ timeout: 3500 });
    await banner.waitFor({ state: 'hidden', timeout: 3500 });
  } catch {
    throw new Error('marriott-cookie-consent-unresolved');
  }
  return true;
}
