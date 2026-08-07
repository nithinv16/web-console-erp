'use client'

/**
 * Custom Field Renderer Component
 * 
 * Renders custom fields in forms based on their type and configuration.
 * Handles validation and value management.
 * 
 * Requirements: 15.3
 */

import React from 'react'
import {
  TextField,
  FormControl,
  FormControlLabel,
  FormHelperText,
  InputLabel,
  MenuItem,
  Select,
  Checkbox,
  Grid,
} from '@mui/material'
import type { CustomFieldWithValue } from '@/lib/services/custom-fields'

interface CustomFieldRendererProps {
  fields: CustomFieldWithValue[]
  values: Record<string, string>
  onChange: (fieldId: string, value: string) => void
  errors?: Record<string, string>
  disabled?: boolean
}

export default function CustomFieldRenderer({
  fields,
  values,
  onChange,
  errors = {},
  disabled = false,
}: CustomFieldRendererProps) {
  if (fields.length === 0) {
    return null
  }

  const renderField = (field: CustomFieldWithValue) => {
    const value = values[field.id] || field.value || field.default_value || ''
    const error = errors[field.id]
    const hasError = !!error

    switch (field.field_type) {
      case 'text':
      case 'email':
      case 'phone':
      case 'url':
        return (
          <TextField
            fullWidth
            label={field.field_label}
            value={value}
            onChange={(e) => onChange(field.id, e.target.value)}
            required={field.is_required}
            disabled={disabled}
            error={hasError}
            helperText={error || field.help_text}
            type={field.field_type === 'email' ? 'email' : field.field_type === 'url' ? 'url' : 'text'}
            placeholder={field.field_config.placeholder}
            InputProps={{
              startAdornment: field.field_config.prefix,
              endAdornment: field.field_config.suffix,
            }}
            inputProps={{
              minLength: field.field_config.minLength,
              maxLength: field.field_config.maxLength,
              pattern: field.field_config.pattern,
            }}
          />
        )

      case 'textarea':
        return (
          <TextField
            fullWidth
            multiline
            rows={4}
            label={field.field_label}
            value={value}
            onChange={(e) => onChange(field.id, e.target.value)}
            required={field.is_required}
            disabled={disabled}
            error={hasError}
            helperText={error || field.help_text}
            placeholder={field.field_config.placeholder}
            inputProps={{
              minLength: field.field_config.minLength,
              maxLength: field.field_config.maxLength,
            }}
          />
        )

      case 'number':
        return (
          <TextField
            fullWidth
            type="number"
            label={field.field_label}
            value={value}
            onChange={(e) => onChange(field.id, e.target.value)}
            required={field.is_required}
            disabled={disabled}
            error={hasError}
            helperText={error || field.help_text || (field.field_config.unit ? `Unit: ${field.field_config.unit}` : '')}
            placeholder={field.field_config.placeholder}
            InputProps={{
              startAdornment: field.field_config.prefix,
              endAdornment: field.field_config.suffix || field.field_config.unit,
            }}
            inputProps={{
              min: field.field_config.min,
              max: field.field_config.max,
              step: field.field_config.step || 1,
            }}
          />
        )

      case 'date':
        return (
          <TextField
            fullWidth
            type="date"
            label={field.field_label}
            value={value}
            onChange={(e) => onChange(field.id, e.target.value)}
            required={field.is_required}
            disabled={disabled}
            error={hasError}
            helperText={error || field.help_text}
            InputLabelProps={{ shrink: true }}
            inputProps={{
              min: field.field_config.minDate,
              max: field.field_config.maxDate,
            }}
          />
        )

      case 'datetime':
        return (
          <TextField
            fullWidth
            type="datetime-local"
            label={field.field_label}
            value={value}
            onChange={(e) => onChange(field.id, e.target.value)}
            required={field.is_required}
            disabled={disabled}
            error={hasError}
            helperText={error || field.help_text}
            InputLabelProps={{ shrink: true }}
            inputProps={{
              min: field.field_config.minDate,
              max: field.field_config.maxDate,
            }}
          />
        )

      case 'dropdown':
        return (
          <FormControl fullWidth error={hasError} required={field.is_required}>
            <InputLabel>{field.field_label}</InputLabel>
            <Select
              value={value}
              label={field.field_label}
              onChange={(e) => onChange(field.id, e.target.value)}
              disabled={disabled}
            >
              <MenuItem value="">
                <em>None</em>
              </MenuItem>
              {field.field_config.options?.map((option) => (
                <MenuItem key={option} value={option}>
                  {option}
                </MenuItem>
              ))}
            </Select>
            {(error || field.help_text) && (
              <FormHelperText>{error || field.help_text}</FormHelperText>
            )}
          </FormControl>
        )

      case 'checkbox':
        return (
          <FormControl error={hasError}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={value === 'true' || value === '1'}
                  onChange={(e) => onChange(field.id, e.target.checked ? 'true' : 'false')}
                  disabled={disabled}
                />
              }
              label={field.field_label}
            />
            {(error || field.help_text) && (
              <FormHelperText>{error || field.help_text}</FormHelperText>
            )}
          </FormControl>
        )

      default:
        return (
          <TextField
            fullWidth
            label={field.field_label}
            value={value}
            onChange={(e) => onChange(field.id, e.target.value)}
            required={field.is_required}
            disabled={disabled}
            error={hasError}
            helperText={error || field.help_text}
          />
        )
    }
  }

  return (
    <Grid container spacing={2}>
      {fields.map((field) => (
        <Grid item xs={12} md={6} key={field.id}>
          {renderField(field)}
        </Grid>
      ))}
    </Grid>
  )
}
