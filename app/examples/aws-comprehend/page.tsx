'use client';

/**
 * AWS Comprehend Integration Example
 * 
 * Demonstrates document analysis, sentiment analysis, and entity extraction
 * using AWS Comprehend service.
 */

import { useState } from 'react';

interface AnalysisResult {
  documentType: string;
  entities: {
    entities: Array<{
      text: string;
      type: string;
      score: number;
    }>;
  };
  sentiment?: {
    sentiment: string;
    sentimentScore: {
      positive: number;
      negative: number;
      neutral: number;
      mixed: number;
    };
  };
  keyPhrases: {
    keyPhrases: Array<{
      text: string;
      score: number;
    }>;
  };
  businessData?: {
    gstins: string[];
    amounts: string[];
    dates: string[];
    organizations: string[];
    products: string[];
  };
  insights: string[];
}

interface InvoiceResult extends AnalysisResult {
  invoiceData: {
    invoiceNumber?: string;
    date?: string;
    customerName?: string;
    gstin?: string;
    totalAmount?: number;
    items: Array<{
      name: string;
    }>;
  };
}

interface FeedbackResult extends AnalysisResult {
  feedbackData: {
    sentiment: string;
    sentimentScore: number;
    mainConcerns: string[];
    actionableItems: string[];
    customerSatisfaction: string;
  };
}

export default function AWSComprehendExample() {
  const [text, setText] = useState('');
  const [documentType, setDocumentType] = useState<'invoice' | 'receipt' | 'feedback' | 'general'>('general');
  const [result, setResult] = useState<AnalysisResult | InvoiceResult | FeedbackResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sampleTexts = {
    invoice: `Invoice #INV-2024-001
Date: 15 January 2024
Customer: ABC Traders Pvt Ltd
GSTIN: 27AABCU9603R1ZM

Items:
1. Nestle Maggi Noodles - 100 units @ ₹12 = ₹1,200
2. Britannia Biscuits - 50 units @ ₹20 = ₹1,000
3. Parle-G Biscuits - 75 units @ ₹15 = ₹1,125

Subtotal: ₹3,325
GST (18%): ₹598.50
Total Amount: ₹3,923.50`,
    
    feedback: `The product quality is excellent and delivery was on time. However, the packaging could be improved as some items were damaged. Customer service was very helpful in resolving the issue. Overall satisfied with the purchase but would appreciate better packaging in future orders.`,
    
    receipt: `Receipt #RCP-2024-456
Date: 20 January 2024
Store: XYZ Retail Store
Location: Mumbai

Items Purchased:
- Rice (5kg) - ₹250
- Dal (2kg) - ₹180
- Oil (1L) - ₹150

Total: ₹580
Payment: Cash`,
    
    general: `Our company ABC Manufacturing Ltd (GSTIN: 27AABCU9603R1ZM) has been experiencing supply chain delays. We need to order 500 units of raw materials by March 15, 2024. The estimated cost is ₹50,000. Please contact our procurement manager Mr. Sharma for further details.`,
  };

  const handleAnalyze = async () => {
    if (!text.trim()) {
      setError('Please enter text to analyze');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      let endpoint = '/api/aws/comprehend/analyze-document';
      
      // Use specific endpoints for invoice and feedback
      if (documentType === 'invoice') {
        endpoint = '/api/aws/comprehend/analyze-invoice';
      } else if (documentType === 'feedback') {
        endpoint = '/api/aws/comprehend/analyze-feedback';
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          documentType,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to analyze document');
      }

      setResult(data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const loadSample = (type: keyof typeof sampleTexts) => {
    setText(sampleTexts[type]);
    setDocumentType(type as 'invoice' | 'receipt' | 'feedback' | 'general');
  };

  return (
    <div className="container mx-auto p-6 max-w-6xl">
      <h1 className="text-3xl font-bold mb-6">AWS Comprehend Integration</h1>
      
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
        <h2 className="text-lg font-semibold mb-2">About AWS Comprehend</h2>
        <p className="text-sm text-gray-700">
          AWS Comprehend uses natural language processing (NLP) to extract insights from documents.
          It can identify entities (names, dates, amounts), analyze sentiment, and extract key phrases.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Input Section */}
        <div className="space-y-4">
          <div>
            <label htmlFor="document-type" className="block text-sm font-medium mb-2">Document Type</label>
            <select
              id="document-type"
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value as any)}
              className="w-full p-2 border rounded-lg"
            >
              <option value="general">General Document</option>
              <option value="invoice">Invoice</option>
              <option value="receipt">Receipt</option>
              <option value="feedback">Customer Feedback</option>
            </select>
          </div>

          <div>
            {/* Not a form control, so this is a group caption rather than a <label>. */}
            <span id="sample-documents-label" className="block text-sm font-medium mb-2">
              Sample Documents
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-labelledby="sample-documents-label">
              <button
                onClick={() => loadSample('invoice')}
                className="px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm"
              >
                Invoice Sample
              </button>
              <button
                onClick={() => loadSample('feedback')}
                className="px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm"
              >
                Feedback Sample
              </button>
              <button
                onClick={() => loadSample('receipt')}
                className="px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm"
              >
                Receipt Sample
              </button>
              <button
                onClick={() => loadSample('general')}
                className="px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm"
              >
                General Sample
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="document-text" className="block text-sm font-medium mb-2">Document Text</label>
            <textarea
              id="document-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Enter document text to analyze..."
              className="w-full h-64 p-3 border rounded-lg font-mono text-sm"
            />
          </div>

          <button
            onClick={handleAnalyze}
            disabled={loading || !text.trim()}
            className="w-full py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            {loading ? 'Analyzing...' : 'Analyze Document'}
          </button>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error}
            </div>
          )}
        </div>

        {/* Results Section */}
        <div className="space-y-4">
          {result && (
            <>
              {/* Insights */}
              <div className="bg-white border rounded-lg p-4">
                <h3 className="font-semibold mb-2">📊 Insights</h3>
                <ul className="space-y-1 text-sm">
                  {result.insights.map((insight, idx) => (
                    <li key={idx} className="text-gray-700">• {insight}</li>
                  ))}
                </ul>
              </div>

              {/* Invoice Data */}
              {'invoiceData' in result && (
                <div className="bg-white border rounded-lg p-4">
                  <h3 className="font-semibold mb-2">🧾 Invoice Data</h3>
                  <div className="space-y-2 text-sm">
                    {result.invoiceData.invoiceNumber && (
                      <div><span className="font-medium">Invoice #:</span> {result.invoiceData.invoiceNumber}</div>
                    )}
                    {result.invoiceData.date && (
                      <div><span className="font-medium">Date:</span> {result.invoiceData.date}</div>
                    )}
                    {result.invoiceData.customerName && (
                      <div><span className="font-medium">Customer:</span> {result.invoiceData.customerName}</div>
                    )}
                    {result.invoiceData.gstin && (
                      <div><span className="font-medium">GSTIN:</span> {result.invoiceData.gstin}</div>
                    )}
                    {result.invoiceData.totalAmount && (
                      <div><span className="font-medium">Total:</span> ₹{result.invoiceData.totalAmount.toFixed(2)}</div>
                    )}
                  </div>
                </div>
              )}

              {/* Feedback Data */}
              {'feedbackData' in result && (
                <div className="bg-white border rounded-lg p-4">
                  <h3 className="font-semibold mb-2">💬 Feedback Analysis</h3>
                  <div className="space-y-2 text-sm">
                    <div>
                      <span className="font-medium">Sentiment:</span>{' '}
                      <span className={`px-2 py-1 rounded ${
                        result.feedbackData.sentiment === 'POSITIVE' ? 'bg-green-100 text-green-800' :
                        result.feedbackData.sentiment === 'NEGATIVE' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {result.feedbackData.sentiment}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium">Satisfaction:</span>{' '}
                      <span className="capitalize">{result.feedbackData.customerSatisfaction}</span>
                    </div>
                    {result.feedbackData.mainConcerns.length > 0 && (
                      <div>
                        <span className="font-medium">Main Concerns:</span>
                        <ul className="ml-4 mt-1">
                          {result.feedbackData.mainConcerns.slice(0, 3).map((concern, idx) => (
                            <li key={idx}>• {concern}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Sentiment */}
              {result.sentiment && (
                <div className="bg-white border rounded-lg p-4">
                  <h3 className="font-semibold mb-2">😊 Sentiment Analysis</h3>
                  <div className="space-y-2">
                    <div className="text-lg font-medium">{result.sentiment.sentiment}</div>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span>Positive:</span>
                        <span>{(result.sentiment.sentimentScore.positive * 100).toFixed(1)}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Negative:</span>
                        <span>{(result.sentiment.sentimentScore.negative * 100).toFixed(1)}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Neutral:</span>
                        <span>{(result.sentiment.sentimentScore.neutral * 100).toFixed(1)}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Entities */}
              <div className="bg-white border rounded-lg p-4">
                <h3 className="font-semibold mb-2">🏷️ Entities ({result.entities.entities.length})</h3>
                <div className="space-y-1 text-sm max-h-48 overflow-y-auto">
                  {result.entities.entities.slice(0, 10).map((entity, idx) => (
                    <div key={idx} className="flex justify-between items-center">
                      <span className="font-mono">{entity.text}</span>
                      <span className="text-xs bg-gray-100 px-2 py-1 rounded">{entity.type}</span>
                    </div>
                  ))}
                  {result.entities.entities.length > 10 && (
                    <div className="text-xs text-gray-500 text-center pt-2">
                      ... and {result.entities.entities.length - 10} more
                    </div>
                  )}
                </div>
              </div>

              {/* Key Phrases */}
              <div className="bg-white border rounded-lg p-4">
                <h3 className="font-semibold mb-2">🔑 Key Phrases</h3>
                <div className="flex flex-wrap gap-2">
                  {result.keyPhrases.keyPhrases.slice(0, 8).map((phrase, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-sm"
                    >
                      {phrase.text}
                    </span>
                  ))}
                </div>
              </div>

              {/* Business Data */}
              {result.businessData && (
                <div className="bg-white border rounded-lg p-4">
                  <h3 className="font-semibold mb-2">💼 Business Data</h3>
                  <div className="space-y-2 text-sm">
                    {result.businessData.gstins.length > 0 && (
                      <div>
                        <span className="font-medium">GSTINs:</span>
                        <div className="ml-4 font-mono">{result.businessData.gstins.join(', ')}</div>
                      </div>
                    )}
                    {result.businessData.organizations.length > 0 && (
                      <div>
                        <span className="font-medium">Organizations:</span>
                        <div className="ml-4">{result.businessData.organizations.join(', ')}</div>
                      </div>
                    )}
                    {result.businessData.dates.length > 0 && (
                      <div>
                        <span className="font-medium">Dates:</span>
                        <div className="ml-4">{result.businessData.dates.join(', ')}</div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {!result && !loading && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-8 text-center text-gray-500">
              Enter text and click &quot;Analyze Document&quot; to see results
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
