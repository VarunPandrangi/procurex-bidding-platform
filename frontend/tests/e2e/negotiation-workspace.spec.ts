import { expect, test, type APIRequestContext } from '@playwright/test'
import { ACCOUNTS, loginAs } from './helpers'

async function apiLogin(request: APIRequestContext, account: keyof typeof ACCOUNTS) {
  const response = await request.post('/api/auth/login', { data: ACCOUNTS[account] })
  expect(response.ok()).toBeTruthy()
  return { Authorization: `Bearer ${(await response.json()).data.accessToken}` }
}

test('supplier invitation, original bid, negotiation round and recorded award', async ({ page, browser, request, baseURL }) => {
  const buyerHeaders = await apiLogin(request, 'buyer')
  const secondHeaders = await apiLogin(request, 'supplier2')
  const suppliers = (await (await request.get('/api/buyer/suppliers', { headers: buyerHeaders })).json()).data
  const first = suppliers.find((supplier: { company_name: string }) => supplier.company_name === 'Alpha Supplies Ltd')
  const second = suppliers.find((supplier: { company_name: string }) => supplier.company_name === 'Beta Manufacturing Co')
  expect(first && second).toBeTruthy()
  const title = 'Precision bearing supply'
  const rfq = await request.post('/api/buyer/rfqs', {
    headers: buyerHeaders,
    data: {
      title,
      payment_terms: 'Net 30 days',
      supplier_ids: [first.id, second.id],
      bid_open_at: new Date(Date.now() - 60_000).toISOString(),
      bid_close_at: new Date(Date.now() + 3600_000).toISOString(),
      items: [{ sl_no: 1, description: 'Precision bearing', uom: 'PCS', quantity: 10, last_price: 100 }],
    },
  })
  expect(rfq.ok()).toBeTruthy()
  const { id, items } = (await rfq.json()).data
  const enquiry = `/api/buyer/rfqs/${id}`
  const supplierRfq = `/api/supplier/rfqs/${id}`
  expect((await request.post(enquiry + '/publish', { headers: buyerHeaders })).ok()).toBeTruthy()
  const published = (await (await request.get(enquiry, { headers: buyerHeaders })).json()).data
  const invitation = published.suppliers.find((supplier: { supplier_id: string }) => supplier.supplier_id === first.id).access_token
  const invitePage = await browser.newPage({ baseURL })
  try {
    await invitePage.goto(`/access/${invitation}`)
    await expect(invitePage).toHaveURL(/\/login$/)
    await invitePage.getByLabel('Email address').fill(ACCOUNTS.supplier1.email)
    await invitePage.getByLabel('Password', { exact: true }).fill(ACCOUNTS.supplier1.password)
    await invitePage.getByRole('button', { name: 'Sign in' }).click()
    await expect(invitePage.getByRole('heading', { name: 'Supplier invitation' })).toBeVisible()
    await invitePage.getByRole('button', { name: 'Open enquiry' }).click()
    await expect(invitePage).toHaveURL(new RegExp(`/supplier/rfqs/${id}$`))
    await invitePage.reload()
    await expect(invitePage.getByRole('button', { name: 'Review & Accept' })).toBeVisible()
    expect(await invitePage.evaluate(() => sessionStorage.getItem('auth-store'))).toBeNull()

    const firstHeaders = await apiLogin(request, 'supplier1')
    const declarations = {
      declaration_rfq_terms: true, declaration_no_collusion: true, declaration_confidentiality: true,
    }
    for (const headers of [firstHeaders, secondHeaders]) {
      expect((await request.post(supplierRfq + '/accept', { headers, data: declarations })).ok()).toBeTruthy()
    }
    const originalBid = await request.post(supplierRfq + '/bids', { headers: firstHeaders, data: {
      items: [{ rfq_item_id: items[0].id, unit_price: 100 }],
    } })
    expect(originalBid.ok(), await originalBid.text()).toBeTruthy()

    await loginAs(page, 'buyer')
    await page.goto(`/buyer/rfqs/${id}`)
    await page.getByRole('button', { name: 'Close Early' }).click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alertdialog')).toBeHidden()
    await page.getByRole('button', { name: 'Close Early' }).click()
    await page.getByRole('button', { name: 'Close Enquiry' }).click()
    await page.getByRole('tab', { name: 'Overview', exact: true }).focus()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('tab', { name: 'Negotiations', exact: true })).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('button', { name: 'New negotiation round' }).click()
    await page.getByRole('checkbox', { name: /Alpha Supplies/ }).check()
    await page.getByRole('checkbox', { name: /Beta Manufacturing/ }).check()
    await page.getByRole('button', { name: 'Create negotiation round' }).click()
    await expect(page).toHaveURL(/\/buyer\/negotiations\//)
    const roundId = new URL(page.url()).pathname.split('/').at(-1)

    await invitePage.goto('/supplier')
    await invitePage.locator(`a[href="/supplier/negotiations/${roundId}"]`).click()
    await invitePage.getByLabel('Unit price for Precision bearing').fill('95')
    await invitePage.getByRole('button', { name: 'Submit offer' }).click()
    await expect(invitePage.getByText('Offer recorded.')).toBeVisible()
    await expect(page.getByRole('cell', { name: 'Alpha Supplies Ltd' })).toBeVisible()
    await expect(page.getByRole('cell', { name: '£950.00' })).toBeVisible()
    const original = await request.get(supplierRfq + '/ranking', { headers: firstHeaders })
    expect((await original.json()).data.own_total_price).toBe(1000)

    await page.getByRole('button', { name: 'Close negotiation' }).click()
    await page.getByRole('button', { name: 'Close bidding' }).click()
    await page.getByRole('combobox', { name: 'Supplier for all items' }).click()
    await page.getByRole('option', { name: /Alpha Supplies/ }).click()
    await page.getByRole('button', { name: 'Preview allocation' }).click()
    await expect(page.getByText('Estimated cost £950.00')).toBeVisible()
    await page.getByRole('button', { name: 'Finalise award' }).click()
    await page.getByRole('button', { name: 'Record final award' }).click()
    await expect(page.getByText('Award recorded in the enquiry audit log.')).toBeVisible()

    await page.goto('/buyer/kpis')
    const award = page.locator('tr').filter({ has: page.locator(`a[href="/buyer/rfqs/${id}"]`) })
    await expect(award).toContainText('AWARDED')
    await expect(award).toContainText(title)
    await expect(award.getByRole('cell', { name: '5%', exact: true })).toBeVisible()
    await page.getByRole('button', { name: /^Awaiting award/ }).click()
    await expect(award).toHaveCount(0)
    await page.getByRole('button', { name: /^All enquiries/ }).click()
    await expect(award).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export matching rows as CSV' }).click()
    const report = await download
    expect(report.suggestedFilename()).toMatch(/^enquiries-.*\.csv$/)
    const stream = await report.createReadStream()
    let csv = ''
    for await (const chunk of stream) csv += chunk.toString()
    expect(csv).toContain(`"${title}","AWARDED"`)

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(392)
  } finally {
    await invitePage.close()
  }
})
