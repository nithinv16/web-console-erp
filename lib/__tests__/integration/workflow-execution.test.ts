/**
 * Workflow execution tests (lib/services/workflow-engine.ts): definition creation, starting
 * instances, step completion and progression, cancellation, queries and notifications.
 *
 * The engine runs against an in-memory table store (supabase-mock `rows` mode), so a
 * workflow can be driven end to end: inserts create rows, updates change them and later
 * reads see the changes. No database is needed.
 * Requirements: 4.3, 15.2, 15.5, 20.1
 */

import type { SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'
import { WorkflowEngineService } from '@/lib/services/workflow-engine'
import { ErrorCode } from '@/lib/utils/errors'

// The engine creates its client at import time via lib/api/client createClient().
jest.mock('@/lib/api/client', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createClient: () => client, __client: client }
})

const db: SupabaseMock = (jest.requireMock('@/lib/api/client') as any).__client

const COMPANY = 'company-123'

const step = (n: number, overrides: Record<string, any> = {}) => ({
  id: `step-${n}`,
  workflow_definition_id: 'wf-def-1',
  step_number: n,
  step_name: `Approval ${n}`,
  step_type: 'approval',
  step_config: {},
  assignee_type: 'user',
  assignee_ids: [`approver-${n}`],
  is_required: true,
  parallel_execution: false,
  ...overrides,
})

/** Seed an active two-step PO approval workflow and empty runtime tables. */
const seedWorkflow = (steps = [step(1), step(2)]) => {
  db.reset({
    rows: {
      workflow_definitions: [
        { id: 'wf-def-1', company_id: COMPANY, workflow_code: 'PO_APPROVAL', workflow_name: 'PO Approval', is_active: true, version: 1, entity_type: 'purchase_order' },
      ],
      workflow_steps: steps,
      workflow_instances: [],
      workflow_step_instances: [],
      workflow_history: [],
      workflow_notifications: [],
    },
  })
}

const start = (service: WorkflowEngineService, overrides: Record<string, any> = {}) =>
  service.startWorkflow({
    company_id: COMPANY,
    workflow_code: 'PO_APPROVAL',
    entity_type: 'purchase_order',
    entity_id: 'po-123',
    entity_reference: 'PO-2026-27-0001',
    initiated_by: 'user-123',
    context_data: { amount: 50000 },
    ...overrides,
  })

const stepInstance = (stepId: string) => db.rows.workflow_step_instances.find(s => s.workflow_step_id === stepId)!

describe('Workflow Execution', () => {
  let service: WorkflowEngineService

  beforeEach(() => {
    seedWorkflow()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(console, 'log').mockImplementation(() => {})
    service = new WorkflowEngineService()
  })

  afterEach(() => jest.restoreAllMocks())

  describe('Workflow Definition Creation', () => {
    it('should create a workflow definition with steps and transitions', async () => {
      db.reset({ rows: { workflow_definitions: [], workflow_steps: [], workflow_transitions: [] } })

      const definition = await service.createWorkflowDefinition({
        company_id: COMPANY,
        workflow_code: 'SO_APPROVAL',
        workflow_name: 'Sales Order Approval',
        entity_type: 'sales_order',
        workflow_type: 'approval',
        trigger_type: 'automatic',
        trigger_conditions: { amount_gt: 100000 },
        steps: [
          { step_number: 1, step_name: 'Manager', step_type: 'approval', step_config: {}, is_required: true, parallel_execution: false },
          { step_number: 2, step_name: 'Finance', step_type: 'approval', step_config: {}, is_required: true, parallel_execution: false, timeout_hours: 24, escalation_config: { escalate_to: 'cfo' } },
        ] as any,
        transitions: [{ priority: 1, condition_type: 'always' }] as any,
      })

      expect(definition).toMatchObject({ workflow_code: 'SO_APPROVAL', is_active: true, version: 1 })
      expect(db.rows.workflow_steps.map(s => [s.step_name, s.workflow_definition_id])).toEqual([
        ['Manager', definition.id],
        ['Finance', definition.id],
      ])
      expect(db.rows.workflow_steps[1]).toMatchObject({ timeout_hours: 24, escalation_config: { escalate_to: 'cfo' } })
      expect(db.rows.workflow_transitions).toEqual([expect.objectContaining({ workflow_definition_id: definition.id })])
    })

    it('should fail when the definition cannot be stored', async () => {
      db.setTable('workflow_definitions:insert', { error: { message: 'duplicate key' } })

      await expect(
        service.createWorkflowDefinition({ company_id: COMPANY, workflow_code: 'X', workflow_name: 'X', entity_type: 'x', workflow_type: 'approval', trigger_type: 'manual', steps: [] })
      ).rejects.toMatchObject({ code: ErrorCode.DATABASE_ERROR, message: 'Failed to create workflow definition' })
    })

    it('should list active definitions for the company', async () => {
      const definitions = await service.getWorkflowDefinitions(COMPANY, 'purchase_order')

      expect(definitions.map(d => d.workflow_code)).toEqual(['PO_APPROVAL'])
      await expect(service.getWorkflowDefinitions('other-company')).resolves.toEqual([])
    })

    it('should deactivate a definition so it can no longer be started', async () => {
      await service.deactivateWorkflowDefinition('wf-def-1')

      await expect(start(service)).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND })
    })
  })

  describe('Workflow Instance Execution', () => {
    it('should start a workflow instance and create step instances', async () => {
      const instance = await start(service)

      expect(instance).toMatchObject({
        company_id: COMPANY,
        workflow_definition_id: 'wf-def-1',
        status: 'in_progress',
        current_step_id: 'step-1',
        instance_name: 'PO Approval - PO-2026-27-0001',
      })
      expect(db.rows.workflow_step_instances.map(s => [s.step_number, s.status, s.assigned_to])).toEqual([
        [1, 'pending', 'approver-1'],
        [2, 'pending', 'approver-2'],
      ])
      expect(db.rows.workflow_history).toEqual([expect.objectContaining({ action_type: 'started', action_by: 'user-123' })])
    })

    it('should notify the first step assignee', async () => {
      const instance = await start(service)

      expect(db.rows.workflow_notifications).toEqual([
        expect.objectContaining({
          workflow_instance_id: instance.id,
          recipient_id: 'approver-1',
          notification_type: 'assignment',
          channel: 'in_app',
          subject: 'New task: Approval 1',
        }),
      ])
    })

    it('should fail to start a workflow if the definition is not found', async () => {
      await expect(start(service, { workflow_code: 'NOPE' })).rejects.toMatchObject({
        code: ErrorCode.NOT_FOUND,
        message: 'Workflow definition not found: NOPE',
      })
      expect(db.rows.workflow_instances).toHaveLength(0)
    })

    it('should fail to start a workflow with no steps', async () => {
      seedWorkflow([])

      await expect(start(service)).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR, message: 'Workflow has no steps defined' })
      expect(db.rows.workflow_instances).toHaveLength(0)
    })
  })

  describe('Step Completion and Progression', () => {
    it('should complete a step and move to the next step', async () => {
      const instance = await start(service)

      const result = await service.completeStep({
        step_instance_id: stepInstance('step-1').id,
        completed_by: 'approver-1',
        action_taken: 'approved',
        comments: 'Looks good',
      })

      expect(result).toEqual({ completed: true, workflowCompleted: false, nextStep: expect.objectContaining({ id: 'step-2' }) })
      expect(stepInstance('step-1')).toMatchObject({ status: 'completed', completed_by: 'approver-1', action_taken: 'approved' })
      expect(db.rows.workflow_instances[0].current_step_id).toBe('step-2')
      expect(db.rows.workflow_notifications.map(n => n.recipient_id)).toEqual(['approver-1', 'approver-2'])
      expect(db.rows.workflow_instances[0].id).toBe(instance.id)
    })

    it('should complete the workflow when all steps are done', async () => {
      await start(service)
      await service.completeStep({ step_instance_id: stepInstance('step-1').id, completed_by: 'approver-1', action_taken: 'approved' })

      const result = await service.completeStep({ step_instance_id: stepInstance('step-2').id, completed_by: 'approver-2', action_taken: 'approved' })

      expect(result).toEqual({ completed: true, workflowCompleted: true })
      expect(db.rows.workflow_instances[0]).toMatchObject({ status: 'completed', completed_at: expect.any(String) })
      expect(db.rows.workflow_history.map(h => h.action_type)).toEqual(['started', 'approved', 'approved', 'completed'])
    })

    it('should fail for an unknown step instance', async () => {
      await expect(
        service.completeStep({ step_instance_id: 'missing', completed_by: 'x', action_taken: 'approved' })
      ).rejects.toMatchObject({ code: ErrorCode.DATABASE_ERROR, message: 'Failed to complete step' })
    })

    it('should stop the workflow when a step is rejected', async () => {
      await start(service)

      const result = await service.completeStep({
        step_instance_id: stepInstance('step-1').id,
        completed_by: 'approver-1',
        action_taken: 'rejected',
        comments: 'Budget exceeded',
      })

      expect(result.nextStep).toBeUndefined()
      expect(result.rejected).toBe(true)
      expect(db.rows.workflow_instances[0].status).toBe('rejected')
      expect(db.rows.workflow_instances[0].current_step_id).toBe('step-1')
      expect(stepInstance('step-2').status).toBe('skipped')
      // the rejected workflow cannot be acted on any further
      await expect(
        service.completeStep({ step_instance_id: stepInstance('step-2').id, completed_by: 'approver-2', action_taken: 'approved' })
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR })
    })
  })

  describe('Workflow Cancellation', () => {
    it('should cancel a workflow instance and record why', async () => {
      const instance = await start(service)

      await service.cancelWorkflow(instance.id, 'user-123', 'Order cancelled')

      expect(db.rows.workflow_instances[0]).toMatchObject({
        status: 'cancelled',
        cancelled_by: 'user-123',
        cancellation_reason: 'Order cancelled',
      })
      expect(db.rows.workflow_history.at(-1)).toMatchObject({ action_type: 'cancelled', comments: 'Order cancelled' })
    })

    it('should fail when the cancellation cannot be saved', async () => {
      db.setTable('workflow_instances:update', { error: { code: '42501', message: 'permission denied' } })

      await expect(service.cancelWorkflow('wf-inst-1', 'user-123', 'x')).rejects.toMatchObject({
        code: ErrorCode.DATABASE_ERROR,
      })
    })
  })

  describe('Workflow Queries', () => {
    it('should retrieve the latest workflow for an entity', async () => {
      const instance = await start(service)

      await expect(service.getWorkflowByEntity('purchase_order', 'po-123')).resolves.toMatchObject({ id: instance.id })
    })

    it('should return null if no workflow is found for an entity', async () => {
      await expect(service.getWorkflowByEntity('purchase_order', 'nope')).resolves.toBeNull()
    })

    it('should retrieve pending tasks for a user through the RPC', async () => {
      db.setRpc('get_user_pending_workflow_tasks', { data: [{ step_instance_id: 's1' }] })

      await expect(service.getUserPendingTasks('approver-1')).resolves.toEqual([{ step_instance_id: 's1' }])
      expect(db.rpcCalls('get_user_pending_workflow_tasks')[0].args).toEqual({ user_id: 'approver-1' })
    })

    it('should fail (not return an empty task list) when the RPC errors', async () => {
      db.setRpc('get_user_pending_workflow_tasks', { error: { message: 'boom' } })

      await expect(service.getUserPendingTasks('approver-1')).rejects.toMatchObject({ code: ErrorCode.DATABASE_ERROR })
    })

    it('should retrieve workflow history newest first', async () => {
      const instance = await start(service)

      const history = await service.getWorkflowHistory(instance.id)

      expect(history.map(h => h.action_type)).toEqual(['started'])
      expect(db.queriesFor('workflow_history', 'select')[0].modifiers).toEqual([
        { method: 'order', args: ['action_at', { ascending: false }] },
      ])
    })
  })

  describe('Approval Routing', () => {
    it('should assign each step to the first configured approver', async () => {
      seedWorkflow([step(1, { assignee_ids: ['manager-1', 'manager-2'] }), step(2, { assignee_ids: [] })])

      await start(service)

      expect(db.rows.workflow_step_instances.map(s => s.assigned_to)).toEqual(['manager-1', undefined])
      // no assignee => no notification for that step
      expect(db.rows.workflow_notifications.map(n => n.recipient_id)).toEqual(['manager-1'])
    })
  })
})
