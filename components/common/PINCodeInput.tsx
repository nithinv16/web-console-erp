/**
 * PIN Code Input Component
 * 
 * Reusable input component with built-in PIN code validation
 * 
 * Requirements: 3.10
 * 
 * Features:
 * - Format validation
 * - State boundary validation
 * - Auto-complete suggestions
 * - Visual feedback (success/warning/error)
 */

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { usePINCodeValidation } from '@/hooks/usePINCodeValidation';
import { TextField, CircularProgress, Alert, Autocomplete } from '@mui/material';

export interface PINCodeInputProps {
  value: string;
  onChange: (value: string) => void;
  stateCode?: string;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
  onValidationChange?: (isValid: boolean, details?: any) => void;
  showSuggestions?: boolean;
  autoValidate?: boolean;
}

export const PINCodeInput: React.FC<PINCodeInputProps> = ({
  value,
  onChange,
  stateCode,
  label = 'PIN Code',
  required = false,
  disabled = false,
  error: externalError = false,
  helperText: externalHelperText,
  onValidationChange,
  showSuggestions = true,
  autoValidate = true
}) => {
  const {
    validatePINCode,
    getPINCodeDetails,
    searchPINCode,
    isValidating,
    validationResult,
    error: validationError
  } = usePINCodeValidation();

  const [internalError, setInternalError] = useState(false);
  const [internalHelperText, setInternalHelperText] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [showValidation, setShowValidation] = useState(false);

  // Validate PIN code when value or state code changes
  useEffect(() => {
    if (!autoValidate || !value || value.length !== 6) {
      setShowValidation(false);
      return;
    }

    const validateAsync = async () => {
      if (stateCode) {
        // Validate against state
        const result = await validatePINCode(value, stateCode);
        setShowValidation(true);
        
        if (result) {
          setInternalError(!result.is_valid && result.severity === 'error');
          setInternalHelperText(result.message);
          
          if (onValidationChange) {
            onValidationChange(result.is_valid, result);
          }
        }
      } else {
        // Just get details without state validation
        const details = await getPINCodeDetails(value);
        setShowValidation(true);
        
        if (details) {
          setInternalError(false);
          setInternalHelperText(`${details.city}, ${details.state_name}`);
          
          if (onValidationChange) {
            onValidationChange(true, details);
          }
        } else {
          setInternalError(false);
          setInternalHelperText('PIN code not found in database');
          
          if (onValidationChange) {
            onValidationChange(false);
          }
        }
      }
    };

    const debounceTimer = setTimeout(validateAsync, 500);
    return () => clearTimeout(debounceTimer);
  }, [value, stateCode, autoValidate, validatePINCode, getPINCodeDetails, onValidationChange]);

  // Search for suggestions
  const handleSearch = useCallback(async (searchTerm: string) => {
    if (!showSuggestions || searchTerm.length < 2) {
      setSuggestions([]);
      return;
    }

    const results = await searchPINCode(searchTerm, 10);
    setSuggestions(results);
  }, [searchPINCode, showSuggestions]);

  // Handle input change
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = event.target.value.replace(/\D/g, '').slice(0, 6);
    onChange(newValue);
    
    if (showSuggestions && newValue.length >= 2) {
      handleSearch(newValue);
    }
  };

  // Determine final error state and helper text
  const finalError = externalError || internalError;
  const finalHelperText = externalHelperText || (showValidation ? internalHelperText : '');

  // Get validation icon
  const getValidationIcon = () => {
    if (!showValidation || !validationResult) return null;
    
    if (isValidating) {
      return <CircularProgress size={20} />;
    }
    
    if (validationResult.severity === 'success') {
      return <span style={{ color: 'green' }}>✓</span>;
    }
    
    if (validationResult.severity === 'error') {
      return <span style={{ color: 'red' }}>✗</span>;
    }
    
    if (validationResult.severity === 'warning') {
      return <span style={{ color: 'orange' }}>⚠</span>;
    }
    
    return null;
  };

  if (showSuggestions && suggestions.length > 0) {
    return (
      <Autocomplete
        freeSolo
        options={suggestions}
        getOptionLabel={(option) => 
          typeof option === 'string' ? option : option.display_text
        }
        inputValue={value}
        onInputChange={(event, newValue) => {
          onChange(newValue.replace(/\D/g, '').slice(0, 6));
        }}
        onChange={(event, newValue) => {
          if (typeof newValue === 'object' && newValue !== null) {
            onChange(newValue.pincode);
          }
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label={label}
            required={required}
            disabled={disabled}
            error={finalError}
            helperText={finalHelperText}
            InputProps={{
              ...params.InputProps,
              endAdornment: (
                <>
                  {isValidating && <CircularProgress size={20} />}
                  {params.InputProps.endAdornment}
                </>
              ),
            }}
          />
        )}
      />
    );
  }

  return (
    <TextField
      label={label}
      value={value}
      onChange={handleChange}
      required={required}
      disabled={disabled}
      error={finalError}
      helperText={finalHelperText}
      inputProps={{
        maxLength: 6,
        pattern: '[0-9]*',
        inputMode: 'numeric'
      }}
      InputProps={{
        endAdornment: getValidationIcon()
      }}
      fullWidth
    />
  );
};

export default PINCodeInput;
