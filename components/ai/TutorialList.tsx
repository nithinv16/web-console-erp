'use client';

/**
 * Tutorial List Component
 * 
 * Displays a list of available tutorials organized by category
 * with search and filter capabilities.
 */

import React, { useState, useMemo } from 'react';
import { Search, FilterList as Filter } from '@mui/icons-material';
import { Tutorial } from '@/lib/services/ai/guided-workflows';
import TutorialCard from './TutorialCard';

interface TutorialListProps {
  tutorials: Tutorial[];
  completedTutorials: string[];
  onStartTutorial: (tutorialId: string) => void;
  language?: string;
}

export default function TutorialList({
  tutorials,
  completedTutorials,
  onStartTutorial,
  language = 'hi'
}: TutorialListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const categories = [
    { id: 'all', label: language === 'hi' ? 'सभी' : 'All' },
    { id: 'getting-started', label: language === 'hi' ? 'शुरुआत' : 'Getting Started' },
    { id: 'sales', label: language === 'hi' ? 'बिक्री' : 'Sales' },
    { id: 'inventory', label: language === 'hi' ? 'इन्वेंटरी' : 'Inventory' },
    { id: 'finance', label: language === 'hi' ? 'वित्त' : 'Finance' },
    { id: 'gst', label: 'GST' },
    { id: 'advanced', label: language === 'hi' ? 'उन्नत' : 'Advanced' }
  ];

  const filteredTutorials = useMemo(() => {
    return tutorials.filter((tutorial) => {
      // Filter by language
      if (tutorial.language !== language) return false;

      // Filter by category
      if (selectedCategory !== 'all' && tutorial.category !== selectedCategory) {
        return false;
      }

      // Filter by search query
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        return (
          tutorial.title.toLowerCase().includes(query) ||
          tutorial.description.toLowerCase().includes(query) ||
          tutorial.tags.some(tag => tag.toLowerCase().includes(query))
        );
      }

      return true;
    });
  }, [tutorials, language, selectedCategory, searchQuery]);

  const groupedTutorials = useMemo(() => {
    const groups: Record<string, Tutorial[]> = {};
    
    filteredTutorials.forEach((tutorial) => {
      if (!groups[tutorial.category]) {
        groups[tutorial.category] = [];
      }
      groups[tutorial.category].push(tutorial);
    });

    // Sort tutorials within each group by priority
    Object.keys(groups).forEach((category) => {
      groups[category].sort((a, b) => a.priority - b.priority);
    });

    return groups;
  }, [filteredTutorials]);

  const categoryOrder = ['getting-started', 'sales', 'inventory', 'finance', 'gst', 'advanced'];

  return (
    <div className="space-y-6">
      {/* Search and filter */}
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Search */}
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            type="text"
            placeholder={language === 'hi' ? 'ट्यूटोरियल खोजें...' : 'Search tutorials...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        {/* Category filter */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0">
          {categories.map((category) => (
            <button
              key={category.id}
              onClick={() => setSelectedCategory(category.id)}
              className={`px-4 py-2 rounded-lg font-medium whitespace-nowrap transition-colors ${
                selectedCategory === category.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {category.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results count */}
      <div className="text-sm text-gray-600">
        {language === 'hi' ? (
          <>
            {filteredTutorials.length} ट्यूटोरियल मिले
            {completedTutorials.length > 0 && ` • ${completedTutorials.length} पूर्ण`}
          </>
        ) : (
          <>
            {filteredTutorials.length} tutorials found
            {completedTutorials.length > 0 && ` • ${completedTutorials.length} completed`}
          </>
        )}
      </div>

      {/* Tutorial groups */}
      {filteredTutorials.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500">
            {language === 'hi' ? 'कोई ट्यूटोरियल नहीं मिला' : 'No tutorials found'}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {categoryOrder.map((categoryId) => {
            const categoryTutorials = groupedTutorials[categoryId];
            if (!categoryTutorials || categoryTutorials.length === 0) return null;

            const categoryLabel = categories.find(c => c.id === categoryId)?.label || categoryId;

            return (
              <div key={categoryId}>
                <h2 className="text-xl font-semibold text-gray-900 mb-4">
                  {categoryLabel}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {categoryTutorials.map((tutorial) => (
                    <TutorialCard
                      key={tutorial.id}
                      tutorial={tutorial}
                      completed={completedTutorials.includes(tutorial.id)}
                      onStart={onStartTutorial}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
