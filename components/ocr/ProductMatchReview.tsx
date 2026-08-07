/**
 * Product Match Review Component
 * 
 * UI for reviewing and confirming product matches from OCR extraction.
 * 
 * Task: 21.8 - Implement product matching
 * Requirements: 22.7
 */

'use client';

import { useState } from 'react';
import { ProductMatchResult } from '@/lib/services/ocr/product-matcher';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, AlertCircle, XCircle, Plus } from 'lucide-react';

interface ProductMatchReviewProps {
  matches: ProductMatchResult[];
  onConfirm: (matches: ProductMatchResult[]) => void;
  onCreateNew: (match: ProductMatchResult) => void;
  onSelectAlternative: (matchIndex: number, alternativeProductId: string) => void;
}

export function ProductMatchReview({
  matches,
  onConfirm,
  onCreateNew,
  onSelectAlternative,
}: ProductMatchReviewProps) {
  const [selectedMatches, setSelectedMatches] = useState<ProductMatchResult[]>(matches);

  const getConfidenceBadge = (confidence: number) => {
    if (confidence >= 0.9) {
      return <Badge className="bg-green-500">High ({(confidence * 100).toFixed(0)}%)</Badge>;
    } else if (confidence >= 0.75) {
      return <Badge className="bg-yellow-500">Medium ({(confidence * 100).toFixed(0)}%)</Badge>;
    } else {
      return <Badge className="bg-red-500">Low ({(confidence * 100).toFixed(0)}%)</Badge>;
    }
  };

  const getMatchIcon = (match: ProductMatchResult) => {
    if (match.productId && match.matchConfidence >= 0.9) {
      return <CheckCircle className="h-5 w-5 text-green-500" />;
    } else if (match.productId && match.matchConfidence >= 0.75) {
      return <AlertCircle className="h-5 w-5 text-yellow-500" />;
    } else {
      return <XCircle className="h-5 w-5 text-red-500" />;
    }
  };

  const handleSelectAlternative = (matchIndex: number, alternativeProductId: string) => {
    const alternative = matches[matchIndex].alternativeMatches.find(
      a => a.productId === alternativeProductId
    );
    
    if (alternative) {
      const updatedMatches = [...selectedMatches];
      updatedMatches[matchIndex] = {
        ...updatedMatches[matchIndex],
        productId: alternative.productId,
        productName: alternative.productName,
        matchConfidence: alternative.confidence,
        matchMethod: 'fuzzy',
      };
      setSelectedMatches(updatedMatches);
      onSelectAlternative(matchIndex, alternativeProductId);
    }
  };

  const matchedCount = selectedMatches.filter(m => m.productId !== null).length;
  const needsReviewCount = selectedMatches.filter(
    m => m.productId === null || m.matchConfidence < 0.75
  ).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Product Matching Results</h3>
          <p className="text-sm text-gray-600">
            {matchedCount} of {matches.length} products matched
            {needsReviewCount > 0 && ` • ${needsReviewCount} need review`}
          </p>
        </div>
        <Button onClick={() => onConfirm(selectedMatches)} disabled={needsReviewCount > 0}>
          Confirm All Matches
        </Button>
      </div>

      <div className="space-y-3">
        {selectedMatches.map((match, index) => (
          <Card key={index}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3 flex-1">
                  {getMatchIcon(match)}
                  <div className="flex-1">
                    <CardTitle className="text-base">
                      {match.extractedData.description}
                    </CardTitle>
                    <div className="flex gap-2 mt-1 text-sm text-gray-600">
                      {match.extractedData.hsnCode && (
                        <span>HSN: {match.extractedData.hsnCode}</span>
                      )}
                      {match.extractedData.quantity && (
                        <span>Qty: {match.extractedData.quantity}</span>
                      )}
                      {match.extractedData.unit && (
                        <span>Unit: {match.extractedData.unit}</span>
                      )}
                    </div>
                  </div>
                </div>
                {getConfidenceBadge(match.matchConfidence)}
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {match.productId ? (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-green-900">Matched Product</p>
                      <p className="text-sm text-green-700">{match.productName}</p>
                      <p className="text-xs text-green-600 mt-1">
                        Match method: {match.matchMethod}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <p className="font-medium text-yellow-900">No Match Found</p>
                  <p className="text-sm text-yellow-700">
                    Consider creating a new product or selecting from alternatives below
                  </p>
                </div>
              )}

              {match.alternativeMatches.length > 0 && (
                <div>
                  <p className="text-sm font-medium mb-2">Alternative Matches:</p>
                  <div className="space-y-2">
                    {match.alternativeMatches.map((alt, altIndex) => (
                      <div
                        key={altIndex}
                        className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg p-2"
                      >
                        <div className="flex-1">
                          <p className="text-sm font-medium">{alt.productName}</p>
                          <p className="text-xs text-gray-600">{alt.reason}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {getConfidenceBadge(alt.confidence)}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleSelectAlternative(index, alt.productId)}
                          >
                            Select
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {match.suggestNewProduct && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => onCreateNew(match)}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create New Product
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
