import { describe, expect, it } from "vitest"
import { InvalidRequestError, Page, type Topup } from "../src/index.js"
import { client } from "./support.js"

const ID = "pay_01KD7Q2M8XN4T6R9V3B5C7E1FH"
const topup: Topup = {
  id: ID,
  object: "topup",
  status: "created",
  amount: 500000,
  currency: "TZS",
  fee: null,
  net: null,
  phone: "+255712345000",
  prompt: false,
  checkout: null,
  reference: "FLOAT-DEC-03",
  description: "Balance top-up",
  failure: null,
  livemode: false,
  expires_at: "2026-12-03T10:30:00.000Z",
  succeeded_at: null,
  created_at: "2026-12-03T10:00:00.000Z",
  updated_at: "2026-12-03T10:00:00.000Z",
}
const body = { amount: 500000, phone: "+255712345000", prompt: false, reference: "FLOAT-DEC-03" }

describe("topups", () => {
  it("creates with the documented request and the idempotency key", async () => {
    const { client: c, http } = client()
    http.json(202, topup)
    const result = await c.topups.create(body, { idempotencyKey: "topup-1" })
    expect(http.last.init.method).toBe("POST")
    expect(new URL(http.last.url).pathname).toBe("/v1/topups")
    expect(http.lastHeader("Idempotency-Key")).toBe("topup-1")
    expect(http.lastHeader("Content-Type")).toBe("application/json")
    expect(http.lastBody()).toEqual(body)
    expect(result.id).toBe(ID)
    expect(result.checkout).toBeNull()
    expect(result.lastResponse.status).toBe(202)
  })

  it("generates an idempotency key when none is given", async () => {
    const { client: c, http } = client()
    http.json(202, topup)
    await c.topups.create(body)
    expect(http.lastHeader("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/)
  })

  it.each([
    [{ ...body, amount: 999 }],
    [{ ...body, amount: 10_000_001 }],
    [{ ...body, amount: 1000.5 }],
    [{ ...body, phone: "0712345000" }],
    [{ ...body, prompt: "yes" }],
    [{ ...body, currency: "USD" }],
    [{ ...body, reference: "x".repeat(121) }],
    [{ ...body, description: "x".repeat(256) }],
    [{ ...body, expires_in: 59 }],
    [{ ...body, expires_in: 86401 }],
  ])("rejects invalid params before sending", async (params) => {
    const { client: c, http } = client()
    await expect(c.topups.create(params as never)).rejects.toBeInstanceOf(InvalidRequestError)
    expect(http.requests).toHaveLength(0)
  })

  it("requires phone", async () => {
    const { client: c } = client()
    await expect(c.topups.create({ amount: 5000 } as never)).rejects.toBeInstanceOf(InvalidRequestError)
  })

  it("gets one top-up and exposes checkout", async () => {
    const { client: c, http } = client()
    const checkout = { pay_token: "80008000", qr: "000201010212", url: "https://pay.example/x" }
    http.json(200, { ...topup, status: "requires_action", checkout })
    const result = await c.topups.get(ID)
    expect(http.last.init.method).toBe("GET")
    expect(new URL(http.last.url).pathname).toBe(`/v1/topups/${ID}`)
    expect(result.checkout).toEqual(checkout)
    expect(http.lastHeader("Idempotency-Key")).toBeNull()
  })

  it("rejects a malformed id", async () => {
    const { client: c } = client()
    await expect(c.topups.get("../payments")).rejects.toBeInstanceOf(InvalidRequestError)
  })

  it("lists and auto-pages with the same limit", async () => {
    const { client: c, http } = client()
    http.json(200, { object: "list", data: [{ ...topup, id: "pay_1" }], has_more: true, next_cursor: "c2" })
    http.json(200, { object: "list", data: [{ ...topup, id: "pay_2" }], has_more: false, next_cursor: null })
    const page = await c.topups.list({ limit: 1 })
    expect(page).toBeInstanceOf(Page)
    expect(new URL(http.requests[0]!.url).pathname).toBe("/v1/topups")
    const ids: string[] = []
    for await (const t of page) ids.push(t.id)
    expect(ids).toEqual(["pay_1", "pay_2"])
    expect(http.requests[1]!.url).toBe("https://api.test.invalid/v1/topups?limit=1&cursor=c2")
  })
})
