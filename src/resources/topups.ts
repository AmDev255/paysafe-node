import type { RequestOptions } from "../http/options.js"
import type { WithResponse } from "../http/response.js"
import type { CreateTopupParams, ListTopupsParams, Topup } from "../models.js"
import type { Page } from "../page.js"
import * as validate from "../validate.js"
import { Resource } from "./base.js"

export const MIN_TOPUP_AMOUNT = 1000
export const MAX_TOPUP_AMOUNT = 10_000_000

export class Topups extends Resource {
  /**
   * Opens a top-up into your own balance (202 Accepted). An Idempotency-Key is generated when none is given.
   * `checkout` is null in the first response; call `get` a moment later to read it.
   */
  async create(params: CreateTopupParams, options?: RequestOptions): Promise<WithResponse<Topup>> {
    const p = params as unknown as Record<string, unknown>
    validate.required(p, ["amount", "phone"])
    validate.amount(params.amount, MIN_TOPUP_AMOUNT, MAX_TOPUP_AMOUNT)
    validate.phone(params.phone, "phone")
    validate.boolean(p, "prompt")
    validate.enumValue(p, "currency", ["TZS"])
    validate.string(p, "reference", 1, 120)
    validate.string(p, "description", 1, 255)
    if (params.expires_in !== undefined) validate.amount(params.expires_in, 60, 86400, "expires_in")
    const response = await this.transport.request("POST", this.path("topups"), {}, p, Resource.withKey(options))
    return this.object<Topup>(response)
  }

  async list(params: ListTopupsParams = {}, options?: RequestOptions): Promise<Page<Topup>> {
    const p = params as Record<string, unknown>
    const response = await this.transport.request("GET", this.path("topups"), this.query(p), null, options)
    return this.page<Topup>(response, (cursor) => this.list({ ...params, cursor }, options))
  }

  /** The id is the id of the underlying payment (`pay_…`). */
  async get(id: string, options?: RequestOptions): Promise<WithResponse<Topup>> {
    const response = await this.transport.request("GET", this.path("topups", validate.id(id)), {}, null, options)
    return this.object<Topup>(response)
  }
}
