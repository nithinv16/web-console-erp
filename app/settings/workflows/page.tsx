'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Container,
  Paper,
  Typography,
  Button,
  Grid,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  CircularProgress,
  Divider,
  Card,
  CardContent,
  CardActions,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  FormHelperText,
  Switch,
  FormControlLabel,
  Tooltip,
} from '@mui/material'
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  AccountTree as WorkflowIcon,
  ExpandMore as ExpandMoreIcon,
  PlayArrow as PlayArrowIcon,
  Pause as PauseIcon,
  Settings as SettingsIcon,
  Info as InfoIcon,
  ArrowForward as ArrowForwardIcon,
  Timer as TimerIcon,
  Notifications as NotificationsIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import {
  workflowEngineService,
  type WorkflowDefinition,
  type WorkflowStep,
  type WorkflowType,
  type TriggerType,
  type StepType,
  type AssigneeType,
} from '@/lib/services/workflow-engine'
import { useForm, Controller, useFieldArray } from 'react-hook-form'
import toast from 'react-hot-toast'

interface WorkflowFormData {
  workflow_code: string
  workflow_name: string
  description: string
  entity_type: string
  workflow_type: WorkflowType
  trigger_type: TriggerType
  trigger_conditions: {
    field?: string
    operator?: string
    value?: string
    threshold_amount?: number
  }
  steps: {
    step_number: number
    step_name: string
    step_type: StepType
    assignee_type: AssigneeType
    assignee_ids: string[]
    timeout_hours: number
    escalation_enabled: boolean
    escalation_to: string
    escalation_hours: number
    is_required: boolean
    parallel_execution: boolean
  }[]
}

const ENTITY_TYPES = [
  { value: 'purchase_order', label: 'Purchase Order' },
  { value: 'sales_order', label: 'Sales Order' },
  { value: 'quotation', label: 'Quotation' },
  { value: 'invoice', label: 'Invoice' },
  { value: 'expense', label: 'Expense' },
  { value: 'leave_request', label: 'Leave Request' },
  { value: 'production_order', label: 'Production Order' },
]

const WORKFLOW_TYPES: { value: WorkflowType; label: string; description: string }[] = [
  { value: 'approval', label: 'Approval', description: 'Sequential approval workflow' },
  { value: 'sequential', label: 'Sequential', description: 'Steps execute one after another' },
  { value: 'parallel', label: 'Parallel', description: 'Multiple steps execute simultaneously' },
  { value: 'conditional', label: 'Conditional', description: 'Steps based on conditions' },
]

const TRIGGER_TYPES: { value: TriggerType; label: string }[] = [
  { value: 'manual', label: 'Manual' },
  { value: 'automatic', label: 'Automatic' },
  { value: 'scheduled', label: 'Scheduled' },
]

const STEP_TYPES: { value: StepType; label: string }[] = [
  { value: 'approval', label: 'Approval' },
  { value: 'notification', label: 'Notification' },
  { value: 'action', label: 'Action' },
  { value: 'condition', label: 'Condition' },
  { value: 'wait', label: 'Wait' },
]

const ASSIGNEE_TYPES: { value: AssigneeType; label: string }[] = [
  { value: 'user', label: 'Specific User' },
  { value: 'role', label: 'Role' },
  { value: 'department', label: 'Department' },
  { value: 'dynamic', label: 'Dynamic (from context)' },
]

export default function WorkflowConfigurationPage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingWorkflow, setEditingWorkflow] = useState<WorkflowDefinition | null>(null)
  const [saving, setSaving] = useState(false)

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<WorkflowFormData>({
    defaultValues: {
      workflow_code: '',
      workflow_name: '',
      description: '',
      entity_type: 'purchase_order',
      workflow_type: 'approval',
      trigger_type: 'automatic',
      trigger_conditions: {},
      steps: [
        {
          step_number: 1,
          step_name: 'Initial Approval',
          step_type: 'approval',
          assignee_type: 'role',
          assignee_ids: [],
          timeout_hours: 24,
          escalation_enabled: false,
          escalation_to: '',
          escalation_hours: 48,
          is_required: true,
          parallel_execution: false,
        },
      ],
    },
  })

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'steps',
  })

  const watchedTriggerType = watch('trigger_type')
  const watchedWorkflowType = watch('workflow_type')

  useEffect(() => {
    if (sellerId) {
      loadWorkflows()
    }
  }, [sellerId])

  const loadWorkflows = async () => {
    if (!sellerId) return

    try {
      setLoading(true)
      const data = await workflowEngineService.getWorkflowDefinitions(sellerId)
      setWorkflows(data)
    } catch (error: any) {
      console.error('Error loading workflows:', error)
      toast.error(error.message || 'Failed to load workflows')
    } finally {
      setLoading(false)
    }
  }

  const handleOpenDialog = (workflow?: WorkflowDefinition) => {
    if (workflow) {
      setEditingWorkflow(workflow)
      // Load workflow steps and populate form
      loadWorkflowForEdit(workflow)
    } else {
      setEditingWorkflow(null)
      reset({
        workflow_code: '',
        workflow_name: '',
        description: '',
        entity_type: 'purchase_order',
        workflow_type: 'approval',
        trigger_type: 'automatic',
        trigger_conditions: {},
        steps: [
          {
            step_number: 1,
            step_name: 'Initial Approval',
            step_type: 'approval',
            assignee_type: 'role',
            assignee_ids: [],
            timeout_hours: 24,
            escalation_enabled: false,
            escalation_to: '',
            escalation_hours: 48,
            is_required: true,
            parallel_execution: false,
          },
        ],
      })
    }
    setDialogOpen(true)
  }

  const loadWorkflowForEdit = async (workflow: WorkflowDefinition) => {
    try {
      const steps = await workflowEngineService.getWorkflowSteps(workflow.id)
      
      reset({
        workflow_code: workflow.workflow_code,
        workflow_name: workflow.workflow_name,
        description: workflow.description || '',
        entity_type: workflow.entity_type,
        workflow_type: workflow.workflow_type,
        trigger_type: workflow.trigger_type,
        trigger_conditions: workflow.trigger_conditions || {},
        steps: steps.map((step) => ({
          step_number: step.step_number,
          step_name: step.step_name,
          step_type: step.step_type,
          assignee_type: step.assignee_type || 'user',
          assignee_ids: step.assignee_ids || [],
          timeout_hours: step.timeout_hours || 24,
          escalation_enabled: !!step.escalation_config,
          escalation_to: step.escalation_config?.escalate_to || '',
          escalation_hours: step.escalation_config?.escalation_hours || 48,
          is_required: step.is_required,
          parallel_execution: step.parallel_execution,
        })),
      })
    } catch (error: any) {
      console.error('Error loading workflow for edit:', error)
      toast.error('Failed to load workflow details')
    }
  }

  const handleCloseDialog = () => {
    setDialogOpen(false)
    setEditingWorkflow(null)
  }

  const onSubmit = async (data: WorkflowFormData) => {
    if (!sellerId) return

    try {
      setSaving(true)

      const workflowInput = {
        company_id: sellerId,
        workflow_code: data.workflow_code,
        workflow_name: data.workflow_name,
        description: data.description,
        entity_type: data.entity_type,
        workflow_type: data.workflow_type,
        trigger_type: data.trigger_type,
        trigger_conditions: data.trigger_conditions,
        steps: data.steps.map((step) => ({
          step_number: step.step_number,
          step_name: step.step_name,
          step_type: step.step_type,
          step_config: {},
          assignee_type: step.assignee_type,
          assignee_ids: step.assignee_ids,
          timeout_hours: step.timeout_hours,
          escalation_config: step.escalation_enabled
            ? {
                escalate_to: step.escalation_to,
                escalation_hours: step.escalation_hours,
              }
            : undefined,
          is_required: step.is_required,
          parallel_execution: step.parallel_execution,
        })),
      }

      if (editingWorkflow) {
        // Update existing workflow
        await workflowEngineService.updateWorkflowDefinition(editingWorkflow.id, {
          workflow_name: data.workflow_name,
          description: data.description,
          trigger_conditions: data.trigger_conditions,
        })
        toast.success('Workflow updated successfully')
      } else {
        // Create new workflow
        await workflowEngineService.createWorkflowDefinition(workflowInput)
        toast.success('Workflow created successfully')
      }

      handleCloseDialog()
      loadWorkflows()
    } catch (error: any) {
      console.error('Error saving workflow:', error)
      toast.error(error.message || 'Failed to save workflow')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleWorkflow = async (workflow: WorkflowDefinition) => {
    try {
      if (workflow.is_active) {
        await workflowEngineService.deactivateWorkflowDefinition(workflow.id)
        toast.success('Workflow deactivated')
      } else {
        await workflowEngineService.updateWorkflowDefinition(workflow.id, {
          is_active: true,
        })
        toast.success('Workflow activated')
      }
      loadWorkflows()
    } catch (error: any) {
      console.error('Error toggling workflow:', error)
      toast.error(error.message || 'Failed to toggle workflow')
    }
  }

  const handleAddStep = () => {
    const lastStep = fields[fields.length - 1]
    append({
      step_number: lastStep ? lastStep.step_number + 1 : 1,
      step_name: `Step ${fields.length + 1}`,
      step_type: 'approval',
      assignee_type: 'role',
      assignee_ids: [],
      timeout_hours: 24,
      escalation_enabled: false,
      escalation_to: '',
      escalation_hours: 48,
      is_required: true,
      parallel_execution: false,
    })
  }

  if (loading) {
    return (
      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    )
  }

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3}>
        <Box display="flex" alignItems="center" gap={2}>
          <WorkflowIcon sx={{ fontSize: 32 }} />
          <Box>
            <Typography variant="h4">Workflow Configuration</Typography>
            <Typography variant="body2" color="text.secondary">
              Configure approval workflows, routing rules, and escalation settings
            </Typography>
          </Box>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          Create Workflow
        </Button>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        <Typography variant="body2">
          <strong>Workflow Configuration:</strong> Define approval rules, thresholds, routing logic, and escalation
          settings for automated business processes. Requirements: 15.2, 15.5
        </Typography>
      </Alert>

      {workflows.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <WorkflowIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
          <Typography variant="h6" gutterBottom>
            No Workflows Configured
          </Typography>
          <Typography variant="body2" color="text.secondary" mb={3}>
            Create your first workflow to automate approval processes
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => handleOpenDialog()}>
            Create Workflow
          </Button>
        </Paper>
      ) : (
        <Grid container spacing={3}>
          {workflows.map((workflow) => (
            <Grid item xs={12} key={workflow.id}>
              <Card>
                <CardContent>
                  <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
                    <Box display="flex" alignItems="center" gap={2}>
                      <WorkflowIcon color="primary" />
                      <Box>
                        <Typography variant="h6">{workflow.workflow_name}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {workflow.description}
                        </Typography>
                      </Box>
                    </Box>
                    <Stack direction="row" spacing={1}>
                      <Chip
                        label={workflow.is_active ? 'Active' : 'Inactive'}
                        color={workflow.is_active ? 'success' : 'default'}
                        size="small"
                      />
                      <Chip label={workflow.workflow_type} size="small" variant="outlined" />
                      <Chip label={workflow.trigger_type} size="small" variant="outlined" />
                    </Stack>
                  </Box>

                  <Grid container spacing={2}>
                    <Grid item xs={12} md={3}>
                      <Typography variant="caption" color="text.secondary">
                        Code
                      </Typography>
                      <Typography variant="body2">{workflow.workflow_code}</Typography>
                    </Grid>
                    <Grid item xs={12} md={3}>
                      <Typography variant="caption" color="text.secondary">
                        Entity Type
                      </Typography>
                      <Typography variant="body2">
                        {ENTITY_TYPES.find((e) => e.value === workflow.entity_type)?.label ||
                          workflow.entity_type}
                      </Typography>
                    </Grid>
                    <Grid item xs={12} md={3}>
                      <Typography variant="caption" color="text.secondary">
                        Version
                      </Typography>
                      <Typography variant="body2">v{workflow.version}</Typography>
                    </Grid>
                    <Grid item xs={12} md={3}>
                      <Typography variant="caption" color="text.secondary">
                        Created
                      </Typography>
                      <Typography variant="body2">
                        {new Date(workflow.created_at).toLocaleDateString()}
                      </Typography>
                    </Grid>
                  </Grid>

                  {workflow.trigger_conditions && Object.keys(workflow.trigger_conditions).length > 0 && (
                    <Box mt={2}>
                      <Typography variant="caption" color="text.secondary">
                        Trigger Conditions
                      </Typography>
                      <Box display="flex" gap={1} mt={0.5} flexWrap="wrap">
                        {workflow.trigger_conditions.threshold_amount && (
                          <Chip
                            label={`Amount ≥ ${workflow.trigger_conditions.threshold_amount}`}
                            size="small"
                            icon={<InfoIcon />}
                          />
                        )}
                      </Box>
                    </Box>
                  )}
                </CardContent>
                <CardActions>
                  <Button
                    size="small"
                    startIcon={<EditIcon />}
                    onClick={() => handleOpenDialog(workflow)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="small"
                    startIcon={workflow.is_active ? <PauseIcon /> : <PlayArrowIcon />}
                    onClick={() => handleToggleWorkflow(workflow)}
                    color={workflow.is_active ? 'warning' : 'success'}
                  >
                    {workflow.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                </CardActions>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {/* Workflow Dialog */}
      <Dialog open={dialogOpen} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <form onSubmit={handleSubmit(onSubmit)}>
          <DialogTitle>
            {editingWorkflow ? 'Edit Workflow' : 'Create New Workflow'}
          </DialogTitle>
          <DialogContent>
            <Grid container spacing={2} sx={{ mt: 1 }}>
              {/* Basic Information */}
              <Grid item xs={12}>
                <Typography variant="subtitle2" gutterBottom>
                  Basic Information
                </Typography>
                <Divider sx={{ mb: 2 }} />
              </Grid>

              <Grid item xs={12} md={6}>
                <Controller
                  name="workflow_code"
                  control={control}
                  rules={{ required: 'Workflow code is required' }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Workflow Code"
                      fullWidth
                      required
                      disabled={!!editingWorkflow}
                      error={!!errors.workflow_code}
                      helperText={errors.workflow_code?.message || 'Unique identifier (e.g., PO_APPROVAL)'}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} md={6}>
                <Controller
                  name="workflow_name"
                  control={control}
                  rules={{ required: 'Workflow name is required' }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Workflow Name"
                      fullWidth
                      required
                      error={!!errors.workflow_name}
                      helperText={errors.workflow_name?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="description"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Description"
                      fullWidth
                      multiline
                      rows={2}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} md={4}>
                <Controller
                  name="entity_type"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth disabled={!!editingWorkflow}>
                      <InputLabel>Entity Type</InputLabel>
                      <Select {...field} label="Entity Type">
                        {ENTITY_TYPES.map((type) => (
                          <MenuItem key={type.value} value={type.value}>
                            {type.label}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>

              <Grid item xs={12} md={4}>
                <Controller
                  name="workflow_type"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth disabled={!!editingWorkflow}>
                      <InputLabel>Workflow Type</InputLabel>
                      <Select {...field} label="Workflow Type">
                        {WORKFLOW_TYPES.map((type) => (
                          <MenuItem key={type.value} value={type.value}>
                            <Box>
                              <Typography variant="body2">{type.label}</Typography>
                              <Typography variant="caption" color="text.secondary">
                                {type.description}
                              </Typography>
                            </Box>
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>

              <Grid item xs={12} md={4}>
                <Controller
                  name="trigger_type"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth>
                      <InputLabel>Trigger Type</InputLabel>
                      <Select {...field} label="Trigger Type">
                        {TRIGGER_TYPES.map((type) => (
                          <MenuItem key={type.value} value={type.value}>
                            {type.label}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>

              {/* Trigger Conditions */}
              {watchedTriggerType === 'automatic' && (
                <>
                  <Grid item xs={12}>
                    <Typography variant="subtitle2" gutterBottom sx={{ mt: 2 }}>
                      Trigger Conditions & Thresholds
                    </Typography>
                    <Divider sx={{ mb: 2 }} />
                  </Grid>

                  <Grid item xs={12}>
                    <Controller
                      name="trigger_conditions.threshold_amount"
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          label="Threshold Amount"
                          type="number"
                          fullWidth
                          helperText="Workflow triggers when amount exceeds this value"
                          InputProps={{
                            startAdornment: <Typography sx={{ mr: 1 }}>₹</Typography>,
                          }}
                        />
                      )}
                    />
                  </Grid>
                </>
              )}

              {/* Workflow Steps */}
              <Grid item xs={12}>
                <Box display="flex" alignItems="center" justifyContent="space-between" mt={2} mb={1}>
                  <Typography variant="subtitle2">
                    Workflow Steps & Routing Rules
                  </Typography>
                  <Button size="small" startIcon={<AddIcon />} onClick={handleAddStep}>
                    Add Step
                  </Button>
                </Box>
                <Divider sx={{ mb: 2 }} />
              </Grid>

              {fields.map((field, index) => (
                <Grid item xs={12} key={field.id}>
                  <Accordion defaultExpanded={index === 0}>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                      <Box display="flex" alignItems="center" gap={2} width="100%">
                        <Chip label={`Step ${index + 1}`} size="small" color="primary" />
                        <Typography>
                          {watch(`steps.${index}.step_name`) || `Step ${index + 1}`}
                        </Typography>
                        {watch(`steps.${index}.escalation_enabled`) && (
                          <Chip
                            label="Escalation Enabled"
                            size="small"
                            color="warning"
                            icon={<TimerIcon />}
                          />
                        )}
                      </Box>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Grid container spacing={2}>
                        <Grid item xs={12} md={6}>
                          <Controller
                            name={`steps.${index}.step_name`}
                            control={control}
                            rules={{ required: 'Step name is required' }}
                            render={({ field }) => (
                              <TextField
                                {...field}
                                label="Step Name"
                                fullWidth
                                required
                                error={!!errors.steps?.[index]?.step_name}
                                helperText={errors.steps?.[index]?.step_name?.message}
                              />
                            )}
                          />
                        </Grid>

                        <Grid item xs={12} md={6}>
                          <Controller
                            name={`steps.${index}.step_type`}
                            control={control}
                            render={({ field }) => (
                              <FormControl fullWidth>
                                <InputLabel>Step Type</InputLabel>
                                <Select {...field} label="Step Type">
                                  {STEP_TYPES.map((type) => (
                                    <MenuItem key={type.value} value={type.value}>
                                      {type.label}
                                    </MenuItem>
                                  ))}
                                </Select>
                              </FormControl>
                            )}
                          />
                        </Grid>

                        <Grid item xs={12} md={6}>
                          <Controller
                            name={`steps.${index}.assignee_type`}
                            control={control}
                            render={({ field }) => (
                              <FormControl fullWidth>
                                <InputLabel>Assignee Type</InputLabel>
                                <Select {...field} label="Assignee Type">
                                  {ASSIGNEE_TYPES.map((type) => (
                                    <MenuItem key={type.value} value={type.value}>
                                      {type.label}
                                    </MenuItem>
                                  ))}
                                </Select>
                                <FormHelperText>
                                  Who should handle this step
                                </FormHelperText>
                              </FormControl>
                            )}
                          />
                        </Grid>

                        <Grid item xs={12} md={6}>
                          <Controller
                            name={`steps.${index}.timeout_hours`}
                            control={control}
                            render={({ field }) => (
                              <TextField
                                {...field}
                                label="Timeout (hours)"
                                type="number"
                                fullWidth
                                helperText="Time limit for this step"
                                InputProps={{
                                  endAdornment: <TimerIcon fontSize="small" />,
                                }}
                              />
                            )}
                          />
                        </Grid>

                        <Grid item xs={12}>
                          <Controller
                            name={`steps.${index}.escalation_enabled`}
                            control={control}
                            render={({ field }) => (
                              <FormControlLabel
                                control={<Switch {...field} checked={field.value} />}
                                label="Enable Escalation"
                              />
                            )}
                          />
                        </Grid>

                        {watch(`steps.${index}.escalation_enabled`) && (
                          <>
                            <Grid item xs={12} md={6}>
                              <Controller
                                name={`steps.${index}.escalation_to`}
                                control={control}
                                render={({ field }) => (
                                  <TextField
                                    {...field}
                                    label="Escalate To (User ID)"
                                    fullWidth
                                    helperText="User to escalate to if timeout exceeded"
                                  />
                                )}
                              />
                            </Grid>

                            <Grid item xs={12} md={6}>
                              <Controller
                                name={`steps.${index}.escalation_hours`}
                                control={control}
                                render={({ field }) => (
                                  <TextField
                                    {...field}
                                    label="Escalation Time (hours)"
                                    type="number"
                                    fullWidth
                                    helperText="Hours before escalation"
                                  />
                                )}
                              />
                            </Grid>
                          </>
                        )}

                        <Grid item xs={12}>
                          <Box display="flex" gap={2}>
                            <Controller
                              name={`steps.${index}.is_required`}
                              control={control}
                              render={({ field }) => (
                                <FormControlLabel
                                  control={<Switch {...field} checked={field.value} />}
                                  label="Required Step"
                                />
                              )}
                            />
                            <Controller
                              name={`steps.${index}.parallel_execution`}
                              control={control}
                              render={({ field }) => (
                                <FormControlLabel
                                  control={<Switch {...field} checked={field.value} />}
                                  label="Parallel Execution"
                                />
                              )}
                            />
                          </Box>
                        </Grid>

                        {fields.length > 1 && (
                          <Grid item xs={12}>
                            <Button
                              size="small"
                              color="error"
                              startIcon={<DeleteIcon />}
                              onClick={() => remove(index)}
                            >
                              Remove Step
                            </Button>
                          </Grid>
                        )}
                      </Grid>
                    </AccordionDetails>
                  </Accordion>
                </Grid>
              ))}
            </Grid>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseDialog} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={saving}
              startIcon={saving ? <CircularProgress size={20} /> : <SettingsIcon />}
            >
              {editingWorkflow ? 'Update Workflow' : 'Create Workflow'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Container>
  )
}
