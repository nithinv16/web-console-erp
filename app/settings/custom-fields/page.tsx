'use client'

/**
 * Custom Fields Management Page
 * 
 * Allows administrators to create and manage custom fields for different entity types.
 * Supports various field types including text, number, date, dropdown, etc.
 * 
 * Requirements: 15.3
 */

import React, { useState, useEffect } from 'react'
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
  Alert,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
} from '@mui/material'
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  DragIndicator as DragIcon,
  Save as SaveIcon,
  Close as CloseIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import {
  customFieldsService,
  type CustomFieldDefinition,
  type EntityType,
  type FieldType,
  type CreateCustomFieldInput,
  type UpdateCustomFieldInput,
} from '@/lib/services/custom-fields'
import toast from 'react-hot-toast'

export default function CustomFieldsPage() {
  const { user } = useAuth()
  const [selectedEntityType, setSelectedEntityType] = useState<EntityType>('product')
  const [fields, setFields] = useState<CustomFieldDefinition[]>([])
  const [loading, setLoading] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingField, setEditingField] = useState<CustomFieldDefinition | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [fieldToDelete, setFieldToDelete] = useState<CustomFieldDefinition | null>(null)

  // Form state
  const [formData, setFormData] = useState<Partial<CreateCustomFieldInput>>({
    field_name: '',
    field_label: '',
    field_type: 'text',
    field_config: {},
    is_required: false,
    help_text: '',
  })
  const [dropdownOptions, setDropdownOptions] = useState<string[]>([''])

  const companyId = user?.business_details?.company_id

  useEffect(() => {
    if (companyId) {
      loadFields()
    }
  }, [companyId, selectedEntityType])

  const loadFields = async () => {
    if (!companyId) return

    setLoading(true)
    try {
      const data = await customFieldsService.getFieldDefinitions(
        companyId,
        selectedEntityType,
        false // Include inactive fields
      )
      setFields(data)
    } catch (error: any) {
      console.error('Error loading custom fields:', error)
      toast.error(error.message || 'Failed to load custom fields')
    } finally {
      setLoading(false)
    }
  }

  const handleEntityTypeChange = (_event: React.SyntheticEvent, newValue: EntityType) => {
    setSelectedEntityType(newValue)
  }

  const handleOpenDialog = (field?: CustomFieldDefinition) => {
    if (field) {
      setEditingField(field)
      setFormData({
        field_name: field.field_name,
        field_label: field.field_label,
        field_type: field.field_type,
        field_config: field.field_config,
        is_required: field.is_required,
        help_text: field.help_text,
      })
      if (field.field_type === 'dropdown' && field.field_config.options) {
        setDropdownOptions(field.field_config.options)
      }
    } else {
      setEditingField(null)
      setFormData({
        field_name: '',
        field_label: '',
        field_type: 'text',
        field_config: {},
        is_required: false,
        help_text: '',
      })
      setDropdownOptions([''])
    }
    setDialogOpen(true)
  }

  const handleCloseDialog = () => {
    setDialogOpen(false)
    setEditingField(null)
    setFormData({
      field_name: '',
      field_label: '',
      field_type: 'text',
      field_config: {},
      is_required: false,
      help_text: '',
    })
    setDropdownOptions([''])
  }

  const handleSaveField = async () => {
    if (!companyId) return

    try {
      // Validate required fields
      if (!formData.field_name || !formData.field_label) {
        toast.error('Field name and label are required')
        return
      }

      // Prepare field config based on field type
      let fieldConfig = { ...formData.field_config }
      if (formData.field_type === 'dropdown') {
        const validOptions = dropdownOptions.filter(opt => opt.trim() !== '')
        if (validOptions.length === 0) {
          toast.error('Dropdown fields must have at least one option')
          return
        }
        fieldConfig.options = validOptions
      }

      if (editingField) {
        // Update existing field
        const updates: UpdateCustomFieldInput = {
          field_label: formData.field_label,
          field_config: fieldConfig,
          is_required: formData.is_required,
          help_text: formData.help_text,
        }
        await customFieldsService.updateFieldDefinition(editingField.id, updates)
        toast.success('Custom field updated successfully')
      } else {
        // Create new field
        const input: CreateCustomFieldInput = {
          company_id: companyId,
          entity_type: selectedEntityType,
          field_name: formData.field_name!,
          field_label: formData.field_label!,
          field_type: formData.field_type!,
          field_config: fieldConfig,
          is_required: formData.is_required,
          help_text: formData.help_text,
          created_by: user?.id,
        }
        await customFieldsService.createFieldDefinition(input)
        toast.success('Custom field created successfully')
      }

      handleCloseDialog()
      loadFields()
    } catch (error: any) {
      console.error('Error saving custom field:', error)
      toast.error(error.message || 'Failed to save custom field')
    }
  }

  const handleDeleteField = async () => {
    if (!fieldToDelete) return

    try {
      await customFieldsService.deleteFieldDefinition(fieldToDelete.id)
      toast.success('Custom field deleted successfully')
      setDeleteDialogOpen(false)
      setFieldToDelete(null)
      loadFields()
    } catch (error: any) {
      console.error('Error deleting custom field:', error)
      toast.error(error.message || 'Failed to delete custom field')
    }
  }

  const handleToggleActive = async (field: CustomFieldDefinition) => {
    try {
      await customFieldsService.updateFieldDefinition(field.id, {
        is_active: !field.is_active,
      })
      toast.success(`Custom field ${field.is_active ? 'deactivated' : 'activated'}`)
      loadFields()
    } catch (error: any) {
      console.error('Error toggling field status:', error)
      toast.error(error.message || 'Failed to update field status')
    }
  }

  const handleAddDropdownOption = () => {
    setDropdownOptions([...dropdownOptions, ''])
  }

  const handleRemoveDropdownOption = (index: number) => {
    const newOptions = dropdownOptions.filter((_, i) => i !== index)
    setDropdownOptions(newOptions.length > 0 ? newOptions : [''])
  }

  const handleDropdownOptionChange = (index: number, value: string) => {
    const newOptions = [...dropdownOptions]
    newOptions[index] = value
    setDropdownOptions(newOptions)
  }

  const entityTypes = customFieldsService.getSupportedEntityTypes()
  const fieldTypes = customFieldsService.getSupportedFieldTypes()

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h4">Custom Fields</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          Add Custom Field
        </Button>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        Custom fields allow you to extend standard forms with additional fields specific to your business needs.
        Fields can be added to products, customers, orders, and other entities.
      </Alert>

      <Paper sx={{ mb: 3 }}>
        <Tabs
          value={selectedEntityType}
          onChange={handleEntityTypeChange}
          variant="scrollable"
          scrollButtons="auto"
        >
          {entityTypes.map((entityType) => (
            <Tab
              key={entityType}
              label={customFieldsService.getEntityTypeLabel(entityType)}
              value={entityType}
            />
          ))}
        </Tabs>
      </Paper>

      {loading ? (
        <Typography>Loading...</Typography>
      ) : fields.length === 0 ? (
        <Card>
          <CardContent>
            <Typography variant="body1" color="text.secondary" align="center">
              No custom fields defined for {customFieldsService.getEntityTypeLabel(selectedEntityType)}.
              Click &quot;Add Custom Field&quot; to create one.
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Grid container spacing={2}>
          {fields.map((field) => (
            <Grid item xs={12} md={6} key={field.id}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="h6" gutterBottom>
                        {field.field_label}
                        {field.is_required && (
                          <Chip label="Required" size="small" color="error" sx={{ ml: 1 }} />
                        )}
                        {!field.is_active && (
                          <Chip label="Inactive" size="small" sx={{ ml: 1 }} />
                        )}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" gutterBottom>
                        Field Name: <code>{field.field_name}</code>
                      </Typography>
                      <Typography variant="body2" color="text.secondary" gutterBottom>
                        Type: {customFieldsService.getFieldTypeLabel(field.field_type)}
                      </Typography>
                      {field.help_text && (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                          {field.help_text}
                        </Typography>
                      )}
                      {field.field_type === 'dropdown' && field.field_config.options && (
                        <Box sx={{ mt: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            Options:
                          </Typography>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                            {field.field_config.options.map((option, index) => (
                              <Chip key={index} label={option} size="small" variant="outlined" />
                            ))}
                          </Box>
                        </Box>
                      )}
                    </Box>
                    <Box>
                      <IconButton size="small" onClick={() => handleOpenDialog(field)}>
                        <EditIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => {
                          setFieldToDelete(field)
                          setDeleteDialogOpen(true)
                        }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Box>
                  </Box>
                  <Divider sx={{ my: 1 }} />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={field.is_active}
                        onChange={() => handleToggleActive(field)}
                        size="small"
                      />
                    }
                    label="Active"
                  />
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          {editingField ? 'Edit Custom Field' : 'Add Custom Field'}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Field Name"
                value={formData.field_name}
                onChange={(e) => setFormData({ ...formData, field_name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
                disabled={!!editingField}
                helperText="Lowercase letters, numbers, and underscores only. Cannot be changed after creation."
                required
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Field Label"
                value={formData.field_label}
                onChange={(e) => setFormData({ ...formData, field_label: e.target.value })}
                helperText="Display name shown to users"
                required
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <FormControl fullWidth>
                <InputLabel>Field Type</InputLabel>
                <Select
                  value={formData.field_type}
                  label="Field Type"
                  onChange={(e) => setFormData({ ...formData, field_type: e.target.value as FieldType })}
                  disabled={!!editingField}
                >
                  {fieldTypes.map((type) => (
                    <MenuItem key={type} value={type}>
                      {customFieldsService.getFieldTypeLabel(type)}
                    </MenuItem>
                  ))}
                </Select>
                <FormHelperText>Cannot be changed after creation</FormHelperText>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.is_required}
                    onChange={(e) => setFormData({ ...formData, is_required: e.target.checked })}
                  />
                }
                label="Required Field"
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Help Text"
                value={formData.help_text}
                onChange={(e) => setFormData({ ...formData, help_text: e.target.value })}
                multiline
                rows={2}
                helperText="Optional hint text shown to users"
              />
            </Grid>

            {/* Field Type Specific Configuration */}
            {formData.field_type === 'dropdown' && (
              <Grid item xs={12}>
                <Typography variant="subtitle2" gutterBottom>
                  Dropdown Options
                </Typography>
                <List dense>
                  {dropdownOptions.map((option, index) => (
                    <ListItem key={index}>
                      <TextField
                        fullWidth
                        size="small"
                        value={option}
                        onChange={(e) => handleDropdownOptionChange(index, e.target.value)}
                        placeholder={`Option ${index + 1}`}
                      />
                      <ListItemSecondaryAction>
                        <IconButton
                          edge="end"
                          size="small"
                          onClick={() => handleRemoveDropdownOption(index)}
                          disabled={dropdownOptions.length === 1}
                        >
                          <CloseIcon />
                        </IconButton>
                      </ListItemSecondaryAction>
                    </ListItem>
                  ))}
                </List>
                <Button
                  size="small"
                  startIcon={<AddIcon />}
                  onClick={handleAddDropdownOption}
                >
                  Add Option
                </Button>
              </Grid>
            )}

            {formData.field_type === 'number' && (
              <>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Minimum Value"
                    value={formData.field_config?.min || ''}
                    onChange={(e) => setFormData({
                      ...formData,
                      field_config: { ...formData.field_config, min: parseFloat(e.target.value) }
                    })}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Maximum Value"
                    value={formData.field_config?.max || ''}
                    onChange={(e) => setFormData({
                      ...formData,
                      field_config: { ...formData.field_config, max: parseFloat(e.target.value) }
                    })}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    label="Unit"
                    value={formData.field_config?.unit || ''}
                    onChange={(e) => setFormData({
                      ...formData,
                      field_config: { ...formData.field_config, unit: e.target.value }
                    })}
                    placeholder="e.g., kg, meters, months"
                  />
                </Grid>
              </>
            )}

            {(formData.field_type === 'text' || formData.field_type === 'textarea') && (
              <>
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Minimum Length"
                    value={formData.field_config?.minLength || ''}
                    onChange={(e) => setFormData({
                      ...formData,
                      field_config: { ...formData.field_config, minLength: parseInt(e.target.value) }
                    })}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Maximum Length"
                    value={formData.field_config?.maxLength || ''}
                    onChange={(e) => setFormData({
                      ...formData,
                      field_config: { ...formData.field_config, maxLength: parseInt(e.target.value) }
                    })}
                  />
                </Grid>
              </>
            )}
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button onClick={handleSaveField} variant="contained" startIcon={<SaveIcon />}>
            {editingField ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Delete Custom Field</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete the custom field &quot;{fieldToDelete?.field_label}&quot;?
            This will also delete all values stored for this field.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleDeleteField} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
