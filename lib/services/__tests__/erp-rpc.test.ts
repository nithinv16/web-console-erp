/**
 * Tests for the transactional ERP command bridge.
 *
 * These cover the contract that matters for correctness:
 *  - a missing function falls back (so the app still works pre-migration),
 *  - a genuine business error does NOT fall back (so an operation cannot be
 *    applied twice through the legacy path),
 *  - SQLSTATEs map onto the right application error codes.
 */

import {
  callErpCommand,
  isMissingRpcError,
  buildRequestId,
  newRequestId,
  generateUuid,
} from '../erp-rpc'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

const clientReturning = (response: any) => ({
  rpc: jest.fn().mockResolvedValue(response),
})

describe('erp-rpc', () => {
  describe('isMissingRpcError', () => {
    it('detects an undefined function by SQLSTATE', () => {
      expect(isMissingRpcError({ code: '42883' })).toBe(true)
    })

    it('detects the PostgREST schema-cache miss', () => {
      expect(isMissingRpcError({ code: 'PGRST202' })).toBe(true)
      expect(
        isMissingRpcError({ message: 'Could not find the function public.erp_reserve_inventory' })
      ).toBe(true)
    })

    it('does not treat a business rule violation as a missing function', () => {
      expect(isMissingRpcError({ code: '23514', message: 'Insufficient inventory' })).toBe(false)
    })

    it('handles null/undefined safely', () => {
      expect(isMissingRpcError(null)).toBe(false)
      expect(isMissingRpcError(undefined)).toBe(false)
    })
  })

  describe('callErpCommand', () => {
    it('returns the RPC payload when the command exists', async () => {
      const client = clientReturning({ data: { reserved_quantity: 50 }, error: null })

      const result = await callErpCommand(client, 'erp_reserve_inventory', { p_quantity: 10 })

      expect(result.available).toBe(true)
      expect(result.data).toEqual({ reserved_quantity: 50 })
      expect(client.rpc).toHaveBeenCalledWith('erp_reserve_inventory', { p_quantity: 10 })
    })

    it('reports unavailable when the function is not installed', async () => {
      const client = clientReturning({ data: null, error: { code: '42883' } })

      const result = await callErpCommand(client, 'erp_reserve_inventory', {})

      expect(result.available).toBe(false)
    })

    it('reports unavailable when the client cannot issue RPCs', async () => {
      const result = await callErpCommand({ from: jest.fn() }, 'erp_reserve_inventory', {})
      expect(result.available).toBe(false)
    })

    it('throws instead of falling back on a business rule violation', async () => {
      const client = clientReturning({
        data: null,
        error: { code: '23514', message: 'Insufficient inventory available for reservation' },
      })

      await expect(
        callErpCommand(client, 'erp_reserve_inventory', {})
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Insufficient inventory available for reservation',
      })
    })

    it('maps a concurrent-modification failure to CONFLICT', async () => {
      const client = clientReturning({
        data: null,
        error: { code: '40001', message: 'Sales order changed concurrently; please retry' },
      })

      await expect(callErpCommand(client, 'erp_confirm_sales_order', {})).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
      })
    })

    it('maps a not-found failure to NOT_FOUND', async () => {
      const client = clientReturning({ data: null, error: { code: 'P0002', message: 'not found' } })

      await expect(callErpCommand(client, 'erp_ship_sales_order', {})).rejects.toMatchObject({
        code: ErrorCode.NOT_FOUND,
      })
    })

    it('maps a permission failure to AUTHORIZATION_ERROR', async () => {
      const client = clientReturning({
        data: null,
        error: { code: '42501', message: 'Access denied for company x' },
      })

      await expect(callErpCommand(client, 'erp_record_payment', {})).rejects.toMatchObject({
        code: ErrorCode.AUTHORIZATION_ERROR,
      })
    })

    it('strips the PL/pgSQL CONTEXT block from the message', async () => {
      const client = clientReturning({
        data: null,
        error: {
          code: '23514',
          message: 'Payment exceeds invoice balance\nCONTEXT: PL/pgSQL function erp_record_payment',
        },
      })

      await expect(callErpCommand(client, 'erp_record_payment', {})).rejects.toMatchObject({
        message: 'Payment exceeds invoice balance',
      })
    })
  })

  describe('buildRequestId', () => {
    it('joins the provided parts and ignores empty values', () => {
      expect(buildRequestId('payment', 'inv-1', undefined, 250, '')).toBe('payment:inv-1:250')
    })

    it('is stable for identical inputs so retries deduplicate', () => {
      expect(buildRequestId('payment', 'inv-1', 250)).toBe(buildRequestId('payment', 'inv-1', 250))
    })
  })
  describe('newRequestId', () => {
    it('produces a distinct key per intent', () => {
      const a = newRequestId('create_invoice')
      const b = newRequestId('create_invoice')
      expect(a).not.toBe(b)
      expect(a.startsWith('create_invoice:')).toBe(true)
    })
    it('generates RFC 4122 v4 UUIDs', () => {
      expect(generateUuid()).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
      )
    })
  })
})
