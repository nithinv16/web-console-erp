'use client';

/**
 * Video Tutorial Library Component
 * 
 * Displays a library of video tutorials in Hindi and English
 * showing real Indian business scenarios.
 * 
 * Requirements: 19.5, 28.5
 */

import React, { useState } from 'react';
import {
  PlayArrow as Play,
  AccessTime as Clock,
  CheckCircle,
  Search,
  FilterList as Filter
} from '@mui/icons-material';

export interface VideoTutorial {
  id: string;
  title: string;
  description: string;
  duration: number; // seconds
  thumbnailUrl: string;
  videoUrl: string;
  language: 'hi' | 'en';
  category: 'getting-started' | 'sales' | 'inventory' | 'finance' | 'gst' | 'advanced';
  tags: string[];
  views: number;
  scenario: string; // Real Indian business scenario
}

interface VideoTutorialLibraryProps {
  language?: string;
  onVideoComplete?: (videoId: string) => void;
  completedVideos?: string[];
}

export default function VideoTutorialLibrary({
  language = 'hi',
  onVideoComplete,
  completedVideos = []
}: VideoTutorialLibraryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedVideo, setSelectedVideo] = useState<VideoTutorial | null>(null);

  // Sample video tutorials (in production, these would come from a database)
  const videoTutorials: VideoTutorial[] = [
    {
      id: 'create-invoice-hi',
      title: 'बिल कैसे बनाएं',
      description: 'अपना पहला बिल बनाने का पूरा तरीका सीखें',
      duration: 180,
      thumbnailUrl: '/tutorials/thumbnails/create-invoice-hi.jpg',
      videoUrl: '/tutorials/videos/create-invoice-hi.mp4',
      language: 'hi',
      category: 'getting-started',
      tags: ['invoice', 'sales', 'beginner'],
      views: 1250,
      scenario: 'किराना दुकान में ग्राहक को बिल बनाना'
    },
    {
      id: 'create-invoice-en',
      title: 'How to Create Invoice',
      description: 'Learn how to create your first invoice',
      duration: 180,
      thumbnailUrl: '/tutorials/thumbnails/create-invoice-en.jpg',
      videoUrl: '/tutorials/videos/create-invoice-en.mp4',
      language: 'en',
      category: 'getting-started',
      tags: ['invoice', 'sales', 'beginner'],
      views: 850,
      scenario: 'Creating invoice for a grocery store customer'
    },
    {
      id: 'manage-inventory-hi',
      title: 'स्टॉक कैसे मैनेज करें',
      description: 'इन्वेंटरी मैनेजमेंट की पूरी जानकारी',
      duration: 240,
      thumbnailUrl: '/tutorials/thumbnails/manage-inventory-hi.jpg',
      videoUrl: '/tutorials/videos/manage-inventory-hi.mp4',
      language: 'hi',
      category: 'inventory',
      tags: ['inventory', 'stock', 'intermediate'],
      views: 980,
      scenario: 'कपड़े की दुकान में स्टॉक मैनेजमेंट'
    },
    {
      id: 'gst-filing-hi',
      title: 'GST रिटर्न कैसे भरें',
      description: 'GST रिटर्न फाइल करने का आसान तरीका',
      duration: 360,
      thumbnailUrl: '/tutorials/thumbnails/gst-filing-hi.jpg',
      videoUrl: '/tutorials/videos/gst-filing-hi.mp4',
      language: 'hi',
      category: 'gst',
      tags: ['gst', 'compliance', 'advanced'],
      views: 2100,
      scenario: 'छोटे व्यापारी के लिए GSTR-1 फाइलिंग'
    },
    {
      id: 'payment-tracking-hi',
      title: 'पेमेंट ट्रैकिंग',
      description: 'उधार और पेमेंट कैसे ट्रैक करें',
      duration: 200,
      thumbnailUrl: '/tutorials/thumbnails/payment-tracking-hi.jpg',
      videoUrl: '/tutorials/videos/payment-tracking-hi.mp4',
      language: 'hi',
      category: 'finance',
      tags: ['payment', 'credit', 'finance'],
      views: 1450,
      scenario: 'थोक व्यापारी के लिए उधार खाता मैनेजमेंट'
    },
    {
      id: 'barcode-scanning-hi',
      title: 'बारकोड स्कैनिंग',
      description: 'मोबाइल से बारकोड स्कैन करके बिल बनाएं',
      duration: 150,
      thumbnailUrl: '/tutorials/thumbnails/barcode-scanning-hi.jpg',
      videoUrl: '/tutorials/videos/barcode-scanning-hi.mp4',
      language: 'hi',
      category: 'sales',
      tags: ['barcode', 'mobile', 'sales'],
      views: 750,
      scenario: 'सुपरमार्केट में तेज़ बिलिंग'
    }
  ];

  const categories = [
    { id: 'all', label: language === 'hi' ? 'सभी' : 'All' },
    { id: 'getting-started', label: language === 'hi' ? 'शुरुआत' : 'Getting Started' },
    { id: 'sales', label: language === 'hi' ? 'बिक्री' : 'Sales' },
    { id: 'inventory', label: language === 'hi' ? 'इन्वेंटरी' : 'Inventory' },
    { id: 'finance', label: language === 'hi' ? 'वित्त' : 'Finance' },
    { id: 'gst', label: 'GST' },
    { id: 'advanced', label: language === 'hi' ? 'उन्नत' : 'Advanced' }
  ];

  const filteredVideos = videoTutorials.filter((video) => {
    // Filter by language
    if (video.language !== language) return false;

    // Filter by category
    if (selectedCategory !== 'all' && video.category !== selectedCategory) {
      return false;
    }

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        video.title.toLowerCase().includes(query) ||
        video.description.toLowerCase().includes(query) ||
        video.scenario.toLowerCase().includes(query) ||
        video.tags.some(tag => tag.toLowerCase().includes(query))
      );
    }

    return true;
  });

  const formatDuration = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const handleVideoClick = (video: VideoTutorial) => {
    setSelectedVideo(video);
  };

  const handleVideoClose = () => {
    if (selectedVideo && onVideoComplete) {
      onVideoComplete(selectedVideo.id);
    }
    setSelectedVideo(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          {language === 'hi' ? 'वीडियो ट्यूटोरियल' : 'Video Tutorials'}
        </h2>
        <p className="text-gray-600">
          {language === 'hi'
            ? 'असली भारतीय व्यापार परिदृश्यों के साथ विस्तृत वीडियो गाइड'
            : 'Detailed video guides with real Indian business scenarios'}
        </p>
      </div>

      {/* Search and filter */}
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Search */}
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            type="text"
            placeholder={language === 'hi' ? 'वीडियो खोजें...' : 'Search videos...'}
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
            {filteredVideos.length} वीडियो मिले
            {completedVideos.length > 0 && ` • ${completedVideos.length} देखे गए`}
          </>
        ) : (
          <>
            {filteredVideos.length} videos found
            {completedVideos.length > 0 && ` • ${completedVideos.length} watched`}
          </>
        )}
      </div>

      {/* Video grid */}
      {filteredVideos.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500">
            {language === 'hi' ? 'कोई वीडियो नहीं मिला' : 'No videos found'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredVideos.map((video) => (
            <div
              key={video.id}
              onClick={() => handleVideoClick(video)}
              className="bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-lg transition-all cursor-pointer overflow-hidden group"
            >
              {/* Thumbnail */}
              <div className="relative aspect-video bg-gray-200">
                {/* Placeholder for thumbnail */}
                <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-blue-500 to-purple-600">
                  <Play className="w-16 h-16 text-white opacity-80 group-hover:opacity-100 group-hover:scale-110 transition-all" />
                </div>
                
                {/* Duration badge */}
                <div className="absolute bottom-2 right-2 bg-black bg-opacity-75 text-white text-xs px-2 py-1 rounded">
                  {formatDuration(video.duration)}
                </div>

                {/* Completed badge */}
                {completedVideos.includes(video.id) && (
                  <div className="absolute top-2 right-2 bg-green-600 text-white p-1 rounded-full">
                    <CheckCircle className="w-4 h-4" />
                  </div>
                )}
              </div>

              {/* Content */}
              <div className="p-4">
                <h3 className="font-semibold text-gray-900 mb-1 line-clamp-2">
                  {video.title}
                </h3>
                <p className="text-sm text-gray-600 mb-2 line-clamp-2">
                  {video.description}
                </p>

                {/* Scenario */}
                <div className="bg-blue-50 text-blue-800 text-xs px-2 py-1 rounded mb-3 inline-block">
                  📍 {video.scenario}
                </div>

                {/* Meta info */}
                <div className="flex items-center justify-between text-xs text-gray-500">
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>{formatDuration(video.duration)}</span>
                  </div>
                  <div>
                    {video.views.toLocaleString()} {language === 'hi' ? 'बार देखा गया' : 'views'}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Video player modal */}
      {selectedVideo && (
        <div className="fixed inset-0 bg-black bg-opacity-90 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-4xl w-full overflow-hidden">
            {/* Video player */}
            <div className="relative aspect-video bg-black">
              {/* Placeholder for video player */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-white text-center">
                  <Play className="w-20 h-20 mx-auto mb-4" />
                  <p className="text-lg">
                    {language === 'hi' ? 'वीडियो प्लेयर' : 'Video Player'}
                  </p>
                  <p className="text-sm opacity-75 mt-2">
                    {selectedVideo.videoUrl}
                  </p>
                </div>
              </div>
            </div>

            {/* Video info */}
            <div className="p-6">
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                {selectedVideo.title}
              </h3>
              <p className="text-gray-600 mb-4">
                {selectedVideo.description}
              </p>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
                <p className="text-sm text-blue-800">
                  <strong>{language === 'hi' ? 'परिदृश्य:' : 'Scenario:'}</strong> {selectedVideo.scenario}
                </p>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4 text-sm text-gray-600">
                  <div className="flex items-center gap-1">
                    <Clock className="w-4 h-4" />
                    <span>{formatDuration(selectedVideo.duration)}</span>
                  </div>
                  <div>
                    {selectedVideo.views.toLocaleString()} {language === 'hi' ? 'बार देखा गया' : 'views'}
                  </div>
                </div>

                <button
                  onClick={handleVideoClose}
                  className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                >
                  {language === 'hi' ? 'बंद करें' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
