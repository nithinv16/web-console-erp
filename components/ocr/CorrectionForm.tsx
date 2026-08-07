/**
 * OCR Correction Form Component
 * 
 * UI for users to correct OCR extraction errors.
 * Collects corrections for model improvement.
 * 
 * Task: 21.4 - Implement feedback loop
 * Requirements: 22.3
 */

'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { CheckCircle2, AlertCircle } from 'lucide-react';

interface CorrectionFormProps {
  documentId: string;
  fieldName: string;
  originalValue: any;
  confidence: number;
  onSubmit?: () => void;
}

export function CorrectionForm({
  documentId,
  fieldName,
  originalValue,
  confidence,
  onSubmit,
}: CorrectionFormProps) {
  const [correctedValue, setCorrectedValue] = useState(originalValue || '');
  const [correctionType, setCorrectionType] = useState<string>('OCR');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus('idle');
    setErrorMessage('');

    try {
      const response = await fetch('/api/ocr/corrections', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          documentId,
          correctionType,
          fieldName,
          originalValue,
          correctedValue,
          confidence,
          metadata: {
            correctedAt: new Date().toISOString(),
          },
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to submit correction');
      }

      setSubmitStatus('success');
      onSubmit?.();

      // Reset form after 2 seconds
      setTimeout(() => {
        setSubmitStatus('idle');
      }, 2000);
    } catch (error) {
      console.error('Error submitting correction:', error);
      setSubmitStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to submit correction');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="fieldName">Field Name</Label>
        <Input
          id="fieldName"
          value={fieldName}
          disabled
          className="bg-gray-50"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="originalValue">Original Value (OCR Extracted)</Label>
        <Textarea
          id="originalValue"
          value={typeof originalValue === 'object' ? JSON.stringify(originalValue, null, 2) : originalValue}
          disabled
          className="bg-gray-50 font-mono text-sm"
          rows={3}
        />
        <p className="text-sm text-gray-500">
          Confidence: {(confidence * 100).toFixed(1)}%
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="correctedValue">Corrected Value *</Label>
        <Textarea
          id="correctedValue"
          value={correctedValue}
          onChange={(e) => setCorrectedValue(e.target.value)}
          placeholder="Enter the correct value"
          required
          rows={3}
          className="font-mono text-sm"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="correctionType">Correction Type</Label>
        <Select value={correctionType} onValueChange={setCorrectionType}>
          <SelectTrigger id="correctionType">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="OCR">OCR Error</SelectItem>
            <SelectItem value="CLASSIFICATION">Classification Error</SelectItem>
            <SelectItem value="MATCHING">Matching Error</SelectItem>
            <SelectItem value="FIELD_VALUE">Field Value Error</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {submitStatus === 'success' && (
        <Alert className="bg-green-50 border-green-200">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-800">
            Correction submitted successfully! This will help improve future extractions.
          </AlertDescription>
        </Alert>
      )}

      {submitStatus === 'error' && (
        <Alert className="bg-red-50 border-red-200">
          <AlertCircle className="h-4 w-4 text-red-600" />
          <AlertDescription className="text-red-800">
            {errorMessage}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={isSubmitting || !correctedValue}
          className="flex-1"
        >
          {isSubmitting ? 'Submitting...' : 'Submit Correction'}
        </Button>
      </div>

      <p className="text-xs text-gray-500">
        Your corrections help train our AI models to improve accuracy over time.
      </p>
    </form>
  );
}
