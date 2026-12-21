'use client';

/**
 * AWS Translate Demo Page
 * 
 * Demonstrates AWS Translate integration with all 22 Indian languages
 */

import React, { useState } from 'react';
import { INDIAN_LANGUAGES } from '@/lib/services/ai/language-manager';

export default function AWSTranslateDemoPage() {
  const [sourceText, setSourceText] = useState('Create invoice for customer');
  const [sourceLanguage, setSourceLanguage] = useState('en');
  const [targetLanguage, setTargetLanguage] = useState('hi');
  const [translatedText, setTranslatedText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<any>(null);

  // Batch translation
  const [batchTexts, setBatchTexts] = useState('Invoice created\nPayment received\nStock updated');
  const [batchResults, setBatchResults] = useState<string[]>([]);

  const handleTranslate = async () => {
    setIsLoading(true);
    setError('');
    setTranslatedText('');

    try {
      const response = await fetch('/api/aws/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sourceText,
          sourceLanguage,
          targetLanguage,
          useCache: true,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setTranslatedText(data.data.translatedText);
      } else {
        setError(data.error || 'Translation failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleBatchTranslate = async () => {
    setIsLoading(true);
    setError('');
    setBatchResults([]);

    try {
      const texts = batchTexts.split('\n').filter(t => t.trim());
      
      const response = await fetch('/api/aws/translate/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texts,
          sourceLanguage,
          targetLanguage,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setBatchResults(data.data.translations);
      } else {
        setError(data.error || 'Batch translation failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch translation failed');
    } finally {
      setIsLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const response = await fetch('/api/aws/translate?action=stats');
      const data = await response.json();

      if (data.success) {
        setStats(data.data);
      }
    } catch (err) {
      console.error('Failed to load stats:', err);
    }
  };

  const swapLanguages = () => {
    setSourceLanguage(targetLanguage);
    setTargetLanguage(sourceLanguage);
    setSourceText(translatedText);
    setTranslatedText('');
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
            AWS Translate Demo
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            Real-time translation for all 22 Indian languages with caching and custom terminology
          </p>
        </div>

        {/* Single Translation */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">Single Translation</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            {/* Source Language */}
            <div>
              <label htmlFor="source-language" className="block text-sm font-medium mb-2">Source Language</label>
              <select
                id="source-language"
                value={sourceLanguage}
                onChange={(e) => setSourceLanguage(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                  bg-white dark:bg-gray-700 focus:ring-2 focus:ring-blue-500"
              >
                {INDIAN_LANGUAGES.map(lang => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeName})
                  </option>
                ))}
              </select>
            </div>

            {/* Target Language */}
            <div>
              <label htmlFor="target-language" className="block text-sm font-medium mb-2">Target Language</label>
              <select
                id="target-language"
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                  bg-white dark:bg-gray-700 focus:ring-2 focus:ring-blue-500"
              >
                {INDIAN_LANGUAGES.map(lang => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            {/* Source Text */}
            <div>
              <label htmlFor="source-text" className="block text-sm font-medium mb-2">Source Text</label>
              <textarea
                id="source-text"
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                rows={6}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                  bg-white dark:bg-gray-700 focus:ring-2 focus:ring-blue-500"
                placeholder="Enter text to translate..."
              />
            </div>

            {/* Translated Text */}
            <div>
              <label htmlFor="translated-text" className="block text-sm font-medium mb-2">Translated Text</label>
              <textarea
                id="translated-text"
                value={translatedText}
                readOnly
                rows={6}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                  bg-gray-50 dark:bg-gray-700"
                placeholder="Translation will appear here..."
              />
            </div>
          </div>

          {error && (
            <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-red-700 dark:text-red-300">{error}</p>
            </div>
          )}

          <div className="flex gap-4">
            <button
              onClick={handleTranslate}
              disabled={isLoading || !sourceText}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700
                disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading ? 'Translating...' : 'Translate'}
            </button>

            <button
              onClick={swapLanguages}
              disabled={isLoading}
              className="px-6 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700
                disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              ⇄ Swap Languages
            </button>
          </div>
        </div>

        {/* Batch Translation */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">Batch Translation</h2>

          <div className="mb-4">
            <label htmlFor="batch-texts" className="block text-sm font-medium mb-2">
              Enter multiple texts (one per line)
            </label>
            <textarea
              id="batch-texts"
              value={batchTexts}
              onChange={(e) => setBatchTexts(e.target.value)}
              rows={6}
              className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                bg-white dark:bg-gray-700 focus:ring-2 focus:ring-blue-500"
              placeholder="Enter texts, one per line..."
            />
          </div>

          <button
            onClick={handleBatchTranslate}
            disabled={isLoading || !batchTexts}
            className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700
              disabled:opacity-50 disabled:cursor-not-allowed transition-colors mb-4"
          >
            {isLoading ? 'Translating...' : 'Batch Translate'}
          </button>

          {batchResults.length > 0 && (
            <div className="mt-4">
              <h3 className="font-medium mb-2">Results:</h3>
              <div className="space-y-2">
                {batchResults.map((result, index) => (
                  <div key={index} className="p-3 bg-gray-50 dark:bg-gray-700 rounded">
                    <div className="text-sm text-gray-500 dark:text-gray-400">
                      {batchTexts.split('\n')[index]}
                    </div>
                    <div className="font-medium">{result}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Statistics */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold">Translation Statistics</h2>
            <button
              onClick={loadStats}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Refresh Stats
            </button>
          </div>

          {stats && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                <div className="text-sm text-gray-600 dark:text-gray-400">Cache Hit Rate</div>
                <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                  {stats.hitRate.toFixed(1)}%
                </div>
              </div>

              <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
                <div className="text-sm text-gray-600 dark:text-gray-400">Cost Saved</div>
                <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                  ${stats.totalCostSaved.toFixed(4)}
                </div>
              </div>

              <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                <div className="text-sm text-gray-600 dark:text-gray-400">Cache Hits</div>
                <div className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                  {stats.cacheHits}
                </div>
              </div>

              <div className="p-4 bg-orange-50 dark:bg-orange-900/20 rounded-lg">
                <div className="text-sm text-gray-600 dark:text-gray-400">Cache Misses</div>
                <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">
                  {stats.cacheMisses}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Protected Terms Info */}
        <div className="mt-6 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
          <h3 className="font-semibold mb-2">Protected Business Terms</h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
            The following terms are automatically protected from translation:
          </p>
          <div className="flex flex-wrap gap-2">
            {['GSTIN', 'HSN', 'SAC', 'PAN', 'TDS', 'udhar khata', 'baki', 'e-way bill', 'e-invoice'].map(term => (
              <span key={term} className="px-2 py-1 bg-yellow-100 dark:bg-yellow-900/40 rounded text-sm">
                {term}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
